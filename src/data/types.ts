// Shared data types. Timestamps are milliseconds since the epoch.

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export const MEAL_TYPES: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export const MEAL_LABELS: Record<MealType, string> = {
  breakfast: 'Desayuno',
  lunch: 'Comida',
  dinner: 'Cena',
  snack: 'Picoteo',
};

export interface NutritionalInfo {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sugar: number;
  sodium: number;
}

export type NutritionTotals = NutritionalInfo;

interface PriceInfo {
  amount: number;
  currency: string;
  store: string;
  date: number;
}

/** A product in the shared catalog. Nutrition is per 100 g/ml. */
export interface FoodItem {
  barcode: string;
  name: string;
  brand: string;
  /** Typical portion, used as the default amount. */
  servingSize: number;
  servingUnit: string;
  /** Package weight in grams – price.amount is for this much. */
  totalWeight: number;
  price: PriceInfo;
  costPerGram: number;
  nutritionalInfo: NutritionalInfo;
  lastUpdated: number;
  source: 'api' | 'manual';
  openFoodFactsId?: string;
  /** Free-form metadata (e.g. vegan, origin, CO₂e) – reserved for later. */
  tags?: Record<string, unknown>;
}

/** A logged portion. Values are absolute for `servingSize`. */
export interface FoodLogItem {
  id?: string;
  foodId: string;
  name: string;
  servingSize: number;
  servingUnit: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sugar: number;
  sodium: number;
  price: number;
  currency: string;
}

/** A diary entry as used in the app – always has an id. */
export type LoggedItem = FoodLogItem & { id: string };

/** One row in the diary. */
export interface Entry {
  id: string;
  day: string;
  mealType: MealType;
  /** Sort order within the meal. */
  position: number;
  createdAt: number;
  item: LoggedItem;
}

export interface WeightLog {
  id: string;
  weight: number;
  date: number;
}

export interface MealFood {
  food: FoodItem;
  quantity: number;
}

/** A reusable meal (preset). */
export interface Meal {
  id: string;
  name: string;
  description?: string;
  prepTimeMinutes?: number;
  foods: MealFood[];
  totalNutrition: NutritionalInfo;
  totalCost: { amount: number; currency: string };
  lastUpdated: number;
  isOwner?: boolean;
}

/** A sensible default meal for the current time of day. */
export function mealForTime(date = new Date()): MealType {
  const h = date.getHours();
  if (h < 12) return 'breakfast';
  if (h < 17) return 'lunch';
  if (h < 20) return 'snack';
  return 'dinner';
}
