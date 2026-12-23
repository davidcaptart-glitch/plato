import { ApiError } from './api';
import { normalizarPlan } from '@/plan/calculo';
import type { Plan } from '@/plan/tipos';
import type { Entry, FoodItem, Meal, WeightLog } from '@/data/types';
import { vaciarBuzon } from '@/suite/buzon';
import { ENERGIA, SEMANA } from '@/suite/entrenos';
import { MENU, ORDEN } from '@/suite/taper';
import { todayKey } from './dates';

// Adaptado de Nutrito (MIT). Todos los datos viven en IndexedDB, en el móvil.
// Aquí no hay servidor: las «rutas» son el contrato que usan las pantallas.

const DB_NAME = 'plato';
const STORE_NAME = 'estado';
const RECORD_KEY = 'datos';

export interface PriceRecord {
  amount: number;
  currency: string;
  store: string;
  weight: number;
  date: number;
}

interface LocalDataset {
  foods: FoodItem[];
  priceHistory: Record<string, PriceRecord[]>;
  entries: Entry[];
  meals: Meal[];
  weights: WeightLog[];
  plan: Plan;
}

const emptyDataset = (): LocalDataset => ({
  foods: [], priceHistory: {}, entries: [], meals: [], weights: [], plan: normalizarPlan(null, todayKey()),
});

let state: LocalDataset | null = null;
let loading: Promise<LocalDataset> | null = null;
let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE_NAME);
    req.onsuccess = () => {
      req.result.onclose = () => { dbPromise = null; };
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
  }).catch((e) => {
    dbPromise = null;
    throw e;
  });
  return dbPromise;
}

async function read(): Promise<LocalDataset> {
  if (typeof indexedDB === 'undefined') return emptyDataset(); // tests en Node
  let db: IDBDatabase;
  try {
    db = await openDb();
  } catch {
    throw new ApiError(500, 'El navegador no deja guardar datos. Si estás en modo privado, abre Plato en una ventana normal.');
  }
  const data = await new Promise<Partial<LocalDataset> | undefined>((resolve, reject) => {
    const req = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(RECORD_KEY);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return { ...emptyDataset(), ...data, plan: normalizarPlan(data?.plan, todayKey()) };
}

/** Guarda todo. Si no se puede, falla con un aviso en vez de perder datos en silencio. */
async function persist(data: LocalDataset): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(data, RECORD_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } catch (e) {
    console.error(e);
    resetLocalCache(); // lo que se ve debe ser lo que hay guardado
    throw new ApiError(500, 'No se ha podido guardar en el móvil. Comprueba que queda espacio libre.');
  }
  canal?.postMessage('cambio');
}

function getState(): Promise<LocalDataset> {
  if (state) return Promise.resolve(state);
  loading ??= read().then(
    (d) => (state = d),
    (e) => {
      loading = null;
      throw e;
    },
  );
  return loading;
}

/** Olvida la copia en memoria: la próxima lectura vuelve a IndexedDB. */
export function resetLocalCache() {
  state = null;
  loading = null;
}

// Si Plato está abierto en dos pestañas, la otra relee para no pisar los cambios.
const canal = typeof window !== 'undefined' && 'BroadcastChannel' in window ? new BroadcastChannel('plato') : null;
export function onCambioExterno(aviso: () => void) {
  if (canal) canal.onmessage = () => { resetLocalCache(); aviso(); };
}

/** Borra todos los datos de Plato de este móvil. */
export async function borrarTodo() {
  const vacio = emptyDataset();
  await persist(vacio);
  state = vacio;
  // También lo enviado a Táper, su respuesta y la semana para Dominada y Zancada. Si el buzón falla, los datos propios ya están borrados.
  await vaciarBuzon([ORDEN, MENU, SEMANA, ENERGIA]).catch(() => {});
}

function decode(raw: string) {
  try {
    return decodeURIComponent(raw);
  } catch {
    throw new ApiError(400, 'Malformed URL parameter');
  }
}

export async function localFetchApi<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const url = new URL(path, 'https://plato.local');
  const pathname = url.pathname.replace(/\/$/, '') || '/';
  const state = await getState();
  const save = () => persist(state);

  // Entries
  if (method === 'GET' && pathname === '/entries') {
    const from = url.searchParams.get('from') ?? '';
    const to = url.searchParams.get('to') ?? from;
    const rows = state.entries
      .filter((e) => e.day >= from && e.day <= to)
      .sort((a, b) => a.day.localeCompare(b.day) || a.position - b.position);
    return rows as T;
  }
  if (method === 'POST' && pathname === '/entries') {
    const incoming = ((body as { entries?: Entry[] })?.entries ?? []);
    const byId = new Map(state.entries.map((e) => [e.id, e]));
    for (const e of incoming) {
      byId.set(e.id, { ...e, item: { ...e.item, id: e.id } });
    }
    state.entries = [...byId.values()];
    await save();
    return { ok: true } as T;
  }
  if (method === 'DELETE' && pathname === '/entries') {
    const ids = new Set((url.searchParams.get('ids') ?? '').split(',').filter(Boolean));
    state.entries = state.entries.filter((e) => !ids.has(e.id));
    await save();
    return { ok: true } as T;
  }

  // Recent foods
  if (method === 'GET' && pathname === '/recent') {
    const cutoff = Date.now() - 180 * 86_400_000;
    const byFood = new Map<string, { foodId: string; lastUsed: number; uses: number; lastAmount: number }>();
    const sorted = [...state.entries].sort((a, b) => b.createdAt - a.createdAt);
    for (const e of sorted) {
      const foodId = e.item?.foodId;
      if (!foodId || e.createdAt <= cutoff) continue;
      const cur = byFood.get(foodId);
      if (!cur) {
        byFood.set(foodId, { foodId, lastUsed: e.createdAt, uses: 1, lastAmount: e.item.servingSize });
      } else {
        cur.uses += 1;
      }
    }
    return [...byFood.values()].sort((a, b) => b.lastUsed - a.lastUsed).slice(0, 40) as T;
  }

  // Foods
  if (method === 'GET' && pathname === '/foods') {
    return [...state.foods].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })) as T;
  }
  const foodPricesMatch = pathname.match(/^\/foods\/([^/]+)\/prices$/);
  if (method === 'GET' && foodPricesMatch) {
    const id = decode(foodPricesMatch[1]);
    return [...(state.priceHistory[id] ?? [])].sort((a, b) => b.date - a.date).slice(0, 100) as T;
  }
  const foodMatch = pathname.match(/^\/foods\/([^/]+)$/);
  if (method === 'PUT' && foodMatch) {
    const id = decode(foodMatch[1]);
    const raw = body as FoodItem;
    const now = Date.now();
    const totalWeight = Number(raw.totalWeight) || 0;
    const amount = Number(raw.price?.amount) || 0;
    const food: FoodItem = {
      ...raw,
      barcode: id,
      totalWeight,
      price: {
        amount,
        currency: raw.price?.currency || 'EUR',
        store: raw.price?.store || '',
        date: raw.price?.date || now,
      },
      costPerGram: totalWeight > 0 ? amount / totalWeight : 0,
      lastUpdated: now,
    };
    const old = state.foods.find((f) => f.barcode === id);
    state.foods = [food, ...state.foods.filter((f) => f.barcode !== id)];
    if (!old || old.price.amount !== food.price.amount || old.totalWeight !== food.totalWeight) {
      const list = state.priceHistory[id] ?? [];
      list.push({
        amount: food.price.amount,
        currency: food.price.currency,
        store: food.price.store,
        weight: food.totalWeight,
        date: now,
      });
      state.priceHistory[id] = list;
    }
    await save();
    return food as T;
  }
  if (method === 'DELETE' && foodMatch) {
    const id = decode(foodMatch[1]);
    state.foods = state.foods.filter((f) => f.barcode !== id);
    delete state.priceHistory[id];
    await save();
    return { ok: true } as T;
  }

  // Meals
  if (method === 'GET' && pathname === '/meals') {
    return [...state.meals]
      .sort((a, b) => b.lastUpdated - a.lastUpdated)
      .map((m) => ({ ...m, isOwner: true })) as T;
  }
  const mealMatch = pathname.match(/^\/meals\/([^/]+)$/);
  if (method === 'PUT' && mealMatch) {
    const id = decode(mealMatch[1]);
    const m = body as Meal;
    const next: Meal = { ...m, id, lastUpdated: Date.now(), isOwner: true };
    state.meals = [next, ...state.meals.filter((x) => x.id !== id)];
    await save();
    return { ok: true } as T;
  }
  if (method === 'DELETE' && mealMatch) {
    const id = decode(mealMatch[1]);
    state.meals = state.meals.filter((m) => m.id !== id);
    await save();
    return { ok: true } as T;
  }

  // Perfil, semana tipo y cambios por día
  if (method === 'GET' && pathname === '/plan') return state.plan as T;
  if (method === 'PUT' && pathname === '/plan') {
    state.plan = normalizarPlan(body, todayKey());
    await save();
    return state.plan as T;
  }

  // Weights
  if (method === 'GET' && pathname === '/weights') {
    const limit = Math.min(1000, Math.max(1, Number(url.searchParams.get('limit')) || 90));
    return [...state.weights].sort((a, b) => b.date - a.date).slice(0, limit) as T;
  }
  if (method === 'POST' && pathname === '/weights/borrar') {
    const ids = new Set((body as { ids?: string[] })?.ids);
    state.weights = state.weights.filter((w) => !ids.has(w.id));
    await save();
    return { ok: true } as T;
  }
  const weightMatch = pathname.match(/^\/weights\/([^/]+)$/);
  if (method === 'PUT' && weightMatch) {
    const id = decode(weightMatch[1]);
    const w = body as { weight: number; date?: number };
    const next: WeightLog = { id, weight: Number(w.weight), date: Number(w.date) || Date.now() };
    state.weights = [next, ...state.weights.filter((x) => x.id !== id)];
    await save();
    return { ok: true } as T;
  }
  if (method === 'DELETE' && weightMatch) {
    const id = decode(weightMatch[1]);
    state.weights = state.weights.filter((w) => w.id !== id);
    await save();
    return { ok: true } as T;
  }

  // Copia de seguridad
  if (method === 'GET' && pathname === '/export') {
    return {
      format: 'plato-copia',
      version: 1,
      exportedAt: new Date().toISOString(),
      entries: [...state.entries].sort((a, b) => a.day.localeCompare(b.day) || a.position - b.position),
      meals: state.meals,
      plan: state.plan,
      weights: state.weights,
      foods: [...state.foods].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })),
    } as T;
  }
  if (method === 'POST' && pathname === '/import') {
    const b = (body ?? {}) as Partial<LocalDataset>;
    let written = 0;
    if (Array.isArray(b.foods)) {
      const map = new Map(state.foods.map((f) => [f.barcode, f]));
      for (const f of b.foods) {
        if (!f?.barcode) continue;
        const prev = map.get(f.barcode);
        if (!prev || (f.lastUpdated ?? 0) >= prev.lastUpdated) {
          map.set(f.barcode, f);
        }
        written++;
      }
      state.foods = [...map.values()];
    }
    if (Array.isArray(b.entries)) {
      const map = new Map(state.entries.map((e) => [e.id, e]));
      for (const e of b.entries) {
        if (!e?.id) continue;
        map.set(e.id, { ...e, item: { ...e.item, id: e.id } });
        written++;
      }
      state.entries = [...map.values()];
    }
    if (Array.isArray(b.meals)) {
      const map = new Map(state.meals.map((m) => [m.id, m]));
      for (const m of b.meals) {
        if (!m?.id) continue;
        map.set(m.id, { ...m, isOwner: true });
        written++;
      }
      state.meals = [...map.values()];
    }
    if (b.plan) {
      state.plan = normalizarPlan(b.plan, todayKey());
      written++;
    }
    if (Array.isArray(b.weights)) {
      const map = new Map(state.weights.map((w) => [w.id, w]));
      for (const w of b.weights) {
        if (!w?.id || !(Number(w.weight) > 0)) continue;
        map.set(w.id, { id: w.id, weight: Number(w.weight), date: Number(w.date) || Date.now() });
        written++;
      }
      state.weights = [...map.values()];
    }
    await save();
    return { ok: true, written } as T;
  }

  throw new ApiError(404, `Not found: ${method} ${pathname}`);
}
