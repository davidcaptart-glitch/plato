import { describe, expect, it } from 'vitest';
import { normalizeFood, textoOrigen } from '@/data/foods';
import { conRelectura, leerEtiqueta, renglones, zonaEnergia } from '@/reconocer/etiqueta';
import type { Palabra } from '@/reconocer/ocr';

/** Cada línea es un renglón y cada letra ocupa 20 × 40. «~» marca una palabra poco segura. */
const palabras = (texto: string, y0 = 0): Palabra[] =>
  texto.split('\n').flatMap((l, i) => [...l.matchAll(/\S+/g)].map((m) => {
    const dudosa = m[0].startsWith('~');
    return { texto: m[0].replace('~', ''), x0: m.index * 20, x1: (m.index + m[0].length) * 20, y0: y0 + i * 60, y1: y0 + i * 60 + 40, confianza: dudosa ? 20 : 95 };
  }));

const COPOS = `Ingredientes: avena 98%, sal. Puede contener trazas de soja.
Información nutricional      por 100 g        1 ración (40 g)   % IR*
Valor energético             1566 kJ/372 kcal 626 kJ/149 kcal   7%
Grasas                       7,0 g            2,8 g             4%
de las cuales saturadas      1,3 g            0,5 g             3%
Hidratos de carbono          58,7 g           23,5 g            9%
de los cuales azúcares       0,7 g            0,3 g             0%
Fibra alimentaria            10,0 g           4,0 g
Proteínas                    13,5 g           5,4 g             11%
Sal                          0,02 g           0,01 g            0%
*Ingesta de referencia de un adulto medio (8400 kJ/2000 kcal)`;

describe('etiqueta nutricional', () => {
  it('lee la columna de 100 g y pasa la sal a sodio', () => {
    expect(leerEtiqueta(palabras(COPOS))).toEqual({
      valores: { calories: 372, protein: 13.5, carbs: 58.7, fat: 7, fiber: 10, sugar: 0.7, sodium: 8 }, dudosos: [], por100: true,
    });
  });

  it('elige bien aunque la ración vaya primero', () => {
    const r = leerEtiqueta(palabras(`                     Por ración (40 g)   Por 100 g
Valor energético     626 kJ/149 kcal     1566 kJ/372 kcal
Grasas               2,8 g               7,0 g
Hidratos de carbono  23,5 g              58,7 g
Proteínas            5,4 g               13,5 g
Sal                  0,01 g              0,02 g`));
    expect(r.valores).toMatchObject({ calories: 372, protein: 13.5, carbs: 58.7, fat: 7, sodium: 8 });
  });

  it('una «g» leída como 9 y una coma perdida se deshacen con las calorías', () => {
    const r = leerEtiqueta(palabras(`por 100 g
Energia 1566 kJ/372 kcal
Lípidos 79
Hidratos de carbono 587g
Proteínas 13,59
Fibra 10 g`));
    expect(r.valores).toMatchObject({ calories: 372, fat: 7, protein: 13.5, carbs: 58.7 });
  });

  it('avisa si las cuentas no salen, y deja en blanco lo que falta', () => {
    const r = leerEtiqueta(palabras(`por 100 g
Valor energético 1566 kJ/372 kcal
Grasas 7,0 g
Hidratos de carbono 38,7 g
Proteínas 13,5 g`));
    expect(r.dudosos).toEqual(expect.arrayContaining(['protein', 'carbs', 'fat']));
    expect(r.valores).not.toHaveProperty('fiber');
    expect(r.valores).not.toHaveProperty('sodium');
  });

  it('una cifra imposible no arrastra a las demás', () => {
    const r = leerEtiqueta(palabras('por 100 g\nValor energético 2728 kJ/652 kcal\nGrasas 56,0 g\nHidratos de carbono 9289\nProteínas 21,8 g'));
    expect(r.valores).toMatchObject({ calories: 652, fat: 56, protein: 21.8 });
    expect(r.valores.carbs ?? 0).toBeLessThanOrEqual(100);
    expect(r.dudosos).toEqual(expect.arrayContaining(['fat', 'protein']));
  });

  it('dice si no ve «por 100 g» y marca lo leído con poca seguridad', () => {
    const r = leerEtiqueta(palabras('Valor energético 1566 kJ/372 kcal\nGrasas 7 g\nHidratos de carbono 58,7 g\nde los cuales azúcares ~0,7 ~g\nProteínas 13,5 g\nFibra 10 g'));
    expect(r.por100).toBe(false);
    expect(r.dudosos).toEqual(['sugar']);
  });

  it('sodio en mg, y nombres en otras lenguas', () => {
    expect(leerEtiqueta(palabras('Nutrition per 100 g\nFat 1,0 g\nSodium 120 mg')).valores).toEqual({ fat: 1, sodium: 120 });
    expect(leerEtiqueta(palabras('per 100 g\nGreixos 1,0 g\nGlúcids 5,0 g\ndels quals sucres 2,0 g\nProteïnes 3,0 g')).valores).toMatchObject({ fat: 1, carbs: 5, sugar: 2, protein: 3 });
  });

  it('sin tabla no propone nada', () => {
    expect(leerEtiqueta([]).valores).toEqual({});
    expect(leerEtiqueta(palabras('Conservar en lugar fresco.\nPeso neto 500 g\nIngredientes: azúcar 12 g, sal 3 g')).valores).toEqual({});
  });

  it('un renglón algo inclinado sigue siendo uno', () => {
    const r = palabras('Grasas totales de este producto 7,0 g').map((p) => ({ ...p, y0: p.y0 + p.x0 * 0.06, y1: p.y1 + p.x0 * 0.06 }));
    expect(renglones(r)).toHaveLength(1);
  });

  it('relee la energía escrita en dos líneas y la une a su renglón', () => {
    const antes = palabras('por 100 g\nValor energético   e:\nGrasas   7,0 g');
    const zona = zonaEnergia(antes, 1200)!;
    expect(zona.left).toBeGreaterThan(300);
    const nuevas = [...palabras('                   1566 kJ', zona.top), ...palabras('                   372 kcal', zona.top + 50)];
    expect(leerEtiqueta(conRelectura(antes, zona, nuevas)).valores).toEqual({ calories: 372, fat: 7 });
    // Si la relectura no trae energía, no se toca nada.
    expect(conRelectura(antes, zona, palabras('nada'))).toEqual(antes);
    expect(zonaEnergia(palabras(COPOS), 1200)).toBeNull();
  });

  it('el origen «etiqueta» se conserva con su fecha', () => {
    const f = normalizeFood({ barcode: 'x', name: 'Copos', origen: { base: 'etiqueta', consultado: Date.UTC(2026, 11, 23, 12) } });
    expect(f.origen).toEqual({ base: 'etiqueta', consultado: Date.UTC(2026, 11, 23, 12) });
    expect(textoOrigen(f.origen)).toBe('foto de la etiqueta, leída el 23 dic 2026');
  });
});
