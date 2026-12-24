import type { Carga, TipoRunning } from './tipos';

const NOMBRE_RUNNING: Record<TipoRunning, string> = { suave: 'suaves', duro: 'duros', larga: 'de tirada larga' };
const n = (x: number) => String(Math.round(x * 100) / 100).replace('.', ',');

export function textoCarga(c: Carga): string {
  const partes: string[] = [];
  if (c.running) partes.push(c.running.km > 0 ? `${n(c.running.km)} km ${NOMBRE_RUNNING[c.running.tipo]}` : `Running, ${c.running.kcalReloj} kcal`);
  if (c.fuerza) partes.push(`${n(c.fuerza.minutos)} min de fuerza`);
  if (c.boxeo) partes.push(`${n(c.boxeo.minutos)} min de boxeo`);
  return partes.join(' + ') || 'Descanso';
}
