import { beforeEach, describe, expect, it } from 'vitest';
import { localFetchApi, resetLocalCache } from '../lib/localApi';
import { normalizarPlan, REGULACION, semanaVacia } from '../plan/calculo';

const semana = semanaVacia();
semana[1] = { running: { tipo: 'suave', km: 8 }, fuerza: null };
const plan = {
  perfil: {
    objetivo: 'musculo', sexo: 'hombre', nacimiento: '1990-06-15', alturaCm: 178, pesoKg: 75, presupuestoSemana: 40,
    excluidos: ['champiñón'], alergenos: ['lacteos', 'soja'], minutosCocina: 20, diasTaper: [1, 3], avisoSalud: false, regulacion: REGULACION,
  },
  semana,
  dias: { '2026-12-23': { running: null, fuerza: { minutos: 45, intensidad: 'media' } } },
  sensaciones: { '2026-12-23': { hambre: 2, energia: 4 } },
  cintura: { '2026-12-23': 84.5 },
  comidosVistos: [], cerrados: [],
  contornos: { '2026-12-23': { brazo: 34.5 } },
  agua: { '2026-12-23': 750 },
  ajustes: [{ fecha: '2026-12-20', kcal: 120, aceptado: true, motivo: 'x' }],
  favoritos: ['tofu-1'],
  entrenosVistos: ['2026-12-22|dominada|h||45/media'],
  entrenosSolos: true,
  desde: '2026-12-01',
};

beforeEach(() => {
  resetLocalCache();
});

describe('localApi', () => {
  it('supports local-first CRUD and full export/import round-trip', async () => {
    const food = {
      barcode: 'tofu-1',
      name: 'Smoked Tofu',
      brand: 'Bio',
      servingSize: 200,
      servingUnit: 'g',
      totalWeight: 200,
      price: { amount: 1.69, currency: 'EUR', store: 'dm', date: 1 },
      costPerGram: 1.69 / 200,
      nutritionalInfo: { calories: 172, protein: 17.5, carbs: 2, fat: 10, fiber: 1.5, sugar: 0.5, sodium: 400 },
      lastUpdated: 1,
      source: 'manual',
    };
    await localFetchApi('PUT', '/foods/tofu-1', food);
    await localFetchApi('POST', '/entries', {
      entries: [{
        id: 'e1',
        day: '2026-03-01',
        mealType: 'lunch',
        position: 1,
        createdAt: 1,
        item: {
          id: 'e1', foodId: 'tofu-1', name: 'Smoked Tofu', servingSize: 200, servingUnit: 'g',
          calories: 344, protein: 35, carbs: 4, fat: 20, fiber: 3, sugar: 1, sodium: 800, price: 1.69, currency: 'EUR',
        },
      }],
    });
    await localFetchApi('PUT', '/meals/m1', { id: 'm1', name: 'Tofu Bowl', foods: [{ food, quantity: 200 }] });
    await localFetchApi('PUT', '/plan', plan);
    await localFetchApi('PUT', '/weights/w1', { weight: 75, date: 10 });

    const exported = await localFetchApi<any>('GET', '/export');
    expect(exported.format).toBe('plato-copia');
    expect(exported.foods).toHaveLength(1);
    expect(exported.entries).toHaveLength(1);
    expect(exported.meals).toHaveLength(1);
    expect(exported.weights).toHaveLength(1);

    // Import into a clean local store and verify round-trip
    resetLocalCache();
    await localFetchApi('POST', '/import', exported);
    const foods = await localFetchApi<any[]>('GET', '/foods');
    const meals = await localFetchApi<any[]>('GET', '/meals');
    const weights = await localFetchApi<any[]>('GET', '/weights');
    expect(foods.map((f) => f.barcode)).toEqual(['tofu-1']);
    expect(meals.map((m) => m.name)).toEqual(['Tofu Bowl']);
    expect(weights).toHaveLength(1);
    expect(await localFetchApi('GET', '/plan')).toEqual(plan);
    expect(normalizarPlan(exported.plan, '2026-12-23')).toEqual(plan);
  });
});
