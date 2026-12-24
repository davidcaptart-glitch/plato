/*
 * Plato coordina la suite: junta los entrenos de Dominada, Zancada, Box-E y Garmin, mira si chocan y les
 * devuelve a las dos apps una semana común. Con el plan resultante se pide el menú a Táper (taper.ts).
 * Los cambios se proponen; solo se aplican solos si lo has elegido (plan.entrenosSolos).
 * El contrato está en docs/contrato-suite.md. Funciones puras, sin pantalla ni almacenamiento.
 */
import { sumarDias } from '@/plan/ajuste';
import { cargaDe, esFecha, normalizarCarga, objetivoDe, RANGOS, tipoDia } from '@/plan/calculo';
import type { Carrera as Tramo, Marca } from '@/plan/senales';
import type { Boxeo, Carga, Intensidad, Plan, TipoBoxeo, TipoRunning } from '@/plan/tipos';
import type { Sobre } from './buzon';

export const DE_DOMINADA = 'dominada.carga.v1';
export const DE_ZANCADA = 'zancada.carga.v1';
export const DE_BOXE = 'boxe.carga.v1';
export const SEMANA = 'plato.semana.v1';
/** Lo que escribía Plato 0.4. Ninguna app llegó a leerlo: se retira. */
export const ENERGIA = 'plato.energia.v1';
/** Días que se miran hacia atrás (los que usa la revisión del peso) y hacia delante. */
export const ATRAS = 21;
const ADELANTE = 14;

export type Origen = 'dominada' | 'zancada' | 'boxe' | 'garmin';
export interface Entreno {
  fecha: string;
  origen: Origen;
  hecho: boolean;
  /** `null` = ese día no se corre. Sin el campo = no dice nada del running. */
  running?: { tipo?: TipoRunning; km: number; kcalReloj?: number; /** Tiempo medido, para el ritmo. */ minutos?: number } | null;
  /** `null` = ese día no hay fuerza. */
  fuerza?: { minutos: number; estimado?: boolean; intensidad?: Intensidad } | null;
  /** Garmin no dice de qué tipo ni con qué intensidad. */
  boxeo?: Pick<Boxeo, 'minutos' | 'kcalReloj'> & Partial<Boxeo>;
  /** La sesión de fuerza trabaja las piernas. */
  pierna?: 'si' | 'dura';
  /** Hasta dónde llegó cada ejercicio de fuerza. */
  marcas?: Array<Omit<Marca, 'fecha'>>;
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
  if (![DE_DOMINADA, DE_ZANCADA, DE_BOXE].includes(s.esquema) || !Array.isArray(s.datos)) return null;
  const out: Entreno[] = [];
  for (const d of s.datos.slice(0, 400).map(objeto)) {
    if (!esFecha(d.fecha) || (d.estado !== 'realizada' && d.estado !== 'planificada')) continue;
    const base = { fecha: d.fecha, hecho: d.estado === 'realizada' };
    if (s.esquema === DE_BOXE) {
      const minutos = Math.round(positivo(d.minutos, RANGOS.minutos[1]));
      const kcal = Math.round(positivo(d.kcalReloj, 10000));
      if (!minutos || !['sombra', 'pies', 'saco', 'mixta'].includes(d.tipo)) continue;
      out.push({ ...base, origen: 'boxe', boxeo: {
        // Una sesión mixta se cuenta como la que menos gasta.
        tipo: d.tipo === 'mixta' ? 'sombra' : d.tipo as TipoBoxeo, minutos,
        intensidad: ['suave', 'media', 'dura'].includes(d.intensidad) ? d.intensidad as Intensidad : 'media',
        ...(kcal ? { kcalReloj: kcal } : {}),
      } });
    } else if (s.esquema === DE_DOMINADA && d.tipo === 'descanso') {
      out.push({ ...base, origen: 'dominada', fuerza: null });
    } else if (s.esquema === DE_DOMINADA) {
      const series = positivo(d.seriesEfectivas, 100);
      const minutos = Math.round(positivo(d.minutos, RANGOS.minutos[1]));
      // Una sesión guardada sin ninguna serie no es un entreno.
      if (base.hecho && !series && !minutos) continue;
      out.push({ ...base, origen: 'dominada', fuerza: {
        minutos: minutos || (series ? minutosDeSeries(series) : 45),
        ...(minutos ? {} : { estimado: true }),
        ...(['suave', 'media', 'dura'].includes(d.intensidad) ? { intensidad: d.intensidad as Intensidad } : {}),
      }, ...(d.piernaDura === true ? { pierna: 'dura' as const } : Array.isArray(d.grupos) && d.grupos.includes('pierna') ? { pierna: 'si' as const } : {}), ...(base.hecho ? marcasDe(d.marcas) : {}) });
    } else if (d.tipo === 'descanso') {
      out.push({ ...base, origen: 'zancada', running: null });
    } else if (['rodaje', 'series', 'tirada_larga', 'competicion'].includes(d.tipo)) {
      const kcal = Math.round(positivo(d.kcal, 10000));
      out.push({ ...base, origen: 'zancada', running: {
        tipo: d.tipo === 'tirada_larga' ? 'larga' : d.tipo !== 'rodaje' || d.intensidad === 'dura' ? 'duro' : 'suave',
        km: uno(positivo(d.km, RANGOS.km[1])),
        ...(kcal ? { kcalReloj: kcal } : {}),
        ...(base.hecho && positivo(d.min, 1440) ? { minutos: positivo(d.min, 1440) } : {}),
      } });
    }
  }
  return out;
}

function marcasDe(v: unknown): Pick<Entreno, 'marcas'> {
  const marcas = (Array.isArray(v) ? v.slice(0, 30).map(objeto) : []).flatMap((m) =>
    typeof m.cadena === 'string' && typeof m.nombre === 'string' && m.nombre.trim() && typeof m.nivel === 'number' && m.nivel >= 0 && m.nivel <= 100
      ? [{ cadena: m.cadena.slice(0, 40), nombre: m.nombre.trim().slice(0, 60), nivel: m.nivel }] : []);
  return marcas.length ? { marcas } : {};
}

/** Lo que sirve para ver el avance: marcas de fuerza y carreras con su tiempo. */
export function avance(entrenos: readonly Entreno[]): { marcas: Marca[]; carreras: Tramo[] } {
  const hechos = entrenos.filter((e) => e.hecho);
  return {
    marcas: hechos.flatMap((e) => (e.marcas ?? []).map((m) => ({ ...m, fecha: e.fecha }))),
    carreras: hechos.flatMap((e) => (e.running?.minutos && e.running.km > 0 ? [{ fecha: e.fecha, km: e.running.km, minutos: e.running.minutos, suave: e.running.tipo === 'suave' }] : [])),
  };
}

export const claveDe = (e: Entreno) =>
  [e.fecha, e.origen, e.hecho ? 'h' : 'p', e.running === null ? 'no' : e.running ? `${e.running.tipo}/${e.running.km}/${e.running.kcalReloj ?? 0}` : '', e.fuerza === null ? 'no' : e.fuerza ? `${e.fuerza.minutos}/${e.fuerza.intensidad ?? ''}` : '', ...(e.boxeo ? [`${e.boxeo.tipo}/${e.boxeo.minutos}/${e.boxeo.intensidad}/${e.boxeo.kcalReloj ?? 0}`] : [])].join('|');

/** Día y app de una clave. */
const grupoDe = (clave: string) => clave.split('|', 2).join('|');
/**
 * Da por vistos esos avisos y olvida los anteriores de la misma app y día. Así, si un entreno
 * se mueve y luego vuelve a su sitio, se propone otra vez.
 */
function verAvisos(vistos: readonly string[], claves: readonly string[]): string[] {
  const grupos = new Set(claves.map(grupoDe));
  return [...new Set([...vistos.filter((c) => !grupos.has(grupoDe(c))), ...claves])];
}

const DUREZA: TipoRunning[] = ['suave', 'larga', 'duro'];

/** Junta los entrenos de una misma app y día: dos carreras suman. */
function juntar(es: Entreno[]): Pick<Entreno, 'running' | 'fuerza' | 'boxeo'> {
  const runs = es.flatMap((e) => (e.running ? [e.running] : []));
  const fuerzas = es.flatMap((e) => (e.fuerza ? [e.fuerza] : []));
  const box = es.flatMap((e) => (e.boxeo ? [e.boxeo] : []));
  const out: Pick<Entreno, 'running' | 'fuerza' | 'boxeo'> = {};
  if (box.length) {
    // Manda el tipo al que se dedica más tiempo.
    const tipo = [...box].sort((a, b) => b.minutos - a.minutos).find((b) => b.tipo)?.tipo;
    const intensidad = (['dura', 'media', 'suave'] as const).find((i) => box.some((b) => b.intensidad === i));
    const kcal = box.every((b) => b.kcalReloj) ? box.reduce((s, b) => s + b.kcalReloj!, 0) : 0;
    out.boxeo = { minutos: Math.min(RANGOS.minutos[1], box.reduce((s, b) => s + b.minutos, 0)), ...(tipo ? { tipo } : {}), ...(intensidad ? { intensidad } : {}), ...(kcal ? { kcalReloj: kcal } : {}) };
  }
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
  } else if (es.some((e) => e.fuerza === null)) out.fuerza = null;
  return out;
}

const iguales = (a: Carga, b: Carga) => JSON.stringify(normalizarCarga(a)) === JSON.stringify(normalizarCarga(b));

/** Un cambio por día en el que lo de fuera no coincide con el plan. */
export function proponer(plan: Pick<Plan, 'semana' | 'dias' | 'entrenosVistos'>, entrenos: readonly Entreno[], hoy: string): Propuesta[] {
  const vistos = new Set(plan.entrenosVistos);
  const grupos = new Map<string, Entreno[]>();
  for (const e of entrenos) {
    if (e.fecha < sumarDias(hoy, -ATRAS) || e.fecha > sumarDias(hoy, ADELANTE)) continue;
    // Lo previsto que ya pasó, o lo hecho en el futuro, no dice nada.
    if (e.hecho ? e.fecha > hoy : e.fecha < hoy) continue;
    const g = grupoDe(claveDe(e));
    grupos.set(g, [...(grupos.get(g) ?? []), e]);
  }
  const porDia = new Map<string, Entreno[]>();
  for (const es of grupos.values()) {
    // Si llega algo nuevo de una app, se mira todo lo suyo de ese día: una segunda sesión se suma a la primera.
    if (es[0].origen !== 'garmin' && es.every((e) => vistos.has(claveDe(e)))) continue;
    porDia.set(es[0].fecha, [...(porDia.get(es[0].fecha) ?? []), ...es]);
  }
  const out: Propuesta[] = [];
  for (const [fecha, todos] of [...porDia].sort(([a], [b]) => a.localeCompare(b))) {
    const antes = normalizarCarga(cargaDe(plan, fecha));
    const despues: Carga = { ...antes };
    const origenes: Origen[] = [];
    // Garmin va al final: si trae el mismo entreno, manda lo medido por el reloj.
    for (const origen of ['dominada', 'zancada', 'boxe', 'garmin'] as const) {
      const suyos = todos.filter((e) => e.origen === origen);
      if (!suyos.length) continue;
      const hechos = suyos.filter((e) => e.hecho);
      const { running, fuerza, boxeo } = juntar(hechos.length ? hechos : suyos);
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
      if (fuerza === null) despues.fuerza = null;
      else if (fuerza) {
        const f = despues.fuerza;
        despues.fuerza = { minutos: fuerza.estimado && f ? f.minutos : fuerza.minutos, intensidad: fuerza.intensidad ?? f?.intensidad ?? 'media' };
      }
      if (boxeo) {
        const b = despues.boxeo;
        despues.boxeo = { tipo: boxeo.tipo ?? b?.tipo ?? 'sombra', minutos: boxeo.minutos, intensidad: boxeo.intensidad ?? b?.intensidad ?? 'media', ...(boxeo.kcalReloj ? { kcalReloj: boxeo.kcalReloj } : {}) };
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
    entrenosVistos: verAvisos(plan.entrenosVistos, ps.flatMap((p) => p.claves)),
  };
}

/** Cambia un día a mano (`null` = volver a la semana tipo). Manda sobre lo que ya hubieran dicho las otras apps. */
export function fijarDia(plan: Plan, fecha: string, carga: Carga | null, entrenos: readonly Entreno[]): Plan {
  const { [fecha]: _, ...dias } = plan.dias;
  return {
    ...plan,
    dias: carga ? { ...dias, [fecha]: carga } : dias,
    entrenosVistos: verAvisos(plan.entrenosVistos, entrenos.filter((e) => e.fecha === fecha && e.origen !== 'garmin').map(claveDe)),
  };
}

/* ---------- Garmin Connect ---------- */

/** Filas de un CSV, con comillas y separador «,» o «;». */
export function filas(texto: string, separador?: string): string[][] {
  const t = texto.replace(/^\uFEFF/, '');
  const cabecera = t.split(/\r?\n/, 1)[0];
  const sep = separador ?? (cabecera.split(';').length > cabecera.split(',').length ? ';' : ',');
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
const BOXEO = /\b(kick)?box(ing|eo)\b/;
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
  /** Filas de running, fuerza o boxeo a las que les falta algo. */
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
    const boxea = BOXEO.test(tipo);
    if (!corre && !boxea && !FUERZA.test(tipo)) { out.otros++; continue; }
    const fecha = de('fecha').slice(0, 10);
    const km = uno(Math.min(numero(de('distancia')), RANGOS.km[1]));
    const kcal = Math.min(entero(de('kcal')), 10000);
    const min = Math.min(minutos(de('tiempo')), RANGOS.minutos[1]);
    if (!esFecha(fecha) || (corre ? !km && !kcal : !min)) { out.dudosas++; continue; }
    out.entrenos.push({ fecha, origen: 'garmin', hecho: true, ...(corre ? { running: { km, ...(kcal ? { kcalReloj: kcal } : {}) } } : boxea ? { boxeo: { minutos: min, ...(kcal ? { kcalReloj: kcal } : {}) } } : { fuerza: { minutos: min } }) });
  }
  return out;
}

/* ---------- La semana común: lo que Plato devuelve a Dominada y a Zancada ---------- */

export type Carrera = 'no' | 'suave' | 'dura' | 'larga';
/** Qué carrera hay ese día en el plan. Una suave muy larga cuenta como larga. */
export function carreraDe(plan: Pick<Plan, 'semana' | 'dias'>, dia: string): Carrera {
  const c = cargaDe(plan, dia);
  if (!c.running) return 'no';
  if (c.running.tipo === 'duro') return 'dura';
  return tipoDia(c) === 'duro' ? 'larga' : 'suave';
}
const exigente = (c: Carrera) => c === 'dura' || c === 'larga';
/** Mejor sin pierna si ese día o el siguiente hay carrera dura o larga. */
export const evitaPierna = (plan: Pick<Plan, 'semana' | 'dias'>, dia: string) =>
  exigente(carreraDe(plan, dia)) || exigente(carreraDe(plan, sumarDias(dia, 1)));

export interface Choque { fecha: string; carrera: string; tipo: Carrera }
/** Días de esta semana con pierna prevista en Dominada pegada a una carrera exigente. */
export function choques(plan: Pick<Plan, 'semana' | 'dias'>, entrenos: readonly Entreno[], hoy: string): Choque[] {
  return entrenos
    .filter((e) => e.origen === 'dominada' && !e.hecho && e.pierna && e.fecha >= hoy && e.fecha < sumarDias(hoy, 7) && evitaPierna(plan, e.fecha))
    .map((e) => {
      const carrera = exigente(carreraDe(plan, e.fecha)) ? e.fecha : sumarDias(e.fecha, 1);
      return { fecha: e.fecha, carrera, tipo: carreraDe(plan, carrera) };
    })
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
}

export type Semana = Sobre<Array<{ fecha: string; deficit: boolean; carrera: Carrera; evita_pierna: boolean; pierna_dura: boolean }>>;

/** Desde ayer y dos semanas adelante. Sin peso, calorías ni el motivo de nada. */
export function crearSemana(plan: Plan, entrenos: readonly Entreno[], pesajes: ReadonlyArray<{ weight: number; date: number }>, hoy: string, generado: string, version: string): Semana | null {
  const { perfil } = plan;
  if (!perfil) return null;
  const dura = new Set(entrenos.filter((e) => e.hecho && e.pierna === 'dura').map((e) => e.fecha));
  const datos = Array.from({ length: ADELANTE + 1 }, (_, i) => {
    const fecha = sumarDias(hoy, i - 1);
    const { pasos } = objetivoDe(plan, perfil, fecha, pesajes);
    const recorte = pasos.some((p) => p.clave === 'objetivo' && p.kcal < 0);
    const neto = pasos.reduce((t, p) => (['objetivo', 'ajuste', 'minimo'].includes(p.clave) ? t + p.kcal : t), 0);
    return { fecha, deficit: recorte && neto < 0, carrera: carreraDe(plan, fecha), evita_pierna: evitaPierna(plan, fecha), pierna_dura: dura.has(fecha) };
  });
  return { esquema: SEMANA, origen: 'plato', versionApp: version, generado, desde: datos[0].fecha, hasta: datos.at(-1)!.fecha, datos };
}
