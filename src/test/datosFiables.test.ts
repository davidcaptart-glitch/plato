import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALERGENOS, alergenosDeOff, alergenosDeTaper, avisoAlergenos, LISTA_ALERGENOS } from '@/data/alergenos';
import { fetchRange } from '@/data/entries';
import { normalizeFood, textoOrigen } from '@/data/foods';
import { mealTotals } from '@/data/meals';
import { lookupBarcode, toFood } from '@/data/openFoodFacts';
import { cifra, cobertura, foodFromLogItem, leerNutrientes, makeLogItem, rescaleItem, sumItems } from '@/lib/nutrition';
import { localFetchApi, resetLocalCache } from '@/lib/localApi';
import { normalizarPlan, objetivoDe } from '@/plan/calculo';
import { crearOrden } from '@/suite/taper';

const HOY = '2026-12-23';
const off = (o: object = {}) => ({ code: '123', product_name: 'Galletas', nutriments: { 'energy-kcal_100g': 450, proteins_100g: 7, carbohydrates_100g: 65, fat_100g: 18 }, ...o });

/** Tal como la guarda Plato 0.5: sin `sinDato`, sin `origen` y sin alérgenos. */
const COPIA_05 = {
  format: 'plato-copia', version: 1,
  foods: [
    { barcode: '8410000000001', name: 'Yogur', brand: 'X', servingSize: 125, servingUnit: 'g', totalWeight: 500, price: { amount: 2, currency: 'EUR', store: 'Súper', date: 5 }, costPerGram: 0.004, nutritionalInfo: { calories: 60, protein: 4, carbs: 5, fat: 3, fiber: 0, sugar: 5, sodium: 50 }, lastUpdated: 5, source: 'api', openFoodFactsId: '8410000000001' },
    { barcode: 'manual-1', name: 'Lentejas', brand: '', servingSize: 100, servingUnit: 'g', totalWeight: 400, price: { amount: 1.2, currency: 'EUR', store: '', date: 6 }, costPerGram: 0.003, nutritionalInfo: { calories: 116, protein: 9, carbs: 20, fat: 0.4, fiber: 8, sugar: 1, sodium: 2 }, lastUpdated: 6, source: 'manual' },
  ],
  entries: [
    { id: 'e1', day: HOY, mealType: 'lunch', position: 1, createdAt: 1, item: { id: 'e1', foodId: 'manual-1', name: 'Lentejas', servingSize: 200, servingUnit: 'g', calories: 232, protein: 18, carbs: 40, fat: 0.8, fiber: 16, sugar: 2, sodium: 4, price: 0.6, currency: 'EUR' } },
    { id: 'e2', day: HOY, mealType: 'dinner', position: 2, createdAt: 2, item: { id: 'e2', foodId: 'taper:r1', name: 'Curry', servingSize: 100, servingUnit: '%', calories: 600, protein: 40, carbs: 60, fat: 20, fiber: 0, sugar: 0, sodium: 0, price: 2.1, currency: 'EUR' } },
  ],
  meals: [], weights: [{ id: 'w1', weight: 75, date: 10 }],
  plan: {
    perfil: { objetivo: 'musculo', sexo: 'hombre', nacimiento: '1990-06-15', alturaCm: 178, pesoKg: 75, presupuestoSemana: 40, excluidos: ['champiñón'], minutosCocina: 20, diasTaper: [1], avisoSalud: false },
    semana: [null, null, { running: { tipo: 'suave', km: 10 }, fuerza: { minutos: 60, intensidad: 'media' } }], favoritos: ['manual-1'], cintura: { [HOY]: 84.5 }, desde: '2026-12-01',
  },
};

beforeEach(() => resetLocalCache());
afterEach(() => vi.unstubAllGlobals());

describe('sin dato no es cero', () => {
  it('distingue lo que falta de un 0 de verdad', () => {
    const n = leerNutrientes({ calories: 100, protein: 0, carbs: '', fat: null, fiber: 'x', sugar: '2' });
    expect(n.sinDato).toEqual(['carbs', 'fat', 'fiber', 'sodium']);
    expect([n.protein, n.sugar, n.carbs]).toEqual([0, 2, 0]);
    expect(leerNutrientes(JSON.parse(JSON.stringify(n)))).toEqual(n);
  });
  it('la marca viaja del alimento al diario, a los totales y a un plato', () => {
    const f = normalizeFood(toFood(off())!);
    expect(f.nutritionalInfo.sinDato).toEqual(['fiber', 'sugar', 'sodium']);
    const item = makeLogItem(f, 50);
    expect(rescaleItem(item, 100).sinDato).toEqual(item.sinDato);
    expect(foodFromLogItem(item).nutritionalInfo.sinDato).toEqual(item.sinDato);
    const otro = makeLogItem(normalizeFood(COPIA_05.foods[1] as never), 100);
    const { nutrition } = sumItems([item, otro]);
    expect(nutrition.fiber).toBeCloseTo(8);
    expect([cifra(nutrition, 'fiber'), cifra(nutrition, 'calories'), cifra(item, 'fiber')]).toEqual(['≥8', '341', '?']);
    expect(cobertura([item, otro], 'fiber')).toEqual({ con: 1, total: 2 });
    expect(mealTotals([{ food: f, quantity: 50 }]).nutrition.sinDato).toEqual(item.sinDato);
  });
});

describe('Open Food Facts', () => {
  it('guarda identificador, fecha de consulta y última revisión', () => {
    const f = normalizeFood(toFood(off({ last_modified_t: 1772531166 }))!);
    expect(f.origen).toMatchObject({ base: 'off', id: '123', revisado: 1772531166000 });
    expect(f.origen!.consultado).toBeGreaterThan(Date.now() - 5000);
    expect(textoOrigen({ ...f.origen!, editado: true })).toMatch(/^Open Food Facts, consultado el .*con cambios tuyos$/);
  });
  it('usa la versión 3.4 y entiende el 404 de «no existe» sin tapar otros fallos', async () => {
    const pedir = (status: number, body: unknown) => {
      const f = vi.fn(async (_url: string) => new Response(JSON.stringify(body), { status }));
      vi.stubGlobal('fetch', f);
      return f;
    };
    const f = pedir(200, { status: 'success', result: { id: 'product_found' }, product: off() });
    expect((await lookupBarcode('123'))?.name).toBe('Galletas');
    expect(f.mock.calls[0][0]).toContain('/api/v3.4/product/123');
    pedir(404, { status: 'failure', result: { id: 'product_not_found' } });
    expect(await lookupBarcode('999')).toBeNull();
    pedir(404, 'otra cosa');
    await expect(lookupBarcode('999')).rejects.toThrow();
    pedir(500, {});
    await expect(lookupBarcode('999')).rejects.toThrow();
  });
});

describe('alérgenos', () => {
  const completa = ['en:ingredients-completed'];
  it('una lista vacía solo significa «no declarado» si hay ingredientes', () => {
    expect(alergenosDeOff({ allergens_tags: [], states_tags: ['en:ingredients-to-be-completed'] })).toBeUndefined();
    expect(alergenosDeOff({})).toBeUndefined();
    expect(alergenosDeOff({ allergens_tags: [], states_tags: completa })).toEqual({ contiene: [], trazas: [], completo: true });
  });
  it('separa contiene de trazas, y una etiqueta rara impide darla por completa', () => {
    expect(alergenosDeOff({ allergens_tags: ['en:milk', 'en:gluten'], traces_tags: ['en:nuts', 'en:milk'], states_tags: completa }))
      .toEqual({ contiene: ['gluten', 'lacteos'], trazas: ['frutos_cascara'], completo: true });
    expect(alergenosDeOff({ allergens_tags: ['es:avena'], states_tags: completa })).toBeUndefined();
  });
  it('avisa siempre que no se sabe, y lo grave va primero', () => {
    const leche = { alergenos: { contiene: ['lacteos' as const], trazas: [], completo: true } };
    const limpio = { alergenos: { contiene: [], trazas: [], completo: true } };
    expect(avisoAlergenos([], [leche])).toBeNull();
    expect(avisoAlergenos(['lacteos'], [limpio, leche])?.nivel).toBe('contiene');
    expect(avisoAlergenos(['soja'], [leche])?.nivel).toBe('no_declarado');
    expect(avisoAlergenos(['soja'], [limpio, {}])?.nivel).toBe('desconocido');
    expect(avisoAlergenos(['soja'], [undefined])?.nivel).toBe('desconocido');
    expect(avisoAlergenos(['soja'], [{ alergenos: { contiene: ['gluten'], trazas: [], completo: false } }])?.nivel).toBe('desconocido');
  });
  it('van en la orden de Táper junto a lo que no quieres, sin repetir', () => {
    const plan = normalizarPlan({ ...COPIA_05.plan, perfil: { ...COPIA_05.plan.perfil, excluidos: ['Soja', 'atún'], alergenos: ['soja', 'lacteos', 'inventado'] } }, HOY);
    expect(plan.perfil!.alergenos).toEqual(['lacteos', 'soja']);
    expect(crearOrden(plan, plan.perfil!, [], HOY, 'x', '0.6.0').datos.excluidos).toEqual(['lácteos', 'Soja', 'atún']);
    for (const a of LISTA_ALERGENOS) expect(alergenosDeTaper([ALERGENOS[a].toLowerCase()])?.contiene).toEqual([a]);
    expect(alergenosDeTaper(['champiñón'])).toBeUndefined();
  });
});

describe('copia de Plato 0.5', () => {
  it('entra entera, sin inventar nada', async () => {
    await localFetchApi('POST', '/import', COPIA_05);
    const [yogur, lentejas] = (await localFetchApi<any[]>('GET', '/foods')).map(normalizeFood).sort((a, b) => b.name.localeCompare(a.name));
    expect(yogur).toMatchObject(COPIA_05.foods[0]);
    expect(lentejas).toMatchObject(COPIA_05.foods[1]);
    expect(yogur.origen).toEqual({ base: 'off', id: '8410000000001' });
    expect(textoOrigen(yogur.origen)).toContain('fecha no guardada');
    expect(lentejas.origen).toEqual({ base: 'manual' });
    expect([yogur, lentejas].some((f) => f.alergenos || f.nutritionalInfo.sinDato)).toBe(false);
    expect(normalizeFood({ barcode: '1', source: 'api' }).origen).toBeUndefined();

    const diario = await fetchRange(HOY, HOY)();
    expect(diario.map((e) => e.item)).toMatchObject(COPIA_05.entries.map((e) => e.item));
    // Los platos de Táper guardaban 0 donde no había dato: es lo único que se corrige.
    expect(diario.map((e) => e.item.sinDato)).toEqual([undefined, ['fiber', 'sugar', 'sodium']]);
  });
  it('el objetivo del día no cambia ni una caloría', async () => {
    await localFetchApi('POST', '/import', COPIA_05);
    const plan = normalizarPlan(await localFetchApi('GET', '/plan'), HOY);
    expect(plan.perfil).toMatchObject({ excluidos: ['champiñón'], alergenos: [] });
    expect(plan.cintura).toEqual({ [HOY]: 84.5 });
    // Los mismos 3480 kcal y 143 g que comprueba `calculo.test.ts`.
    expect(objetivoDe(plan, plan.perfil!, HOY, [])).toMatchObject({ kcal: 3480, proteina: 143 });
  });
});
