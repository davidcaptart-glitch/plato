/*
 * De las palabras de una foto a los valores por 100 g. Todo son propuestas: lo dudoso se marca y nada se inventa.
 * La lectura confunde a menudo la «g» con un 9 u 8 y pierde comas. Se prueban las lecturas posibles de cada
 * cifra y se elige la que cuadra con las calorías de la propia etiqueta.
 */
import type { Nutriente } from '@/data/types';
import type { Palabra } from './ocr';

export interface Etiqueta {
  /** Por 100 g o ml, con el sodio en mg. Lo que no se ha leído no está. */
  valores: Partial<Record<Nutriente, number>>;
  /** Leídos, pero conviene mirarlos. */
  dudosos: Nutriente[];
  /** Se ha visto la columna «por 100 g» o «por 100 ml». */
  por100: boolean;
}

const plano = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Palabras que nombran cada fila, en las lenguas habituales de las etiquetas de aquí. El orden importa. */
const FILAS: Array<[Nutriente | 'otra', string[]]> = [
  ['otra', ['saturadas', 'saturados', 'saturades', 'saturates', 'satures', 'saturi', 'gesattigte', 'monoinsaturadas', 'poliinsaturadas', 'trans', 'polialcoholes', 'polioles', 'almidon']],
  ['sugar', ['azucares', 'acucares', 'sucres', 'sugars', 'zuccheri', 'zucker']],
  ['fiber', ['fibra', 'fibras', 'fibre', 'fibres', 'ballaststoffe']],
  ['carbs', ['hidratos', 'carbohidratos', 'carbohydrate', 'carbohydrates', 'glucides', 'glucids', 'carboidrati', 'kohlenhydrate', 'carbono']],
  ['protein', ['proteinas', 'proteina', 'protein', 'proteins', 'proteines', 'proteine', 'eiweiss']],
  ['fat', ['grasas', 'grasa', 'gorduras', 'lipidos', 'fat', 'greixos', 'grassi', 'matieres', 'fett']],
  ['sodium', ['sal', 'salt', 'sel', 'sale', 'salz', 'sodio', 'sodium']],
  ['calories', ['energetico', 'energia', 'energy', 'energie', 'energetic', 'energetica', 'kcal', 'kj', 'calorias']],
];

function distancia(a: string, b: string): number {
  let fila = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i];
    for (let j = 1; j <= b.length; j++) nueva[j] = Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    fila = nueva;
  }
  return fila[b.length];
}
/** Igual, o con alguna letra mal leída si la palabra es larga. */
const esPalabra = (w: string, clave: string) => w === clave || (clave.length >= 5 && Math.abs(w.length - clave.length) <= 2 && distancia(w, clave) <= (clave.length >= 8 ? 2 : 1));

/** Junta en renglones las palabras que están a la misma altura. */
export function renglones(palabras: readonly Palabra[]): Palabra[][] {
  const orden = palabras.filter((p) => p.texto.trim() && p.y1 > p.y0).sort((a, b) => a.x0 - b.x0);
  const out: Palabra[][] = [];
  const alturas = orden.map((p) => p.y1 - p.y0).sort((a, b) => a - b);
  const alto = alturas[alturas.length >> 1] ?? 0;
  for (const p of orden) {
    const y = (p.y0 + p.y1) / 2;
    // Se compara con la última palabra del renglón: así aguanta una etiqueta algo curvada.
    let mejor: Palabra[] | null = null;
    let d = alto * 0.6;
    for (const r of out) {
      const u = r[r.length - 1];
      const dy = Math.abs((u.y0 + u.y1) / 2 - y);
      if (dy < d) { d = dy; mejor = r; }
    }
    if (mejor) mejor.push(p);
    else out.push([p]);
  }
  return out.sort((a, b) => a[0].y0 - b[0].y0);
}

interface Cifra { valores: number[]; x: number; segura: boolean; unidad?: 'kj' | 'kcal' | 'g' | 'mg' }

/** Lecturas posibles de un número escrito, la literal primero. */
function lecturas(t: string, conUnidad: boolean): number[] {
  const n = t.replace(/[oO]/g, '0').replace(/[lI|]/g, '1').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(n)) return [];
  // «09» solo puede ser «0,9».
  if (/^0\d+$/.test(n)) return [...new Set([conUnidad || n.length < 3 || !/[986]$/.test(n) ? n : n.slice(0, -1), n].map((x) => Number(`0.${x.slice(1)}`)))];
  const v = [n];
  const [, dec = ''] = n.split('.');
  if (!conUnidad) {
    // La «g» pegada se ha leído como una cifra: «12,59» por «12,5g», «39» por «3g».
    if (/[986]$/.test(n) && n.length > 1) { const corta = n.slice(0, -1).replace(/\.$/, ''); if (dec.length >= 2) v.unshift(corta); else v.push(corta); }
  }
  // Coma perdida: «125» por «12,5».
  for (const x of [...v]) if (!x.includes('.') && x.length >= 2) v.push(`${x.slice(0, -1)}.${x.slice(-1)}`);
  return [...new Set(v.map(Number))];
}

function cifras(r: readonly Palabra[]): Cifra[] {
  const out: Cifra[] = [];
  // «0, 5 g», «360 kJ»: se trabaja con el texto seguido, guardando dónde cae cada letra.
  let texto = '';
  const x: number[] = [];
  const conf: number[] = [];
  for (const p of r) {
    const t = `${p.texto} `;
    for (let i = 0; i < t.length; i++) { x.push(p.x0 + ((p.x1 - p.x0) * Math.min(i, p.texto.length)) / p.texto.length); conf.push(p.confianza); }
    texto += t;
  }
  const busca = /(?<![\p{L}\d.,])([<≤]?\s?)([\doOlI|]+(?:\s?[.,]\s?[\doO]+)?)\s*(kcal|hcal|kca[il1]|keal|kj|k[)\]l1wi]|k|w|mg|g|q|e|£|€|%)?(?=[^\p{L}\d]|$)/giu;
  for (const m of texto.matchAll(busca)) {
    if (!/\d/.test(m[2]) && !/^[oO]$/.test(m[2])) continue;
    const u = (m[3] ?? '').toLowerCase();
    if (u === '%') continue;
    const unidad = /^(kcal|hcal|kca|keal)/.test(u) ? 'kcal' : /^[kw]/.test(u) ? 'kj' : u === 'mg' ? 'mg' : u ? 'g' : undefined;
    const valores = lecturas(m[2].replace(/\s/g, ''), !!unidad);
    const fin = m.index + m[0].trimEnd().length - 1;
    if (valores.length) out.push({ valores, x: x[Math.min(fin, x.length - 1)], segura: (unidad !== undefined || /[.,]\d$/.test(m[2])) && conf[m.index + m[1].length] >= 60, unidad });
  }
  return out;
}

/** Dónde está la energía si se ve su nombre pero no sus kcal: suele ir en dos líneas y conviene releerla sola. */
export function zonaEnergia(palabras: readonly Palabra[], ancho: number): { left: number; top: number; width: number; height: number } | null {
  const rs = renglones(palabras);
  const claves = FILAS.find(([k]) => k === 'calories')![1].filter((c) => c.length > 4);
  const i = rs.findIndex((r) => r.some((p) => plano(p.texto).split(/[^a-z]+/).some((w) => claves.some((c) => esPalabra(w, c)))) && !/adulto|referencia/.test(plano(r.map((p) => p.texto).join(' '))));
  if (i < 0 || cifras(rs[i]).some((c) => c.unidad === 'kcal')) return null;
  const nombre = rs[i].filter((p) => plano(p.texto).split(/[^a-z]+/).some((w) => ['valor', ...claves].some((c) => esPalabra(w, c))));
  const alto = Math.max(...nombre.map((p) => p.y1 - p.y0));
  const left = Math.round(Math.max(...nombre.map((p) => p.x1)) + alto * 0.4);
  const top = Math.max(0, Math.round(Math.min(...nombre.map((p) => p.y0)) - alto * 0.9));
  const bottom = Math.round(Math.max(...nombre.map((p) => p.y1)) + alto * 0.9);
  return left < ancho - alto ? { left, top, width: ancho - left, height: bottom - top } : null;
}

/** Une la relectura: cambia lo que se leyó en esa zona y pone todo en el renglón de la energía. */
export function conRelectura(palabras: readonly Palabra[], zona: { left: number; top: number; height: number }, nuevas: readonly Palabra[]): Palabra[] {
  if (!nuevas.some((p) => /k/i.test(p.texto))) return [...palabras];
  const y = zona.top + zona.height / 2;
  const media = zona.height / 6;
  const dentro = (p: Palabra) => p.x0 >= zona.left && Math.abs((p.y0 + p.y1) / 2 - y) < zona.height * 0.3;
  // Cada cifra se pega a su unidad: al juntar las dos líneas no se pueden mezclar «866 kJ» y «207 kcal».
  const lineas = renglones(nuevas).map((l) => l.reduce<Palabra[]>((out, p) => {
    const previa = out.at(-1);
    if (previa && /^\d+$/.test(previa.texto) && /^[kw]/i.test(p.texto)) out[out.length - 1] = { ...previa, texto: `${previa.texto}${p.texto}`, x1: p.x1, confianza: Math.min(previa.confianza, p.confianza) };
    else out.push(p);
    return out;
  }, []));
  return [
    ...palabras.filter((p) => !dentro(p)),
    ...lineas.flatMap((l, i) => l.map((p) => ({ ...p, x0: p.x0 + i, x1: p.x1 + i, y0: y - media, y1: y + media }))),
  ];
}

export function leerEtiqueta(palabras: readonly Palabra[]): Etiqueta {
  const rs = renglones(palabras);
  const filas = new Map<Nutriente, Cifra[]>();
  let sodioDirecto = false;
  let x100: number | null = null;
  let xRacion: number | null = null;
  let ultima: { clave: Nutriente | 'otra'; vacia: boolean } | null = null;

  for (const r of rs) {
    const ws = r.map((p) => ({ p, partes: plano(p.texto).split(/[^a-z]+/).filter(Boolean) }));
    const texto = plano(r.map((p) => p.texto).join(' '));
    // Listas de ingredientes, referencia de un adulto y pesos: no son filas de la tabla.
    if (/ingredient|ingesta de|adulto|reference intake|peso neto|contener|conservar/.test(texto)) { ultima = null; continue; }

    // Cabecera: dónde cae la columna de 100 g y la de la ración.
    if (!filas.size) {
      // «100 kcal» no es la cabecera.
      const i100 = r.findIndex((p, i) => /^[(]?100(g|ml|m1|mi|9)?[)]?[.:]?$/i.test(p.texto.trim()) && !/^[kw]/i.test(r[i + 1]?.texto ?? ''));
      if (i100 >= 0 && x100 === null) x100 = (r[i100].x0 + r[i100].x1) / 2;
      const iRac = ws.findIndex(({ partes }) => partes.some((w) => ['racion', 'porcion', 'porcao', 'dose', 'serving', 'portion', 'unidad'].some((c) => esPalabra(w, c))));
      if (iRac >= 0 && xRacion === null) xRacion = (r[iRac].x0 + (r[iRac + 1] ?? r[iRac]).x1) / 2;
    }

    let clave: Nutriente | 'otra' | null = null;
    for (const [k, cs] of FILAS) if (ws.some(({ partes }) => partes.some((w) => cs.some((c) => esPalabra(w, c))))) { clave = k; break; }
    const cs = cifras(r);
    if (clave === null) {
      // El valor puede quedar en el renglón de debajo de su nombre.
      if (ultima?.vacia && ultima.clave !== 'otra' && cs.length && cs.length <= 3 && !filas.has(ultima.clave)) filas.set(ultima.clave, cs.map((c) => ({ ...c, segura: false })));
      ultima = null;
      continue;
    }
    if (clave !== 'otra' && cs.length) {
      if (clave === 'calories') filas.set('calories', [...(filas.get('calories') ?? []), ...cs]);
      else if (!filas.has(clave)) {
        filas.set(clave, cs);
        if (clave === 'sodium') sodioDirecto = /sodi/.test(texto) && !/\bsal\b|salt/.test(texto);
      }
    }
    ultima = { clave, vacia: !cs.length };
  }

  /** La cifra de la columna de 100 g. */
  const dobles = x100 !== null && xRacion !== null ? [...filas].flatMap(([k, cs]) => (k !== 'calories' && cs.length === 2 ? [cs] : [])) : [];
  const mitad = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1];
  const deColumna = (cs: Cifra[]): Cifra | undefined => {
    if (cs.length === 1 && dobles.length) {
      // Solo se ha leído una de las dos columnas: si cae en la de la ración, no vale.
      const [a, b] = [mitad(dobles.map((d) => d[0].x)), mitad(dobles.map((d) => d[1].x))];
      return (Math.abs(cs[0].x - a) <= Math.abs(cs[0].x - b)) === (x100! < xRacion!) ? cs[0] : undefined;
    }
    if (cs.length < 2 || x100 === null || xRacion === null) return cs[0];
    // Por orden, si hay una por columna; si falta alguna, por cercanía.
    if (cs.length === 2) return x100 < xRacion ? cs[0] : cs[1];
    return [...cs].sort((a, b) => Math.abs(a.x - x100!) - Math.abs(b.x - x100!))[0];
  };

  const valores: Etiqueta['valores'] = {};
  const dudosos = new Set<Nutriente>();

  // Energía: las kcal, comprobadas con los kJ si están.
  const en = filas.get('calories') ?? [];
  const kcal = deColumna(en.filter((c) => c.unidad === 'kcal'));
  const kj = deColumna(en.filter((c) => c.unidad === 'kj'));
  const energias = new Set<number>();
  const enteros = (c?: Cifra) => (c ? c.valores.filter((v) => Number.isInteger(v)) : []);
  let energiaSegura = false;
  for (const a of enteros(kcal)) for (const b of enteros(kj)) if (Math.abs(b / 4.184 - a) <= Math.max(3, a * 0.03)) { energias.add(a); energiaSegura = true; }
  if (!energiaSegura) {
    enteros(kcal).forEach((v) => energias.add(v));
    enteros(kj).forEach((v) => energias.add(Math.round(v / 4.184)));
  }

  // Los macros van con un decimal: «0,39» es «0,3 g».
  const unDecimal = (v: number[]) => { const r = v.filter((x) => x <= 100); const limpio = r.filter((x) => Math.abs(x * 10 - Math.round(x * 10)) < 1e-6); return limpio.length ? limpio : r; };
  const opciones = (k: Nutriente) => {
    const c = filas.get(k) && deColumna(filas.get(k)!);
    return c ? { segura: c.segura, valores: unDecimal(c.valores) } : { segura: false, valores: [] as number[] };
  };
  const p = opciones('protein');
  const h = opciones('carbs');
  const g = opciones('fat');
  const f = opciones('fiber');
  const s = opciones('sugar');
  const kcals = [...energias].filter((v) => v <= 950);

  // De todas las lecturas posibles, la que cuadra con la energía; a igualdad, la más literal.
  type Mejor = { nota: number; v: [number | undefined, number | undefined, number | undefined, number | undefined, number | undefined]; cuadra: boolean };
  let mejor: Mejor | null = null;
  const cuadran: Mejor[] = [];
  // Siempre se puede dejar un hueco: una cifra imposible no debe arrastrar a las demás.
  const lista = (v: number[]): Array<number | undefined> => [...v, undefined];
  lista(kcals).forEach((e, ie) => lista(p.valores).forEach((vp, ip) => lista(h.valores).forEach((vh, ih) => lista(g.valores).forEach((vg, ig) => lista(f.valores).forEach((vf, i4) => {
    if ((vp ?? 0) + (vh ?? 0) + (vg ?? 0) + (vf ?? 0) > 101) return;
    const huecos = [vp, vh, vg, vf].filter((x, i) => x === undefined && [p, h, g, f][i].valores.length).length + (e === undefined && kcals.length ? 1 : 0);
    let nota = (ie + ip + ih + ig + i4) * 3 + huecos * 200;
    let cuadra = false;
    if (e !== undefined && vp !== undefined && vh !== undefined && vg !== undefined) {
      const suma = 4 * vp + 4 * vh + 9 * vg + 2 * (vf ?? 0);
      const falta = Math.abs(suma - e);
      const margen = Math.max(2.5, e * 0.03);
      cuadra = falta <= margen;
      nota += (cuadra ? 0 : 100) + (falta / margen) * 5;
    }
    if (cuadra) cuadran.push({ nota, v: [e, vp, vh, vg, vf], cuadra });
    if (!mejor || nota < mejor.nota) mejor = { nota, v: [e, vp, vh, vg, vf], cuadra };
  })))));
  if (mejor) {
    const { v, cuadra } = mejor as Mejor;
    (['calories', 'protein', 'carbs', 'fat', 'fiber'] as const).forEach((k, i) => {
      if (v[i] === undefined) return;
      valores[k] = v[i]!;
      const segura = k === 'calories' ? energiaSegura : { protein: p, carbs: h, fat: g, fiber: f }[k].segura;
      // La fibra pesa poco en la suma: que cuadre no la confirma.
      // Si otra lectura también cuadra, tampoco hay certeza.
      const otra = cuadran.some((c) => Math.abs((c.v[i] ?? 0) - v[i]!) > 0.04);
      if (k === 'fiber' ? !segura || otra : !cuadra || otra) dudosos.add(k);
    });
  }
  // Los azúcares caben en los hidratos.
  const azucar = s.valores.find((v) => v <= (valores.carbs ?? 100) + 0.1);
  if (azucar !== undefined) {
    valores.sugar = azucar;
    // Un entero de dos cifras puede haber perdido su coma, y sin los hidratos no hay con qué comparar.
    if (!s.segura || azucar !== s.valores[0] || (azucar >= 10 && Number.isInteger(azucar)) || valores.carbs === undefined) dudosos.add('sugar');
  }
  const sal = filas.get('sodium') && deColumna(filas.get('sodium')!);
  if (sal) {
    const factor = sal.unidad === 'mg' ? 1 : 1000;
    // Más de 10 g de sal es rarísimo: antes será «1,8» sin su coma.
    const leida = factor === 1000 && sal.valores[0] >= 10 ? sal.valores.find((n) => n < 10) ?? sal.valores[0] : sal.valores[0];
    const v = leida * factor * (sodioDirecto ? 1 : 0.4);
    if (v <= 40_000) {
      valores.sodium = Math.round(v);
      // La sal lleva dos decimales a menudo, así que «0,19» puede ser 0,19 o «0,1 g».
      if (!sal.segura || leida !== sal.valores[0] || leida >= 3) dudosos.add('sodium');
    }
  }
  return { valores, dudosos: [...dudosos], por100: x100 !== null };
}
