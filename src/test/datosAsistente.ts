import type { Datos } from '@/asistente/responder';
import { GENERICOS } from '@/data/genericos';
import type { Entry, MealType } from '@/data/types';
import { makeLogItem } from '@/lib/nutrition';
import { sumarDias } from '@/plan/ajuste';
import { normalizarPlan, REGULACION } from '@/plan/calculo';
import type { Perfil, Plan } from '@/plan/tipos';

export const HOY = '2026-12-23'; // miércoles
const ms = (dia: string) => { const [a, m, d] = dia.split('-').map(Number); return new Date(a, m - 1, d, 8).getTime(); };
export const ficha = (nombre: string) => GENERICOS.find((g) => g.food.name === nombre)!.food;
export const entrada = (day: string, mealType: MealType, nombre: string, g: number, precio = 0): Entry => {
  const item = { ...makeLogItem(ficha(nombre), g), price: precio };
  return { id: item.id, day, mealType, position: 0, createdAt: 0, item };
};

/** Un plan con fuerza el viernes y tirada larga el domingo, tres semanas de pesajes y algo de diario. */
export function datosPrueba(perfil: Partial<Perfil> = {}, resto: Partial<Datos> = {}): Datos {
  const vacio = { running: null, fuerza: null };
  const plan: Plan = normalizarPlan({
    perfil: { objetivo: 'musculo', sexo: 'hombre', nacimiento: '1990-06-15', alturaCm: 178, pesoKg: 75, presupuestoSemana: 40, excluidos: [], alergenos: [], fechaMeta: '2027-02-07', minutosCocina: 20, diasTaper: [], avisoSalud: false, regulacion: REGULACION, ...perfil },
    semana: [vacio, { running: { tipo: 'suave', km: 6 }, fuerza: null }, vacio, vacio, { running: null, fuerza: { minutos: 60, intensidad: 'media' } }, vacio, { running: { tipo: 'larga', km: 14 }, fuerza: null }],
    agua: { [HOY]: 750 },
  }, HOY);
  const ayer = sumarDias(HOY, -1);
  return {
    hoy: HOY, ahora: new Date(2026, 11, 23, 20), plan, perfil: plan.perfil!, desde: sumarDias(HOY, -92),
    pesajes: Array.from({ length: 22 }, (_, i) => ({ weight: 74.5 + i * 0.02, date: ms(sumarDias(HOY, i - 21)) })),
    entradas: [
      entrada(ayer, 'lunch', 'Arroz blanco cocido', 250, 0.4), entrada(ayer, 'lunch', 'Pechuga de pollo cocinada', 180, 2.1), entrada(ayer, 'dinner', 'Tortilla francesa', 150),
      entrada(HOY, 'breakfast', 'Copos de avena', 60, 0.1), entrada(HOY, 'breakfast', 'Plátano', 120, 0.3), entrada(HOY, 'lunch', 'Pasta cocida', 250), entrada(HOY, 'lunch', 'Atún al natural', 120, 1.5),
    ],
    foods: GENERICOS.map((g) => g.food), meals: [], usos: () => 0,
    ...resto,
  };
}
