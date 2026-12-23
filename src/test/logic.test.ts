import { afterEach, describe, expect, it, vi } from 'vitest';
import { addDays, dayRange, formatDayShort, isValidDayKey, toDayKey } from '@/lib/dates';
import { costFor, foodFromLogItem, makeLogItem, nutritionFor, rescaleItem, sumItems } from '@/lib/nutrition';
import { buildDayView } from '@/data/dayView';
import { searchFoods } from '@/data/foods';
import { parseQuantity, pickProductName } from '@/data/openFoodFacts';
import { getDefaultCurrency, rememberCurrency } from '@/lib/currency';
import type { Entry, FoodItem, MealType } from '@/data/types';

const food = (over: Partial<FoodItem> = {}): FoodItem => ({
  barcode: '123',
  name: 'Nudeln Pasta aus 100% Kichererbsen',
  brand: 'Test',
  servingSize: 125,
  servingUnit: 'g',
  totalWeight: 250,
  price: { amount: 2.64, currency: 'EUR', store: '', date: 0 },
  costPerGram: 2.64 / 250,
  nutritionalInfo: { calories: 364, protein: 22.4, carbs: 51.2, fat: 6.4, fiber: 11, sugar: 2, sodium: 10 },
  lastUpdated: 0,
  source: 'manual',
  ...over,
});

describe('dates', () => {
  it('uses the local calendar day, not UTC', () => {
    // 00:30 local time must stay on that local day in every timezone.
    expect(toDayKey(new Date(2026, 8, 24, 0, 30))).toBe('2026-09-24');
    expect(toDayKey(new Date(2026, 8, 24, 23, 59))).toBe('2026-09-24');
  });
  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30'); // DST switch in Europe
  });
  it('produces a half-open range for a day', () => {
    const [start, end] = dayRange('2026-09-24');
    expect(start.getDate()).toBe(24);
    expect(end.getDate()).toBe(25);
    expect(start.getHours()).toBe(0);
  });
  it('formats and validates', () => {
    expect(formatDayShort('2026-09-24')).toBe('24.09.26');
    expect(isValidDayKey('2026-02-30')).toBe(false);
    expect(isValidDayKey('2026-02-28')).toBe(true);
  });
});

describe('nutrition', () => {
  it('scales per-100g nutrition and package price', () => {
    const f = food();
    expect(nutritionFor(f, 125).calories).toBeCloseTo(455);
    expect(nutritionFor(f, 125).protein).toBeCloseTo(28);
    expect(costFor(f, 125)).toBeCloseTo(1.32);
  });
  it('never produces NaN/Infinity for missing package weight or bad data', () => {
    expect(costFor(food({ totalWeight: 0 }), 100)).toBe(0);
    const weird = food({ nutritionalInfo: { calories: undefined, protein: '5' } as never });
    expect(nutritionFor(weird, 200)).toMatchObject({ calories: 0, protein: 10, fat: 0 });
  });
  it('creates entries with ids and rescales them proportionally', () => {
    const item = makeLogItem(food(), 125);
    expect(item.id).toBeTruthy();
    const doubled = rescaleItem(item, 250);
    expect(doubled.id).toBe(item.id);
    expect(doubled.calories).toBeCloseTo(item.calories * 2);
    expect(doubled.price).toBeCloseTo(item.price * 2);
    expect(rescaleItem({ ...item, servingSize: 0 }, 50).calories).toBe(0);
  });
  it('sums entries', () => {
    const a = makeLogItem(food(), 100);
    const b = makeLogItem(food(), 50);
    const { nutrition, cost } = sumItems([a, b]);
    expect(nutrition.calories).toBeCloseTo(546);
    expect(cost).toBeCloseTo(2.64 * 150 / 250);
  });
  it('reconstructs a per-100g food from an entry', () => {
    const item = makeLogItem(food(), 125);
    const f = foodFromLogItem(item);
    expect(f.nutritionalInfo.calories).toBeCloseTo(364);
    expect(costFor(f, 125)).toBeCloseTo(item.price);
  });
});

describe('buildDayView', () => {
  const entry = (mealType: MealType, position: number, grams: number): Entry => {
    const item = makeLogItem(food(), grams);
    return { id: item.id, day: '2026-09-24', mealType, position, createdAt: position, item };
  };

  it('groups entries by meal in the order they were added', () => {
    const a = entry('breakfast', 2, 50);
    const b = entry('breakfast', 1, 100);
    const view = buildDayView([a, b, entry('dinner', 3, 200)]);
    expect(view.meals.breakfast.entries.map((e) => e.id)).toEqual([b.id, a.id]);
    expect(view.meals.lunch.entries).toHaveLength(0);
    expect(view.itemCount).toBe(3);
    expect(view.nutrition.calories).toBeCloseTo(364 * 3.5);
    expect(view.meals.breakfast.nutrition.calories).toBeCloseTo(364 * 1.5);
  });
  it('handles an empty day', () => {
    expect(buildDayView().nutrition.calories).toBe(0);
  });
});

describe('search', () => {
  const foods = [
    food({ barcode: '1', name: 'Bio Knoblauch', brand: 'Rewe' }),
    food({ barcode: '2', name: 'Gemüsezwiebeln', brand: '' }),
    food({ barcode: '3', name: 'My Veggie Tofu geräuchert', brand: 'Veggie' }),
    food({ barcode: '4', name: 'Tofu natur', brand: 'Taifun' }),
  ];
  it('matches accent-insensitively on name and brand, prefix matches first', () => {
    expect(searchFoods(foods, 'gemuse').map((f) => f.barcode)).toEqual(['2']);
    expect(searchFoods(foods, 'tofu').map((f) => f.barcode)).toEqual(['4', '3']);
    expect(searchFoods(foods, 'rewe knob').map((f) => f.barcode)).toEqual(['1']);
  });
  it('lets usage ranking break ties', () => {
    expect(searchFoods(foods, 'tofu', (f) => (f.barcode === '3' ? 1000 : 0))[0].barcode).toBe('3');
  });
});

describe('parseQuantity', () => {
  it.each([
    ['500 g', 500],
    ['1,5kg', 1500],
    ['2 x 125 g', 250],
    ['750ml', 750],
    ['1 l', 1000],
    ['', 0],
    ['6 Stück', 0],
  ])('%s → %d', (input, expected) => expect(parseQuantity(input)).toBe(expected));
});

describe('pastMeals', () => {
  const e = (day: string, mealType: MealType, name: string, grams: number, position = 0): Entry => {
    const item = { ...makeLogItem(food({ barcode: name, name }), grams) };
    return { id: item.id, day, mealType, position, createdAt: position, item };
  };

  it('lists complete meals newest first and merges identical repeats', async () => {
    const { pastMeals } = await import('@/components/diary/PreviousMeals');
    const meals = pastMeals(
      [
        e('2026-09-22', 'lunch', 'pasta', 125, 1), e('2026-09-22', 'lunch', 'tofu', 175, 2),
        e('2026-09-23', 'lunch', 'tofu', 190, 1), e('2026-09-23', 'lunch', 'pasta', 125, 2), // same foods, other order/amount
        e('2026-09-23', 'breakfast', 'oats', 60),
        e('2026-09-24', 'lunch', 'soup', 300), // today – excluded
      ],
      '2026-09-24',
    );
    expect(meals.map((m) => [m.day, m.mealType, m.times])).toEqual([
      ['2026-09-23', 'breakfast', 1],
      ['2026-09-23', 'lunch', 2],
    ]);
    expect(meals[1].entries.map((x) => [x.item.name, x.item.servingSize])).toEqual([['tofu', 190], ['pasta', 125]]);
  });
});

describe('pickProductName', () => {
  const product = { product_name: 'Haferflocken', product_name_en: 'Oats', product_name_de: 'Haferflocken', product_name_fr: 'Flocons d’avoine', generic_name: 'Cereal' };
  it('prefers the name in the given language', () => {
    expect(pickProductName(product, 'en-US')).toBe('Oats');
    expect(pickProductName(product, 'de-DE')).toBe('Haferflocken');
    expect(pickProductName(product, 'fr')).toBe('Flocons d’avoine');
  });
  it('falls back to product_name, Spanish, English, then the generic name', () => {
    expect(pickProductName({ product_name: 'Plain', product_name_en: 'Oats' }, 'it-IT')).toBe('Plain');
    expect(pickProductName({ product_name: ' ', product_name_en: 'Oats', product_name_es: 'Avena' }, 'it')).toBe('Avena');
    expect(pickProductName({ product_name_en: 'Oats', generic_name: 'Cereal' }, 'it')).toBe('Oats');
    expect(pickProductName({ generic_name: 'Cereal' }, 'it')).toBe('Cereal');
    expect(pickProductName({}, 'en')).toBe('');
  });
  it('copes with an unknown locale', () => {
    expect(pickProductName({ product_name: 'Plain', product_name_en: 'Oats' }, '')).toBe('Plain');
  });
});

describe('default currency', () => {
  const store = new Map<string, string>();
  const stub = () =>
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
  afterEach(() => {
    store.clear();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('is EUR until a currency is remembered', () => {
    stub();
    expect(getDefaultCurrency()).toBe('EUR');
    rememberCurrency(' usd ');
    expect(getDefaultCurrency()).toBe('USD');
  });
  it('ignores invalid codes', () => {
    stub();
    rememberCurrency('dollars');
    rememberCurrency('');
    expect(getDefaultCurrency()).toBe('EUR');
  });
  it('uses VITE_DEFAULT_CURRENCY as the fallback, and works without storage', () => {
    vi.stubEnv('VITE_DEFAULT_CURRENCY', 'chf');
    expect(getDefaultCurrency()).toBe('CHF'); // no localStorage in node
    expect(() => rememberCurrency('GBP')).not.toThrow();
  });
});
