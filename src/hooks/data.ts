import { useEffect, useMemo } from 'react';
import { useUid } from '@/lib/auth';
import { addDays, type DayKey } from '@/lib/dates';
import { prefetchLive, useLive } from '@/lib/liveStore';
import { buildDayView } from '@/data/dayView';
import { dayLiveKey, fetchDay, fetchRange, rangeLiveKey } from '@/data/entries';
import { fetchFoods, foodsLiveKey } from '@/data/foods';
import { fetchMeals, mealsLiveKey } from '@/data/meals';
import { fetchRecent, joinRecent, recentLiveKey } from '@/data/recentFoods';
import { fetchWeights, weightLiveKey } from '@/data/weight';

export type { DayView, MealEntry, MealView } from '@/data/dayView';

export function useDay(day: DayKey) {
  const uid = useUid();
  const { data, ready, error } = useLive(dayLiveKey(uid, day), fetchDay(day));
  const view = useMemo(() => buildDayView(data), [data]);

  // Warm up the neighbouring days so navigating is instant.
  useEffect(() => {
    const t = setTimeout(() => {
      for (const d of [addDays(day, -1), addDays(day, 1)]) prefetchLive(dayLiveKey(uid, d), fetchDay(d));
    }, 300);
    return () => clearTimeout(t);
  }, [uid, day]);

  return { view, ready, error };
}

export function useRange(from: DayKey, to: DayKey) {
  const uid = useUid();
  return useLive(rangeLiveKey(uid, from, to), fetchRange(from, to));
}

export function useFoods() {
  const { data, ready, error } = useLive(foodsLiveKey, fetchFoods);
  return { foods: data ?? EMPTY, ready, error };
}

export function useRecentFoods() {
  const uid = useUid();
  const { foods } = useFoods();
  const { data, ready } = useLive(recentLiveKey(uid), fetchRecent);
  const recent = useMemo(() => joinRecent(data ?? [], foods), [data, foods]);
  return { recent, ready };
}

export function useMeals() {
  const uid = useUid();
  const { data, ready, error } = useLive(mealsLiveKey(uid), fetchMeals);
  return { meals: data ?? EMPTY, ready, error };
}

export function useWeights(count = 90) {
  const uid = useUid();
  const { data, ready, error } = useLive(weightLiveKey(uid, count), fetchWeights(count));
  return { logs: data ?? EMPTY, ready, error };
}

const EMPTY: never[] = [];
