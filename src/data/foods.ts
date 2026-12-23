import { del, get, put } from '@/lib/api';
import { getDefaultCurrency } from '@/lib/currency';
import { mutate, setLive } from '@/lib/liveStore';
import { leerNutrientes, num } from '@/lib/nutrition';
import { leerAlergenosAlimento } from './alergenos';
import { sinonimosDe } from './genericos';
import type { FoodItem, Origen } from './types';

// API: GET /api/foods, PUT/DELETE /api/foods/:barcode – a catalog shared by all
// users of this deployment. Nutrition per 100 g.

/** Lo guardado antes de la 0.6 solo dice si vino de fuera: se conserva eso, sin inventar la fecha. */
function leerOrigen(raw: Partial<FoodItem>): Origen | undefined {
  const o = raw.origen;
  const id = o?.id || raw.openFoodFactsId;
  if (raw.barcode?.startsWith('taper:')) return { base: 'taper' };
  // Tenía código de barras pero no quedó apuntado si los datos eran de la base o escritos a mano.
  if (!o && raw.source === 'api' && !id) return undefined;
  if (o?.base === 'usda') return { base: 'usda', ...(id ? { id: String(id) } : {}), ...(o.edicion ? { edicion: String(o.edicion) } : {}), ...(o.editado === true ? { editado: true } : {}) };
  if (o?.base === 'etiqueta') return { base: 'etiqueta', ...(num(o.consultado) > 0 ? { consultado: num(o.consultado) } : {}) };
  if (o ? o.base !== 'off' : raw.source !== 'api') return { base: 'manual' };
  return {
    base: 'off',
    ...(id ? { id: String(id) } : {}),
    ...(num(o?.consultado) > 0 ? { consultado: num(o?.consultado) } : {}),
    ...(num(o?.revisado) > 0 ? { revisado: num(o?.revisado) } : {}),
    ...(o?.editado === true ? { editado: true } : {}),
  };
}

const fecha = (ms: number) => new Date(ms).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });

export function textoOrigen(o?: Origen): string {
  if (!o) return 'no consta';
  if (o.base === 'taper') return 'Táper';
  if (o.base === 'usda') return `USDA FoodData Central${o.edicion ? `, tabla de ${o.edicion}` : ''}${o.editado ? ', con cambios tuyos' : ''}`;
  if (o.base === 'etiqueta') return `foto de la etiqueta${o.consultado ? `, leída el ${fecha(o.consultado)}` : ''}`;
  if (o.base !== 'off') return 'escrito por ti';
  return `Open Food Facts${o.consultado ? `, consultado el ${fecha(o.consultado)}` : ' (fecha no guardada)'}${o.editado ? ', con cambios tuyos' : ''}`;
}

export function normalizeFood(raw: Partial<FoodItem>): FoodItem {
  const alergenos = leerAlergenosAlimento(raw.alergenos);
  const origen = leerOrigen(raw);
  const totalWeight = num(raw.totalWeight);
  const amount = num(raw.price?.amount);
  return {
    barcode: String(raw.barcode ?? ''),
    name: raw.name || 'Unnamed food',
    brand: raw.brand || '',
    servingSize: num(raw.servingSize) || 100,
    servingUnit: raw.servingUnit || 'g',
    totalWeight,
    price: { amount, currency: raw.price?.currency || getDefaultCurrency(), store: raw.price?.store || '', date: num(raw.price?.date) },
    costPerGram: totalWeight > 0 ? amount / totalWeight : 0,
    nutritionalInfo: leerNutrientes(raw.nutritionalInfo),
    lastUpdated: num(raw.lastUpdated),
    source: raw.source === 'api' ? 'api' : 'manual',
    ...(raw.openFoodFactsId ? { openFoodFactsId: raw.openFoodFactsId } : {}),
    ...(origen ? { origen } : {}),
    ...(alergenos ? { alergenos } : {}),
    ...(raw.tags ? { tags: raw.tags } : {}),
  };
}

export const foodsLiveKey = 'foods';
export const fetchFoods = () => get<FoodItem[]>('/foods').then((list) => list.map(normalizeFood));

export type FoodDraft = Omit<FoodItem, 'costPerGram' | 'lastUpdated'>;

/**
 * Create or update a food. It is usable right away; `saved` settles when
 * the server confirmed it (the server records price history).
 */
export function saveFood(draft: FoodDraft): { food: FoodItem; saved: Promise<unknown> } {
  const food = normalizeFood({ ...draft, lastUpdated: Date.now() });
  const saved = mutate(
    [foodsKey()],
    () =>
      setLive<FoodItem[]>(foodsKey(), (list) =>
        [...list.filter((f) => f.barcode !== food.barcode), food].sort((a, b) => a.name.localeCompare(b.name)),
      ),
    () => put(`/foods/${encodeURIComponent(food.barcode)}`, food),
  );
  return { food, saved };
}
const foodsKey = () => foodsLiveKey;

/** Remove an item from the catalog. Diary entries keep their own snapshot of nutrition and price. */
export function deleteFood(barcode: string) {
  return mutate(
    [foodsKey()],
    () => setLive<FoodItem[]>(foodsKey(), (list) => list.filter((f) => f.barcode !== barcode)),
    () => del(`/foods/${encodeURIComponent(barcode)}`),
  );
}

/** Case- and accent-insensitive search over name and brand, best matches first. */
export function searchFoods(foods: FoodItem[], term: string, rank?: (f: FoodItem) => number): FoodItem[] {
  const words = fold(term).split(/\s+/).filter(Boolean);
  if (!words.length) return foods;
  const scored: Array<[FoodItem, number]> = [];
  for (const food of foods) {
    const name = fold(food.name);
    const hay = fold([food.name, food.brand, ...sinonimosDe(food.barcode)].join(' '));
    // También en singular: «huevos» encuentra «huevo».
    if (!words.every((w) => hay.includes(w) || (w.length > 3 && hay.includes(w.replace(/(?<=[^aeiou])es$|s$/, ''))))) continue;
    let score = rank?.(food) ?? 0;
    if (name.startsWith(words[0])) score += 100;
    else if (name.includes(` ${words[0]}`)) score += 50;
    scored.push([food, score]);
  }
  return scored.sort((a, b) => b[1] - a[1] || a[0].name.localeCompare(b[0].name)).map(([f]) => f);
}

export const fold = (s: string) =>
  (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');
