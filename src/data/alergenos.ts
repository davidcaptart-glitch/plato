/*
 * Los 14 alérgenos de declaración obligatoria en la UE, con los mismos nombres internos que Táper.
 * Regla de seguridad: que no conste un alérgeno nunca se presenta como «no lleva».
 */

export const ALERGENOS = {
  gluten: 'Gluten',
  lacteos: 'Lácteos',
  huevo: 'Huevo',
  pescado: 'Pescado',
  crustaceos: 'Crustáceos',
  moluscos: 'Moluscos',
  frutos_cascara: 'Frutos de cáscara',
  cacahuete: 'Cacahuete',
  soja: 'Soja',
  sesamo: 'Sésamo',
  apio: 'Apio',
  mostaza: 'Mostaza',
  sulfitos: 'Sulfitos',
  altramuces: 'Altramuces',
} as const;

export type Alergeno = keyof typeof ALERGENOS;
export const LISTA_ALERGENOS = Object.keys(ALERGENOS) as Alergeno[];

/** Lo que se sabe de un alimento. Sin este dato, no se sabe nada. */
export interface AlergenosAlimento {
  contiene: Alergeno[];
  trazas: Alergeno[];
  /** Hay una lista de ingredientes completa detrás. Si no, lo que falte es «desconocido». */
  completo: boolean;
}

const DE_OFF: Record<string, Alergeno> = {
  'en:gluten': 'gluten',
  'en:milk': 'lacteos',
  'en:eggs': 'huevo',
  'en:fish': 'pescado',
  'en:crustaceans': 'crustaceos',
  'en:molluscs': 'moluscos',
  'en:nuts': 'frutos_cascara',
  'en:peanuts': 'cacahuete',
  'en:soybeans': 'soja',
  'en:sesame-seeds': 'sesamo',
  'en:celery': 'apio',
  'en:mustard': 'mostaza',
  'en:sulphur-dioxide-and-sulphites': 'sulfitos',
  'en:lupin': 'altramuces',
};

const ordenar = (ids: Iterable<unknown>): Alergeno[] => {
  const hay = new Set(ids);
  return LISTA_ALERGENOS.filter((a) => hay.has(a));
};
const textos = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

export const leerAlergenos = (v: unknown): Alergeno[] => ordenar(textos(v));

/** Datos guardados o importados. `undefined` = no se sabe nada. */
export function leerAlergenosAlimento(v: unknown): AlergenosAlimento | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const o = v as Record<string, unknown>;
  const contiene = leerAlergenos(o.contiene);
  const trazas = leerAlergenos(o.trazas).filter((a) => !contiene.includes(a));
  const completo = o.completo === true;
  return contiene.length || trazas.length || completo ? { contiene, trazas, completo } : undefined;
}

/** De las etiquetas de Open Food Facts. */
export function alergenosDeOff(p: { allergens_tags?: unknown; traces_tags?: unknown; states_tags?: unknown }): AlergenosAlimento | undefined {
  const contiene = textos(p.allergens_tags).filter((t) => t !== 'en:none');
  const trazas = textos(p.traces_tags).filter((t) => t !== 'en:none');
  // Una etiqueta que no entendemos («es:avena») puede esconder un alérgeno: la lista deja de ser fiable.
  const raras = [...contiene, ...trazas].some((t) => !DE_OFF[t]);
  return leerAlergenosAlimento({
    contiene: contiene.map((t) => DE_OFF[t]),
    trazas: trazas.map((t) => DE_OFF[t]),
    completo: !raras && textos(p.states_tags).includes('en:ingredients-completed'),
  });
}

/** Táper devuelve en cada plato lo excluido que lleva, con las palabras que le mandamos. */
export const alergenosDeTaper = (excluidos: readonly string[]) =>
  leerAlergenosAlimento({ contiene: LISTA_ALERGENOS.filter((a) => excluidos.some((e) => e.toLowerCase() === ALERGENOS[a].toLowerCase())) });

export interface Aviso {
  nivel: 'contiene' | 'trazas' | 'desconocido' | 'no_declarado';
  /** Los del perfil a los que se refiere. */
  cuales: Alergeno[];
}

/** Compara lo que evitas con uno o varios alimentos. Devuelve lo más grave; `null` si no evitas nada. */
export function avisoAlergenos(evita: readonly Alergeno[], alimentos: ReadonlyArray<{ alergenos?: AlergenosAlimento } | undefined>): Aviso | null {
  if (!evita.length || !alimentos.length) return null;
  const en = (k: 'contiene' | 'trazas') => evita.filter((a) => alimentos.some((f) => f?.alergenos?.[k].includes(a)));
  const contiene = en('contiene');
  if (contiene.length) return { nivel: 'contiene', cuales: contiene };
  const trazas = en('trazas');
  if (trazas.length) return { nivel: 'trazas', cuales: trazas };
  return { nivel: alimentos.every((f) => f?.alergenos?.completo) ? 'no_declarado' : 'desconocido', cuales: [...evita] };
}

export const nombrar = (ids: readonly Alergeno[]) => {
  const n = ids.map((a) => ALERGENOS[a].toLowerCase());
  return n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} y ${n.at(-1)}`;
};
