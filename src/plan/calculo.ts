/*
 * Cálculo de calorías y macros de Plato según la carga de cada día.
 *
 * La fórmula del metabolismo basal (Mifflin-St Jeor) y la de la fibra (14 g por
 * 1000 kcal) están adaptadas de openCalory, src/lib/nutrition/goals.ts
 * Copyright (c) 2026 openCalory Contributors, licencia MIT (ver THIRD_PARTY_NOTICES.md).
 * El reparto por carga, los límites y las explicaciones son de Plato.
 *
 * Todo son funciones puras: sin pantalla, sin almacenamiento y sin reloj.
 */
import { AGUA_MAX, LIMITES_META } from './agua';
import { CONTORNOS, type Contornos } from './contornos';
import { leerAlergenos } from '@/data/alergenos';
import { extraDe, FACTOR_EXTRA, objetivoDeMetas, validarMetas } from './metas';
import type { Ajuste, Carga, Perfil, Plan, Regulacion, Sensacion } from './tipos';

export const REGULACION: Regulacion = {
  factorVida: 1.3,
  superavit: 7.5,
  deficit: 15,
  proteina: 1.9,
  hidratosDescanso: 3.5,
  hidratosSuave: 5,
  hidratosDuro: 6.5,
  kcalKmKg: 1,
  kcalMinFuerza: 5,
  minimoKcal: 0,
};

/** Rango permitido de cada ajuste. Nada de lo guardado o importado se sale de aquí. */
export const LIMITES: Record<keyof Regulacion, [min: number, max: number]> = {
  factorVida: [1.2, 1.7],
  superavit: [0, 15],
  deficit: [0, 20],
  proteina: [1.6, 2.2],
  hidratosDescanso: [2, 5],
  hidratosSuave: [3, 7],
  hidratosDuro: [4, 10],
  kcalKmKg: [0.8, 1.2],
  kcalMinFuerza: [2, 9],
  minimoKcal: [0, 4000],
};

/** Suelo absoluto de calorías, además del metabolismo basal. */
export const MINIMO_ABSOLUTO = { hombre: 1500, mujer: 1200 } as const;
export const EDAD_MINIMA = 18;
const IMC_BAJO = 18.5;
const GRASA_MIN_GKG = 0.8;
const GRASA_MIN_PCT = 0.2;
const GRASA_MAX_PCT = 0.35;
/** A partir de esta distancia, un día cuenta como duro aunque el ritmo sea suave. */
const KM_LARGO = 15;
const FACTOR_FUERZA = { suave: 0.8, media: 1, dura: 1.2 } as const;
/**
 * Veces que se multiplica el gasto en reposo (MET), del Compendio de actividades físicas 2024.
 * Saco: 15110 y 15113. La sombra y los pies no tienen valor propio: se usan los de la calistenia
 * (02024 y 02022) y, si es dura, el del saco general. Son estimaciones prudentes.
 */
const MET_BOXEO = { saco: { suave: 5.8, media: 5.8, dura: 7 }, sombra: { suave: 2.8, media: 3.8, dura: 5.8 }, pies: { suave: 2.8, media: 3.8, dura: 5.8 } } as const;
/** Desde estos minutos, y si no es suave, el boxeo pide hidratos como una carrera suave. */
const MIN_BOXEO_LARGO = 40;

export const SIN_CARGA: Carga = { running: null, fuerza: null };
export const semanaVacia = (): Carga[] => Array.from({ length: 7 }, () => ({ ...SIN_CARGA }));

export type TipoDia = 'descanso' | 'fuerza' | 'suave' | 'duro';

export interface Paso {
  clave: 'base' | 'running' | 'fuerza' | 'boxeo' | 'objetivo' | 'ajuste' | 'minimo';
  kcal: number;
  texto: string;
}

export interface ObjetivoDia {
  tipo: TipoDia;
  kcal: number;
  proteina: number;
  hidratos: number;
  grasa: number;
  fibra: number;
  /** Proteína mínima en cada comida principal. */
  proteinaComida: number;
  /** Suma exacta de `kcal`. */
  pasos: Paso[];
  /** Frases que explican el reparto o un límite aplicado. */
  notas: string[];
}

export function edad(nacimiento: string, dia: string): number {
  const [a, m, d] = nacimiento.split('-').map(Number);
  const [a2, m2, d2] = dia.split('-').map(Number);
  return a2 - a - (m2 < m || (m2 === m && d2 < d) ? 1 : 0);
}

export const imc = (pesoKg: number, alturaCm: number) => pesoKg / (alturaCm / 100) ** 2;

export const imcBajo = (pesoKg: number, alturaCm: number) => imc(pesoKg, alturaCm) < IMC_BAJO;
export const SIN_AJUSTE_BAJA = 'No recorto más porque tu peso ya está por debajo de lo recomendable para tu altura.';

export function metabolismoBasal(p: Pick<Perfil, 'sexo' | 'alturaCm'>, pesoKg: number, anos: number): number {
  return 10 * pesoKg + 6.25 * p.alturaCm - 5 * anos + (p.sexo === 'hombre' ? 5 : -161);
}

export function tipoDia(c: Carga): TipoDia {
  if (c.running) return c.running.tipo !== 'suave' || c.running.km >= KM_LARGO ? 'duro' : 'suave';
  if (c.boxeo && c.boxeo.intensidad !== 'suave' && c.boxeo.minutos >= MIN_BOXEO_LARGO) return 'suave';
  return c.fuerza || c.boxeo ? 'fuerza' : 'descanso';
}

/** 0 = lunes … 6 = domingo, a partir de AAAA-MM-DD. */
export function diaSemana(dia: string): number {
  const [a, m, d] = dia.split('-').map(Number);
  return (new Date(Date.UTC(a, m - 1, d)).getUTCDay() + 6) % 7;
}

export const cargaDe = (plan: Pick<Plan, 'semana' | 'dias'>, dia: string): Carga =>
  plan.dias[dia] ?? plan.semana[diaSemana(dia)] ?? SIN_CARGA;

/** Tope de la suma de todos los ajustes. */
export const limitarAjuste = (kcal: number) => Math.min(500, Math.max(-400, kcal));

/** kcal que suman ese día los ajustes aceptados hasta entonces. */
export const ajusteEn = (plan: Pick<Plan, 'ajustes'>, dia: string): number =>
  limitarAjuste(plan.ajustes.reduce((s, a) => (a.aceptado && a.fecha <= dia ? s + a.kcal : s), 0));

/** Objetivo de un día con todo lo que hay en el plan. */
export const objetivoDe = (plan: Plan, perfil: Perfil, dia: string, pesajes: ReadonlyArray<{ weight: number; date: number }>): ObjetivoDia =>
  objetivoDelDia(perfil, cargaDe(plan, dia), pesoEn(dia, pesajes, perfil), dia, ajusteEn(plan, dia));

const r10 = (n: number) => Math.round(n / 10) * 10;
const es = (n: number, dec = 1) => String(Math.round(n * 10 ** dec) / 10 ** dec).replace('.', ',');

export function objetivoDelDia(perfil: Perfil, carga: Carga, pesoKg: number, dia: string, ajuste = 0): ObjetivoDia {
  const g = perfil.regulacion;
  const notas: string[] = [];
  const basal = metabolismoBasal(perfil, pesoKg, edad(perfil.nacimiento, dia));
  const pasos: Paso[] = [{
    clave: 'base',
    kcal: r10(basal * g.factorVida),
    texto: `Tu cuerpo en reposo (${Math.round(basal)} kcal) × ${es(g.factorVida, 2)} por la vida diaria, sin contar el ejercicio`,
  }];

  const { running, fuerza, boxeo } = carga;
  if (running) {
    const reloj = running.kcalReloj && running.kcalReloj > 0 ? running.kcalReloj : 0;
    pasos.push({
      clave: 'running',
      kcal: r10(reloj || running.km * pesoKg * g.kcalKmKg),
      texto: reloj ? 'Gasto que marca tu reloj' : `${es(running.km)} km × ${es(pesoKg)} kg`,
    });
  }
  if (fuerza) {
    pasos.push({
      clave: 'fuerza',
      kcal: r10(fuerza.minutos * g.kcalMinFuerza * FACTOR_FUERZA[fuerza.intensidad]),
      texto: `${fuerza.minutos} min de fuerza, intensidad ${fuerza.intensidad}`,
    });
  }
  if (boxeo) {
    // Se resta 1 porque el gasto en reposo ya está en la base.
    pasos.push({
      clave: 'boxeo',
      kcal: r10(boxeo.kcalReloj || ((MET_BOXEO[boxeo.tipo][boxeo.intensidad] - 1) * pesoKg * boxeo.minutos) / 60),
      texto: boxeo.kcalReloj ? 'Gasto que marca tu reloj' : `${boxeo.minutos} min de ${boxeo.tipo}, intensidad ${boxeo.intensidad}. Es una estimación`,
    });
  }

  const gasto = pasos.reduce((s, p) => s + p.kcal, 0);
  const flaco = imcBajo(pesoKg, perfil.alturaCm);
  if (perfil.objetivo === 'musculo' && g.superavit > 0) {
    // Con obesidad, una etapa de volumen no tiene sentido: se queda en el extra normal.
    const clase = extraDe(perfil) === 'volumen' && imc(pesoKg, perfil.alturaCm) >= 30 ? 'normal' : extraDe(perfil);
    const extra = Math.min(LIMITES.superavit[1], g.superavit * FACTOR_EXTRA[clase]);
    pasos.push({ clave: 'objetivo', kcal: r10(gasto * extra / 100), texto: `Un ${es(extra)} % más para ganar ${{ suave: 'algo de músculo y seguir ligero', normal: 'músculo sin acumular mucha grasa', volumen: 'volumen' }[clase]}` });
  } else if (perfil.objetivo === 'grasa') {
    if (perfil.avisoSalud) notas.push('No aplico déficit porque marcaste una condición de salud: eso debe decidirlo un profesional sanitario.');
    else if (flaco) notas.push('No aplico déficit porque tu peso ya está por debajo de lo recomendable para tu altura.');
    else if (g.deficit > 0) {
      pasos.push({ clave: 'objetivo', kcal: -r10(gasto * Math.min(20, g.deficit) / 100), texto: `Un ${es(Math.min(20, g.deficit))} % menos para perder grasa sin perder músculo` });
    }
  }

  // Un ajuste a la baja es un recorte más: tampoco se aplica con aviso de salud o peso bajo.
  const cambio = ajuste < 0 && (perfil.avisoSalud || flaco) ? 0 : ajuste;
  if (cambio) pasos.push({ clave: 'ajuste', kcal: cambio, texto: 'Cambio que aceptaste al ver cómo evoluciona tu peso' });

  let kcal = pasos.reduce((s, p) => s + p.kcal, 0);
  const suelo = Math.ceil(Math.max(basal, MINIMO_ABSOLUTO[perfil.sexo], g.minimoKcal) / 10) * 10;
  if (kcal < suelo) {
    pasos.push({ clave: 'minimo', kcal: suelo - kcal, texto: `Subo hasta tu mínimo seguro de ${suelo} kcal` });
    kcal = suelo;
  }

  // Con IMC > 30 los g/kg se calculan con el peso que daría IMC 30: la grasa corporal no pide más proteína.
  const pesoRef = Math.min(pesoKg, 30 * (perfil.alturaCm / 100) ** 2);
  const proteina = Math.round(pesoRef * g.proteina);
  const tipo = tipoDia(carga);
  const gkg = tipo === 'duro' ? g.hidratosDuro : tipo === 'suave' ? g.hidratosSuave : g.hidratosDescanso + (tipo === 'fuerza' ? 0.5 : 0);

  const resto = Math.max(0, kcal - proteina * 4);
  const grasaMin = Math.min(resto, Math.max(pesoRef * GRASA_MIN_GKG * 9, kcal * GRASA_MIN_PCT));
  const grasaMax = Math.max(grasaMin, kcal * GRASA_MAX_PCT);
  // El ajuste va entero a hidratos; la grasa solo se mueve si los hidratos no pueden.
  const pedidos = Math.max(0, pesoRef * gkg * 4 + cambio);
  const grasaKcal = Math.min(grasaMax, Math.max(grasaMin, resto - pedidos));
  const hidratosKcal = resto - grasaKcal;
  if (hidratosKcal < pedidos - 40) notas.push(`Las calorías de hoy no dan para ${es(gkg)} g/kg de hidratos: bajo los hidratos y mantengo la proteína y la grasa mínima.`);
  else if (hidratosKcal > pedidos + 40) notas.push('La grasa ya está en su máximo, así que el resto de la energía va a hidratos.');

  return {
    tipo,
    kcal,
    proteina,
    hidratos: Math.round(hidratosKcal / 4),
    grasa: Math.round(grasaKcal / 9),
    fibra: Math.min(50, Math.max(25, Math.round((kcal / 1000) * 14))),
    proteinaComida: Math.round(pesoRef * 0.35),
    pasos,
    notas,
  };
}

/** Último pesaje hasta el final de ese día; si no hay, el peso de la configuración. */
export function pesoEn(dia: string, pesajes: ReadonlyArray<{ weight: number; date: number }>, perfil: Perfil): number {
  const [a, m, d] = dia.split('-').map(Number);
  const fin = new Date(a, m - 1, d + 1).getTime();
  let mejor: { weight: number; date: number } | undefined;
  for (const p of pesajes) if (p.date < fin && p.weight > 0 && (!mejor || p.date > mejor.date)) mejor = p;
  return mejor?.weight ?? perfil.pesoKg;
}

/* ---------- Validación ---------- */

export const RANGOS = { alturaCm: [130, 230], pesoKg: [35, 250], km: [0, 100], minutos: [0, 300] } as const;

/** Errores de la configuración, en español y por campo. Vacío = válida. */
export function erroresPerfil(p: Partial<Perfil>, hoy: string): Partial<Record<keyof Perfil, string>> {
  const e: Partial<Record<keyof Perfil, string>> = {};
  const fuera = (n: unknown, [min, max]: readonly [number, number]) => typeof n !== 'number' || !Number.isFinite(n) || n < min || n > max;
  if (!p.sexo) e.sexo = 'Elige una opción: la fórmula del gasto en reposo lo necesita.';
  if (!esFecha(p.nacimiento)) e.nacimiento = 'Escribe tu fecha de nacimiento.';
  else {
    const anos = edad(p.nacimiento, hoy);
    if (anos < EDAD_MINIMA) e.nacimiento = 'Plato es solo para mayores de 18 años.';
    else if (anos > 100) e.nacimiento = 'Revisa la fecha de nacimiento.';
  }
  if (fuera(p.alturaCm, RANGOS.alturaCm)) e.alturaCm = 'La altura va en centímetros, entre 130 y 230.';
  if (fuera(p.pesoKg, RANGOS.pesoKg)) e.pesoKg = 'El peso va en kilos, entre 35 y 250.';
  if (p.pesoObjetivoKg !== undefined) {
    if (fuera(p.pesoObjetivoKg, RANGOS.pesoKg)) e.pesoObjetivoKg = 'El peso va en kilos, entre 35 y 250.';
    else if (!e.alturaCm && imc(p.pesoObjetivoKg, p.alturaCm!) < IMC_BAJO) e.pesoObjetivoKg = 'Ese peso está por debajo de lo recomendable para tu altura.';
  }
  if (p.fechaMeta && !esFecha(p.fechaMeta)) e.fechaMeta = 'Revisa la fecha.';
  if (fuera(p.presupuestoSemana, [0, 2000])) e.presupuestoSemana = 'Escribe un importe en euros, o 0 si no quieres límite.';
  if (fuera(p.minutosCocina, [0, 300])) e.minutosCocina = 'Escribe los minutos, entre 0 y 300.';
  return e;
}

export function esFecha(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const f = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(f.getTime()) && f.toISOString().slice(0, 10) === v;
}

const objeto = (v: unknown): Record<string, any> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, any>) : {});
const entre = (v: unknown, [min, max]: readonly [number, number], def: number) => {
  const n = typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};

export function normalizarCarga(v: unknown): Carga {
  const { running: r, fuerza: f, boxeo: b } = objeto(v);
  const minBoxeo = entre(b?.minutos, RANGOS.minutos, 0);
  const relojBoxeo = entre(b?.kcalReloj, [0, 10000], 0);
  const km = entre(r?.km, RANGOS.km, 0);
  const minutos = entre(f?.minutos, RANGOS.minutos, 0);
  const kcalReloj = entre(r?.kcalReloj, [0, 10000], 0);
  return {
    running: r && (km > 0 || kcalReloj > 0)
      ? { tipo: ['suave', 'duro', 'larga'].includes(r.tipo) ? r.tipo : 'suave', km, ...(kcalReloj > 0 ? { kcalReloj } : {}) }
      : null,
    fuerza: f && minutos > 0 ? { minutos, intensidad: ['suave', 'media', 'dura'].includes(f.intensidad) ? f.intensidad : 'media' } : null,
    ...(b && minBoxeo > 0 ? { boxeo: {
      tipo: ['sombra', 'pies', 'saco'].includes(b.tipo) ? b.tipo : 'sombra', minutos: minBoxeo, intensidad: ['suave', 'media', 'dura'].includes(b.intensidad) ? b.intensidad : 'media',
      ...(relojBoxeo > 0 ? { kcalReloj: relojBoxeo } : {}),
    } } : {}),
  };
}

export function normalizarRegulacion(v: unknown): Regulacion {
  const o = objeto(v);
  const out = { ...REGULACION };
  for (const k of Object.keys(REGULACION) as (keyof Regulacion)[]) out[k] = entre(o[k], LIMITES[k], REGULACION[k]);
  return out;
}

/** Convierte cualquier cosa leída del móvil o de una copia en un plan válido. */
export function normalizarPlan(v: unknown, hoy: string): Plan {
  const o = objeto(v);
  const p = objeto(o.perfil);
  const metas = validarMetas(p.metas);
  const metaTexto = typeof p.metaTexto === 'string' ? p.metaTexto.trim().slice(0, 300) : '';
  const perfil: Perfil = {
    // Con metas, la energía sale siempre de ellas: una copia no puede traer las dos cosas en desacuerdo.
    objetivo: metas.length ? objetivoDeMetas(metas) : ['musculo', 'mantener', 'grasa'].includes(p.objetivo) ? p.objetivo : 'mantener',
    ...(metas.length ? { metas } : {}),
    ...(metaTexto ? { metaTexto } : {}),
    ...(esFecha(p.metaDesde) ? { metaDesde: p.metaDesde } : {}),
    sexo: p.sexo,
    nacimiento: p.nacimiento,
    alturaCm: p.alturaCm,
    pesoKg: p.pesoKg,
    ...(typeof p.pesoObjetivoKg === 'number' ? { pesoObjetivoKg: p.pesoObjetivoKg } : {}),
    ...(esFecha(p.fechaMeta) ? { fechaMeta: p.fechaMeta } : {}),
    presupuestoSemana: entre(p.presupuestoSemana, [0, 2000], 0),
    excluidos: Array.isArray(p.excluidos) ? p.excluidos.filter((x: unknown): x is string => typeof x === 'string' && !!x.trim()).slice(0, 100) : [],
    alergenos: leerAlergenos(p.alergenos),
    minutosCocina: entre(p.minutosCocina, [0, 300], 30),
    diasTaper: Array.isArray(p.diasTaper) ? [...new Set<number>(p.diasTaper.filter((d: unknown) => Number.isInteger(d) && (d as number) >= 0 && (d as number) < 7))].sort() : [],
    avisoSalud: p.avisoSalud === true,
    regulacion: normalizarRegulacion(p.regulacion),
  };
  const sexoOk = perfil.sexo === 'hombre' || perfil.sexo === 'mujer';
  const valido = sexoOk && Object.keys(erroresPerfil(perfil, hoy)).length === 0;
  const semana = Array.isArray(o.semana) ? o.semana : [];
  const dias: Record<string, Carga> = {};
  for (const [dia, c] of Object.entries(objeto(o.dias))) if (esFecha(dia)) dias[dia] = normalizarCarga(c);
  const sensaciones: Record<string, Sensacion> = {};
  const nota = (x: unknown) => (Number.isInteger(x) && (x as number) >= 1 && (x as number) <= 5 ? (x as number) : undefined);
  for (const [dia, s] of Object.entries(objeto(o.sensaciones))) {
    const hambre = nota(objeto(s).hambre);
    const energia = nota(objeto(s).energia);
    const agilidad = nota(objeto(s).agilidad);
    const elasticidad = nota(objeto(s).elasticidad);
    if (esFecha(dia) && (hambre || energia || agilidad || elasticidad)) sensaciones[dia] = { ...(hambre ? { hambre } : {}), ...(energia ? { energia } : {}), ...(agilidad ? { agilidad } : {}), ...(elasticidad ? { elasticidad } : {}) };
  }
  const cintura: Record<string, number> = {};
  for (const [dia, cm] of Object.entries(objeto(o.cintura))) {
    if (esFecha(dia) && typeof cm === 'number' && cm >= 40 && cm <= 200) cintura[dia] = Math.round(cm * 10) / 10;
  }
  const contornos: Contornos = {};
  for (const [dia, c] of Object.entries(objeto(o.contornos))) {
    const buenos = CONTORNOS.flatMap(({ id, limites: [min, max] }) => {
      const cm = objeto(c)[id];
      return typeof cm === 'number' && cm >= min && cm <= max ? [[id, Math.round(cm * 10) / 10]] : [];
    });
    if (esFecha(dia) && buenos.length) contornos[dia] = Object.fromEntries(buenos);
  }
  const agua: Record<string, number> = {};
  for (const [dia, ml] of Object.entries(objeto(o.agua))) {
    if (esFecha(dia) && typeof ml === 'number' && ml > 0 && ml <= AGUA_MAX) agua[dia] = Math.round(ml);
  }
  const aguaMeta = typeof o.aguaMeta === 'number' && o.aguaMeta >= LIMITES_META[0] && o.aguaMeta <= LIMITES_META[1] ? Math.round(o.aguaMeta) : undefined;
  const ajustes = (Array.isArray(o.ajustes) ? o.ajustes : [])
    .map(objeto)
    .filter((a) => esFecha(a.fecha) && Number.isFinite(a.kcal))
    .map((a): Ajuste => ({ fecha: a.fecha, kcal: Math.round(entre(a.kcal, [-900, 900], 0)), aceptado: a.aceptado === true, motivo: typeof a.motivo === 'string' ? a.motivo.slice(0, 500) : '' }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  // Claves que empiezan por su fecha.
  const recientes = (l: unknown) => (Array.isArray(l)
    ? [...new Set(l.filter((x: unknown): x is string => typeof x === 'string' && x.length < 200 && esFecha(x.slice(0, 10)) && Date.parse(x.slice(0, 10)) > Date.parse(hoy) - 60 * 86_400_000))]
    : []);
  return {
    perfil: valido ? perfil : null,
    semana: Array.from({ length: 7 }, (_, i) => normalizarCarga(semana[i])),
    dias,
    sensaciones,
    cintura,
    contornos,
    agua,
    ...(aguaMeta ? { aguaMeta } : {}),
    ajustes,
    favoritos: Array.isArray(o.favoritos) ? [...new Set(o.favoritos.filter((x: unknown): x is string => typeof x === 'string' && !!x))] : [],
    // Solo hacen falta mientras el entreno se puede proponer; así la lista no crece.
    entrenosVistos: recientes(o.entrenosVistos),
    entrenosSolos: o.entrenosSolos === true,
    comidosVistos: recientes(o.comidosVistos),
    cerrados: recientes(o.cerrados),
    desde: esFecha(o.desde) ? o.desde : '',
  };
}
