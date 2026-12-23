import { useSyncExternalStore } from 'react';
import { todayKey, type DayKey } from '@/lib/dates';

// The diary day is shared app-wide (e.g. "add meal to diary" from the Meals
// tab uses it) and survives tab switches. If you were looking at "today" and
// reopen the app the next morning, it follows along to the new today.

let selected: DayKey = todayKey();
let followsToday = true;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());

export function setSelectedDay(day: DayKey) {
  if (day === selected) return;
  selected = day;
  followsToday = day === todayKey();
  emit();
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !followsToday) return;
    const today = todayKey();
    if (today !== selected) {
      selected = today;
      emit();
    }
  });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const get = () => selected;

export const useSelectedDay = () => useSyncExternalStore(subscribe, get, get);
