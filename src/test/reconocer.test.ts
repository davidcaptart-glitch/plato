import { describe, expect, it } from 'vitest';
import { GENERICOS, conGenericos } from '@/data/genericos';
import { normalizeFood, searchFoods, textoOrigen } from '@/data/foods';
import { nutritionFor } from '@/lib/nutrition';
import { borradorDe, candidatos, gramosDe } from '@/reconocer/borrador';
import { leerFrase, pareceFrase } from '@/reconocer/frase';

const ficha = (nombre: string) => GENERICOS.find((g) => g.food.name === nombre)!.food;
/** «Alimento gramos», con «?» si hay que elegir y «-» si no se encuentra. */
const leer = (frase: string, foods = [] as ReturnType<typeof normalizeFood>[]) =>
  borradorDe(frase, foods).map((l) => (l.food ? `${l.food.name} ${l.gramos}${l.aproximado ? '≈' : ''}` : l.elegirEstado ? `${l.opciones.map((o) => o.name).join('/')}?` : '-'));

describe('base de genéricos', () => {
  it('tiene cientos de fichas, sin códigos ni nombres repetidos', () => {
    expect(GENERICOS.length).toBeGreaterThan(350);
    expect(new Set(GENERICOS.map((g) => g.food.barcode)).size).toBe(GENERICOS.length);
    expect(new Set(GENERICOS.map((g) => g.food.name)).size).toBe(GENERICOS.length);
  });
  it('los valores son creíbles y las medidas tienen gramos', () => {
    for (const { food, medidas } of GENERICOS) {
      const n = food.nutritionalInfo;
      expect(n.protein + n.carbs + n.fat + n.fiber, food.name).toBeLessThanOrEqual(104);
      expect(n.calories, food.name).toBeLessThanOrEqual(900);
      // Las calorías no pueden quedar muy por debajo de lo que suman los macros.
      expect(n.calories * 1.45 + 15, food.name).toBeGreaterThan(n.protein * 4 + n.carbs * 4 + n.fat * 9);
      expect(medidas.r, food.name).toBeGreaterThan(0);
      for (const g of Object.values(medidas)) expect(g).toBeGreaterThan(0);
    }
  });
  it('crudo y cocinado van siempre en pareja', () => {
    for (const g of GENERICOS.filter((x) => x.estado)) {
      expect(GENERICOS.filter((x) => x.base === g.base).map((x) => x.estado).sort(), g.base).toEqual(['cocinado', 'crudo']);
    }
  });
  it('los hidratos no cuentan la fibra, como en las etiquetas de aquí', () => {
    // USDA 172421: 20,13 g de hidratos totales, 7,9 g de fibra.
    expect(ficha('Lentejas cocidas').nutritionalInfo).toMatchObject({ calories: 116, carbs: 12.2, fiber: 7.9 });
  });
  it('conserva su procedencia al guardarse, y los alérgenos de lo preparado no se dan por completos', () => {
    const f = normalizeFood(JSON.parse(JSON.stringify(ficha('Copos de avena'))));
    expect(textoOrigen(f.origen)).toBe('USDA FoodData Central, tabla de 2018');
    expect(f.alergenos).toEqual({ contiene: ['gluten'], trazas: [], completo: false });
    expect(ficha('Manzana').alergenos!.completo).toBe(true);
  });
  it('se buscan por sinónimo y en plural, y no se repiten si ya son tuyos', () => {
    expect(searchFoods(conGenericos([]), 'macarrones').map((f) => f.name)).toContain('Pasta cruda');
    expect(searchFoods(conGenericos([]), 'yogures')[0].name).toMatch(/^Yogur/);
    const mio = { ...normalizeFood(ficha('Huevo')), name: 'Huevo de casa' };
    expect(conGenericos([mio]).filter((f) => f.barcode === mio.barcode)).toEqual([mio]);
  });
});

describe('leer una frase', () => {
  it('el ejemplo de la hoja de ruta', () => {
    expect(leer('dos huevos y 80 g de arroz')).toEqual(['Huevo 110≈', 'Arroz blanco crudo/Arroz blanco cocido?']);
  });
  it('no parte los nombres que llevan «con»', () => {
    expect(leer('He desayunado un café con leche, media tostada con aceite y un plátano')).toEqual(['Café con leche 200≈', 'Pan blanco 20≈', 'Aceite de oliva 10≈', 'Plátano 110≈']);
    expect(leer('macarrones con tomate')).toEqual(['Macarrones con tomate 280≈']);
  });
  it('entiende pesos, decimales, fracciones y números escritos', () => {
    expect(leer('1,5 kg de sandía; un cuarto de kilo de fresas, ciento cincuenta gramos de lentejas cocidas')).toEqual(['Sandía 1500', 'Fresas 250', 'Lentejas cocidas 150']);
    expect(leer('treinta y cinco gramos de almendras')).toEqual(['Almendras 35']);
    expect(leer('un vaso y medio de leche desnatada')).toEqual(['Leche desnatada 300≈']);
    expect(leer('media docena de huevos cocidos y 1/2 aguacate')).toEqual(['Huevo cocido 300≈', 'Aguacate 70≈']);
    expect(leer('salmón al horno 180 g')).toEqual(['Salmón cocinado 180']);
    expect(leer('150 de pollo a la plancha')).toEqual(['Pechuga de pollo cocinada 150']);
  });
  it('usa la medida de cada alimento', () => {
    expect(leer('una lata de atún, dos cucharadas de aceite de oliva, una caña')).toEqual(['Atún en aceite 56≈', 'Aceite de oliva 20≈', 'Cerveza 200≈']);
  });
  it('lo que no conoce lo dice, y lo que conoce a medias lo marca', () => {
    expect(leer('platillo volante')).toEqual(['-']);
    expect(borradorDe('manzana golden', [])[0]).toMatchObject({ dudoso: true, food: { name: 'Manzana' } });
    expect(leer('café sin azúcar')).toEqual(['Café solo 50≈']);
    for (const f of ['', '   ', ',', 'y', '3', '100 g', 'he comido']) expect(borradorDe(f, [])).toEqual([]);
  });
  it('tus alimentos mandan, y recuerda si pesas en crudo', () => {
    const mio = normalizeFood({ barcode: '1', name: 'Yogur', brand: 'X', servingSize: 150, nutritionalInfo: { calories: 60 } as never });
    expect(leer('dos yogures', [mio])).toEqual(['Yogur 300≈']);
    expect(leer('80 g de arroz', [normalizeFood(ficha('Arroz blanco crudo'))])).toEqual(['Arroz blanco crudo 80']);
    expect(candidatos('arroz cocido', []).map((f) => f.name)).toContain('Arroz blanco cocido');
  });
  it('distingue una frase de una búsqueda', () => {
    const si = (t: string) => pareceFrase(leerFrase(t, ['café con leche']));
    expect(['dos huevos', '80 g arroz', 'pan y queso'].map(si)).toEqual([true, true, true]);
    expect(['huevo', 'café con leche', 'yogur 0%', 'arroz integral'].map(si)).toEqual([false, false, false, false]);
  });
  it('todos los nombres y sinónimos de la lista se encuentran a sí mismos', () => {
    const fallos = GENERICOS.flatMap((g) => [g.base, ...g.sinonimos].filter((n) => {
      const l = borradorDe(n, []);
      const f = l[0] && (l[0].food ?? l[0].opciones[0]);
      return l.length !== 1 || !f || GENERICOS.find((x) => x.food === f)!.base !== g.base;
    }).map((n) => `${n} → ${borradorDe(n, []).map((l) => l.food?.name ?? l.opciones[0]?.name).join(' + ')} (${g.base})`));
    expect([...new Set(fallos)]).toEqual([]);
    // Son unas mil frases: con el ordenador ocupado pasa de los 5 s habituales.
  }, 30_000);
  it('los gramos salen de la ficha elegida', () => {
    expect(gramosDe(ficha('Arroz blanco cocido'), { cantidad: 1, explicita: false })).toEqual({ gramos: 200, aproximado: true });
    expect(nutritionFor(ficha('Huevo'), 110).protein).toBeCloseTo(13.9, 0);
  });
});
