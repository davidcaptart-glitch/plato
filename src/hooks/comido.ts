import { useEffect, useMemo } from 'react';
import { deleteEntries, saveEntries } from '@/data/entries';
import { useUid } from '@/lib/auth';
import { addDays, type DayKey } from '@/lib/dates';
import { ATRAS_COMIDO, pasarComido, sinCerrar } from '@/suite/comido';
import type { Comido } from '@/suite/taper';
import { useRange } from './data';
import { cambiarPlan, useHoy, usePlan } from './plan';
import { useTaper } from './suite';

const NADA: Comido[] = [];

/** Va una vez en la app: pasa al diario lo que Táper da por comido. */
export function usePasarComido() {
  const hoy = useHoy();
  const uid = useUid();
  const { plan } = usePlan();
  const { recibido } = useTaper();
  const { data, ready } = useRange(addDays(hoy, -ATRAS_COMIDO), hoy);
  const comido = recibido?.datos.comido ?? NADA;
  useEffect(() => {
    if (!plan?.perfil || !ready || !data || !comido.length) return;
    const pase = pasarComido(comido, plan.comidosVistos, data, hoy);
    if (!pase) return;
    if (pase.guardar.length) saveEntries(uid, pase.guardar);
    for (const e of pase.quitar) deleteEntries(uid, e.day, [e.id]);
    cambiarPlan((p) => ({ ...p, comidosVistos: pase.vistos }));
  }, [plan, comido, data, ready, hoy, uid]);
}

/** Días recientes en los que falta decir si comiste algo fuera del menú. */
export function usePorCerrar(): Array<{ dia: DayKey; otra: boolean }> {
  const hoy = useHoy();
  const { plan } = usePlan();
  const { recibido } = useTaper();
  const { data } = useRange(addDays(hoy, -3), addDays(hoy, -1));
  return useMemo(() => {
    const otras = new Set((recibido?.datos.comido ?? NADA).filter((c) => c.estado === 'otra').map((c) => c.fecha));
    return plan && data ? [...sinCerrar(data, plan.cerrados)].sort().reverse().map((dia) => ({ dia, otra: otras.has(dia) })) : [];
  }, [plan, data, recibido]);
}
export const cerrarDia = (dia: DayKey) => cambiarPlan((p) => ({ ...p, cerrados: [...new Set([...p.cerrados, dia])] }));
