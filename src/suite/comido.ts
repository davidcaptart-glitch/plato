/*
 * Comer sin apuntar: lo que Táper sabe que has comido pasa al diario solo. En Plato se añade lo
 * que comes fuera del menú. Funciones puras; quien las usa es hooks/comido.ts.
 */
import { alergenosDeTaper } from '@/data/alergenos';
import type { Entry, MealType } from '@/data/types';
import { sumarDias } from '@/plan/ajuste';
import type { Comido, Momento, PlatoMenu } from './taper';

export const EN_DIARIO: Record<Momento, MealType> = { desayuno: 'breakfast', almuerzo: 'snack', comida: 'lunch', merienda: 'snack', cena: 'dinner' };
const ORDEN: Momento[] = ['desayuno', 'almuerzo', 'comida', 'merienda', 'cena'];
/** Días hacia atrás que se miran. */
export const ATRAS_COMIDO = 14;

const PREFIJO = 'taper-';
const idDe = (c: { fecha: string; momento: string }) => `${PREFIJO}${c.fecha}-${c.momento}`;
export const claveComido = (c: { fecha: string; momento: string }) => `${c.fecha}|${c.momento}`;
export const esDeTaper = (e: Entry) => e.id.startsWith(PREFIJO);

function entrada(c: { fecha: string; momento: Momento; plato: PlatoMenu }): Entry {
  const [a, m, d] = c.fecha.split('-').map(Number);
  // La hora solo ordena las comidas dentro del día.
  const t = new Date(a, m - 1, d, 8 + ORDEN.indexOf(c.momento) * 3).getTime();
  const { plato: p } = c;
  return {
    id: idDe(c), day: c.fecha, mealType: EN_DIARIO[c.momento], position: t, createdAt: t,
    // En % del plato: así media ración se corrige sin saber los gramos.
    item: {
      id: idDe(c), foodId: `taper:${p.receta}`, name: p.nombre, servingSize: 100, servingUnit: '%', calories: p.kcal, protein: p.proteina_g, carbs: p.hidratos_g, fat: p.grasa_g,
      fiber: 0, sugar: 0, sodium: 0, sinDato: ['fiber', 'sugar', 'sodium'], alergenos: alergenosDeTaper(p.excluidos), price: p.coste_eur, currency: 'EUR',
    },
  };
}

export interface Pase { guardar: Entry[]; quitar: Entry[]; vistos: string[] }
/**
 * Qué cambia en el diario. `vistos` recuerda lo ya pasado: si lo borras a mano, no vuelve.
 * La primera vez solo cuenta desde ayer, para no mezclarse con lo que ya hubieras apuntado.
 */
export function pasarComido(comido: readonly Comido[], vistos: readonly string[], diario: readonly Entry[], hoy: string): Pase | null {
  const ya = new Set(vistos);
  const primera = !vistos.length;
  const out: Pase = { guardar: [], quitar: [], vistos: [] };
  for (const c of comido) {
    if (c.fecha > hoy || c.fecha < sumarDias(hoy, -ATRAS_COMIDO)) continue;
    const clave = claveComido(c);
    const puesta = diario.find((e) => e.id === idDe(c));
    if (c.estado === 'otra') {
      // En Táper has corregido que no lo comiste.
      if (puesta) out.quitar.push(puesta);
      ya.delete(clave);
    } else if (!ya.has(clave)) {
      ya.add(clave);
      const foodId = `taper:${c.plato.receta}`;
      const apuntado = diario.some((e) => e.day === c.fecha && e.mealType === EN_DIARIO[c.momento] && e.item.foodId === foodId);
      if (!apuntado && !(primera && c.fecha < sumarDias(hoy, -1))) out.guardar.push(entrada(c));
    } else if (puesta && puesta.item.foodId !== `taper:${c.plato.receta}`) out.guardar.push(entrada(c));
  }
  out.vistos = [...ya];
  const igual = out.vistos.length === vistos.length && out.vistos.every((v) => vistos.includes(v));
  return out.guardar.length || out.quitar.length || !igual ? out : null;
}

/**
 * Días en los que solo está lo de Táper y no has dicho si comiste algo más. Con medio día apuntado
 * parecería que comes poco, así que no cuentan para juzgar tus calorías.
 */
export function sinCerrar(diario: readonly Entry[], cerrados: readonly string[]): Set<string> {
  const deTaper = new Set(diario.filter(esDeTaper).map((e) => e.day));
  for (const e of diario) if (!esDeTaper(e)) deTaper.delete(e.day);
  for (const d of cerrados) deTaper.delete(d);
  return deTaper;
}
