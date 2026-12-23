/*
 * De la frase al borrador: busca cada alimento y pasa su cantidad a gramos.
 * Nada se guarda aquí. Lo que no está claro queda marcado para que lo decida la persona.
 */
import { conGenericos, genericoDe, GENERICOS, sinonimosDe } from '@/data/genericos';
import type { FoodItem } from '@/data/types';
import { leerFrase, plano, type Trozo } from './frase';

export interface Linea {
  texto: string;
  consulta: string;
  /** `null` = no se ha encontrado o falta elegir. */
  food: FoodItem | null;
  /** Otros candidatos, el mejor primero. Incluye el elegido. */
  opciones: FoodItem[];
  /** Solo coincide una parte de lo escrito. */
  dudoso: boolean;
  /** Hay que elegir entre crudo y cocinado antes de seguir. */
  elegirEstado: boolean;
  gramos: number;
  /** Los gramos salen de una medida casera o de una ración, no de un peso escrito. */
  aproximado: boolean;
  trozo: Trozo;
}

const VACIAS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'a', 'al', 'en', 'con', 'y', 'e']);
const COCINADO = /^(cocid|cocinad|hervid|asad|planch|horno|horneado|horneada|vapor|guisad|salteado|salteada|frit|brasa)/;
const CRUDO = /^(crud|en_crudo|seco|seca|secos|secas)/;

/** Forma común de singular y plural: «champiñones» y «champiñón», «nueces» y «nuez». */
export const raiz = (w: string) => {
  let x = w;
  if (x.length > 4 && x.endsWith('ces')) x = `${x.slice(0, -3)}z`;
  else if (x.length > 4 && /[^aeiou]es$/.test(x)) x = x.slice(0, -2);
  else if (x.length > 3 && x.endsWith('s')) x = x.slice(0, -1);
  // «Tomates» da «tomat» por la regla anterior: se quita la «e» final también en singular.
  return x.length > 4 && x.endsWith('e') ? x.slice(0, -1) : x;
};
export const palabras = (s: string) => plano(s).split(/[^\p{L}\d%]+/u).filter((w) => w && !VACIAS.has(w)).map(raiz);

/** Quita del texto cómo está cocinado y «sin…», y devuelve el estado. */
function separarEstado(consulta: string) {
  let estado: 'crudo' | 'cocinado' | undefined;
  const resto = plano(consulta).replace(/\bsin \S+/g, '').split(/\s+/).filter((w) => {
    if (CRUDO.test(w)) estado = 'crudo';
    else if (COCINADO.test(w)) estado = 'cocinado';
    else return true;
    return false;
  });
  return { estado, resto: resto.join(' ') };
}

/** Cuánto se parece un nombre a lo buscado; 0 = le falta alguna palabra. */
function parecido(buscadas: string[], nombre: string): number {
  const w = palabras(nombre);
  if (!buscadas.length || !buscadas.every((b) => w.includes(b))) return 0;
  // Cuantas menos palabras de más, mejor; y algo mejor si empieza igual.
  return 100 - (w.length - buscadas.length) * 12 + (w[0] === buscadas[0] ? 8 : 0);
}

const nota = (food: FoodItem, buscadas: string[]) => {
  const g = genericoDe(food.barcode);
  return Math.max(...[g?.base ?? food.name, food.name, `${food.name} ${food.brand}`, ...sinonimosDe(food.barcode)].map((n, i) => parecido(buscadas, n) - (i > 2 ? 2 : 0)));
};

/** Candidatos para un texto. `usos`: lo que ya comes sube puestos. */
export function candidatos(consulta: string, foods: FoodItem[], usos: (codigo: string) => number = () => 0): FoodItem[] {
  const tuyos = new Set(foods.map((f) => f.barcode));
  const buscar = (texto: string) => {
    const b = palabras(texto);
    return conGenericos(foods)
      .map((food) => ({ food, n: nota(food, b) }))
      .filter((x) => x.n > 0)
      .map((x) => ({ ...x, n: x.n + (tuyos.has(x.food.barcode) ? 3 : 0) + Math.min(10, usos(x.food.barcode)) }))
      .sort((x, y) => y.n - x.n)
      .map((x) => x.food);
  };
  const { estado, resto } = separarEstado(consulta);
  const exactos = buscar(consulta);
  if (exactos.length) return exactos.slice(0, 12);
  const sueltos = resto ? buscar(resto) : [];
  // Con el estado escrito, no se ofrecen las fichas del otro.
  const mismos = estado ? sueltos.filter((f) => (genericoDe(f.barcode)?.estado ?? estado) === estado) : sueltos;
  return (mismos.length ? mismos : sueltos).slice(0, 12);
}

/** Gramos de una medida casera cuando el alimento no tiene la suya. */
const GENERALES: Record<string, number> = { cucharada: 15, cucharadita: 5, puñado: 30, chorro: 10, chorrito: 5, pizca: 0.5, loncha: 20, rodaja: 20, trozo: 50 };

export function gramosDe(food: FoodItem, t: Pick<Trozo, 'cantidad' | 'medida' | 'explicita'>): { gramos: number; aproximado: boolean } {
  if (t.medida === 'g' || t.medida === 'ml') return { gramos: t.cantidad, aproximado: false };
  const m = genericoDe(food.barcode)?.medidas ?? {};
  // Sin número, «arroz» es una ración; con número, «dos huevos» son unidades.
  const clave = t.medida ?? (t.explicita ? 'u' : 'r');
  // Un plato o un vaso de algo sin medida propia se toma como su ración.
  const una = m[clave] ?? GENERALES[clave] ?? (t.medida && t.medida !== 'u' ? m.r : m.u) ?? m.r ?? food.servingSize ?? 100;
  return { gramos: Math.round(t.cantidad * una * 10) / 10, aproximado: true };
}

export function lineaDe(t: Trozo, foods: FoodItem[], usos?: (codigo: string) => number): Linea {
  // «Zanahoria rallada»: si no está entero, se prueba quitando palabras del final y se avisa.
  const partes = t.consulta.split(' ');
  let n = partes.length;
  let opciones = candidatos(t.consulta, foods, usos);
  while (!opciones.length && --n > 0) opciones = candidatos(partes.slice(0, n).join(' '), foods, usos);
  const dudoso = opciones.length > 0 && n < partes.length;
  let food: FoodItem | null = opciones[0] ?? null;
  let elegirEstado = false;
  const g = food && genericoDe(food.barcode);
  if (food && g?.estado && !separarEstado(t.consulta).estado) {
    // Crudo y cocido se llevan hasta el triple de calorías: solo se da por hecho si siempre usas el mismo.
    const pareja = GENERICOS.filter((x) => x.base === g.base).map((x) => foods.find((f) => f.barcode === x.food.barcode) ?? x.food);
    const usados = pareja.filter((f) => foods.some((x) => x.barcode === f.barcode));
    if (usados.length === 1) food = usados[0];
    else {
      elegirEstado = true;
      food = null;
    }
    return { ...base(t, food ?? pareja[0]), food, opciones: elegirEstado ? pareja : opciones, elegirEstado, dudoso };
  }
  return { ...base(t, food), food, opciones, elegirEstado, dudoso };
}

function base(t: Trozo, food: FoodItem | null) {
  const { gramos, aproximado } = food ? gramosDe(food, t) : { gramos: t.medida === 'g' || t.medida === 'ml' ? t.cantidad : 0, aproximado: false };
  return { texto: t.texto, consulta: t.consulta, trozo: t, gramos, aproximado };
}

/** Nombres que pueden llevar «y» o «con» dentro. */
export const nombresDe = (foods: FoodItem[]) => conGenericos(foods).flatMap((f) => [f.name, genericoDe(f.barcode)?.base ?? f.name, ...sinonimosDe(f.barcode)]);

export const borradorDe = (frase: string, foods: FoodItem[], usos?: (codigo: string) => number): Linea[] =>
  leerFrase(frase, nombresDe(foods)).map((t) => lineaDe(t, foods, usos));
