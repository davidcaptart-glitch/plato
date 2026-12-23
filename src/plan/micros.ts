/*
 * Vitaminas y minerales de lo registrado. Solo los alimentos genéricos traen estos datos, así que siempre se
 * dice qué parte de lo comido cubren y nunca se rellena lo que falta.
 */
import { genericoDe } from '@/data/genericos';
import type { FoodLogItem } from '@/data/types';

/** Mismo orden que `v` en genericos.json. Referencias: valores de las etiquetas de la UE (Reglamento 1169/2011, anexo XIII). */
export const MICROS = [
  { nombre: 'Calcio', unidad: 'mg', referencia: 800 },
  { nombre: 'Hierro', unidad: 'mg', referencia: 14 },
  { nombre: 'Magnesio', unidad: 'mg', referencia: 375 },
  { nombre: 'Potasio', unidad: 'mg', referencia: 2000 },
  { nombre: 'Zinc', unidad: 'mg', referencia: 10 },
  { nombre: 'Vitamina C', unidad: 'mg', referencia: 80 },
  { nombre: 'Vitamina D', unidad: 'µg', referencia: 5 },
  { nombre: 'Vitamina B12', unidad: 'µg', referencia: 2.5 },
  { nombre: 'Folato', unidad: 'µg', referencia: 200 },
] as const;

/** Con menos de esto cubierto, una cifra engañaría. */
export const COBERTURA_MIN = 0.6;

export interface Micro {
  nombre: string;
  unidad: string;
  referencia: number;
  /** Media diaria de lo que se sabe: la real es igual o mayor. */
  media: number;
  /** Parte de las calorías que viene de alimentos con este dato, de 0 a 1. */
  cobertura: number;
}

export function resumirMicros(items: ReadonlyArray<Pick<FoodLogItem, 'foodId' | 'servingSize' | 'calories'>>, dias: number): Micro[] {
  const kcal = items.reduce((s, i) => s + i.calories, 0);
  return MICROS.map((m, k) => {
    let suma = 0;
    let con = 0;
    for (const i of items) {
      const v = genericoDe(i.foodId)?.micros[k];
      if (v === undefined || v === null) continue;
      suma += (v * i.servingSize) / 100;
      con += i.calories;
    }
    return { ...m, media: dias > 0 ? suma / dias : 0, cobertura: kcal > 0 ? con / kcal : 0 };
  });
}
