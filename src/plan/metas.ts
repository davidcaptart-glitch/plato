/*
 * El objetivo que se desarrolla con Plato: hasta tres metas a la vez, qué energía pide su mezcla
 * y qué señales dirán si funciona. Los límites de salud siguen en calculo.ts: aquí solo se
 * elige entre más, igual o menos energía, y nunca más de lo que esos límites permiten.
 */
import type { Meta, Objetivo, Perfil } from './tipos';

export const METAS: ReadonlyArray<readonly [Meta, string, string]> = [
  ['agilidad', 'Sentirme ágil', 'Ligero y con energía para moverme'],
  ['elasticidad', 'Ganar elasticidad', 'Moverme suelto y sin rigidez'],
  ['adelgazar', 'Adelgazar', 'Bajar de peso poco a poco'],
  ['fibrado', 'Estar fibrado', 'Menos grasa sin perder músculo'],
  ['musculo', 'Ganar músculo', 'Más músculo sin ganar mucho peso'],
  ['volumen', 'Coger volumen', 'Más masa, aunque suba el peso'],
  ['fuerza', 'Ganar fuerza', 'Levantar más con el mismo cuerpo'],
  ['correr', 'Rendir más corriendo', 'Llegar con energía a cada carrera'],
  ['energia', 'Tener más energía', 'Llegar mejor al final del día'],
  ['mantener', 'Mantenerme', 'Comer bien y seguir como estoy'],
];
export const MAX_METAS = 3;
/** Semanas de un objetivo sin fecha: lo bastante para ver un cambio de verdad. */
export const SEMANAS = 12;

type ConMetas = Pick<Perfil, 'objetivo'> & Partial<Pick<Perfil, 'metas'>>;

/** Los perfiles de antes solo tenían un objetivo. */
export function metasDe(p: ConMetas): Meta[] {
  if (p.metas?.length) return p.metas;
  return [p.objetivo === 'grasa' ? 'adelgazar' : p.objetivo];
}

/** Metas que piden lo contrario y no se pueden buscar a la vez. */
const OPUESTAS: Partial<Record<Meta, Meta[]>> = {
  volumen: ['adelgazar', 'fibrado', 'mantener'],
  adelgazar: ['volumen', 'mantener'],
  fibrado: ['volumen', 'mantener'],
  musculo: ['mantener'],
  mantener: ['volumen', 'adelgazar', 'fibrado', 'musculo'],
};
const ordenar = (metas: Iterable<Meta>): Meta[] => {
  const s = new Set(metas);
  return METAS.map(([m]) => m).filter((m) => s.has(m));
};
/** Lista válida: sin repetidas ni opuestas y con tres como mucho. Si chocan, se queda la primera. */
export function validarMetas(v: unknown): Meta[] {
  const out: Meta[] = [];
  for (const m of Array.isArray(v) ? v : []) {
    if (METAS.some(([id]) => id === m) && !out.includes(m) && !out.some((x) => OPUESTAS[x]?.includes(m)) && out.length < MAX_METAS) out.push(m);
  }
  return ordenar(out);
}
/** Pone o quita una meta. Si choca con otras, las cambia y dice por qué. */
export function alternarMeta(metas: readonly Meta[], m: Meta): { metas: Meta[]; aviso?: string } {
  if (metas.includes(m)) return { metas: metas.filter((x) => x !== m) };
  const chocan = metas.filter((x) => OPUESTAS[m]?.includes(x));
  const quedan = metas.filter((x) => !chocan.includes(x));
  if (quedan.length >= MAX_METAS) return { metas: [...metas], aviso: `Como mucho ${MAX_METAS} a la vez. Quita una para elegir otra.` };
  const nombre = (x: Meta) => `«${METAS.find(([id]) => id === x)![1]}»`;
  return { metas: ordenar([...quedan, m]), ...(chocan.length ? { aviso: `${nombre(m)} y ${chocan.map(nombre).join(' o ')} piden comer lo contrario. Empezamos por ${nombre(m)}.` } : {}) };
}

/** Más, igual o menos energía. */
export function objetivoDeMetas(metas: readonly Meta[]): Objetivo {
  const hay = (m: Meta) => metas.includes(m);
  if (hay('adelgazar')) return 'grasa';
  // Músculo y menos grasa a la vez: se busca sin mover el peso.
  if (hay('fibrado')) return hay('musculo') ? 'mantener' : 'grasa';
  return hay('volumen') || hay('musculo') ? 'musculo' : 'mantener';
}

/** Cuánto extra de energía al ganar músculo: `suave` si a la vez se quiere seguir ligero. */
export type Extra = 'suave' | 'normal' | 'volumen';
export function extraDe(p: ConMetas): Extra {
  const metas = p.metas ?? [];
  if (metas.includes('volumen')) return 'volumen';
  return metas.includes('musculo') && (['agilidad', 'elasticidad', 'correr'] as const).some((m) => metas.includes(m)) ? 'suave' : 'normal';
}
export const FACTOR_EXTRA: Record<Extra, number> = { suave: 0.5, normal: 1, volumen: 1.5 };

export interface Estrategia {
  objetivo: Objetivo;
  /** Qué hago con la comida. */
  energia: string;
  /** Qué debería pasar si funciona. */
  esperado: string;
  /** Lo que miraré en cada revisión. */
  miro: string[];
  /** Cuándo cambiaría el plan. */
  aviso: string;
  /** Lo que la comida sola no hace. */
  ademas?: string;
}

export const miraFuerza = (metas: readonly Meta[]) => (['musculo', 'volumen', 'fuerza', 'agilidad', 'fibrado'] as const).some((m) => metas.includes(m));
export const miraRitmo = (metas: readonly Meta[]) => metas.includes('correr') || metas.includes('agilidad');

export function estrategia(metas: readonly Meta[]): Estrategia {
  const hay = (m: Meta) => metas.includes(m);
  const objetivo = objetivoDeMetas(metas);
  const extra = extraDe({ objetivo, metas: [...metas] });
  const recomponer = hay('musculo') && hay('fibrado') && objetivo === 'mantener';
  const [energia, esperado] = objetivo === 'musculo'
    ? extra === 'suave' ? ['Un poco más de energía de la que gastas y proteína alta todos los días. Nada de una etapa de volumen.', 'Tu peso sube muy despacio, como mucho 150 g por semana, y tu cintura se queda igual.']
      : extra === 'normal' ? ['Algo más de energía de la que gastas y proteína alta todos los días.', 'Tu peso sube entre 100 y 250 g por semana.']
        : ['Bastante más energía de la que gastas y proteína alta todos los días.', 'Tu peso sube entre 200 y 400 g por semana. Una parte será grasa: es normal en esta etapa.']
    : objetivo === 'grasa' ? ['Algo menos de energía de la que gastas. La proteína no baja, para que pierdas grasa y no músculo.', 'Tu peso y tu cintura bajan poco a poco.']
      : recomponer ? ['La energía que gastas, ni más ni menos, con proteína alta. Es más lento, pero ganas fuerza mientras baja la grasa.', 'Tu peso apenas cambia, tu cintura baja y tu fuerza sube.']
        : ['La energía que gastas, con más hidratos los días que corres y proteína para cuidar el músculo.', 'Tu peso se mantiene y entrenas con energía.'];
  const miro = ['Tu peso, para ver el ritmo', 'Tu cintura, para saber si lo que cambia es grasa'];
  if (miraFuerza(metas)) miro.push('Tu fuerza en Dominada');
  if (miraRitmo(metas)) miro.push('El ritmo de tus rodajes en Zancada');
  if (hay('agilidad')) miro.push('Cómo de ágil te sientes, una vez por semana');
  if (hay('elasticidad')) miro.push('Cómo de suelto te notas, una vez por semana');
  if (hay('energia')) miro.push('La energía que apuntas cada día');
  const entrena = [
    hay('elasticidad') && 'la elasticidad se gana estirando y con movilidad',
    (hay('musculo') || hay('volumen') || hay('fuerza')) && 'el músculo y la fuerza piden entrenar fuerza',
  ].filter((x): x is string => !!x);
  return {
    objetivo, energia, esperado, miro,
    aviso: objetivo === 'musculo' && extra === 'suave' ? 'Si tu cintura sube o te notas pesado, toca frenar el extra de energía aunque la fuerza vaya bien.'
      : objetivo === 'grasa' ? 'Si pasas mucha hambre o te falta energía, no recorto más.'
        : objetivo === 'musculo' ? 'Si tu peso sube demasiado rápido, propongo bajar el extra de energía.'
          : 'Si tu peso se mueve sin buscarlo, propongo ajustar las calorías.',
    ...(entrena.length ? { ademas: `La comida ayuda, pero no basta: ${entrena.join(' y ')}.` } : {}),
  };
}

const CORTO: Record<Meta, string> = {
  agilidad: 'ágil', elasticidad: 'con más elasticidad', adelgazar: 'con menos peso', fibrado: 'fibrado', musculo: 'con más músculo',
  volumen: 'con más volumen', fuerza: 'con más fuerza', correr: 'corriendo mejor', energia: 'con más energía', mantener: 'como estás',
};
/** «Ágil y con algo de músculo». */
export function tituloMetas(metas: readonly Meta[]): string {
  if (!metas.length || (metas.length === 1 && metas[0] === 'mantener')) return 'Mantenerte y rendir';
  const suave = extraDe({ objetivo: 'musculo', metas: [...metas] }) === 'suave';
  const partes = metas.map((m) => (m === 'musculo' && suave ? 'con algo de músculo' : CORTO[m]));
  const t = partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}`;
  return t.charAt(0).toUpperCase() + t.slice(1);
}

const llano = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const PALABRAS: ReadonlyArray<readonly [Meta, RegExp]> = [
  ['agilidad', /\bagil|\bliger[oa]\b/],
  ['elasticidad', /\belastic|\bflexib|\bmovilidad|\bsuelt[oa]|\brigid/],
  ['adelgazar', /adelgaz|\bdelgad|(perder|bajar|quitar\w*)( de| unos| algo de| \d+)* (peso|kilos)|\bkilos de mas/],
  ['fibrado', /\bfibrad|\bdefini|\bmarcad|\babdominales|\bgrasa|\bbarriga|\bseco\b/],
  ['volumen', /\bvolumen|\bmasa\b/],
  ['musculo', /muscul|\btonific/],
  ['fuerza', /\bfuerza|\bfuerte/],
  ['correr', /\bcorr(er|o|iendo)\b|\bcarrera|\bmaraton|\brunning/],
  ['energia', /\benergia|\bcansad|\bcansancio/],
  ['mantener', /\bmanten/],
];
/** Lee el objetivo dicho con tus palabras. Solo marca lo que entiende, y se enseña antes de guardar. */
export function entenderMeta(texto: string): Meta[] {
  const metas: Meta[] = [];
  for (const frase of llano(texto).split(/[,.;\n]|\bpero\b|\baunque\b/)) {
    for (const [m, palabra] of PALABRAS) {
      const donde = frase.search(palabra);
      if (donde < 0) continue;
      const antes = frase.slice(0, donde);
      // «No muy musculado» pide poco músculo, no ninguno. «Menos cansado» o «perder barriga» no son un no.
      const matiz = /\b(muy|much[oa]|demasiad[oa]|tan|tant[oa])\b/.test(antes);
      if (/\b(no|sin|ni)\b/.test(antes) && !(m === 'musculo' && matiz) && !['energia', 'elasticidad'].includes(m)) continue;
      metas.push(m);
    }
  }
  return validarMetas(metas);
}

const dias = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
/** En qué semana del objetivo estás. `null` si aún no lo has desarrollado. */
export function semanaObjetivo(p: Pick<Perfil, 'metaDesde' | 'fechaMeta'>, hoy: string): { semana: number; de: number; acabado: boolean } | null {
  if (!p.metaDesde || p.metaDesde > hoy) return null;
  const total = p.fechaMeta && p.fechaMeta > p.metaDesde ? Math.max(1, Math.ceil(dias(p.metaDesde, p.fechaMeta) / 7)) : SEMANAS;
  const semana = Math.floor(dias(p.metaDesde, hoy) / 7) + 1;
  return { semana: Math.min(semana, total), de: total, acabado: semana > total };
}
