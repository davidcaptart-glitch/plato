import { del, get, put } from '@/lib/api';
import { getDefaultCurrency } from '@/lib/currency';
import { mutate, setLive } from '@/lib/liveStore';
import { NUTRIENT_KEYS, emptyTotals, num } from '@/lib/nutrition';
import type { FoodItem } from './types';

// API: GET /api/foods, PUT/DELETE /api/foods/:barcode – a catalog shared by all
// users of this deployment. Nutrition per 100 g.

export function normalizeFood(raw: Partial<FoodItem>): FoodItem {
  const nutritionalInfo = emptyTotals();
  for (const key of NUTRIENT_KEYS) nutritionalInfo[key] = num(raw.nutritionalInfo?.[key]);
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
    nutritionalInfo,
    lastUpdated: num(raw.lastUpdated),
    source: raw.source === 'api' ? 'api' : 'manual',
    ...(raw.openFoodFactsId ? { openFoodFactsId: raw.openFoodFactsId } : {}),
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
    const hay = `${name} ${fold(food.brand)}`;
    if (!words.every((w) => hay.includes(w))) continue;
    let score = rank?.(food) ?? 0;
    if (name.startsWith(words[0])) score += 100;
    else if (name.includes(` ${words[0]}`)) score += 50;
    scored.push([food, score]);
  }
  return scored.sort((a, b) => b[1] - a[1] || a[0].name.localeCompare(b[0].name)).map(([f]) => f);
}

export const fold = (s: string) =>
  (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');
