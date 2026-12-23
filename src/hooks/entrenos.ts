import { useEffect, useMemo } from 'react';
import { peekLive, setLive, useLive } from '@/lib/liveStore';
import type { Plan } from '@/plan/tipos';
import { dejarEnBuzon, leerBuzon, type Sobre } from '@/suite/buzon';
import { crearEnergia, DE_DOMINADA, DE_ZANCADA, ENERGIA, leerEntrenos, proponer, type Entreno, type Propuesta } from '@/suite/entrenos';
import { useWeights } from './data';
import { useHoy, usePlan } from './plan';

const CLAVE = 'suite:entrenos';
const leer = async (): Promise<Entreno[]> =>
  (await Promise.all([DE_DOMINADA, DE_ZANCADA].map(leerBuzon))).flatMap((s) => leerEntrenos(s) ?? []);

/** Guarda en el buzón de este móvil el archivo de otra app. */
export async function recibirSobre(sobre: Sobre<unknown>) {
  await dejarEnBuzon(sobre);
  const todos = await leer();
  setLive<Entreno[]>(CLAVE, () => todos);
}

const NADA: Entreno[] = [];
/** Cambios que proponen las otras apps y, si lo hay, el archivo de Garmin abierto. */
export function usePropuestas(garmin: Entreno[] = NADA): Propuesta[] | undefined {
  const hoy = useHoy();
  const { plan } = usePlan();
  const { data, error } = useLive(CLAVE, leer);
  // Al volver de otra app, lo que haya dejado ya está en el buzón.
  useEffect(() => {
    const mirar = () => {
      if (document.visibilityState !== 'visible') return;
      leer().then((n) => { if (JSON.stringify(n) !== JSON.stringify(peekLive(CLAVE))) setLive<Entreno[]>(CLAVE, () => n); }, () => {});
    };
    mirar();
    document.addEventListener('visibilitychange', mirar);
    return () => document.removeEventListener('visibilitychange', mirar);
  }, []);
  // Sin buzón, el archivo de Garmin debe funcionar igual.
  const buzon = data ?? (error ? NADA : undefined);
  return useMemo(() => (plan && buzon ? proponer(plan, [...buzon, ...garmin], hoy) : undefined), [plan, buzon, garmin, hoy]);
}

/** Deja dicho a Dominada si estos días hay déficit. Si no se puede, Plato sigue igual. */
export function usePublicarEnergia(plan: Plan | undefined) {
  const hoy = useHoy();
  const { logs, ready } = useWeights(1000);
  useEffect(() => {
    if (!plan?.perfil || !ready) return;
    const nueva = crearEnergia(plan, logs, hoy, new Date().toISOString(), __APP_VERSION__);
    if (!nueva) return;
    leerBuzon(ENERGIA)
      .then((v) => (JSON.stringify((v as Sobre<unknown> | undefined)?.datos) === JSON.stringify(nueva.datos) ? undefined : dejarEnBuzon(nueva)))
      .catch(() => {});
  }, [plan, logs, ready, hoy]);
}
