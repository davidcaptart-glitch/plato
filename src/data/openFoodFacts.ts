import { NUTRIENT_KEYS, leerNutrientes, num } from '@/lib/nutrition';
import { getDefaultCurrency } from '@/lib/currency';
import { alergenosDeOff } from './alergenos';
import type { FoodItem } from './types';

// Open Food Facts – free product database. Only the fields we need are
// requested to keep responses small.

const BASE_FIELDS = [
  'code', 'product_name', 'product_name_es', 'product_name_en', 'generic_name', 'brands',
  'quantity', 'product_quantity', 'serving_quantity', 'nutriments',
  'allergens_tags', 'traces_tags', 'states_tags', 'last_modified_t',
];

/** Two-letter language of the browser/locale ("de-CH" → "de"), or '' if unknown. */
const languageOf = (locale?: string) => {
  const raw = locale ?? ('es');
  const lang = (raw ?? '').split(/[-_]/)[0].toLowerCase();
  return /^[a-z]{2}$/.test(lang) ? lang : '';
};

/** The fields to request – including the product name in the user's language. */
const fields = () => {
  const lang = languageOf();
  const list = lang && !BASE_FIELDS.includes(`product_name_${lang}`) ? [...BASE_FIELDS, `product_name_${lang}`] : BASE_FIELDS;
  return list.join(',');
};

/** The best product name for the user's language, falling back to the generic, Spanish and English ones. */
export function pickProductName(product: Record<string, any>, locale?: string): string {
  const lang = languageOf(locale);
  const candidates = [lang && product[`product_name_${lang}`], product.product_name, product.product_name_es, product.product_name_en, product.generic_name];
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim()) return c.trim();
  }
  return '';
}

export type OffProduct = Omit<FoodItem, 'price' | 'costPerGram' | 'lastUpdated'> & {
  price?: FoodItem['price'];
};

/** "500 g", "1,5kg", "2 x 125 g", "750ml" → grams (ml counted as g). */
export function parseQuantity(text: string | undefined): number {
  if (!text) return 0;
  const s = text.toLowerCase().replace(',', '.').replace(/\s+/g, '');
  const multi = s.match(/(\d+)x(\d+(?:\.\d+)?)(kg|g|ml|cl|l)\b/);
  const single = s.match(/(\d+(?:\.\d+)?)(kg|g|ml|cl|l)\b/);
  const m = multi ? [multi[0], String(num(multi[1]) * num(multi[2])), multi[3]] : single;
  if (!m) return 0;
  const value = num(m[1]);
  const factor: Record<string, number> = { kg: 1000, g: 1, l: 1000, cl: 10, ml: 1 };
  return Math.round(value * (factor[m[2]] ?? 1));
}

export function toFood(p: Record<string, any>): OffProduct | null {
  const code = String(p.code ?? '').trim();
  const name = pickProductName(p);
  if (!code || !name) return null;
  const n = p.nutriments ?? {};
  const sodio = n.sodium_100g ?? n.sodium;
  const alergenos = alergenosDeOff(p);
  // Lo que la ficha no trae queda «sin dato»: no es lo mismo que cero.
  const info = leerNutrientes({
    calories: n['energy-kcal_100g'] ?? n['energy-kcal'] ?? (num(n.energy_100g) ? num(n.energy_100g) / 4.184 : undefined),
    protein: n.proteins_100g ?? n.proteins,
    carbs: n.carbohydrates_100g ?? n.carbohydrates,
    fat: n.fat_100g ?? n.fat,
    fiber: n.fiber_100g ?? n.fiber,
    sugar: n.sugars_100g ?? n.sugars,
    sodium: sodio === undefined || sodio === null || sodio === '' ? undefined : num(sodio) * 1000, // g → mg
  });
  for (const key of NUTRIENT_KEYS) info[key] = Math.round(info[key] * 10) / 10;
  return {
    barcode: code,
    name,
    brand: (p.brands || '').split(',')[0].trim(),
    servingSize: num(p.serving_quantity) || 100,
    servingUnit: 'g',
    totalWeight: num(p.product_quantity) || parseQuantity(p.quantity),
    nutritionalInfo: info,
    source: 'api',
    openFoodFactsId: code,
    origen: { base: 'off', id: code, consultado: Date.now(), ...(num(p.last_modified_t) > 0 ? { revisado: num(p.last_modified_t) * 1000 } : {}) },
    ...(alergenos ? { alergenos } : {}),
  };
}

async function getJson(url: string, signal?: AbortSignal) {
  const res = await fetch(url, { signal });
  // La versión 3 contesta 404 cuando no conoce el código: es una respuesta, no un fallo.
  if (res.status === 404) {
    const data = await res.json().catch(() => null);
    if (data?.result?.id === 'product_not_found') return data;
  }
  if (!res.ok) throw new Error(`Open Food Facts: HTTP ${res.status}`);
  return res.json();
}

// Versión fija: desde la 3.5 los nutrientes vienen con otra estructura.
const API = 'https://world.openfoodfacts.org/api/v3.4';

export async function lookupBarcode(barcode: string, signal?: AbortSignal): Promise<OffProduct | null> {
  const data = await getJson(
    `${API}/product/${encodeURIComponent(barcode)}.json?fields=${fields()}`,
    signal,
  );
  return data?.product && data.result?.id !== 'product_not_found' ? toFood({ code: barcode, ...data.product }) : null;
}

export async function searchProducts(term: string, signal?: AbortSignal): Promise<OffProduct[]> {
  const params = new URLSearchParams({
    search_terms: term,
    search_simple: '1',
    action: 'process',
    json: '1',
    page_size: '25',
    fields: fields(),
  });
  const data = await getJson(`https://es.openfoodfacts.org/cgi/search.pl?${params}`, signal);
  return (data?.products ?? []).map(toFood).filter(Boolean) as OffProduct[];
}

/** Turn an Open Food Facts product into a full FoodItem draft (price unknown). */
export const offToDraft = (p: OffProduct): Omit<FoodItem, 'costPerGram' | 'lastUpdated'> => ({
  ...p,
  price: p.price ?? { amount: 0, currency: getDefaultCurrency(), store: '', date: Date.now() },
});
