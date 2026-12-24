/*
 * Tendencia del peso y ajuste semanal de las calorías.
 *
 * La media exponencial del peso y el gasto observado (lo comido menos lo que ha
 * cambiado el peso, a 7700 kcal/kg) están adaptados de openCalory,
 * src/lib/nutrition/adaptive-tdee.ts
 * Copyright (c) 2026 openCalory Contributors, licencia MIT (ver THIRD_PARTY_NOTICES.md).
 *
 * Diferencias: el ritmo sale de una recta de mínimos cuadrados y no de la media
 * exponencial, que va con retraso y al principio enseña la mitad del cambio real.
 * Y Plato solo propone: compara con el ritmo que buscas, explica y espera tu sí.
 */
import { ajusteEn, imcBajo, limitarAjuste, objetivoDe, SIN_AJUSTE_BAJA } from './calculo';
import { extraDe, type Extra } from './metas';
import type { Objetivo, Plan } from './tipos';

export interface Pesaje { weight: number; date: number }
export interface PuntoPeso { dia: string; peso: number; tendencia: number }

const ALFA = 0.1;
const KCAL_KG = 7700;
const VENTANA = 21;
export const MINIMOS = { dias: 14, pesajes: 5, comida: 0.7 } as const;
/** Por debajo de esta parte del objetivo, el día se da por registrado a medias. */
const DIA_COMPLETO = 0.5;
/** Error máximo del ritmo, en kg/semana, para fiarse de él. */
const ERROR_MAX = 0.25;
/** Si te alejas más de esto del objetivo, el problema no es el objetivo. */
const DESVIO_COMIDA = 0.08;
const CAMBIO = [100, 150] as const;
const DIAS_TRAS_DESCARTAR = 7;

const n = (dia: string) => {
  const [a, m, d] = dia.split('-').map(Number);
  return Math.round(Date.UTC(a, m - 1, d) / 86_400_000);
};
export const sumarDias = (dia: string, k: number) => new Date((n(dia) + k) * 86_400_000).toISOString().slice(0, 10);
export const diasEntre = (a: string, b: string) => n(b) - n(a);
const diaLocal = (ms: number) => {
  const f = new Date(ms);
  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
};
const media = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
const es = (x: number, dec = 2) => String(Math.abs(Math.round(x * 10 ** dec) / 10 ** dec)).replace('.', ',');
export const conSigno = (x: number, dec = 2) => {
  const t = es(x, dec);
  return t === '0' ? t : `${x < 0 ? '−' : '+'}${t}`;
};
const fecha = (dia: string) => `${Number(dia.slice(8))}/${Number(dia.slice(5, 7))}`;

/** Un punto por día (el último pesaje) con su media exponencial. */
export function tendenciaPeso(pesajes: readonly Pesaje[]): PuntoPeso[] {
  const porDia = new Map<string, Pesaje>();
  for (const p of pesajes) {
    if (!(p.weight > 0)) continue;
    const dia = diaLocal(p.date);
    const previo = porDia.get(dia);
    if (!previo || p.date >= previo.date) porDia.set(dia, p);
  }
  const out: PuntoPeso[] = [];
  for (const [dia, { weight }] of [...porDia].sort(([a], [b]) => a.localeCompare(b))) {
    const previo = out[out.length - 1];
    const tendencia = previo ? previo.tendencia + (1 - (1 - ALFA) ** (n(dia) - n(previo.dia))) * (weight - previo.tendencia) : weight;
    out.push({ dia, peso: weight, tendencia });
  }
  return out;
}

/** Ritmo en kg/semana y su error estándar. */
export function ritmoPeso(puntos: ReadonlyArray<{ dia: string; peso: number }>): { ritmo: number; error: number } | null {
  if (puntos.length < 3) return null;
  const x = puntos.map((p) => n(p.dia));
  const mx = media(x);
  const my = media(puntos.map((p) => p.peso));
  const sxx = x.reduce((s, v) => s + (v - mx) ** 2, 0);
  if (sxx === 0) return null;
  const b = x.reduce((s, v, i) => s + (v - mx) * (puntos[i].peso - my), 0) / sxx;
  const sse = x.reduce((s, v, i) => s + (puntos[i].peso - my - b * (v - mx)) ** 2, 0);
  return { ritmo: b * 7, error: Math.sqrt(sse / (puntos.length - 2) / sxx) * 7 };
}

/** Ritmo que se busca, en kg/semana: [mínimo, máximo]. */
export function ritmoBuscado(objetivo: Objetivo, pesoKg: number, extra: Extra = 'normal'): [number, number] {
  if (objetivo === 'musculo') return { suave: [0, 0.15], normal: [0.1, 0.25], volumen: [0.2, 0.4] }[extra] as [number, number];
  if (objetivo === 'grasa') return [-0.0075 * pesoKg, -0.0025 * pesoKg];
  return [-0.15, 0.15];
}

export type Estado = 'salud' | 'faltan' | 'variable' | 'meta' | 'bien' | 'comida' | 'cuidado' | 'limite' | 'descartada' | 'propuesta';

export interface Evaluacion {
  estado: Estado;
  titulo: string;
  texto: string;
  /** Lo que hay y lo que hace falta para poder opinar. */
  datos: { dias: number; pesajes: number; comida: number; comidaMin: number };
  ritmo?: number;
  buscado?: [number, number];
  /** Gasto medio diario observado. */
  gasto?: number;
  /** kcal/día que se propone sumar o restar. */
  cambio?: number;
}

/** `kcalPorDia`: calorías registradas cada día. Hoy no cuenta, porque aún no ha acabado. */
export function evaluar(plan: Plan, pesajes: readonly Pesaje[], kcalPorDia: ReadonlyMap<string, number>, hoy: string): Evaluacion | null {
  const { perfil } = plan;
  if (!perfil) return null;
  const objetivo = (dia: string) => objetivoDe(plan, perfil, dia, pesajes).kcal;
  const completo = (dia: string) => (kcalPorDia.get(dia) ?? 0) >= objetivo(dia) * DIA_COMPLETO;

  // La ventana no mezcla datos de antes del último ajuste ni de otro objetivo.
  const ultimo = plan.ajustes.filter((a) => a.aceptado).at(-1);
  const inicio = [sumarDias(hoy, -VENTANA), plan.desde, ultimo?.fecha ?? ''].sort().at(-1)!;
  const primera = [...kcalPorDia.keys()].filter((d) => d >= inicio && d < hoy && completo(d)).sort()[0];
  const ini = primera ?? hoy;
  const dias = Array.from({ length: Math.max(0, n(hoy) - n(ini)) }, (_, i) => sumarDias(ini, i));
  const completos = dias.filter(completo);
  const serie = tendenciaPeso(pesajes);
  const puntos = serie.filter((p) => p.dia >= ini && p.dia <= hoy);
  const datos = {
    dias: dias.length,
    pesajes: puntos.length,
    comida: completos.length,
    comidaMin: Math.ceil(Math.max(MINIMOS.dias, dias.length) * MINIMOS.comida),
  };
  const r = (estado: Estado, titulo: string, texto: string, mas: Partial<Evaluacion> = {}): Evaluacion => ({ estado, titulo, texto, datos, ...mas });

  if (perfil.avisoSalud) {
    return r('salud', 'Sin ajuste automático', 'Marcaste una condición de salud, así que no propongo cambios de calorías. Decídelos con tu médico o dietista: tu tendencia de peso y tus registros le servirán.');
  }

  const calculo = ritmoPeso(puntos);
  const tramo = puntos.length ? n(puntos.at(-1)!.dia) - n(puntos[0].dia) : 0;
  if (datos.dias < MINIMOS.dias || datos.pesajes < MINIMOS.pesajes || tramo < MINIMOS.dias - 4 || datos.comida < datos.comidaMin || !calculo) {
    const pasado = ultimo && ultimo.fecha === inicio ? `Desde el cambio del ${fecha(ultimo.fecha)} empiezo a contar de nuevo. ` : '';
    const poco = datos.dias >= MINIMOS.dias && datos.comida < datos.comidaMin;
    return r('faltan', 'Aún no puedo opinar', `${pasado}${poco
      ? 'Hay demasiados días sin registrar o a medias. Antes de tocar tus calorías hay que registrar mejor.'
      : 'Necesito al menos dos semanas de comida y peso para saber si tus calorías funcionan.'}`);
  }

  const { ritmo, error } = calculo;
  const peso = serie.at(-1)!.tendencia;
  const buscado = ritmoBuscado(perfil.objetivo, peso, extraDe(perfil));
  const comido = media(completos.map((d) => kcalPorDia.get(d)!));
  const pedido = media(completos.map(objetivo));
  const gasto = Math.round(comido - (ritmo / 7) * KCAL_KG);
  const extra = { ritmo, buscado, gasto };
  const frase = `En ${datos.dias} días tu peso ${conSigno(ritmo) === '0' ? 'no ha cambiado' : `cambia ${conSigno(ritmo)} kg por semana`} y buscas entre ${conSigno(buscado[0])} y ${conSigno(buscado[1])} kg por semana.`;

  if (error > ERROR_MAX) {
    return r('variable', 'Tu peso varía demasiado', 'Los pesajes suben y bajan tanto que todavía no se ve una tendencia clara. Pésate más días, al levantarte y antes de desayunar.', { gasto });
  }
  const meta = perfil.pesoObjetivoKg;
  if (meta && ((perfil.objetivo === 'grasa' && peso <= meta) || (perfil.objetivo === 'musculo' && peso >= meta))) {
    return r('meta', 'Has llegado a tu peso meta', `Tu tendencia está en ${es(peso, 1)} kg. Toca hablar del siguiente objetivo: ábrelo en Consulta.`, extra);
  }
  if (ritmo >= buscado[0] && ritmo <= buscado[1]) return r('bien', 'Vas bien', `${frase} No hace falta cambiar nada.`, extra);

  const subir = ritmo < buscado[0];
  const desvio = comido / pedido - 1;
  if (subir ? desvio < -DESVIO_COMIDA : desvio > DESVIO_COMIDA) {
    return r('comida', 'Primero, acércate a tu objetivo', `${frase} Has registrado ${Math.round(comido)} kcal de media y tu objetivo era ${Math.round(pedido)}. Cambiar el número no arregla eso: intenta acercarte dos semanas más.`, extra);
  }

  if (!subir) {
    const s = dias.concat(hoy).flatMap((d) => plan.sensaciones[d] ?? []);
    const hambre = s.flatMap((x) => x.hambre ?? []);
    const energia = s.flatMap((x) => x.energia ?? []);
    if ((energia.length >= 5 && media(energia) <= 2) || (hambre.length >= 5 && media(hambre) >= 4.5)) {
      return r('cuidado', 'No recorto por ahora', `${frase} Pero llevas días con poca energía o mucha hambre, y recortar más lo empeoraría. Revisa antes el descanso y la carga de entreno.`, extra);
    }
    if (imcBajo(peso, perfil.alturaCm)) return r('limite', 'No recorto más', SIN_AJUSTE_BAJA, extra);
  }

  const falta = (((buscado[0] + buscado[1]) / 2 - ritmo) * KCAL_KG) / 7;
  const tamano = Math.round(Math.min(CAMBIO[1], Math.max(CAMBIO[0], Math.abs(falta))) / 10) * 10;
  const actual = ajusteEn(plan, hoy);
  const cambio = limitarAjuste(actual + (subir ? tamano : -tamano)) - actual;
  // Al recortar, la media no puede quedar más de un 20 % por debajo del gasto observado, y tiene que notarse:
  // si casi todos los días ya están en el mínimo seguro, bajar el número no cambia nada.
  const probado: Plan = { ...plan, ajustes: [...plan.ajustes, { fecha: ini, kcal: cambio, aceptado: true, motivo: '' }] };
  const nuevo = media(completos.map((d) => objetivoDe(probado, perfil, d, pesajes).kcal));
  if (cambio === 0 || (!subir && (nuevo < gasto * 0.8 || pedido - nuevo < tamano / 2))) {
    return r('limite', subir ? 'No subo más' : 'No recorto más', `${frase} Ya estás en el límite de lo que ajusto por mi cuenta. Un dietista puede ayudarte a ver qué pasa.`, extra);
  }

  const descarte = plan.ajustes.filter((a) => !a.aceptado).at(-1);
  if (descarte && n(hoy) - n(descarte.fecha) < DIAS_TRAS_DESCARTAR) {
    return r('descartada', 'Descartaste el cambio', `${frase} Lo vuelvo a mirar el ${fecha(sumarDias(descarte.fecha, DIAS_TRAS_DESCARTAR))}.`, extra);
  }
  return r(
    'propuesta',
    `Propongo ${conSigno(cambio, 0)} kcal al día`,
    `${frase} Has comido ${Math.round(comido)} kcal de media, cerca de tu objetivo. ${subir ? 'Sumo' : 'Quito'} ${es(cambio / 4, 0)} g de hidratos al día. La proteína no cambia.`,
    { ...extra, cambio },
  );
}
