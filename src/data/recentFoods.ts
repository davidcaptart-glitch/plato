import { get } from '@/lib/api';
import { setLive } from '@/lib/liveStore';
import { num } from '@/lib/nutrition';
import type { FoodItem } from './types';

// API: GET /api/recent – derived from your diary on the server.

interface RecentRow {
  foodId: string;
  lastUsed: number;
  uses: number;
  lastAmount: number | null;
}

export interface RecentFood {
  food: FoodItem;
  lastUsed: number;
  /** Amount used last time – the smart default for next time. */
  lastAmount?: number;
  uses: number;
}

export const recentLiveKey = (uid: string) => `recent:${uid}`;
export const fetchRecent = () => get<RecentRow[]>('/recent');

/** Join the recent list with the catalog. */
export function joinRecent(rows: RecentRow[], foods: FoodItem[]): RecentFood[] {
  const byId = new Map(foods.map((f) => [f.barcode, f]));
  return rows.flatMap((r) => {
    const food = byId.get(r.foodId);
    return food ? [{ food, lastUsed: num(r.lastUsed), uses: num(r.uses), lastAmount: num(r.lastAmount) || undefined }] : [];
  });
}

/** Optimistically move a food to the top of the recent list. */
export function markRecent(uid: string, food: FoodItem, amount: number) {
  setLive<RecentRow[]>(recentLiveKey(uid), (rows) => {
    const prev = rows.find((r) => r.foodId === food.barcode);
    return [
      { foodId: food.barcode, lastUsed: Date.now(), uses: (prev?.uses ?? 0) + 1, lastAmount: amount },
      ...rows.filter((r) => r.foodId !== food.barcode),
    ];
  });
}
