/*
 * Entrenos que llegan de fuera: Dominada y Zancada por el buzón, y Garmin Connect por archivo.
 * Aquí solo se leen y se proponen cambios: nada entra en el plan sin que lo aceptes.
 * El contrato está en docs/contrato-suite.md. Funciones puras, sin pantalla ni almacenamiento.
 */
import { sumarDias } from '@/plan/ajuste';
import { cargaDe, esFecha, normalizarCarga, objetivoDe, RANGOS } from '@/plan/calculo';
import type { Carga, Intensidad, Plan, TipoRunning } from '@/plan/tipos';
import type { Sobre } from './buzon';

export const DE_DOMINADA = 'dominada.carga.v1';
export const DE_ZANCADA = 'zancada.carga.v1';
export const ENERGIA = 'plato.energia.v1';
/** Días que se miran hacia atrás (los que usa la revisión del peso) y hacia delante. */
export const ATRAS = 21;
const ADELANTE = 14;

export type Origen = 'dominada' | 'zancada' | 'garmin';
export interface Entreno {
  fecha: string;
  origen: Origen;
  hecho: boolean;
  /** `null` = ese día no se corre. Sin el campo = no dice nada del running. */
  running?: { tipo?: TipoRunning; km: number; kcalReloj?: number } | null;
  fuerza?: { minutos: number; estimado?: boolean; intensidad?: Intensidad };
}

export interface Propuesta {
  fecha: string;
  origenes: Origen[];
  hecho: boolean;
  antes: Carga;
  despues: Carga;
  /** Avisos del buzón que se dan por vistos al responder. */
  claves: string[];
}

const objeto = (v: unknown): Record<string, any> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, any>) : {});
const positivo = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(v, max) : 0);
const uno = (n: number) => Math.round(n * 100) / 100;

/** Dominada manda series, no minutos: unos 2 min de descanso y 45 s de trabajo por serie, más 5 de calentar. */
export const minutosDeSeries = (series: number) => Math.min(180, Math.max(10, Math.round((series * 2.75 + 5) / 5) * 5));

/** Comprueba el sobre de otra app. Lo que no se entiende se ignora. */
export function leerEntrenos(v: unknown): Entreno[] | null {
  const s = objeto(v);
  if ((s.esquema !== DE_DOMINADA && s.esquema !== DE_ZANCADA) || !Array.isArray(s.datos)) return null;
  const out: Entreno[] = [];
  for (const d of s.datos.slice(0, 400).map(objeto)) {
    if (!esFecha(d.fecha) || (d.estado !== 'realizada' && d.estado !== 'planificada')) continue;
    const base = { fecha: d.fecha, hecho: d.estado === 'realizada' };
    if (s.esquema === DE_DOMINADA) {
      const series = positivo(d.seriesEfectivas, 100);
      const minutos = Math.round(positivo(d.minutos, RANGOS.minutos[1]));
      // Una sesión guardada sin ninguna serie no es un entreno.
      if (base.hecho && !series && !minutos) continue;
      out.push({ ...base, origen: 'dominada', fuerza: {
        minutos: minutos || (series ? minutosDeSeries(series) : 45),
        ...(minutos ? {} : { estimado: true }),
        ...(['suave', 'media', 'dura'].includes(d.intensidad) ? { intensidad: d.intensidad as Intensidad } : {}),
      } });
    } else if (d.tipo === 'descanso') {
      out.push({ ...base, origen: 'zancada', running: null });
    } else if (['rodaje', 'series', 'tirada_larga', 'competicion'].includes(d.tipo)) {
      const kcal = Math.round(positivo(d.kcal, 10000));
      out.push({ ...base, origen: 'zancada', running: {
        tipo: d.tipo === 'tirada_larga' ? 'larga' : d.tipo !== 'rodaje' || d.intensidad === 'dura' ? 'duro' : 'suave',
        km: uno(positivo(d.km, RANGOS.km[1])),
        ...(kcal ? { kcalReloj: kcal } : {}),
      } });
    }
  }
  return out;
}

export const claveDe = (e: Entreno) =>
  [e.fecha, e.origen, e.hecho ? 'h' : 'p', e.running === null ? 'no' : e.running ? `${e.running.tipo}/${e.running.km}/${e.running.kcalReloj ?? 0}` : '', e.fuerza ? `${e.fuerza.minutos}/${e.fuerza.intensidad ?? ''}` : ''].join('|');

const DUREZA: TipoRunning[] = ['suave', 'larga', 'duro'];

/** Junta los entrenos de una misma app y día: dos carreras suman. */
function juntar(es: Entreno[]): Pick<Entreno, 'running' | 'fuerza'> {
  const runs = es.flatMap((e) => (e.running ? [e.running] : []));
  const fuerzas = es.flatMap((e) => (e.fuerza ? [e.fuerza] : []));
  const out: Pick<Entreno, 'running' | 'fuerza'> = {};
  if (runs.length) {
    const tipos = runs.flatMap((r) => (r.tipo ? [r.tipo] : []));
    // El gasto del reloj sustituye a los km, así que solo vale si lo traen todas.
    const kcal = runs.every((r) => r.kcalReloj) ? runs.reduce((s, r) => s + r.kcalReloj!, 0) : 0;
    out.running = {
      km: uno(runs.reduce((s, r) => s + r.km, 0)),
      ...(tipos.length ? { tipo: tipos.sort((a, b) => DUREZA.indexOf(b) - DUREZA.indexOf(a))[0] } : {}),
      ...(kcal ? { kcalReloj: kcal } : {}),
    };
  } else if (es.some((e) => e.running === null)) out.running = null;
  if (fuerzas.length) {
    const intensidad = (['dura', 'media', 'suave'] as const).find((i) => fuerzas.some((f) => f.intensidad === i));
    out.fuerza = {
      minutos: fuerzas.reduce((s, f) => s + f.minutos, 0),
      ...(fuerzas.some((f) => f.estimado) ? { estimado: true } : {}),
      ...(intensidad ? { intensidad } : {}),
    };
  }
  return out;
}

const iguales = (a: Carga, b: Carga) => JSON.stringify(normalizarCarga(a)) === JSON.stringify(normalizarCarga(b));

/** Un cambio por día en el que lo de fuera no coincide con el plan. */
export function proponer(plan: Pick<Plan, 'semana' | 'dias' | 'entrenosVistos'>, entrenos: readonly Entreno[], hoy: string): Propuesta[] {
  const vistos = new Set(plan.entrenosVistos);
  const porDia = new Map<string, Entreno[]>();
  for (const e of entrenos) {
    if (e.fecha < sumarDias(hoy, -ATRAS) || e.fecha > sumarDias(hoy, ADELANTE)) continue;
    // Lo previsto que ya pasó, o lo hecho en el futuro, no dice nada.
    if (e.hecho ? e.fecha > hoy : e.fecha < hoy) continue;
    if (e.origen !== 'garmin' && vistos.has(claveDe(e))) continue;
    porDia.set(e.fecha, [...(porDia.get(e.fecha) ?? []), e]);
  }
  const out: Propuesta[] = [];
  for (const [fecha, todos] of [...porDia].sort(([a], [b]) => a.localeCompare(b))) {
    const antes = normalizarCarga(cargaDe(plan, fecha));
    const despues: Carga = { ...antes };
    const origenes: Origen[] = [];
    // Garmin va al final: si trae el mismo entreno, manda lo medido por el reloj.
    for (const origen of ['dominada', 'zancada', 'garmin'] as const) {
      const suyos = todos.filter((e) => e.origen === origen);
      if (!suyos.length) continue;
      const hechos = suyos.filter((e) => e.hecho);
      const { running, fuerza } = juntar(hechos.length ? hechos : suyos);
      const previo: Carga = { ...despues };
      if (running === null) despues.running = null;
      else if (running) {
        const r = despues.running;
        despues.running = {
          tipo: running.tipo ?? r?.tipo ?? 'suave',
          km: running.km || r?.km || 0,
          ...(running.kcalReloj ? { kcalReloj: running.kcalReloj } : !running.km && r?.kcalReloj ? { kcalReloj: r.kcalReloj } : {}),
        };
      }
      if (fuerza) {
        const f = despues.fuerza;
        despues.fuerza = { minutos: fuerza.estimado && f ? f.minutos : fuerza.minutos, intensidad: fuerza.intensidad ?? f?.intensidad ?? 'media' };
      }
      if (!iguales(previo, despues)) origenes.push(origen);
    }
    const final = normalizarCarga(despues);
    if (iguales(antes, final)) continue;
    out.push({ fecha, origenes, hecho: todos.some((e) => e.hecho), antes, despues: final, claves: todos.filter((e) => e.origen !== 'garmin').map(claveDe) });
  }
  return out;
}

/** El plan con esas propuestas respondidas. */
export function responder(plan: Plan, ps: readonly Propuesta[], aceptar: boolean): Plan {
  return {
    ...plan,
    dias: aceptar ? { ...plan.dias, ...Object.fromEntries(ps.map((p) => [p.fecha, p.despues])) } : plan.dias,
    entrenosVistos: [...new Set([...plan.entrenosVistos, ...ps.flatMap((p) => p.claves)])],
  };
}

/* ---------- Garmin Connect ---------- */

/** Filas de un CSV, con comillas y separador «,» o «;». */
function filas(texto: string): string[][] {
  const t = texto.replace(/^\uFEFF/, '');
  const cabecera = t.split(/\r?\n/, 1)[0];
  const sep = cabecera.split(';').length > cabecera.split(',').length ? ';' : ',';
  const out: string[][] = [[]];
  let campo = '';
  let dentro = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (dentro) {
      if (c !== '"') campo += c;
      else if (t[i + 1] === '"') { campo += '"'; i++; } else dentro = false;
    } else if (c === '"') dentro = true;
    else if (c === sep || c === '\n') {
      out.at(-1)!.push(campo.trim());
      campo = '';
      if (c === '\n') out.push([]);
    } else campo += c;
  }
  out.at(-1)!.push(campo.trim());
  return out.filter((f) => f.some(Boolean));
}

const llano = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const COLUMNAS = {
  tipo: ['activity type', 'tipo de actividad'],
  fecha: ['date', 'fecha'],
  distancia: ['distance', 'distancia'],
  kcal: ['calories', 'calorias'],
  tiempo: ['time', 'tiempo', 'moving time', 'tiempo en movimiento', 'elapsed time', 'tiempo transcurrido'],
};
const CORRER = /\brunning\b|\brun\b|carrera|correr/;
const FUERZA = /strength|fuerza|calisthenics|calistenia/;

/** «8.02» y «8,02» son 8,02; «1,234.5» es 1234,5. */
function numero(t: string): number {
  const limpio = t.replace(/[^\d.,]/g, '');
  const corte = Math.max(limpio.lastIndexOf('.'), limpio.lastIndexOf(','));
  return Number(corte < 0 ? limpio : `${limpio.slice(0, corte).replace(/[.,]/g, '')}.${limpio.slice(corte + 1)}`) || 0;
}
/** Las calorías no llevan decimales: «1,234» y «1.234» son 1234. */
const entero = (t: string) => (/^\d{1,3}([.,]\d{3})+$/.test(t) ? Number(t.replace(/[.,]/g, '')) : Math.round(numero(t)));
function minutos(t: string): number {
  const p = t.replace(',', '.').split(':').map(Number);
  if (p.length < 2 || p.length > 3 || p.some((n) => !Number.isFinite(n))) return 0;
  const [h, m, s] = p.length === 3 ? p : [0, ...p];
  return Math.round(h * 60 + m + s / 60);
}

export interface Garmin {
  entrenos: Entreno[];
  /** Actividades de otros deportes, que Plato no calcula. */
  otros: number;
  /** Filas de running o fuerza a las que les falta algo. */
  dudosas: number;
}

/** Lista de actividades exportada de Garmin Connect. `null` si no es ese archivo. */
export function leerGarmin(texto: string): Garmin | null {
  const [cabecera, ...resto] = filas(texto);
  if (!cabecera) return null;
  const nombres = cabecera.map(llano);
  const col = Object.fromEntries(Object.entries(COLUMNAS).map(([k, v]) => [k, v.map((n) => nombres.indexOf(n)).find((i) => i >= 0) ?? -1])) as Record<keyof typeof COLUMNAS, number>;
  if (col.tipo < 0 || col.fecha < 0 || (col.distancia < 0 && col.kcal < 0)) return null;
  const out: Garmin = { entrenos: [], otros: 0, dudosas: 0 };
  for (const f of resto) {
    const de = (k: keyof typeof COLUMNAS) => f[col[k]] ?? '';
    const tipo = llano(de('tipo'));
    const corre = CORRER.test(tipo);
    if (!corre && !FUERZA.test(tipo)) { out.otros++; continue; }
    const fecha = de('fecha').slice(0, 10);
    const km = uno(Math.min(numero(de('distancia')), RANGOS.km[1]));
    const kcal = Math.min(entero(de('kcal')), 10000);
    const min = Math.min(minutos(de('tiempo')), RANGOS.minutos[1]);
    if (!esFecha(fecha) || (corre ? !km && !kcal : !min)) { out.dudosas++; continue; }
    out.entrenos.push({ fecha, origen: 'garmin', hecho: true, ...(corre ? { running: { km, ...(kcal ? { kcalReloj: kcal } : {}) } } : { fuerza: { minutos: min } }) });
  }
  return out;
}

/* ---------- Lo que Plato cuenta a Dominada ---------- */

export type Energia = Sobre<Array<{ fecha: string; deficit: boolean }>>;

/** Solo dice si esos días comes menos de lo que gastas, para no apretar de más en fuerza. Sin peso ni calorías. */
export function crearEnergia(plan: Plan, pesajes: ReadonlyArray<{ weight: number; date: number }>, hoy: string, generado: string, version: string): Energia | null {
  const { perfil } = plan;
  if (!perfil) return null;
  const datos = Array.from({ length: ADELANTE }, (_, i) => {
    const fecha = sumarDias(hoy, i);
    const { pasos } = objetivoDe(plan, perfil, fecha, pesajes);
    const recorte = pasos.some((p) => p.clave === 'objetivo' && p.kcal < 0);
    const neto = pasos.reduce((s, p) => (['objetivo', 'ajuste', 'minimo'].includes(p.clave) ? s + p.kcal : s), 0);
    return { fecha, deficit: recorte && neto < 0 };
  });
  return { esquema: ENERGIA, origen: 'plato', versionApp: version, generado, desde: hoy, hasta: datos.at(-1)!.fecha, datos };
}
