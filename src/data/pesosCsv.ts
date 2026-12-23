/*
 * Pesajes de un CSV exportado por la app de una báscula, Garmin o una hoja de cálculo. Se lee en el móvil.
 * Lo que admite dos lecturas (día y mes, kilos o libras) no se adivina: se pregunta.
 */
import { toDayKey } from '@/lib/dates';
import { filas } from '@/suite/entrenos';
import type { WeightLog } from './types';

export type Orden = 'dm' | 'md';
export type Unidad = 'kg' | 'lb';
export interface LecturaPesos {
  pesajes: WeightLog[];
  /** Filas con peso que no se han podido usar: fecha ilegible o futura, o peso imposible. */
  descartados: number;
  /** Una fecha que se puede leer de dos formas, si ninguna otra lo aclara. */
  dudaOrden?: string;
  /** El archivo no dice si son kilos o libras. */
  dudaUnidad: boolean;
}

const LB = 0.45359237;
export const LIMITES_PESO = [35, 250] as const;
const llano = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const ES_PESO = /^(peso|weight|body ?weight|body ?mass|masa corporal)\b/;
const NO_PESO = /objetivo|ideal|target|goal|meta|grasa|fat|musc|oseo|bone|cambio|change|estado|control|magr|lean|perd|loss|imc|bmi|index|indice/;
const ES_FECHA = /^(fecha|date|dia\b|day\b|time of meas|(hora|tiempo|momento) de (la )?(medi|pes)|measur|medicion|timestamp|start)/;
const ES_HORA = /^(hora|time)\b/;
const MESES = ['ene|jan', 'feb', 'mar', 'abr|apr', 'may', 'jun', 'jul', 'ago|aug', 'sep|set', 'oct', 'nov', 'dic|dec'].map((m) => new RegExp(`^(${m})`));

type Hora = { h: number; m: number };
function leerHora(t: string): Hora | null {
  const r = /(\d{1,2}):(\d{2})(?::\d{2})?(?:\.\d+)?\s*([ap])?\.?\s?m?/.exec(t);
  if (!r) return null;
  const h = r[3] ? (Number(r[1]) % 12) + (r[3] === 'p' ? 12 : 0) : Number(r[1]);
  return h < 24 && Number(r[2]) < 60 ? { h, m: Number(r[2]) } : null;
}

type Fecha = { a: number; x: number; y: number; dudosa: boolean; hora: Hora | null; ms?: number };
/** `x` e `y` son mes y día salvo si `dudosa`: entonces van en el orden escrito. */
function leerFecha(t: string): Fecha | null {
  const s = llano(t);
  if (/^\d{10}$|^\d{13}$/.test(s)) return { a: 0, x: 0, y: 0, dudosa: false, hora: null, ms: Number(s) * (s.length === 10 ? 1000 : 1) };
  // Con zona horaria escrita, el instante es exacto.
  if (/^\d{4}-\d{2}-\d{2}t[\d:.]+(z|[+-]\d{2}:?\d{2})$/.test(s)) {
    const ms = Date.parse(t.trim());
    return Number.isNaN(ms) ? null : { a: 0, x: 0, y: 0, dudosa: false, hora: null, ms };
  }
  const hora = leerHora(s);
  let r = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/.exec(s);
  if (r) return { a: Number(r[1]), x: Number(r[2]), y: Number(r[3]), dudosa: false, hora };
  r = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/.exec(s);
  if (r) return { a: Number(r[3]) + (r[3].length === 2 ? 2000 : 0), x: Number(r[1]), y: Number(r[2]), dudosa: true, hora };
  // El mes es la última palabra que lo parece: en «mar, 22 dic 2026» el primero es martes.
  // «20 dic 2026», «20 de diciembre de 2026», «Sun, Dec 20, 2026».
  const mes = s.split(/[^a-z]+/).map((w) => (w.length >= 3 ? MESES.findIndex((m) => m.test(w)) : -1)).filter((i) => i >= 0).at(-1);
  const nums = s.replace(/\d{1,2}:\d{2}.*$/, '').match(/\d+/g);
  const anio = nums?.find((n) => n.length === 4);
  const dia = nums?.find((n) => n.length <= 2);
  return mes !== undefined && anio && dia ? { a: Number(anio), x: mes + 1, y: Number(dia), dudosa: false, hora } : null;
}

const separador = (t: string) => {
  const cabeza = t.split(/\r?\n/, 10).join('\n');
  return [',', ';', '\t'].map((c) => [c, cabeza.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0];
};

/** `null` si no hay una columna de peso y otra de fecha. */
export function leerPesos(texto: string, elegido: { orden?: Orden; unidad?: Unidad } = {}, ahora = Date.now()): LecturaPesos | null {
  const tabla = filas(texto, separador(texto));
  let cab = -1;
  let cPeso = -1;
  let cFecha = -1;
  let cHora = -1;
  for (let i = 0; i < Math.min(10, tabla.length) && cab < 0; i++) {
    const h = tabla[i].map(llano);
    const pesos = h.flatMap((x, k) => (ES_PESO.test(x) && !NO_PESO.test(x) ? [k] : []));
    cPeso = pesos.find((k) => /kg/.test(h[k])) ?? pesos[0] ?? -1;
    cFecha = h.findIndex((x) => ES_FECHA.test(x));
    cHora = h.findIndex((x, k) => k !== cFecha && ES_HORA.test(x));
    if (cPeso >= 0 && (cFecha >= 0 || cHora >= 0)) cab = i;
  }
  if (cab < 0) return null;
  // Garmin pone la fecha sola en una fila y debajo, en la columna de la hora, los pesajes de ese día.
  if (cFecha < 0) cFecha = cHora;

  const unidadDe = (t: string): Unidad | undefined => (/\bkgs?\b|kilo/.test(t) ? 'kg' : /\blbs?\b|libra|pound/.test(t) ? 'lb' : undefined);
  const separa = (t: string) => llano(t).replace(/(\d)([a-z])/g, '$1 $2');
  const titulo = separa(tabla[cab][cPeso]);
  // Algunas exportaciones ponen la unidad en otra columna.
  const cUnidad = tabla[cab].findIndex((x) => /^(unidad|unit)/.test(llano(x)));
  let grupo: Fecha | null = null;
  let descartados = 0;
  let dudaUnidad = false;
  const filasPeso: Array<{ f: Fecha; hora: Hora | null; valor: number; unidad?: Unidad }> = [];
  for (const fila of tabla.slice(cab + 1)) {
    const f = leerFecha(fila[cFecha] ?? '');
    const celda = separa(fila[cPeso] ?? '');
    const num = /^\d{1,3}([.,]\d+)?/.exec(celda);
    if (!num) {
      if (f) grupo = f;
      continue;
    }
    const dia: Fecha | null = f ?? grupo;
    if (!dia) { descartados++; continue; }
    const unidad = unidadDe(celda) ?? unidadDe(titulo) ?? (cUnidad >= 0 ? unidadDe(llano(fila[cUnidad] ?? '')) : undefined);
    filasPeso.push({ f: dia, hora: (cHora >= 0 ? leerHora(llano(fila[cHora] ?? '')) : null) ?? f?.hora ?? leerHora(llano(fila[cFecha] ?? '')), valor: Number(num[0].replace(',', '.')), unidad });
  }

  const dudosas = filasPeso.filter((p) => p.f.dudosa);
  const seguro: Orden | undefined = dudosas.some((p) => p.f.x > 12) ? 'dm' : dudosas.some((p) => p.f.y > 12) ? 'md' : undefined;
  const orden = seguro ?? elegido.orden ?? 'dm';
  // Si el día y el mes coinciden en todas, da igual el orden.
  const ambigua = seguro ? undefined : dudosas.find((p) => p.f.x !== p.f.y);

  // Un pesaje por día: el primero, que suele ser el de la mañana.
  const porDia = new Map<string, WeightLog>();
  for (const { f, hora, valor, unidad } of filasPeso) {
    if (!unidad) dudaUnidad = true;
    const kg = Math.round(valor * ((unidad ?? elegido.unidad ?? 'kg') === 'lb' ? LB : 1) * 100) / 100;
    const [mes, dia] = f.dudosa && orden === 'dm' ? [f.y, f.x] : [f.x, f.y];
    // Sin hora escrita, las ocho de la mañana.
    const d = f.ms !== undefined ? new Date(f.ms) : new Date(f.a, mes - 1, dia, hora?.h ?? 8, hora?.m ?? 0);
    const real = f.ms !== undefined || (d.getMonth() === mes - 1 && d.getDate() === dia);
    if (!real || d.getTime() > ahora || d.getFullYear() < 2000 || kg < LIMITES_PESO[0] || kg > LIMITES_PESO[1]) { descartados++; continue; }
    const clave = toDayKey(d);
    const previo = porDia.get(clave);
    if (!previo || d.getTime() < previo.date) porDia.set(clave, { id: `csv-${d.getTime()}`, weight: kg, date: d.getTime() });
  }
  return {
    pesajes: [...porDia.values()].sort((a, b) => a.date - b.date),
    descartados,
    ...(ambigua ? { dudaOrden: `${ambigua.f.x}/${ambigua.f.y}/${ambigua.f.a}` } : {}),
    dudaUnidad,
  };
}

/** Los de días en los que aún no hay ningún pesaje: lo que ya tienes no se toca. */
export function soloNuevos(pesajes: readonly WeightLog[], guardados: readonly WeightLog[]): WeightLog[] {
  const dias = new Set(guardados.map((p) => toDayKey(new Date(p.date))));
  return pesajes.filter((p) => !dias.has(toDayKey(new Date(p.date))));
}

/** Texto del archivo. Algunas básculas exportan en UTF-16. */
export async function textoDe(archivo: Blob): Promise<string> {
  const b = new Uint8Array(await archivo.arrayBuffer());
  if (b[0] === 0x50 && b[1] === 0x4b) throw new Error('excel');
  const utf16 = b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : null;
  return new TextDecoder(utf16 ?? 'utf-8').decode(b);
}
