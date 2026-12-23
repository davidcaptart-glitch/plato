/*
 * Alimentos sin marca, con valores de USDA FoodData Central (dominio público). Funcionan sin conexión.
 * El JSON lo genera scripts/genericos/generar.mjs. Al usar uno, se copia a tus alimentos y ya es tuyo.
 */
import { getDefaultCurrency } from '@/lib/currency';
import { leerNutrientes, NUTRIENT_KEYS } from '@/lib/nutrition';
import type { Alergeno } from './alergenos';
import crudos from './genericos.json';
import type { FoodItem } from './types';

interface Fila {
  id: string;
  /** Mismo id de USDA usado para otro alimento de la lista. */
  copia?: number;
  t: string;
  nombre: string;
  estado?: string;
  /** Existe el mismo alimento en crudo y cocinado. */
  par?: number;
  s?: string[];
  g: string;
  n: Array<number | null>;
  /** Vitaminas y minerales por 100 g, en el orden de MICROS (plan/micros.ts). */
  v: Array<number | null>;
  m: Record<string, number>;
  nota?: string;
}

export interface Generico {
  food: FoodItem;
  /** Nombre sin el estado: lo comparten crudo y cocinado. */
  base: string;
  /** Solo si existe en los dos estados. */
  estado?: 'crudo' | 'cocinado';
  /** Otras formas de llamarlo. */
  sinonimos: string[];
  /** Gramos aproximados: u = una unidad, r = una ración, y medidas con nombre. */
  medidas: Record<string, number>;
  /** Vitaminas y minerales por 100 g, en el orden de MICROS. */
  micros: ReadonlyArray<number | null>;
  nota?: string;
}

/**
 * Alérgenos por grupo. El segundo valor dice si la lista es completa: solo en productos frescos de un ingrediente.
 * En todo lo envasado o preparado, lo que no consta es «desconocido».
 */
const GRUPOS: Record<string, [Alergeno[], boolean?]> = {
  verdura: [[], true], fruta: [[], true], frutafresca: [[], true], carne: [[], true], aceite: [[], true], miel: [[], true], agua: [[], true], bebida: [[], true],
  apio: [['apio'], true], huevo: [['huevo'], true], pescado: [['pescado'], true], 
  // Al marisco, incluso crudo, se le suelen añadir sulfitos.
  crustaceo: [['crustaceos']], molusco: [['moluscos']],
  grano: [[]], legumbre: [[]], seco: [[]], conserva: [[]], preparado: [[]], frito: [[]], embutido: [[]], bebidahecha: [[]], chocolate: [[]],
  trigo: [['gluten']], gluten: [['gluten']], glutenhecho: [['gluten']], pan: [['gluten']], cerealmixto: [['gluten']], cerveza: [['gluten']], platotrigo: [['gluten']],
  trigohuevo: [['gluten', 'huevo']], rebozado: [['gluten', 'pescado']], rebozadohuevo: [['gluten', 'huevo', 'lacteos']], bolleria: [['gluten', 'huevo', 'lacteos']],
  platohecho: [['gluten', 'lacteos']], lacteotrigo: [['gluten', 'lacteos']], leche: [['lacteos']], lacteohecho: [['lacteos']], chocolateleche: [['lacteos']],
  huevolacteo: [['huevo', 'lacteos']], huevohecho: [['huevo']], mayonesa: [['huevo']],
  soja: [['soja']], sojahecho: [['soja']], sojatrigo: [['gluten', 'soja']], hummus: [['sesamo']], sesamo: [['sesamo']], altramuz: [['altramuces']], mostaza: [['mostaza']], sulfito: [['sulfitos']],
  pescadohecho: [['pescado']], moluscohecho: [['moluscos']], surimi: [['huevo', 'pescado', 'crustaceos']],
  frutoseco: [['frutos_cascara']], frutosechecho: [['frutos_cascara']], cacahuete: [['cacahuete']], mezclafrutos: [['frutos_cascara', 'cacahuete']],
  pesto: [['lacteos', 'frutos_cascara']], cremacacao: [['lacteos', 'frutos_cascara', 'soja']],
};

function preparar(f: Fila): Generico {
  const grupo = GRUPOS[f.g];
  if (!grupo) throw new Error(`Grupo desconocido: ${f.g}`);
  return {
    base: f.nombre,
    ...(f.par ? { estado: /^crud/.test(f.estado ?? '') ? 'crudo' as const : 'cocinado' as const } : {}),
    sinonimos: f.s ?? [],
    medidas: f.m,
    micros: f.v,
    ...(f.nota ? { nota: f.nota } : {}),
    food: {
      barcode: `usda:${f.id}${f.copia ? `-${f.copia}` : ''}`,
      name: f.estado ? `${f.nombre} ${f.estado}` : f.nombre,
      brand: '',
      servingSize: f.m.r ?? 100,
      servingUnit: 'g',
      totalWeight: 0,
      price: { amount: 0, currency: getDefaultCurrency(), store: '', date: 0 },
      costPerGram: 0,
      nutritionalInfo: leerNutrientes(Object.fromEntries(NUTRIENT_KEYS.map((k, i) => [k, f.n[i]]))),
      lastUpdated: 0,
      source: 'manual',
      origen: { base: 'usda', id: f.id, edicion: f.t === 'sr' ? '2018' : '2024' },
      alergenos: { contiene: grupo[0], trazas: [], completo: grupo[1] === true },
    },
  };
}

export const GENERICOS: Generico[] = (crudos as unknown as Fila[]).map(preparar);
const porCodigo = new Map(GENERICOS.map((g) => [g.food.barcode, g]));
export const sinonimosDe = (codigo: string): string[] => porCodigo.get(codigo)?.sinonimos ?? [];
export const genericoDe = (codigo: string) => porCodigo.get(codigo);

/** Tus alimentos y, detrás, los genéricos que aún no has usado. */
export const conGenericos = (foods: FoodItem[]): FoodItem[] => {
  const tuyos = new Set(foods.map((f) => f.barcode));
  return [...foods, ...GENERICOS.filter((g) => !tuyos.has(g.food.barcode)).map((g) => g.food)];
};
