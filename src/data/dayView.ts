import { emptyTotals, sumItems } from '@/lib/nutrition';
import { getDefaultCurrency } from '@/lib/currency';
import { MEAL_TYPES, type Entry, type MealType, type NutritionTotals } from './types';

export type MealEntry = Entry;

export interface MealView {
  mealType: MealType;
  entries: Entry[];
  nutrition: NutritionTotals;
  cost: number;
  currency: string;
}

export interface DayView {
  meals: Record<MealType, MealView>;
  nutrition: NutritionTotals;
  cost: number;
  currency: string;
  itemCount: number;
}

/** Group a day's entries by meal, in the order they were added. */
export function buildDayView(entries: Entry[] = []): DayView {
  const sorted = [...entries].sort((a, b) => a.position - b.position || a.createdAt - b.createdAt);
  const meals = {} as Record<MealType, MealView>;
  for (const mealType of MEAL_TYPES) {
    const list = sorted.filter((e) => e.mealType === mealType);
    const { nutrition, cost } = sumItems(list.map((e) => e.item));
    meals[mealType] = { mealType, entries: list, nutrition, cost, currency: list[0]?.item.currency ?? getDefaultCurrency() };
  }
  const { nutrition, cost } = sorted.length ? sumItems(sorted.map((e) => e.item)) : { nutrition: emptyTotals(), cost: 0 };
  return { meals, nutrition, cost, currency: sorted[0]?.item.currency ?? getDefaultCurrency(), itemCount: sorted.length };
}
