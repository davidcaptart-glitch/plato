import { useCallback, useEffect, useMemo, useState } from 'react';
import { dejarEnBuzon, leerBuzon } from '@/suite/buzon';
import { crearOrden, cumplimiento, leerMenu, leerOrden, MENU, ORDEN, ordenAlDia, type Menu, type Orden } from '@/suite/taper';
import { setLive, useLive } from '@/lib/liveStore';
import { useWeights } from './data';
import { useHoy, usePlan } from './plan';

interface Correo {
  orden: Orden | null;
  menu: Menu | null;
}
const CLAVE = 'suite:taper';
const leer = async (): Promise<Correo> => {
  const [orden, menu] = await Promise.all([leerBuzon(ORDEN), leerBuzon(MENU)]);
  return { orden: leerOrden(orden), menu: leerMenu(menu) };
};

export async function enviarOrden(orden: Orden) {
  await dejarEnBuzon(orden);
  setLive<Correo>(CLAVE, (c) => ({ orden, menu: c?.menu ?? null }));
}
export async function guardarMenu(menu: Menu) {
  await dejarEnBuzon(menu);
  setLive<Correo>(CLAVE, (c) => ({ orden: c?.orden ?? null, menu }));
}

/** Lo que hay entre Plato y Táper; `undefined` mientras carga. */
export function useTaper() {
  const hoy = useHoy();
  const { plan } = usePlan();
  const { logs, ready } = useWeights(1000);
  const { data, error } = useLive(CLAVE, leer);
  const [, repintar] = useState(0);

  // Al volver de Táper, su respuesta ya está en el buzón.
  useEffect(() => {
    const mirar = () => {
      if (document.visibilityState !== 'visible') return;
      leer().then((c) => { setLive<Correo>(CLAVE, () => c); repintar((n) => n + 1); }, () => {});
    };
    mirar();
    document.addEventListener('visibilitychange', mirar);
    return () => document.removeEventListener('visibilitychange', mirar);
  }, []);

  const nueva = useCallback(
    () => (plan?.perfil && ready ? crearOrden(plan, plan.perfil, logs, hoy, new Date().toISOString(), __APP_VERSION__) : null),
    [plan, logs, ready, hoy],
  );
  const estado = useMemo(() => {
    const ahora = nueva();
    if (!data || !ahora) return undefined;
    const { orden, menu } = data;
    // Un menú que responde a otra orden no sirve para saber si cumple esta.
    const responde = orden && menu && menu.datos.orden === orden.generado ? menu : null;
    return {
      ahora, orden, menu: responde,
      caducada: !!orden && orden.hasta < hoy,
      alDia: !!orden && ordenAlDia(orden, ahora),
      cumple: orden && responde ? cumplimiento(orden, responde) : null,
    };
  }, [data, nueva, hoy]);
  return { hoy, estado, nueva, error, recibido: data?.menu ?? null };
}
