/*
 * Lectura de la cintura junto al peso: ayuda a ver si lo que cambia es grasa.
 * Solo informa. No toca las calorías ni sale de Plato.
 */
import { conSigno, diasEntre, tendenciaPeso, type Pesaje } from './ajuste';
import { extraDe } from './metas';
import type { Plan } from './tipos';

export const LIMITES_CINTURA = [40, 200] as const;
/** Menos que esto puede ser de la propia medida. */
const CAMBIO_CM = 1;
const CAMBIO_KG = 0.5;
/** Días entre medidas para poder compararlas, y los que se buscan. */
const MINIMO = 12;
const PERIODO = 28;

export interface Medida { dia: string; cm: number }
/** De la más antigua a la más reciente. */
export const medidas = (cintura: Plan['cintura']): Medida[] =>
  Object.entries(cintura).map(([dia, cm]) => ({ dia, cm })).sort((a, b) => a.dia.localeCompare(b.dia));

/** Media de los pesajes de esos días. Con menos de dos no se compara. */
function pesoCerca(puntos: ReturnType<typeof tendenciaPeso>, dia: string) {
  const v = puntos.filter((p) => Math.abs(diasEntre(p.dia, dia)) <= 4).map((p) => p.peso);
  return v.length >= 2 ? v.reduce((a, x) => a + x, 0) / v.length : null;
}

/** Días desde la última medida si toca repetirla. Pasadas seis semanas se entiende que lo has dejado. */
export function tocaMedir(plan: Pick<Plan, 'cintura' | 'perfil'>, hoy: string): number | null {
  const ultima = medidas(plan.cintura).at(-1);
  if (!ultima || plan.perfil?.avisoSalud) return null;
  const dias = diasEntre(ultima.dia, hoy);
  return dias >= 14 && dias <= 42 ? dias : null;
}

export interface Lectura { texto: string; cambio?: number; dias?: number }
export function leerCintura(plan: Pick<Plan, 'cintura' | 'perfil'>, pesajes: readonly Pesaje[]): Lectura | null {
  const lista = medidas(plan.cintura);
  const ultima = lista.at(-1);
  if (!ultima) return null;
  const antes = (d: number) => lista.filter((m) => diasEntre(m.dia, ultima.dia) >= d);
  // La más cercana a cuatro semanas; si no hay tanto, la primera.
  const previa = antes(PERIODO).at(-1) ?? antes(MINIMO)[0];
  if (!previa) return { texto: 'Vuelve a medirte dentro de dos semanas para ver si cambia.' };
  const cambio = Math.round((ultima.cm - previa.cm) * 10) / 10;
  const base = { cambio, dias: diasEntre(previa.dia, ultima.dia) };
  // Con una condición de salud, solo los números.
  if (plan.perfil?.avisoSalud) return { ...base, texto: 'Marcaste una condición de salud, así que no interpreto el cambio. Coméntalo con tu médico o dietista.' };
  if (Math.abs(cambio) < CAMBIO_CM) return { ...base, texto: 'Sin un cambio claro: menos de 1 cm puede deberse a cómo te mides.' };

  const puntos = tendenciaPeso(pesajes);
  const [a, b] = [pesoCerca(puntos, previa.dia), pesoCerca(puntos, ultima.dia)];
  if (a === null || b === null) return { ...base, texto: `Tu cintura ${cambio < 0 ? 'baja' : 'sube'}. Con al menos dos pesajes cerca de cada medida podré compararla con tu peso.` };
  const kg = b - a;
  const peso = kg <= -CAMBIO_KG ? 'baja' : kg >= CAMBIO_KG ? 'sube' : 'igual';
  const cuanto = `${conSigno(kg, 1)} kg`;
  if (cambio < 0) {
    return { ...base, texto: peso === 'baja' ? `Bajan la cintura y el peso (${cuanto}): lo más probable es que estés perdiendo grasa.`
      : peso === 'sube' ? `Baja la cintura y sube el peso (${cuanto}): buena señal de que ganas músculo sin ganar grasa.`
        : 'Baja la cintura y tu peso se mantiene: buena señal de que pierdes grasa y conservas músculo.' };
  }
  return { ...base, texto: peso === 'sube'
    ? `Suben la cintura y el peso (${cuanto}): parte de la subida puede ser grasa.${plan.perfil?.objetivo === 'musculo' && extraDe(plan.perfil) !== 'suave' ? ' Al ganar músculo es normal que suba un poco.' : ''}`
    : 'Sube la cintura, pero no el peso. Puede ser hinchazón o la forma de medirte: repítelo en unos días.' };
}
