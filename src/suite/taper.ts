/*
 * Plato ↔ Táper: la orden que sale, el menú que vuelve, si cumple y cómo se renegocia.
 * Funciones puras: sin pantalla, sin almacenamiento y sin reloj.
 * En la orden no viajan ni el peso ni el motivo de nada: solo lo que hay que cocinar y lo que no puede llevar.
 */
import { sumarDias } from '@/plan/ajuste';
import { cargaDe, diaSemana, esFecha, objetivoDe, type ObjetivoDia, type TipoDia } from '@/plan/calculo';
import { ALERGENOS } from '@/data/alergenos';
import type { Perfil, Plan } from '@/plan/tipos';
import type { Sobre } from './buzon';

export const ORDEN = 'plato.orden.v1';
export const MENU = 'taper.menu.v1';
export const DIAS_ORDEN = 14;
export const RONDAS_MAX = 3;

export type Momento = 'desayuno' | 'almuerzo' | 'comida' | 'merienda' | 'cena';
/** Parte del día (energía y dinero) que le toca a cada comida. Suma 1. */
export const CUOTA: Record<Momento, number> = { desayuno: 0.15, almuerzo: 0.075, comida: 0.35, merienda: 0.075, cena: 0.35 };
const MOMENTOS = Object.keys(CUOTA) as Momento[];
const PRINCIPALES = ['comida', 'cena'] as const;

export interface ComidaOrden {
  momento: 'comida' | 'cena';
  taper: boolean;
  kcal: number;
  proteina_g: number;
  /** No se rebaja nunca, tampoco al renegociar. */
  proteina_min_g: number;
  hidratos_g: number;
  grasa_g: number;
  coste_max_eur: number | null;
}
export interface DiaOrden {
  fecha: string;
  tipo: TipoDia;
  kcal: number;
  proteina_g: number;
  hidratos_g: number;
  grasa_g: number;
  comidas: ComidaOrden[];
  notas: string[];
}
export interface DatosOrden {
  /** 1 = primera petición; sube con cada renegociación. */
  ronda: number;
  dias: DiaOrden[];
  presupuesto: { semana_eur: number | null };
  excluidos: string[];
  cocina: { minutos_dia: number };
  tapers_fuera: string[];
  prioridad: string[];
  /** Fuentes de proteína que conviene usar más para abaratar. Vacío = sin preferencia. */
  proteina_barata: string[];
}
export type Orden = Sobre<DatosOrden>;

export interface PlatoMenu {
  momento: Momento;
  receta: string;
  nombre: string;
  taper: boolean;
  raciones: number;
  kcal: number;
  proteina_g: number;
  hidratos_g: number;
  grasa_g: number;
  coste_eur: number;
  /** Lo excluido en la orden que lleva este plato. */
  excluidos: string[];
}
export interface DatosMenu {
  /** `generado` de la orden a la que responde. */
  orden: string;
  dias: Array<{ fecha: string; platos: PlatoMenu[] }>;
  compra: Array<{ producto: string; cantidad: number; unidad: string; coste_eur: number }>;
  /** Comidas ya pasadas. Desde Táper 132; antes, vacío. */
  comido: Comido[];
  /** Compras hechas, de la más reciente a la más antigua. Desde Táper 132. */
  compras: Compra[];
}
/** `otra`: no se comió lo previsto y Táper no sabe qué fue. */
export type Comido = { fecha: string; momento: Momento } & ({ estado: 'otra' } | { estado: 'comido'; plato: PlatoMenu });
/** `coste_eur` solo si hay ticket. Es la compra de toda la casa. */
export interface Compra { fecha: string; coste_eur: number | null; productos: string[] }
export type Menu = Sobre<DatosMenu>;

const eur = (n: number) => Math.round(n * 100) / 100;
const NOTA: Record<TipoDia, string | null> = {
  descanso: null,
  fuerza: 'Día de fuerza: reparte la proteína entre todas las comidas',
  suave: 'Día de running suave: algo más de hidratos',
  duro: 'Día duro o de tirada larga: hidratos altos y nada pesado antes de correr',
};

function comidaOrden(o: ObjetivoDia, momento: 'comida' | 'cena', taper: boolean, semana: number | null): ComidaOrden {
  const c = CUOTA[momento];
  return {
    momento,
    taper,
    kcal: Math.round((o.kcal * c) / 10) * 10,
    proteina_g: Math.max(o.proteinaComida, Math.round(o.proteina * c)),
    proteina_min_g: o.proteinaComida,
    hidratos_g: Math.round(o.hidratos * c),
    grasa_g: Math.round(o.grasa * c),
    coste_max_eur: semana === null ? null : eur((semana / 7) * c),
  };
}

const sinRepetir = (l: string[]) => [...new Map(l.map((x) => [x.toLowerCase(), x])).values()];

export function crearOrden(
  plan: Plan, perfil: Perfil, pesajes: ReadonlyArray<{ weight: number; date: number }>, hoy: string, generado: string, version: string,
): Orden {
  const semana = perfil.presupuestoSemana > 0 ? perfil.presupuestoSemana : null;
  const fechas = Array.from({ length: DIAS_ORDEN }, (_, i) => sumarDias(hoy, i));
  const dias = fechas.map((fecha): DiaOrden => {
    const o = objetivoDe(plan, perfil, fecha, pesajes);
    const taper = perfil.diasTaper.includes(diaSemana(fecha));
    const carga = cargaDe(plan, fecha);
    const sesiones = [carga.running && 'running', carga.fuerza && 'fuerza', carga.boxeo && 'boxeo'].filter(Boolean);
    const soloBoxeo = carga.boxeo && sesiones.length === 1;
    const notas = [soloBoxeo ? 'Día de boxeo: nada pesado antes de entrenar' : NOTA[o.tipo], sesiones.length > 1 ? `Varias sesiones: ${sesiones.join(' y ')}` : null];
    return {
      fecha, tipo: o.tipo, kcal: o.kcal, proteina_g: o.proteina, hidratos_g: o.hidratos, grasa_g: o.grasa,
      comidas: PRINCIPALES.map((m) => comidaOrden(o, m, taper && m === 'comida', semana)),
      notas: notas.filter((n): n is string => !!n),
    };
  });
  return {
    esquema: ORDEN, origen: 'plato', versionApp: version, generado, desde: fechas[0], hasta: fechas[DIAS_ORDEN - 1],
    datos: {
      ronda: 1,
      dias,
      presupuesto: { semana_eur: semana },
      // Táper compara cada palabra con el nombre y con los alérgenos de sus ingredientes: basta con nombrarlos.
      excluidos: sinRepetir([...perfil.alergenos.map((a) => ALERGENOS[a].toLowerCase()), ...perfil.excluidos]),
      cocina: { minutos_dia: perfil.minutosCocina },
      tapers_fuera: fechas.filter((f) => perfil.diasTaper.includes(diaSemana(f))),
      prioridad: ['proteina', 'kcal', 'coste'],
      proteina_barata: [],
    },
  };
}

/** ¿Pide lo mismo la orden enviada que la que saldría ahora? Compara solo los días que comparten. */
export function ordenAlDia(enviada: Orden, ahora: Orden): boolean {
  const { desde } = ahora;
  const pide = (o: Orden) => JSON.stringify([
    o.datos.dias.filter((d) => d.fecha >= desde && d.fecha <= enviada.hasta).map((d) => [d.fecha, d.kcal, d.proteina_g, d.hidratos_g, d.grasa_g, d.comidas.map((c) => c.taper)]),
    o.datos.presupuesto.semana_eur, o.datos.excluidos, o.datos.cocina.minutos_dia,
  ]);
  // Con menos de una semana por delante toca enviar otra.
  return enviada.hasta >= sumarDias(desde, 6) && pide(enviada) === pide(ahora);
}

/* ---------- Lo que llega ---------- */

const objeto = (v: unknown): Record<string, any> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, any>) : {});
const lista = (v: unknown, max: number): Record<string, any>[] => (Array.isArray(v) ? v.slice(0, max).map(objeto) : []);
const texto = (v: unknown, max = 120) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const numero = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, v)) : 0);

/** Lee un menú del buzón o de un archivo. `null` si no es de Táper o está roto. */
export function leerMenu(v: unknown): Menu | null {
  const o = objeto(v);
  const d = objeto(o.datos);
  if (o.esquema !== MENU || Number.isNaN(Date.parse(o.generado)) || !Array.isArray(d.dias)) return null;
  const esPlato = (p: Record<string, any>) => MOMENTOS.includes(p.momento) && !!texto(p.nombre);
  const plato = (p: Record<string, any>): PlatoMenu => ({
    momento: p.momento, receta: texto(p.receta), nombre: texto(p.nombre), taper: p.taper === true,
    raciones: numero(p.raciones, 10), kcal: numero(p.kcal, 5000), proteina_g: numero(p.proteina_g, 500),
    hidratos_g: numero(p.hidratos_g, 1000), grasa_g: numero(p.grasa_g, 500), coste_eur: numero(p.coste_eur, 500),
    excluidos: (Array.isArray(p.excluidos) ? p.excluidos : []).map((e: unknown) => texto(e)).filter(Boolean).slice(0, 20),
  });
  const dias = lista(d.dias, 60).filter((x) => esFecha(x.fecha)).map((x) => ({
    fecha: x.fecha as string,
    platos: lista(x.platos, 10).filter(esPlato).map(plato).sort((a, b) => MOMENTOS.indexOf(a.momento) - MOMENTOS.indexOf(b.momento)),
  })).sort((a, b) => a.fecha.localeCompare(b.fecha));
  return {
    esquema: MENU, origen: texto(o.origen), versionApp: typeof o.versionApp === 'number' ? o.versionApp : texto(o.versionApp),
    generado: o.generado, desde: dias[0]?.fecha ?? '', hasta: dias.at(-1)?.fecha ?? '',
    datos: {
      orden: texto(d.orden),
      dias,
      compra: lista(d.compra, 300).filter((c) => texto(c.producto)).map((c) => ({
        producto: texto(c.producto), cantidad: numero(c.cantidad, 1e6), unidad: texto(c.unidad, 10), coste_eur: numero(c.coste_eur, 5000),
      })),
      comido: lista(d.comido, 200).filter((c) => esFecha(c.fecha) && MOMENTOS.includes(c.momento)).flatMap((c): Comido[] =>
        c.estado === 'otra' ? [{ fecha: c.fecha, momento: c.momento, estado: 'otra' }]
          : c.estado === 'comido' && esPlato(c) ? [{ fecha: c.fecha, momento: c.momento, estado: 'comido', plato: plato(c) }] : []),
      compras: lista(d.compras, 40).filter((c) => esFecha(c.fecha)).map((c) => ({
        fecha: c.fecha as string,
        coste_eur: typeof c.coste_eur === 'number' && Number.isFinite(c.coste_eur) && c.coste_eur > 0 ? Math.min(c.coste_eur, 5000) : null,
        productos: (Array.isArray(c.productos) ? c.productos : []).map((x: unknown) => texto(x)).filter(Boolean).slice(0, 100),
      })).sort((a, b) => b.fecha.localeCompare(a.fecha)),
    },
  };
}

/** Lee la orden que dejó el propio Plato. `null` si no hay o es de otra versión. */
export function leerOrden(v: unknown): Orden | null {
  const o = objeto(v);
  const d = objeto(o.datos);
  return o.esquema === ORDEN && esFecha(o.desde) && esFecha(o.hasta) && Array.isArray(d.dias) && Array.isArray(d.excluidos) && d.presupuesto && d.cocina ? (o as Orden) : null;
}

/* ---------- ¿Cumple? ---------- */

export type Estado = 'bien' | 'corto' | 'alto';
export interface DiaCumple {
  fecha: string;
  tipo: TipoDia;
  platos: PlatoMenu[];
  /** Comida o cena que Táper no planifica ese día (fuera, libre o vacía). */
  sinPlato: Array<'comida' | 'cena'>;
  menu: { kcal: number; proteina: number; hidratos: number; grasa: number; coste: number };
  /** Lo que tocaría en esas mismas comidas. */
  toca: { kcal: number; proteina: number; hidratos: number; grasa: number; coste: number | null };
  /** Lo que queda del día para el resto de comidas. */
  resto: { kcal: number; proteina: number };
  kcal: Estado;
  hidratos: Estado;
  proteina: Estado;
  /** Comidas principales por debajo del mínimo. */
  bajoMinimo: PlatoMenu[];
  excluidos: string[];
  cumple: boolean;
}
export interface Cumplimiento {
  dias: DiaCumple[];
  conMenu: number;
  cumplen: number;
  coste: number;
  /** Parte del presupuesto que les toca a las comidas del menú; `null` si no hay límite. */
  costeMax: number | null;
  /** Lo mismo, llevado a una semana. */
  costeSemana: number;
  costeMaxSemana: number | null;
  pasado: boolean;
  proteinaRota: number;
  excluidos: string[];
}

const TOLERANCIA = { kcal: 0.15, hidratos: 0.25, proteina: 0.1 };
const estado = (hay: number, toca: number, tol: number): Estado => (hay < toca * (1 - tol) ? 'corto' : hay > toca * (1 + tol) ? 'alto' : 'bien');

export function cumplimiento(orden: Orden, menu: Menu): Cumplimiento {
  const semana = orden.datos.presupuesto.semana_eur;
  const platosDe = new Map(menu.datos.dias.map((d) => [d.fecha, d.platos]));
  let cuotas = 0;
  const dias = orden.datos.dias.map((d): DiaCumple => {
    const platos = platosDe.get(d.fecha) ?? [];
    const suma = (k: 'kcal' | 'proteina_g' | 'hidratos_g' | 'grasa_g' | 'coste_eur') => platos.reduce((s, p) => s + p[k], 0);
    const cuota = [...new Set(platos.map((p) => p.momento))].reduce((s, m) => s + CUOTA[m], 0);
    cuotas += cuota;
    const m = { kcal: Math.round(suma('kcal')), proteina: Math.round(suma('proteina_g')), hidratos: Math.round(suma('hidratos_g')), grasa: Math.round(suma('grasa_g')), coste: eur(suma('coste_eur')) };
    const toca = {
      kcal: Math.round(d.kcal * cuota), proteina: Math.round(d.proteina_g * cuota), hidratos: Math.round(d.hidratos_g * cuota),
      grasa: Math.round(d.grasa_g * cuota), coste: semana === null ? null : eur((semana / 7) * cuota),
    };
    const minimo = new Map(d.comidas.map((c) => [c.momento as Momento, c.proteina_min_g]));
    const bajoMinimo = platos.filter((p) => p.proteina_g < (minimo.get(p.momento) ?? 0));
    const kcal = estado(m.kcal, toca.kcal, TOLERANCIA.kcal);
    const prote = estado(m.proteina, toca.proteina, TOLERANCIA.proteina);
    const excluidos = [...new Set(platos.flatMap((p) => p.excluidos))];
    return {
      fecha: d.fecha, tipo: d.tipo, platos, menu: m, toca, kcal, bajoMinimo, excluidos,
      sinPlato: PRINCIPALES.filter((x) => !platos.some((p) => p.momento === x)),
      resto: { kcal: d.kcal - m.kcal, proteina: Math.max(0, d.proteina_g - m.proteina) },
      hidratos: estado(m.hidratos, toca.hidratos, TOLERANCIA.hidratos),
      // Pasarse de proteína en una comida no es un problema.
      proteina: prote === 'alto' ? 'bien' : prote,
      cumple: platos.length > 0 && kcal === 'bien' && prote !== 'corto' && !bajoMinimo.length && !excluidos.length,
    };
  });
  const conMenu = dias.filter((d) => d.platos.length).length;
  const coste = eur(dias.reduce((s, d) => s + d.menu.coste, 0));
  const costeMax = semana === null ? null : eur((semana / 7) * cuotas);
  const aSemana = (n: number) => (conMenu ? eur((n / conMenu) * 7) : 0);
  return {
    dias, conMenu, coste, costeMax,
    cumplen: dias.filter((d) => d.cumple).length,
    costeSemana: aSemana(coste),
    costeMaxSemana: costeMax === null ? null : aSemana(costeMax),
    pasado: costeMax !== null && coste > costeMax * 1.02,
    proteinaRota: dias.reduce((s, d) => s + d.bajoMinimo.length, 0),
    excluidos: [...new Set(dias.flatMap((d) => d.excluidos))],
  };
}

/* ---------- Renegociar el precio ---------- */

export const PROTEINA_BARATA = ['huevo', 'legumbre', 'atun', 'pollo'];

/**
 * Otra orden más barata. Baja el tope por comida y mueve parte de los hidratos y la grasa
 * del menú al resto del día, donde salen baratos (avena, pan, arroz). El objetivo del día
 * y la proteína no cambian. `null` si ya no queda margen.
 */
export function renegociar(orden: Orden, c: Cumplimiento, generado: string): Orden | null {
  if (!c.pasado || c.costeMax === null || orden.datos.ronda >= RONDAS_MAX) return null;
  const apretar = Math.min(0.95, Math.max(0.6, c.costeMax / c.coste));
  const dias = orden.datos.dias.map((d) => ({
    ...d,
    comidas: d.comidas.map((x): ComidaOrden => {
      const hidratos_g = Math.round(x.hidratos_g * 0.95);
      const grasa_g = Math.round(x.grasa_g * 0.85);
      return {
        ...x,
        hidratos_g,
        grasa_g,
        kcal: Math.round((x.kcal - (x.hidratos_g - hidratos_g) * 4 - (x.grasa_g - grasa_g) * 9) / 10) * 10,
        coste_max_eur: x.coste_max_eur === null ? null : eur(x.coste_max_eur * apretar),
      };
    }),
  }));
  return { ...orden, generado, datos: { ...orden.datos, ronda: orden.datos.ronda + 1, dias, prioridad: ['proteina', 'coste', 'kcal'], proteina_barata: PROTEINA_BARATA } };
}
