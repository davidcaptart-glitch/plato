import type { FoodItem, FoodLogItem, LoggedItem, NutritionalInfo, Nutriente, NutritionTotals } from '@/data/types';

/** Single source of truth for every nutrition and cost calculation. */

export const NUTRIENT_KEYS = ['calories', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'sodium'] as const;

export const emptyTotals = (): NutritionTotals => ({
  calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, sodium: 0,
});

/** Coerce anything (undefined, NaN, strings from old data) into a finite number. */
export const num = (value: unknown): number => {
  const n = typeof value === 'string' ? parseFloat(value) : (value as number);
  return Number.isFinite(n) ? n : 0;
};

const conDato = (v: unknown) => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isFinite(Number(v));

/** `{ sinDato }` en el orden de siempre, o nada si está todo. */
const marcar = (faltan: ReadonlySet<Nutriente>): Pick<NutritionalInfo, 'sinDato'> =>
  faltan.size ? { sinDato: NUTRIENT_KEYS.filter((k) => faltan.has(k)) } : {};

/** Lee nutrientes guardados, importados o de una base: lo que no está queda como «sin dato», no como 0. */
export function leerNutrientes(raw: Partial<Record<Nutriente, unknown>> & { sinDato?: unknown } = {}): NutritionalInfo {
  const out = emptyTotals();
  const marcados: unknown[] = Array.isArray(raw.sinDato) ? raw.sinDato : [];
  const faltan = new Set<Nutriente>();
  for (const key of NUTRIENT_KEYS) {
    if (!conDato(raw[key])) faltan.add(key);
    else {
      out[key] = num(raw[key]);
      if (marcados.includes(key)) faltan.add(key);
    }
  }
  return { ...out, ...marcar(faltan) };
}

/** Suma nutrientes. Si a uno le falta un dato, el total también lo dice. */
export function sumarNutrientes(lista: readonly NutritionalInfo[]): NutritionTotals {
  const out = emptyTotals();
  const faltan = new Set<Nutriente>();
  for (const n of lista) {
    for (const key of NUTRIENT_KEYS) out[key] += num(n[key]);
    n.sinDato?.forEach((k) => faltan.add(k));
  }
  return { ...out, ...marcar(faltan) };
}

/** Cuántos alimentos tienen el dato de un nutriente. */
export const cobertura = (lista: readonly NutritionalInfo[], key: Nutriente) => ({
  con: lista.filter((n) => !n.sinDato?.includes(key)).length,
  total: lista.length,
});

/** Un valor para la pantalla: «12», «≥ 12» si falta algún alimento por contar, o «?» si no se sabe nada. */
export const cifra = (n: NutritionalInfo, key: Nutriente): string =>
  !n.sinDato?.includes(key) ? String(Math.round(n[key])) : n[key] > 0 ? `≥${Math.round(n[key])}` : '?';

/** Nutrition for `grams` of a food whose nutrition is stored per 100 g. */
export function nutritionFor(food: Pick<FoodItem, 'nutritionalInfo'>, grams: number): NutritionTotals {
  const ratio = num(grams) / 100;
  const out = leerNutrientes(food.nutritionalInfo);
  for (const key of NUTRIENT_KEYS) out[key] *= ratio;
  return out;
}

/** Cost for `grams` of a food, scaled from the package price. */
export function costFor(food: Pick<FoodItem, 'price' | 'totalWeight'>, grams: number): number {
  const weight = num(food.totalWeight);
  if (weight <= 0) return 0;
  return (num(food.price?.amount) * num(grams)) / weight;
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Build a diary entry for `grams` of `food`. */
export function makeLogItem(food: FoodItem, grams: number): LoggedItem {
  const n = nutritionFor(food, grams);
  return {
    id: newId(),
    foodId: food.barcode,
    name: food.name,
    servingSize: num(grams),
    servingUnit: food.servingUnit || 'g',
    ...n,
    ...(food.alergenos ? { alergenos: food.alergenos } : {}),
    price: costFor(food, grams),
    currency: food.price?.currency || 'EUR',
  };
}

/** Re-scale an existing diary entry to a new amount. */
export function rescaleItem<T extends FoodLogItem>(item: T, grams: number): T {
  const base = num(item.servingSize);
  const ratio = base > 0 ? num(grams) / base : 0;
  const next: T = { ...item, servingSize: num(grams), price: num(item.price) * ratio };
  for (const key of NUTRIENT_KEYS) next[key] = num(item[key]) * ratio;
  return next;
}

/** Sum a list of diary entries. */
export function sumItems(items: readonly FoodLogItem[]): { nutrition: NutritionTotals; cost: number } {
  return { nutrition: sumarNutrientes(items), cost: items.reduce((s, i) => s + num(i.price), 0) };
}

/**
 * Reconstruct a per-100 g food from a diary entry. Used when the original
 * product is no longer in the catalog (e.g. saving an old day as a preset).
 */
export function foodFromLogItem(item: FoodLogItem, catalogFood?: FoodItem): FoodItem {
  if (catalogFood) return catalogFood;
  const grams = num(item.servingSize) || 100;
  const per100 = leerNutrientes(item);
  for (const key of NUTRIENT_KEYS) per100[key] = (per100[key] / grams) * 100;
  return {
    barcode: item.foodId,
    name: item.name,
    brand: '',
    servingSize: grams,
    servingUnit: item.servingUnit || 'g',
    totalWeight: grams,
    price: { amount: num(item.price), currency: item.currency || 'EUR', store: '', date: null as never },
    costPerGram: num(item.price) / grams,
    nutritionalInfo: per100,
    ...(item.alergenos ? { alergenos: item.alergenos } : {}),
    lastUpdated: null as never,
    source: 'manual',
  };
}

/** Calories implied by macros (4/4/9). */
export const caloriesFromMacros = (m: { protein: number; carbs: number; fat: number }) =>
  num(m.protein) * 4 + num(m.carbs) * 4 + num(m.fat) * 9;
