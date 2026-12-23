import { del, get, put } from '@/lib/api';
import { mutate, setLive } from '@/lib/liveStore';
import { costFor, newId, num, nutritionFor, sumarNutrientes } from '@/lib/nutrition';
import { normalizeFood } from './foods';
import { getDefaultCurrency } from '@/lib/currency';
import type { Meal, MealFood, NutritionalInfo } from './types';

// API: GET /api/meals, PUT/DELETE /api/meals/:id. Each ingredient keeps a
// copy of the food (nutrition per 100 g) plus the amount in grams.

export function mealTotals(foods: MealFood[]): { nutrition: NutritionalInfo; cost: number } {
  return {
    nutrition: sumarNutrientes(foods.map(({ food, quantity }) => nutritionFor(food, quantity))),
    cost: foods.reduce((s, { food, quantity }) => s + costFor(food, quantity), 0),
  };
}

interface MealDoc {
  id: string;
  name: string;
  description?: string;
  prepTimeMinutes?: number;
  foods: MealFood[];
  lastUpdated: number;
  isOwner?: boolean;
}

function toMeal(d: MealDoc): Meal {
  const foods = (d.foods ?? []).map((f) => ({ food: normalizeFood(f.food), quantity: num(f.quantity) }));
  const { nutrition, cost } = mealTotals(foods);
  return {
    id: d.id,
    name: d.name || 'Plato sin nombre',
    description: d.description ?? '',
    prepTimeMinutes: num(d.prepTimeMinutes),
    foods,
    totalNutrition: nutrition,
    totalCost: { amount: cost, currency: foods[0]?.food.price.currency ?? getDefaultCurrency() },
    lastUpdated: num(d.lastUpdated),
    isOwner: d.isOwner ?? true,
  };
}

export const mealsLiveKey = (uid: string) => `meals:${uid}`;
export const fetchMeals = () => get<MealDoc[]>('/meals').then((list) => list.map(toMeal));

interface MealInput {
  name: string;
  description?: string;
  prepTimeMinutes?: number;
  foods: MealFood[];
}

export function saveMeal(uid: string, input: MealInput, id = newId()) {
  const doc: MealDoc = {
    id,
    name: input.name.trim(),
    description: input.description?.trim() ?? '',
    prepTimeMinutes: num(input.prepTimeMinutes),
    foods: input.foods,
    lastUpdated: Date.now(),
    isOwner: true,
  };
  const key = mealsLiveKey(uid);
  return mutate(
    [key],
    () => setLive<Meal[]>(key, (list) => [toMeal(doc), ...list.filter((m) => m.id !== id)]),
    () => put(`/meals/${encodeURIComponent(id)}`, doc),
  );
}

export function deleteMeal(uid: string, id: string) {
  const key = mealsLiveKey(uid);
  return mutate(
    [key],
    () => setLive<Meal[]>(key, (list) => list.filter((m) => m.id !== id)),
    () => del(`/meals/${encodeURIComponent(id)}`),
  );
}
