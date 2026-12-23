import { describe, expect, it } from 'vitest';
import { sumarDias, type Pesaje } from '@/plan/ajuste';
import { normalizarPlan, REGULACION } from '@/plan/calculo';
import { leerCintura, tocaMedir } from '@/plan/cintura';

const HOY = '2026-12-23';
const hace = (d: number) => sumarDias(HOY, -d);
const plan = (cintura: Record<string, unknown>, perfil = {}) => normalizarPlan({
  perfil: { objetivo: 'mantener', sexo: 'hombre', nacimiento: '1990-06-15', alturaCm: 178, pesoKg: 75, regulacion: REGULACION, ...perfil }, cintura,
}, HOY);
const ms = (dia: string) => { const [a, m, d] = dia.split('-').map(Number); return new Date(a, m - 1, d, 8).getTime(); };
/** Dos pesajes hace 28 días y dos ahora. */
const pesos = (antes: number, ahora: number): Pesaje[] => [[29, antes], [27, antes], [2, ahora], [0, ahora]].map(([d, weight]) => ({ weight, date: ms(hace(d)) }));
const leer = (antes: number, ahora: number, p: Pesaje[] = [], perfil = {}) => leerCintura(plan({ [hace(28)]: antes, [HOY]: ahora }, perfil), p)!;

describe('cintura', () => {
  it('descarta fechas y medidas imposibles', () => {
    expect(plan({ [HOY]: 84.26, [hace(1)]: 20, [hace(2)]: '84', x: 84 }).cintura).toEqual({ [HOY]: 84.3 });
    expect(normalizarPlan({}, HOY).cintura).toEqual({});
  });
  it('con una medida, o dos muy seguidas, no compara', () => {
    expect(leerCintura(plan({}), [])).toBeNull();
    expect(leerCintura(plan({ [HOY]: 84 }), [])!.cambio).toBeUndefined();
    expect(leerCintura(plan({ [hace(5)]: 88, [HOY]: 84 }), [])!.cambio).toBeUndefined();
  });
  it('compara con la medida de hace unas cuatro semanas', () => {
    expect(leerCintura(plan({ [hace(90)]: 95, [hace(30)]: 86, [hace(14)]: 85, [HOY]: 84 }), [])).toMatchObject({ cambio: -2, dias: 30 });
    expect(leerCintura(plan({ [hace(14)]: 85, [HOY]: 84 }), [])).toMatchObject({ cambio: -1, dias: 14 });
  });
  it('menos de 1 cm no es un cambio', () => expect(leer(84, 84.9, pesos(75, 78)).texto).toMatch(/Sin un cambio claro/));
  it('la cruza con el peso', () => {
    expect(leer(86, 84, pesos(75, 75.2)).texto).toMatch(/pierdes grasa y conservas músculo/);
    expect(leer(86, 84, pesos(75, 73)).texto).toMatch(/Bajan la cintura y el peso \(−2 kg\)/);
    expect(leer(86, 84, pesos(75, 76)).texto).toMatch(/ganas músculo/);
    expect(leer(84, 86, pesos(75, 75)).texto).toMatch(/hinchazón/);
    expect(leer(84, 86, pesos(75, 76)).texto).not.toMatch(/normal/);
    expect(leer(84, 86, pesos(75, 76), { objetivo: 'musculo' }).texto).toMatch(/normal que suba/);
  });
  it('sin pesajes suficientes lo dice', () => expect(leer(86, 84, pesos(75, 73).slice(1)).texto).toMatch(/dos pesajes/));
  it('recuerda medir a las dos semanas, solo si ya te medías', () => {
    const toca = (d: number, perfil = {}) => tocaMedir(plan({ [hace(d)]: 84 }, perfil), HOY);
    expect([toca(13), toca(14), toca(42), toca(43)]).toEqual([null, 14, 42, null]);
    expect(tocaMedir(plan({}), HOY)).toBeNull();
    expect(toca(20, { avisoSalud: true })).toBeNull();
  });
  it('con aviso de salud no interpreta', () => expect(leer(86, 84, pesos(75, 73), { avisoSalud: true }).texto).toMatch(/no interpreto/));
});
