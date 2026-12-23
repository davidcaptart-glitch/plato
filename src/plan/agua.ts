/*
 * Agua que bebes. La referencia es orientativa: la EFSA da 2,5 l al día para hombres y 2 l para mujeres contando
 * la comida, que aporta alrededor del 20 %. No sale de Plato ni cambia el cálculo.
 */
import type { Plan } from './tipos';

export const AGUA_MAX = 10_000;
export const LIMITES_META = [500, 5000] as const;

/** Meta en ml, o null si no conviene dar una: con una condición de salud la decide el médico. */
export function metaAgua(plan: Pick<Plan, 'perfil' | 'aguaMeta'>): number | null {
  if (plan.aguaMeta) return plan.aguaMeta;
  if (!plan.perfil || plan.perfil.avisoSalud) return null;
  return plan.perfil.sexo === 'hombre' ? 2000 : 1600;
}

export function sumarAgua(plan: Plan, dia: string, ml: number): Plan {
  const total = Math.min(AGUA_MAX, Math.max(0, (plan.agua[dia] ?? 0) + ml));
  const agua = { ...plan.agua };
  if (total) agua[dia] = total;
  else delete agua[dia];
  return { ...plan, agua };
}

export const litros = (ml: number) => `${(ml / 1000).toLocaleString('es-ES', { maximumFractionDigits: 2 })} l`;
