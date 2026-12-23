import { del, get, post } from '@/lib/api';
import { invalidate, mutate, setLive } from '@/lib/liveStore';
import { leerNutrientes, num } from '@/lib/nutrition';
import { background } from '@/lib/notify';
import type { DayKey } from '@/lib/dates';
import { leerAlergenosAlimento } from './alergenos';
import { MEAL_TYPES, type Entry, type LoggedItem } from './types';

// API: GET/POST/DELETE /api/entries – one row per diary entry.

export const dayLiveKey = (uid: string, day: DayKey) => `entries:${uid}:${day}`;
export const rangeLiveKey = (uid: string, from: DayKey, to: DayKey) => `entries:${uid}:${from}..${to}`;

function normalizeItem(raw: Partial<LoggedItem>, id: string): LoggedItem {
  const alergenos = leerAlergenosAlimento(raw.alergenos);
  return {
    id,
    foodId: raw.foodId ?? '',
    name: raw.name || 'Unnamed food',
    servingSize: num(raw.servingSize),
    servingUnit: raw.servingUnit || 'g',
    // Táper no manda fibra, azúcar ni sodio; hasta la 0.6 se apuntaban como 0.
    ...leerNutrientes(raw.foodId?.startsWith('taper:') ? { ...raw, sinDato: ['fiber', 'sugar', 'sodium'] } : raw),
    ...(alergenos ? { alergenos } : {}),
    price: num(raw.price),
    currency: raw.currency || 'EUR',
  };
}

const normalize = (rows: Entry[]): Entry[] =>
  rows.map((e) => ({
    ...e,
    mealType: MEAL_TYPES.includes(e.mealType) ? e.mealType : 'snack',
    position: num(e.position),
    createdAt: num(e.createdAt),
    item: normalizeItem(e.item ?? {}, e.id),
  }));

export const fetchRange = (from: DayKey, to: DayKey) => () =>
  get<Entry[]>(`/entries?from=${from}&to=${to}`).then(normalize);

export const fetchDay = (day: DayKey) => fetchRange(day, day);

/** Other views that aggregate entries (e.g. Progress) reload after a change. */
const invalidateDerived = (uid: string) =>
  invalidate((k) => k.startsWith(`recent:${uid}`) || (k.startsWith(`entries:${uid}:`) && k.includes('..')));

/** Create or update entries. Instant locally; synced in the background. */
export function saveEntries(uid: string, entries: Entry[]) {
  const days = [...new Set(entries.map((e) => e.day))];
  background(
    mutate(
      days.map((d) => dayLiveKey(uid, d)),
      () => {
        for (const day of days) {
          const changed = new Map(entries.filter((e) => e.day === day).map((e) => [e.id, e]));
          setLive<Entry[]>(dayLiveKey(uid, day), (list) => [
            ...list.filter((e) => !changed.has(e.id)),
            ...changed.values(),
          ]);
        }
      },
      () => post('/entries', { entries }),
    ).then(() => invalidateDerived(uid)),
    'Could not save your diary change',
  );
}

export function deleteEntries(uid: string, day: DayKey, ids: string[]) {
  background(
    mutate(
      [dayLiveKey(uid, day)],
      () => setLive<Entry[]>(dayLiveKey(uid, day), (list) => list.filter((e) => !ids.includes(e.id))),
      () => del(`/entries?day=${day}&ids=${ids.map(encodeURIComponent).join(',')}`),
    ).then(() => invalidateDerived(uid)),
    'Could not delete the entry',
  );
}
