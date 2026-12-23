import { del, get, post, put } from '@/lib/api';
import { mutate, setLiveWhere } from '@/lib/liveStore';
import { newId, num } from '@/lib/nutrition';
import type { WeightLog } from './types';

// API: GET /api/weights, PUT/DELETE /api/weights/:id

export const weightLiveKey = (uid: string, count: number) => `weight:${uid}:${count}`;
const isWeightKey = (uid: string) => (k: string) => k.startsWith(`weight:${uid}:`);

export const fetchWeights = (count: number) => () =>
  get<WeightLog[]>(`/weights?limit=${count}`).then((rows) => rows.map((r) => ({ id: r.id, weight: num(r.weight), date: num(r.date) })));

export function addWeight(uid: string, weight: number, date: Date) {
  const log: WeightLog = { id: newId(), weight, date: date.getTime() };
  return mutate(
    [],
    () => setLiveWhere<WeightLog[]>(isWeightKey(uid), (list) => [...list, log].sort((a, b) => b.date - a.date)),
    () => put(`/weights/${log.id}`, log),
  );
}

export function deleteWeight(uid: string, id: string) {
  return mutate(
    [],
    () => setLiveWhere<WeightLog[]>(isWeightKey(uid), (list) => list.filter((l) => l.id !== id)),
    () => del(`/weights/${encodeURIComponent(id)}`),
  );
}

/** Añade muchos pesajes de una vez. */
export function addWeights(uid: string, nuevos: WeightLog[]) {
  return mutate(
    [],
    () => setLiveWhere<WeightLog[]>(isWeightKey(uid), (list) => [...list, ...nuevos].sort((a, b) => b.date - a.date)),
    () => post('/import', { weights: nuevos }),
  );
}

export function deleteWeights(uid: string, ids: string[]) {
  const fuera = new Set(ids);
  return mutate(
    [],
    () => setLiveWhere<WeightLog[]>(isWeightKey(uid), (list) => list.filter((l) => !fuera.has(l.id))),
    () => post('/weights/borrar', { ids }),
  );
}
