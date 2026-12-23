// Shared data types. Timestamps are milliseconds since the epoch.

import type { AlergenosAlimento } from './alergenos';

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export const MEAL_TYPES: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export const MEAL_LABELS: Record<MealType, string> = {
  breakfast: 'Desayuno',
  lunch: 'Comida',
  dinner: 'Cena',
  snack: 'Picoteo',
};

export type Nutriente = 'calories' | 'protein' | 'carbs' | 'fat' | 'fiber' | 'sugar' | 'sodium';

export interface NutritionalInfo extends Record<Nutriente, number> {
  /**
   * Nutrientes cuyo valor no se conoce: su número es 0 solo para poder sumar.
   * En un total, los que le faltan a algún alimento (el total real es igual o mayor).
   */
  sinDato?: Nutriente[];
}

export type NutritionTotals = NutritionalInfo;

interface PriceInfo {
  amount: number;
  currency: string;
  store: string;
  date: number;
}

/** De dónde sale un alimento. En los guardados antes de la 0.6 puede faltar la fecha, o el origen entero. */
export interface Origen {
  base: 'off' | 'usda' | 'manual' | 'taper' | 'etiqueta';
  /** Identificador en esa base. */
  id?: string;
  /** Año de la tabla, si es una base que viene con la app. */
  edicion?: string;
  /** Cuándo se consultó. */
  consultado?: number;
  /** Última revisión en la propia base. */
  revisado?: number;
  /** Has cambiado a mano sus nutrientes o alérgenos. */
  editado?: boolean;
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
  origen?: Origen;
  /** Sin este campo, no se sabe qué alérgenos lleva. */
  alergenos?: AlergenosAlimento;
  /** Free-form metadata (e.g. vegan, origin, CO₂e) – reserved for later. */
  tags?: Record<string, unknown>;
}

/** A logged portion. Values are absolute for `servingSize`. */
export interface FoodLogItem extends NutritionalInfo {
  id?: string;
  foodId: string;
  name: string;
  servingSize: number;
  servingUnit: string;
  /** Lo que se sabía al apuntarlo, por si luego se borra el alimento. */
  alergenos?: AlergenosAlimento;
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
