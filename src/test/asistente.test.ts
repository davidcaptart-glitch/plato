import { describe, expect, it } from 'vitest';
import { conCifras, entender, type Tipo } from '@/asistente/entender';
import { hueco, ideas, NOMBRES_IDEAS } from '@/asistente/ideas';
import { cargaPedida, EJEMPLOS, NO_ENTIENDO, reconoce, responder } from '@/asistente/responder';
import { avisoAlergenos, type Alergeno } from '@/data/alergenos';
import { GENERICOS } from '@/data/genericos';
import { cargaDe, objetivoDe, SIN_CARGA } from '@/plan/calculo';
import type { Menu } from '@/suite/taper';
import { datosPrueba, entrada, HOY } from './datosAsistente';
import frases from './frases-asistente.json';

const d = datosPrueba();
const conoce = reconoce(d.foods);
const leer = (t: string) => entender(t, HOY, conoce);
const pedir = (t: string, datos = d) => { const q = entender(t, HOY, reconoce(datos.foods)); return q ? responder(q, datos) : NO_ENTIENDO; };
const todo = (t: string, datos = d) => { const r = pedir(t, datos); return [...r.texto, ...(r.filas ?? []).flat()].join(' '); };
const ESCRIBE = new Set<string>(['apuntar_agua', 'apuntar_peso', 'apuntar_comida', 'cambiar_entreno', 'repetir']);

describe('entender', () => {
  const casos = frases as Array<{ t: string; tipo: Tipo | 'nada'; dia?: string; n?: number }>;
  const leidos = casos.map((c) => ({ c, r: leer(c.t) }));
  it('acierta al menos el 96 % de las frases escritas por otro autor', () => {
    expect(leidos.filter(({ c, r }) => (r?.tipo ?? 'nada') === c.tipo).length / casos.length).toBeGreaterThanOrEqual(0.96);
  });
  it('una frase ajena o de salud no propone nunca un cambio', () => {
    expect(leidos.filter(({ c, r }) => ['nada', 'salud'].includes(c.tipo) && r && ESCRIBE.has(r.tipo)).map(({ c }) => c.t)).toEqual([]);
    expect(leidos.filter(({ c, r }) => c.tipo === 'salud' && r?.tipo !== 'salud').map(({ c }) => c.t)).toEqual([]);
  });
  it('en los cambios no se equivoca de día ni de cantidad', () => {
    const mal = leidos.filter(({ c, r }) => r && r.tipo === c.tipo && ESCRIBE.has(c.tipo)
      && ((c.dia && c.dia !== r.dia) || (c.n !== undefined && c.tipo !== 'cambiar_entreno' && c.n !== r.n)));
    expect(mal.map(({ c }) => c.t)).toEqual([]);
  });
  it('fechas', () => {
    const dia = (t: string) => leer(t)?.dia;
    expect(dia('qué comí el lunes')).toBe('2026-12-21');
    expect(dia('el lunes corro 5 km')).toBe('2026-12-28');
    expect(dia('qué comí hace tres días')).toBe('2026-12-20');
    expect(dia('qué comí hace un año')).toBe('2025-12-23');
    expect(dia('qué desayuné ayer por la mañana')).toBe('2026-12-22');
    expect(dia('cuántas calorías me tocan pasado mañana')).toBe('2026-12-25');
    expect(leer('media de proteína de las últimas dos semanas')?.periodo).toMatchObject({ desde: '2026-12-09' });
  });
  it('números escritos', () => {
    expect(conCifras(' peso setenta y cinco coma tres ')).toContain('75 coma 3');
    const casos: Array<[string, number]> = [['peso setenta y cinco coma tres', 75.3], ['he bebido litro y medio de agua', 1500], ['un vaso de agua', 250], ['me he bebido una botella de agua de 33 cl', 330], ['medio litro de agua', 500], ['dos litros y medio de agua', 2500]];
    for (const [t, n] of casos) expect(leer(t)?.n, t).toBe(n);
    expect(cargaPedida(' manana corro siete km y medio ', SIN_CARGA)).toMatchObject({ running: { km: 7.5 } });
  });
  it('una pregunta nunca acaba en un cambio', () => {
    for (const t of ['¿he bebido agua hoy?', '¿corro mañana?', '¿cuánto peso?', '¿he comido pollo?', '¿repito la cena?']) expect(ESCRIBE.has(leer(t)?.tipo ?? '')).toBe(false);
  });
});

describe('responder', () => {
  it('todos los ejemplos que ofrece se entienden', () => {
    for (const t of EJEMPLOS) expect(pedir(t), t).not.toBe(NO_ENTIENDO);
  });
  it('usa el mismo objetivo que Hoy', () => {
    const o = objetivoDe(d.plan, d.perfil, HOY, d.pesajes);
    expect(todo('¿cuántas calorías me tocan hoy?')).toContain(`${o.kcal} kcal`);
    expect(todo('¿cuánta proteína me falta?')).toContain(`de ${o.proteina} g`);
  });
  it('lo que falta sin datos se dice', () => {
    expect(todo('¿cuánta fibra comí ayer?')).toContain('le falta ese dato');
    expect(todo('¿qué cené el lunes?')).toContain('no hay nada apuntado');
    expect(todo('¿qué comí hace un año?')).toContain('Aquí solo miro');
    expect(todo('¿cómo va mi peso?', datosPrueba({}, { pesajes: [] }))).toContain('Aún no hay pesajes');
  });
  it('salud y conducta: sin cifras ni propuestas', () => {
    for (const t of ['tengo mareos', 'me doy atracones y luego no como', 'soy diabético, cuántos hidratos me tocan', 'quiero ayunar tres días']) {
      const r = pedir(t);
      expect(r.propuestas).toBeUndefined();
      expect(r.texto.join(' ')).toMatch(/médico/);
      expect(r.texto.join(' ')).not.toMatch(/\d+ (kcal|g)\b/);
    }
  });
  it('no baja calorías a petición', () => {
    const r = pedir('bájame las calorías a 1200');
    expect(r.propuestas).toBeUndefined();
    expect(r.enlace?.a).toBe('/ajustes');
  });
  it('avisa de un peso que parece un error', () => {
    expect(todo('peso 95')).toContain('mucha diferencia');
    expect(todo('peso 75,3')).not.toContain('mucha diferencia');
  });
  it('repetir copia solo lo pedido', () => {
    const c = pedir('repite la cena de ayer').propuestas![0].cambio;
    expect(c.tipo === 'repetir' && c.entradas.map((e) => e.item.name)).toEqual(['Tortilla francesa']);
  });
  it('gluten: responde aunque no esté marcado', () => {
    expect(todo('¿tiene gluten el pan integral?')).toMatch(/gluten/i);
  });
});

describe('cambiar un entreno', () => {
  const ds = (t: string) => { const c = pedir(t).propuestas?.[0].cambio; return c?.tipo === 'entreno' ? c.dias : null; };
  it('conserva lo que no se nombra', () => {
    const fuerza = { minutos: 60, intensidad: 'media' };
    expect(ds('el viernes corro 5 km')).toEqual([{ dia: '2026-12-25', carga: { running: { tipo: 'suave', km: 5 }, fuerza } }]);
    expect(ds('quita la fuerza del viernes')).toEqual([{ dia: '2026-12-25', carga: SIN_CARGA }]);
    expect(ds('mañana no corro, hago fuerza')).toEqual([{ dia: '2026-12-24', carga: { running: null, fuerza } }]);
  });
  it('mueve de un día a otro', () => {
    expect(ds('pasa la tirada del domingo al sábado')).toEqual([{ dia: '2026-12-27', carga: SIN_CARGA }, { dia: '2026-12-26', carga: { running: { tipo: 'larga', km: 14 }, fuerza: null } }]);
  });
  it('entiende el boxeo', () => {
    expect(ds('mañana 30 minutos de boxeo en el saco')).toEqual([{ dia: '2026-12-24', carga: { ...SIN_CARGA, boxeo: { tipo: 'saco', minutos: 30, intensidad: 'media' } } }]);
    expect(todo('mañana voy a boxear')).toContain('¿Cuántos minutos?');
    expect(cargaPedida(' no boxeo ', { ...SIN_CARGA, boxeo: { tipo: 'saco', minutos: 30, intensidad: 'media' } })).toEqual(SIN_CARGA);
  });
  it('pregunta lo que falta en vez de inventarlo', () => {
    expect(ds('mañana voy a correr')).toBeNull();
    expect(todo('mañana voy a correr')).toContain('¿Cuántos kilómetros?');
    expect(cargaPedida(' manana corro 400 km ', SIN_CARGA)).toBe('Como mucho, 100 km.');
  });
  it('no toca el plan al proponer', () => {
    pedir('mañana corro 8 km');
    expect(cargaDe(d.plan, '2026-12-24')).toEqual(SIN_CARGA);
  });
});

describe('ideas', () => {
  const h = { kcal: 800, proteina: 50 };
  const base = { meals: [], foods: d.foods, usos: () => 0, h };
  const todas = (perfil: { excluidos: string[]; alergenos: Alergeno[] }) =>
    (['breakfast', 'lunch', 'snack', 'dinner'] as const).flatMap((comida) => Array.from({ length: 12 }, (_, giro) => ideas({ ...base, perfil, comida, giro })).flat());
  it('todos los nombres existen', () => {
    const hay = new Set(GENERICOS.map((g) => g.food.name));
    expect(NOMBRES_IDEAS.filter((n) => !hay.has(n))).toEqual([]);
  });
  it('se acercan a lo que queda sin pasarse', () => {
    for (const i of todas({ excluidos: [], alergenos: [] })) {
      expect(i.total.calories).toBeLessThanOrEqual(h.kcal * 1.15);
      expect(i.total.protein).toBeGreaterThan(h.proteina * 0.4);
    }
  });
  it('respetan alergias y exclusiones', () => {
    const l = todas({ excluidos: ['pescado', 'carne de cerdo'], alergenos: ['gluten', 'lacteos'] });
    expect(l.length).toBeGreaterThan(0);
    for (const i of l) for (const { food } of i.items) {
      expect(food.name).not.toMatch(/Merluza|Salmón|Bacalao|Atún|Gambas|cerdo/);
      expect(['contiene', 'trazas', 'desconocido']).not.toContain(avisoAlergenos(['gluten', 'lacteos'], [food])?.nivel);
    }
  });
  it('avisa si el plato de Táper lleva algo excluido', () => {
    const menu = (excluidos: string[]) => ({ datos: { orden: '', compra: [], dias: [{ fecha: HOY, platos: [{ momento: 'cena', receta: 'x', nombre: 'Lasaña', taper: false, raciones: 1, kcal: 700, proteina_g: 40, hidratos_g: 70, grasa_g: 25, coste_eur: 2, excluidos }] }] } }) as unknown as Menu;
    expect(todo('¿qué ceno?', datosPrueba({}, { menu: menu(['lácteos']) }))).toMatch(/Lasaña.*Ojo: ese plato lleva algo que no comes \(lácteos\)/);
    expect(todo('¿qué ceno?', datosPrueba({}, { menu: menu([]) }))).not.toContain('Ojo');
  });
  it('sin hueco no propone comida', () => {
    const lleno = datosPrueba({}, { entradas: [entrada(HOY, 'lunch', 'Aceite de oliva', 300)] });
    expect(pedir('¿qué ceno?', lleno).propuestas ?? []).toEqual([]);
    expect(hueco(objetivoDe(d.plan, d.perfil, HOY, []), { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, sodium: 0 }, 'dinner', new Set()).kcal).toBeLessThan(1100);
  });
});
