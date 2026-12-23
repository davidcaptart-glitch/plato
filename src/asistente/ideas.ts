/*
 * Qué comer con lo que queda del día. Combina tus platos guardados con alimentos genéricos de una lista corta.
 * No sustituye al menú de Táper, que es quien cocina: son raciones sueltas que se ajustan a los macros.
 */
import { avisoAlergenos } from '@/data/alergenos';
import { GENERICOS, sinonimosDe } from '@/data/genericos';
import type { FoodItem, Meal, MealType, NutritionalInfo } from '@/data/types';
import { nutritionFor, sumarNutrientes } from '@/lib/nutrition';
import type { ObjetivoDia } from '@/plan/calculo';
import type { Perfil } from '@/plan/tipos';
import { palabras } from '@/reconocer/borrador';

export interface Idea {
  nombre: string;
  items: Array<{ food: FoodItem; grams: number }>;
  total: NutritionalInfo;
  /** Es un plato tuyo. */
  plato?: Meal;
}

/** Nombre de la ficha → palabras con las que alguien podría excluirla, además de su nombre. */
const PROTEINA: Record<string, string> = {
  'Pechuga de pollo cocinada': 'carne aves', 'Pechuga de pavo cocinada': 'carne aves', 'Ternera magra cocinada': 'carne roja', 'Lomo de cerdo cocinado': 'carne cerdo',
  'Merluza cocinada': 'pescado', 'Salmón cocinado': 'pescado azul', 'Bacalao cocinado': 'pescado', 'Atún al natural': 'pescado lata', 'Gambas cocidas': 'marisco pescado',
  'Tortilla francesa': 'huevo', Tofu: 'soja', 'Lentejas cocidas': 'legumbres', 'Garbanzos cocidos': 'legumbres',
};
const GUARNICION: Record<string, string> = {
  'Arroz blanco cocido': '', 'Arroz integral cocido': '', 'Pasta cocida': 'trigo', 'Patata cocida': '', 'Boniato asado': '', 'Quinoa cocida': '', 'Cuscús cocido': 'trigo', 'Pan integral': 'trigo',
};
const VERDURA: Record<string, string> = { 'Brócoli cocido': 'verduras', 'Judías verdes cocidas': 'verduras', 'Calabacín cocido': 'verduras', 'Espinacas cocidas': 'verduras', Tomate: 'verduras' };
const LIGERA: Record<string, string> = { 'Queso batido desnatado': 'lácteos', 'Yogur griego desnatado': 'lácteos', 'Yogur natural': 'lácteos', 'Queso cottage': 'lácteos queso', 'Huevo cocido': 'huevo', 'Pavo en lonchas': 'carne embutido', Tofu: 'soja' };
const CON_LIGERA: Record<string, string> = { 'Copos de avena': 'cereales', 'Pan integral': 'trigo', 'Tortitas de arroz': '' };
const FRUTA: Record<string, string> = { Manzana: 'fruta', Plátano: 'fruta' };

const ACEITE = 'Aceite de oliva';
/** Para comprobar que todas existen en la lista de genéricos. */
export const NOMBRES_IDEAS = [ACEITE, ...[PROTEINA, GUARNICION, VERDURA, LIGERA, CON_LIGERA, FRUTA].flatMap(Object.keys)];

const porNombre = new Map(GENERICOS.map((g) => [g.food.name, g.food]));

/** Reparto orientativo de lo que queda entre las comidas pendientes. */
const PESO: Record<MealType, number> = { breakfast: 0.2, lunch: 0.35, snack: 0.1, dinner: 0.35 };
const ORDEN: MealType[] = ['breakfast', 'lunch', 'snack', 'dinner'];

/** Más que esto en una sola comida no se sugiere, aunque quede más por comer. */
const KCAL_MAX = 1100;

export interface Hueco { kcal: number; proteina: number }
/** Lo que conviene que lleve `comida`, según lo que queda hoy y las comidas que faltan por apuntar. */
export function hueco(o: ObjetivoDia, comido: NutritionalInfo, comida: MealType, apuntadas: ReadonlySet<MealType>): Hueco {
  const faltan = ORDEN.slice(ORDEN.indexOf(comida)).filter((c) => c === comida || !apuntadas.has(c));
  const parte = PESO[comida] / faltan.reduce((s, c) => s + PESO[c], 0);
  // Una sola comida no carga con todo un día sin apuntar.
  const tope = comida === 'snack' ? 0.2 : 0.45;
  return {
    kcal: Math.max(0, Math.min((o.kcal - comido.calories) * parte, o.kcal * tope, KCAL_MAX)),
    proteina: Math.max(0, Math.min((o.proteina - comido.protein) * parte, o.proteina * tope)),
  };
}

const excluye = (perfil: Pick<Perfil, 'excluidos'>) => {
  const fuera = perfil.excluidos.map((e) => palabras(e)).filter((w) => w.length);
  return (texto: string) => { const w = new Set(palabras(texto)); return fuera.some((f) => f.every((x) => w.has(x))); };
};

const r10 = (n: number, de = 10) => Math.round(n / de) * de;
const entre = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export function ideas({ perfil, meals, foods, usos, h, comida, giro }: {
  perfil: Pick<Perfil, 'excluidos' | 'alergenos'>; meals: Meal[]; foods: FoodItem[]; usos: (codigo: string) => number; h: Hueco; comida: MealType; giro: number;
}): Idea[] {
  if (h.kcal < 60) return [];
  const noQuiere = excluye(perfil);
  // En una sugerencia de Plato, «no consta» tampoco vale: tiene que haber una ficha completa sin ese alérgeno.
  const apto = (f: FoodItem) => { const a = avisoAlergenos(perfil.alergenos, [f]); return !a || a.nivel === 'no_declarado'; };
  const lista = (que: Record<string, string>) => Object.entries(que).flatMap(([nombre, extra]) => {
    const g = porNombre.get(nombre);
    const food = g && (foods.find((f) => f.barcode === g.barcode) ?? g);
    return food && apto(food) && !noQuiere(`${nombre} ${extra} ${sinonimosDe(food.barcode).join(' ')}`) ? [food] : [];
  });
  const gramos = (food: FoodItem, falta: number, clave: 'protein' | 'calories', min: number, max: number) =>
    r10(entre((falta / Math.max(1, food.nutritionalInfo[clave])) * 100, food.servingSize * min, food.servingSize * max), 5);
  const montar = (items: Idea['items']): Idea => ({
    nombre: items.map((i) => i.food.name).join(' + '), items, total: sumarNutrientes(items.map((i) => nutritionFor(i.food, i.grams))),
  });

  const principal = comida === 'lunch' || comida === 'dinner';
  const ps = lista(principal ? PROTEINA : LIGERA);
  const gs = lista(principal ? GUARNICION : CON_LIGERA);
  const vs = lista(principal ? VERDURA : FRUTA);
  const [aceite] = principal ? lista({ [ACEITE]: 'grasa' }) : [];
  const combos: Idea[] = [];
  ps.forEach((p, ip) => {
    const v = vs[(ip + giro) % Math.max(1, vs.length)];
    const g = gs[(ip * 2 + giro) % Math.max(1, gs.length)];
    const items: Idea['items'] = [];
    const llevan = () => sumarNutrientes(items.map((i) => nutritionFor(i.food, i.grams)));
    if (v && nutritionFor(v, v.servingSize).calories < h.kcal * 0.6) items.push({ food: v, grams: v.servingSize });
    const kcalP = p.nutritionalInfo.calories;
    const cabe = Math.max(0, ((h.kcal - llevan().calories) / kcalP) * 100);
    const gp = Math.min(gramos(p, h.proteina - llevan().protein, 'protein', 0.5, 1.8), r10(cabe * 1.1, 5));
    if (gp < 25) return;
    items.unshift({ food: p, grams: gp });
    // Una cucharada de aceite para cocinar o aliñar, si cabe.
    if (aceite && h.kcal - llevan().calories > 200) items.push({ food: aceite, grams: 10 });
    if (g) {
      const falta = h.kcal - llevan().calories;
      if (falta > nutritionFor(g, g.servingSize * 0.35).calories) items.splice(1, 0, { food: g, grams: gramos(g, falta, 'calories', 0.35, 1.8) });
    }
    combos.push(montar(items));
  });
  const nota = (i: Idea) => Math.abs(i.total.calories - h.kcal) / h.kcal + (Math.max(0, h.proteina - i.total.protein) / Math.max(10, h.proteina)) * 1.5
    - Math.min(0.15, i.items.reduce((s, x) => s + usos(x.food.barcode), 0) * 0.03);
  const tuyos: Idea[] = meals.filter((m) => m.foods.length && !m.foods.some(({ food }) => noQuiere(food.name) || ['contiene', 'trazas'].includes(avisoAlergenos(perfil.alergenos, [food])?.nivel ?? '')) && !noQuiere(m.name))
    .map((m) => ({ nombre: m.name, items: m.foods.map(({ food, quantity }) => ({ food, grams: quantity })), total: m.totalNutrition, plato: m }))
    .filter((i) => i.total.calories > 0 && i.total.calories <= h.kcal * 1.2 && nota(i) < 0.8);
  const orden = (a: Idea, b: Idea) => nota(a) - nota(b);
  // Entre las que encajan parecido, cada día sale primero una distinta.
  const buenas = combos.sort(orden).filter((i) => nota(i) < 1).slice(0, 6);
  const giradas = buenas.map((_, k) => buenas[(k + giro) % buenas.length]);
  return [...tuyos.sort(orden).slice(0, 2), ...giradas].slice(0, 3);
}
