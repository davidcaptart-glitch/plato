import { useEffect, useMemo } from 'react';
import { peekLive, setLive, useLive } from '@/lib/liveStore';
import type { Carga, Plan } from '@/plan/tipos';
import { dejarEnBuzon, leerBuzon, vaciarBuzon, type Sobre } from '@/suite/buzon';
import { avance, choques, crearSemana, DE_BOXE, DE_DOMINADA, DE_ZANCADA, ENERGIA, fijarDia, leerEntrenos, proponer, responder, SEMANA, type Choque, type Entreno, type Origen, type Propuesta } from '@/suite/entrenos';
import { useWeights } from './data';
import { cambiarPlan, useHoy, usePlan } from './plan';

const CLAVE = 'suite:entrenos';
const leer = async (): Promise<Entreno[]> =>
  (await Promise.all([DE_DOMINADA, DE_ZANCADA, DE_BOXE].map(leerBuzon))).flatMap((s) => leerEntrenos(s) ?? []);

/** Guarda en el buzón de este móvil el archivo de otra app. */
export async function recibirSobre(sobre: Sobre<unknown>) {
  await dejarEnBuzon(sobre);
  const todos = await leer();
  setLive<Entreno[]>(CLAVE, () => todos);
}

const NADA: Entreno[] = [];
/** Cambio a mano de un día desde la pantalla. */
export const cambiarDia = (fecha: string, carga: Carga | null) =>
  cambiarPlan((p) => fijarDia(p, fecha, carga, peekLive<Entreno[]>(CLAVE) ?? NADA));

/** Entrenos que hay en el buzón; `undefined` mientras carga. Sin buzón, ninguno. */
function useBuzon(): Entreno[] | undefined {
  const { data, error } = useLive(CLAVE, leer);
  return data ?? (error ? NADA : undefined);
}

/** Marcas y ritmos que llegan de Dominada y Zancada, y los entrenos hechos. */
export function useAvance() {
  const buzon = useBuzon();
  return useMemo(() => buzon && { ...avance(buzon), hechos: buzon.filter((e) => e.hecho) }, [buzon]);
}

export interface Coordinacion {
  propuestas: Propuesta[];
  choques: Choque[];
  /** Apps que han enviado algo. */
  llegan: Origen[];
  /** Días con pierna prevista en Dominada. */
  pierna: Set<string>;
}
/** Cómo encaja lo que llega de fuera con el plan. `garmin`: entrenos del archivo abierto. */
export function useCoordinacion(garmin: Entreno[] = NADA): Coordinacion | undefined {
  const hoy = useHoy();
  const { plan } = usePlan();
  const buzon = useBuzon();
  return useMemo(() => plan && buzon && {
    propuestas: proponer(plan, [...buzon, ...garmin], hoy),
    choques: choques(plan, buzon, hoy),
    llegan: [...new Set(buzon.map((e) => e.origen))],
    pierna: new Set(buzon.filter((e) => e.pierna && !e.hecho).map((e) => e.fecha)),
  }, [plan, buzon, garmin, hoy]);
}

/** Va una vez en la app: mira el buzón, aplica lo que hayas dejado en automático y devuelve la semana común. */
export function useCoordinar(plan: Plan | undefined) {
  const hoy = useHoy();
  const buzon = useBuzon();
  const { logs, ready } = useWeights(1000);
  // Al volver de otra app, lo que haya dejado ya está en el buzón.
  useEffect(() => {
    const mirar = () => {
      if (document.visibilityState !== 'visible') return;
      leer().then((n) => { if (JSON.stringify(n) !== JSON.stringify(peekLive(CLAVE))) setLive<Entreno[]>(CLAVE, () => n); }, () => {});
    };
    document.addEventListener('visibilitychange', mirar);
    return () => document.removeEventListener('visibilitychange', mirar);
  }, []);
  useEffect(() => {
    if (!plan?.perfil || !plan.entrenosSolos || !buzon) return;
    const ps = proponer(plan, buzon, hoy);
    if (ps.length) cambiarPlan((p) => responder(p, ps, true));
  }, [plan, buzon, hoy]);
  useEffect(() => {
    if (!plan?.perfil || !ready || !buzon) return;
    const nueva = crearSemana(plan, buzon, logs, hoy, new Date().toISOString(), __APP_VERSION__);
    if (!nueva) return;
    // Si no se puede escribir, Plato sigue igual.
    leerBuzon(SEMANA)
      .then((v) => (JSON.stringify((v as Sobre<unknown> | undefined)?.datos) === JSON.stringify(nueva.datos) ? undefined : dejarEnBuzon(nueva)))
      .then(() => vaciarBuzon([ENERGIA]))
      .catch(() => {});
  }, [plan, buzon, logs, ready, hoy]);
}
