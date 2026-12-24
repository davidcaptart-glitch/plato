import { useEffect, useMemo, useState } from 'react';
import { get, put } from '@/lib/api';
import { addDays, todayKey, type DayKey } from '@/lib/dates';
import { mutate, peekLive, setLive, useLive } from '@/lib/liveStore';
import { background } from '@/lib/notify';
import { evaluar, type Evaluacion } from '@/plan/ajuste';
import { diaSemana, objetivoDe, type ObjetivoDia } from '@/plan/calculo';
import { sinCerrar } from '@/suite/comido';
import type { Plan } from '@/plan/tipos';
import { useRange, useWeights } from './data';

const CLAVE = 'plan';
const leerPlan = () => get<Plan>('/plan');

export function usePlan() {
  const { data, ready, error } = useLive(CLAVE, leerPlan);
  return { plan: data, ready, error };
}

export const guardarPlan = (plan: Plan) =>
  mutate([CLAVE], () => setLive<Plan>(CLAVE, () => plan), () => put('/plan', plan));

/** Cambia el plan a partir de la última versión, para que dos toques seguidos no se pisen. */
export function cambiarPlan(f: (plan: Plan) => Plan) {
  const actual = peekLive<Plan>(CLAVE);
  if (actual) background(guardarPlan(f(actual)));
}

export function useFavoritos() {
  const { plan } = usePlan();
  const favoritos = useMemo(() => new Set(plan?.favoritos), [plan?.favoritos]);
  const alternar = (codigo: string) =>
    cambiarPlan((p) => ({ ...p, favoritos: p.favoritos.includes(codigo) ? p.favoritos.filter((x) => x !== codigo) : [...p.favoritos, codigo] }));
  return { favoritos, alternar };
}

/** Revisión de las últimas tres semanas; `undefined` mientras carga. */
export function useEvaluacion(hoy: DayKey): Evaluacion | undefined {
  const { plan } = usePlan();
  const { logs, ready } = useWeights(1000);
  const { data } = useRange(addDays(hoy, -21), addDays(hoy, -1));
  return useMemo(() => {
    if (!plan || !ready || !data) return undefined;
    const kcal = new Map<string, number>();
    for (const e of data) kcal.set(e.day, (kcal.get(e.day) ?? 0) + e.item.calories);
    // Un día con calorías sin dato se queda corto: no sirve para juzgar lo que comes.
    for (const e of data) if (e.item.sinDato?.includes('calories')) kcal.delete(e.day);
    for (const d of sinCerrar(data, plan.cerrados)) kcal.delete(d);
    return evaluar(plan, logs, kcal, hoy) ?? undefined;
  }, [plan, logs, ready, data, hoy]);
}

/** Objetivo de varios días; `undefined` mientras carga o sin perfil. */
export function useObjetivos(dias: DayKey[]): Map<DayKey, ObjetivoDia> | undefined {
  const { plan } = usePlan();
  const { logs, ready } = useWeights(1000);
  return useMemo(() => {
    const perfil = plan?.perfil;
    if (!perfil || !ready) return undefined;
    return new Map(dias.map((d) => [d, objetivoDe(plan, perfil, d, logs)]));
  }, [plan, logs, ready, dias]);
}

export function useObjetivo(dia: DayKey): ObjetivoDia | undefined {
  return useObjetivos(useMemo(() => [dia], [dia]))?.get(dia);
}

/** El día de hoy, que avanza solo si la app se queda abierta pasada la medianoche. */
export function useHoy(): DayKey {
  const [hoy, setHoy] = useState(todayKey);
  useEffect(() => {
    const mirar = () => setHoy(todayKey());
    const id = setInterval(mirar, 60_000);
    document.addEventListener('visibilitychange', mirar);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', mirar);
    };
  }, []);
  return hoy;
}

/** Los siete días (lunes a domingo) de la semana de `dia`. */
export function semanaDe(dia: DayKey): DayKey[] {
  const lunes = addDays(dia, -diaSemana(dia));
  return Array.from({ length: 7 }, (_, i) => addDays(lunes, i));
}
