import type { Plan } from './tipos';

/** Medidas del cuerpo, además de la cintura, con sus límites en centímetros. */
export const CONTORNOS = [
  { id: 'pecho', nombre: 'Pecho', limites: [50, 200], como: 'A la altura de los pezones, tras soltar el aire.' },
  { id: 'brazo', nombre: 'Brazo', limites: [15, 70], como: 'En la parte más ancha, relajado y siempre el mismo brazo.' },
  { id: 'cadera', nombre: 'Cadera', limites: [50, 200], como: 'En la parte más ancha de los glúteos, con los pies juntos.' },
  { id: 'muslo', nombre: 'Muslo', limites: [25, 110], como: 'A media altura, de pie y siempre la misma pierna.' },
] as const;
export type Contorno = (typeof CONTORNOS)[number]['id'];
export type Contornos = Record<string, Partial<Record<Contorno, number>>>;

/** Primera y última medida de un contorno. */
export function evolucion(contornos: Plan['contornos'], id: Contorno) {
  const lista = Object.entries(contornos).flatMap(([dia, c]) => (c[id] ? [{ dia, cm: c[id]! }] : [])).sort((a, b) => a.dia.localeCompare(b.dia));
  const ultima = lista.at(-1);
  return ultima && { ultima, primera: lista[0], cambio: Math.round((ultima.cm - lista[0].cm) * 10) / 10, veces: lista.length };
}
