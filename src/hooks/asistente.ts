import { useMemo } from 'react';
import { toast } from 'sonner';
import type { Cambio, Datos } from '@/asistente/responder';
import { addWeights, deleteWeights } from '@/data/weight';
import { useUid } from '@/lib/auth';
import { addDays, dayNoon, todayKey } from '@/lib/dates';
import { newId } from '@/lib/nutrition';
import { background } from '@/lib/notify';
import { peekLive } from '@/lib/liveStore';
import { sumarAgua } from '@/plan/agua';
import type { Plan } from '@/plan/tipos';
import { useFoods, useMeals, useRange, useRecentFoods, useWeights } from './data';
import { cambiarDia } from './entrenos';
import { cambiarPlan, useEvaluacion, useHoy, usePlan } from './plan';
import { useTaper } from './suite';
import { useDiaryActions } from './useDiaryActions';

/** Días de diario que mira el asistente. */
const ATRAS = 92;

/** Todo lo que necesita para responder, siempre al día; `undefined` mientras carga. */
export function useDatosAsistente(): Omit<Datos, 'ahora'> | undefined {
  const hoy = useHoy();
  const { plan } = usePlan();
  const { logs, ready } = useWeights(1000);
  const desde = addDays(hoy, -ATRAS);
  // Hasta mañana y algo más: puede haber comida apuntada por adelantado.
  const { data: entradas } = useRange(desde, addDays(hoy, 7));
  const { foods, ready: conFoods } = useFoods();
  const { recent } = useRecentFoods();
  const { meals, ready: conMeals } = useMeals();
  const evaluacion = useEvaluacion(hoy);
  const menu = useTaper().estado?.menu;
  return useMemo(() => {
    if (!plan?.perfil || !ready || !entradas || !conFoods || !conMeals) return undefined;
    const usos = new Map(recent.map((r) => [r.food.barcode, r.uses]));
    return { hoy, plan, perfil: plan.perfil, pesajes: logs, entradas, desde, foods, meals, usos: (c: string) => usos.get(c) ?? 0, evaluacion, menu };
  }, [hoy, plan, logs, ready, entradas, desde, foods, conFoods, recent, meals, conMeals, evaluacion, menu]);
}

/** Aplica un cambio aceptado, con su «Deshacer». */
export function useAplicar() {
  const uid = useUid();
  const { addFoods, repeatDay } = useDiaryActions();
  return (c: Cambio) => {
    const avisar = (texto: string, onClick: () => void) => toast.success(texto, { duration: 6000, action: { label: 'Deshacer', onClick } });
    switch (c.tipo) {
      case 'agua':
        cambiarPlan((p) => sumarAgua(p, c.dia, c.ml));
        return void avisar('Agua apuntada', () => cambiarPlan((p) => sumarAgua(p, c.dia, -c.ml)));
      case 'peso': {
        const id = newId();
        background(addWeights(uid, [{ id, weight: c.kg, date: (c.dia === todayKey() ? new Date() : dayNoon(c.dia)).getTime() }]));
        return void avisar('Peso apuntado', () => background(deleteWeights(uid, [id])));
      }
      case 'entreno': {
        const antes = peekLive<Plan>('plan')?.dias ?? {};
        c.dias.forEach((x) => cambiarDia(x.dia, x.carga));
        return void avisar('Entreno cambiado', () => c.dias.forEach((x) => cambiarDia(x.dia, antes[x.dia] ?? null)));
      }
      case 'alimentos': return addFoods(c.dia, c.comida, c.items);
      case 'repetir': return repeatDay(c.dia, c.entradas);
    }
  };
}

