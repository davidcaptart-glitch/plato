import { describe, expect, it } from 'vitest';
import { conSigno, evaluar, ritmoPeso, sumarDias, tendenciaPeso, type Pesaje } from '@/plan/ajuste';
import { ajusteEn, normalizarPlan, objetivoDe, objetivoDelDia, REGULACION, SIN_CARGA } from '@/plan/calculo';
import type { Perfil, Plan } from '@/plan/tipos';

const HOY = '2026-12-23';
const ms = (dia: string, h = 8) => { const [a, m, d] = dia.split('-').map(Number); return new Date(a, m - 1, d, h).getTime(); };
const planDe = (perfil: Partial<Perfil> = {}, resto: Partial<Plan> = {}): Plan =>
  normalizarPlan({
    perfil: { objetivo: 'musculo', sexo: 'hombre', nacimiento: '1990-06-15', alturaCm: 178, pesoKg: 75, presupuestoSemana: 40, excluidos: [], minutosCocina: 20, diasTaper: [], avisoSalud: false, regulacion: REGULACION, ...perfil },
    ...resto,
  }, HOY);
/** Pesajes diarios con un ritmo dado (kg/semana), terminando hoy. */
const pesos = (ritmo: number, dias = 22, base = 75, ruido = 0): Pesaje[] =>
  Array.from({ length: dias }, (_, i) => ({ weight: base + (ritmo / 7) * (i - dias + 1) + (i % 2 ? ruido : -ruido), date: ms(sumarDias(HOY, i - dias + 1)) }));
/** Come `factor` veces su objetivo durante `dias` días, hasta ayer. */
const comer = (plan: Plan, p: Pesaje[], factor = 1, dias = 21) =>
  new Map(Array.from({ length: dias }, (_, i) => sumarDias(HOY, i - dias)).map((d) => [d, objetivoDe(plan, plan.perfil!, d, p).kcal * factor]));
const mirar = (plan: Plan, p: Pesaje[], factor = 1, dias = 21) => evaluar(plan, p, comer(plan, p, factor, dias), HOY)!;

describe('tendencia', () => {
  it('usa el último pesaje del día y suaviza los picos', () => {
    const t = tendenciaPeso([{ weight: 80, date: ms('2026-12-02') }, { weight: 74, date: ms('2026-12-01', 7) }, { weight: 75, date: ms('2026-12-01', 9) }]);
    expect(t.map((x) => x.peso)).toEqual([75, 80]);
    expect(t[1].tendencia).toBeCloseTo(75.5);
  });
  it('mide el ritmo real sin retraso, y el error crece con el ruido', () => {
    const limpio = ritmoPeso(tendenciaPeso(pesos(0.2)))!;
    expect(limpio.ritmo).toBeCloseTo(0.2);
    expect(limpio.error).toBeCloseTo(0);
    expect(ritmoPeso(tendenciaPeso(pesos(0.2, 22, 75, 1)))!.error).toBeGreaterThan(0.2);
    expect(ritmoPeso([])).toBeNull();
  });
  it('escribe el signo', () => expect([0.123, -0.5, 0.001].map((x) => conSigno(x))).toEqual(['+0,12', '−0,5', '0']));
});

describe('propuesta', () => {
  it('estancado al ganar músculo: sube entre 100 y 150 y lo explica', () => {
    const e = mirar(planDe(), pesos(0));
    expect(e.estado).toBe('propuesta');
    expect(e.cambio).toBe(150);
    expect(e.texto).toContain('buscas entre +0,1 y +0,25');
    expect(e.texto).toContain('La proteína no cambia');
  });
  it('dentro del ritmo no toca nada', () => {
    expect(mirar(planDe(), pesos(0.18)).estado).toBe('bien');
    expect(mirar(planDe({ objetivo: 'mantener' }), pesos(0.05)).estado).toBe('bien');
    expect(mirar(planDe({ objetivo: 'grasa' }), pesos(-0.4)).estado).toBe('bien');
  });
  it('sube demasiado rápido: recorta', () => expect(mirar(planDe(), pesos(0.6)).cambio).toBe(-150));
  it('pierde demasiado rápido: suma', () => expect(mirar(planDe({ objetivo: 'grasa' }), pesos(-1)).cambio).toBe(150));
  it('calcula el gasto observado', () => {
    const plan = planDe();
    const p = pesos(0);
    const k = [...comer(plan, p).values()];
    expect(mirar(plan, p).gasto).toBe(Math.round(k.reduce((a, b) => a + b, 0) / k.length));
  });
  it('faltan días, pesajes o registros: no opina', () => {
    expect(mirar(planDe(), pesos(0), 1, 13).estado).toBe('faltan');
    expect(mirar(planDe(), pesos(0).slice(-3)).estado).toBe('faltan');
    expect(mirar(planDe(), pesos(0), 0.4).estado).toBe('faltan');
    expect(evaluar(planDe(), [], new Map(), HOY)!.estado).toBe('faltan');
    const p = pesos(0);
    const huecos = new Map([...comer(planDe(), p)].filter((_, i) => i % 2 === 0));
    const e = evaluar(planDe(), p, huecos, HOY)!;
    expect(e.estado).toBe('faltan');
    expect(e.texto).toContain('registrar mejor');
  });
  it('si no se ha comido lo pedido, no cambia el objetivo', () => {
    expect(mirar(planDe(), pesos(0), 0.85).estado).toBe('comida');
    expect(mirar(planDe(), pesos(0.6), 1.15).estado).toBe('comida');
  });
  it('con pesajes muy dispersos espera', () => expect(mirar(planDe(), pesos(0, 22, 75, 2)).estado).toBe('variable'));
  it('con condición de salud nunca propone', () => {
    expect(mirar(planDe({ avisoSalud: true }), pesos(0)).estado).toBe('salud');
    expect(mirar(planDe({ avisoSalud: true }), pesos(1)).cambio).toBeUndefined();
  });
  it('no recorta con poca energía, con peso bajo ni por debajo del mínimo seguro', () => {
    const sensaciones = Object.fromEntries([1, 2, 3, 4, 5].map((i) => [sumarDias(HOY, -i), { energia: 2 }]));
    expect(mirar(planDe({ objetivo: 'grasa' }, { sensaciones }), pesos(0)).estado).toBe('cuidado');
    expect(mirar(planDe({ objetivo: 'mantener', pesoKg: 57 }), pesos(0.5, 22, 57)).estado).toBe('limite');
    const enMinimo = planDe({ objetivo: 'grasa', regulacion: { ...REGULACION, factorVida: 1.2, deficit: 20 } });
    expect(mirar(enMinimo, pesos(0)).estado).toBe('limite');
  });
  it('avisa al llegar al peso meta', () => {
    expect(mirar(planDe({ objetivo: 'grasa', pesoObjetivoKg: 76 }), pesos(0)).estado).toBe('meta');
  });
  it('tras aceptar espera dos semanas; tras descartar, una', () => {
    const con = (dias: number, aceptado: boolean) => mirar(planDe({}, { ajustes: [{ fecha: sumarDias(HOY, -dias), kcal: 100, aceptado, motivo: '' }] }), pesos(0)).estado;
    expect(con(5, true)).toBe('faltan');
    expect(con(15, true)).toBe('propuesta');
    expect(con(3, false)).toBe('descartada');
    expect(con(7, false)).toBe('propuesta');
  });
  it('cambiar de objetivo empieza a contar de nuevo', () => {
    expect(mirar(planDe({}, { desde: sumarDias(HOY, -6) }), pesos(0)).estado).toBe('faltan');
  });
  it('la suma de ajustes tiene tope', () => {
    const plan = planDe({}, { ajustes: [1, 2].map((i) => ({ fecha: sumarDias(HOY, -40 - i), kcal: 300, aceptado: true, motivo: '' })) });
    expect(ajusteEn(plan, HOY)).toBe(500);
    expect(mirar(plan, pesos(0)).estado).toBe('limite');
  });
});

describe('el ajuste en el objetivo del día', () => {
  it('va a hidratos, no toca proteína ni grasa y no cambia los días pasados', () => {
    const plan = planDe({}, { semana: Array.from({ length: 7 }, () => ({ running: { km: 8, tipo: 'suave' }, fuerza: null })), ajustes: [{ fecha: HOY, kcal: 120, aceptado: true, motivo: '' }, { fecha: HOY, kcal: 999, aceptado: false, motivo: '' }] } as Partial<Plan>);
    const antes = objetivoDe(plan, plan.perfil!, sumarDias(HOY, -1), []);
    const hoy = objetivoDe(plan, plan.perfil!, HOY, []);
    expect(hoy.kcal - antes.kcal).toBe(120);
    expect(hoy.hidratos - antes.hidratos).toBe(30);
    expect([hoy.proteina, hoy.grasa]).toEqual([antes.proteina, antes.grasa]);
    expect(hoy.pasos.reduce((s, p) => s + p.kcal, 0)).toBe(hoy.kcal);
  });
  it('un recorte aceptado se ignora con aviso de salud y respeta el mínimo', () => {
    const p = planDe().perfil!;
    const kcal = (x: Perfil, a: number) => objetivoDelDia(x, SIN_CARGA, 75, HOY, a).kcal;
    expect(kcal({ ...p, avisoSalud: true }, -200)).toBe(kcal({ ...p, avisoSalud: true }, 0));
    expect(kcal({ ...p, objetivo: 'grasa' }, -400)).toBe(1690);
  });
  it('limpia lo importado', () => {
    const plan = normalizarPlan({ sensaciones: { [HOY]: { hambre: 9, energia: 3 }, mal: { hambre: 1 } }, ajustes: [{ fecha: 'x', kcal: 1 }, { fecha: HOY, kcal: 1e9, aceptado: 'si' }], favoritos: ['a', 'a', 3], desde: 'ayer' }, HOY);
    expect(plan.sensaciones).toEqual({ [HOY]: { energia: 3 } });
    expect(plan.ajustes).toEqual([{ fecha: HOY, kcal: 900, aceptado: false, motivo: '' }]);
    expect(plan.favoritos).toEqual(['a']);
    expect(plan.desde).toBe('');
  });
});
