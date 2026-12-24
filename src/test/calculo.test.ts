import { describe, expect, it } from 'vitest';
import {
  cargaDe, diaSemana, edad, erroresPerfil, imc, metabolismoBasal, normalizarPlan, objetivoDelDia, pesoEn, REGULACION, semanaVacia, SIN_CARGA, tipoDia,
} from '@/plan/calculo';
import type { Carga, Perfil, Regulacion } from '@/plan/tipos';

const HOY = '2026-12-23';
const perfil = (o: Partial<Omit<Perfil, 'regulacion'>> & { regulacion?: Partial<Regulacion> } = {}): Perfil => ({
  objetivo: 'musculo', sexo: 'hombre', nacimiento: '1990-06-15', alturaCm: 178, pesoKg: 75, presupuestoSemana: 40,
  excluidos: [], alergenos: [], minutosCocina: 20, diasTaper: [], avisoSalud: false, ...o, regulacion: { ...REGULACION, ...o.regulacion },
});
const correr = (km: number, tipo: 'suave' | 'duro' | 'larga' = 'suave', kcalReloj?: number): Carga => ({ running: { km, tipo, kcalReloj }, fuerza: null });
const fuerza = (minutos: number, intensidad: 'suave' | 'media' | 'dura' = 'media'): Carga => ({ running: null, fuerza: { minutos, intensidad } });
const calc = (p: Perfil, c: Carga, peso = p.pesoKg) => objetivoDelDia(p, c, peso, HOY);

describe('datos básicos', () => {
  it('calcula la edad el día antes y el día del cumpleaños', () => {
    expect(edad('1990-06-15', '2026-06-14')).toBe(35);
    expect(edad('1990-06-15', '2026-06-15')).toBe(36);
  });
  it('Mifflin-St Jeor coincide con la fórmula publicada', () => {
    expect(metabolismoBasal({ sexo: 'hombre', alturaCm: 178 }, 75, 36)).toBeCloseTo(1687.5);
    expect(metabolismoBasal({ sexo: 'mujer', alturaCm: 165 }, 60, 30)).toBeCloseTo(1320.25);
  });
  it('la semana empieza en lunes', () => {
    expect(diaSemana('2026-12-21')).toBe(0);
    expect(diaSemana('2026-12-27')).toBe(6);
  });
  it('suma el boxeo por minutos, sin contar dos veces el reposo', () => {
    const box = (tipo: 'saco' | 'sombra' | 'pies', minutos: number, intensidad: 'suave' | 'media' | 'dura', kcalReloj?: number): Carga => ({ running: null, fuerza: null, boxeo: { tipo, minutos, intensidad, kcalReloj } });
    const paso = (c: Carga) => calc(perfil(), c).pasos.find((p) => p.clave === 'boxeo')?.kcal;
    expect(paso(box('saco', 30, 'media'))).toBe(180); // (5,8 − 1) × 75 × 0,5
    expect(paso(box('saco', 30, 'dura'))).toBe(230);
    expect(paso(box('sombra', 20, 'media'))).toBe(70);
    expect(paso(box('saco', 30, 'media', 412))).toBe(410);
    expect(paso(SIN_CARGA)).toBeUndefined();
    expect([box('sombra', 20, 'dura'), box('saco', 45, 'media'), box('saco', 60, 'suave'), { ...box('saco', 45, 'dura'), ...correr(18), boxeo: box('saco', 45, 'dura').boxeo }].map(tipoDia)).toEqual(['fuerza', 'suave', 'fuerza', 'duro']);
  });
  it('clasifica el día, y una distancia larga cuenta como dura', () => {
    expect([SIN_CARGA, fuerza(45), correr(8), correr(8, 'duro'), correr(18)].map(tipoDia)).toEqual(['descanso', 'fuerza', 'suave', 'duro', 'duro']);
  });
});

describe('objetivo del día', () => {
  it('desglosa el cálculo con números comprobados a mano', () => {
    const o = calc(perfil(), { running: { km: 10, tipo: 'suave' }, fuerza: { minutos: 60, intensidad: 'media' } });
    // 1687,5 × 1,3 = 2190 · 10 km × 75 kg = 750 · 60 × 5 = 300 · 7,5 % de 3240 = 240
    expect(o.pasos.map((p) => [p.clave, p.kcal])).toEqual([['base', 2190], ['running', 750], ['fuerza', 300], ['objetivo', 240]]);
    expect(o.kcal).toBe(3480);
    expect(o.proteina).toBe(143);
  });
  it('la proteína no cambia con la carga y los hidratos suben con el running', () => {
    const [d, s, x] = [SIN_CARGA, correr(6), correr(12, 'duro')].map((c) => calc(perfil(), c));
    expect(new Set([d.proteina, s.proteina, x.proteina]).size).toBe(1);
    expect(d.hidratos).toBeLessThan(s.hidratos);
    expect(s.hidratos).toBeLessThan(x.hidratos);
  });
  it('usa el gasto del reloj si existe', () => {
    expect(calc(perfil(), correr(10, 'suave', 612)).pasos[1].kcal).toBe(610);
  });
  it('no aplica déficit con aviso de salud ni con peso bajo', () => {
    expect(calc(perfil({ objetivo: 'grasa' }), SIN_CARGA).pasos.some((p) => p.clave === 'objetivo')).toBe(true);
    for (const o of [calc(perfil({ objetivo: 'grasa', avisoSalud: true }), SIN_CARGA), calc(perfil({ objetivo: 'grasa', pesoKg: 57 }), SIN_CARGA)]) {
      expect(o.pasos.some((p) => p.clave === 'objetivo')).toBe(false);
      expect(o.notas.length).toBeGreaterThan(0);
    }
  });
});

describe('reglas que no se rompen nunca (barrido de combinaciones)', () => {
  it('mínimos, proteína estable, grasa mínima y suma de macros', () => {
    const cargas: Carga[] = [SIN_CARGA, fuerza(30, 'suave'), fuerza(120, 'dura'), correr(3), correr(12, 'duro'), correr(21, 'larga'), correr(42, 'larga'),
      { running: { km: 10, tipo: 'duro' }, fuerza: { minutos: 60, intensidad: 'dura' } }];
    const regs = [{}, { factorVida: 1.2, deficit: 20, superavit: 0, proteina: 2.2 }, { factorVida: 1.7, superavit: 15, hidratosDuro: 10, proteina: 1.6 }];
    const fallos: string[] = [];
    let n = 0;
    for (const sexo of ['hombre', 'mujer'] as const) for (const objetivo of ['musculo', 'mantener', 'grasa'] as const)
      for (const pesoKg of [42, 55, 75, 100, 160, 250]) for (const alturaCm of [145, 165, 178, 200]) for (const nac of ['2005-01-01', '1980-01-01', '1940-01-01'])
        for (const r of regs) {
          const p = perfil({ sexo, objetivo, pesoKg, alturaCm, nacimiento: nac, regulacion: r });
          const basal = metabolismoBasal(p, pesoKg, edad(nac, HOY));
          const prote = new Set<number>();
          for (const c of cargas) {
            n++;
            const o = calc(p, c);
            prote.add(o.proteina);
            const donde = JSON.stringify({ sexo, objetivo, pesoKg, alturaCm, nac, r, c, o });
            if (o.kcal < basal || o.kcal < (sexo === 'hombre' ? 1500 : 1200)) fallos.push(`mínimo ${donde}`);
            if (o.pasos.reduce((s, x) => s + x.kcal, 0) !== o.kcal) fallos.push(`pasos ${donde}`);
            if (Math.abs(o.proteina * 4 + o.hidratos * 4 + o.grasa * 9 - o.kcal) > 9) fallos.push(`macros ${donde}`);
            if (o.grasa * 9 < o.kcal * 0.2 - 9) fallos.push(`grasa ${donde}`);
            if (o.hidratos < 0) fallos.push(`hidratos ${donde}`);
          }
          if (prote.size !== 1) fallos.push(`proteína variable ${JSON.stringify(p)}`);
        }
    expect(n).toBeGreaterThan(3000);
    expect(fallos.slice(0, 3)).toEqual([]);
  });
});

describe('plan guardado', () => {
  it('el día concreto manda sobre la semana tipo', () => {
    const semana = semanaVacia();
    semana[2] = correr(8);
    expect(cargaDe({ semana, dias: {} }, HOY).running?.km).toBe(8);
    expect(cargaDe({ semana, dias: { [HOY]: SIN_CARGA } }, HOY)).toEqual(SIN_CARGA);
  });
  it('usa el pesaje vigente ese día', () => {
    const t = (d: number) => new Date(2026, 11, d, 8).getTime();
    const logs = [{ weight: 76, date: t(20) }, { weight: 77, date: t(23) }];
    expect(pesoEn('2026-12-19', logs, perfil())).toBe(75);
    expect(pesoEn('2026-12-22', logs, perfil())).toBe(76);
    expect(pesoEn('2026-12-23', logs, perfil())).toBe(77);
  });
  it('rechaza menores, pesos objetivo peligrosos y valores imposibles', () => {
    expect(erroresPerfil(perfil(), HOY)).toEqual({});
    expect(erroresPerfil(perfil({ nacimiento: '2009-01-01' }), HOY).nacimiento).toContain('18');
    expect(erroresPerfil(perfil({ pesoObjetivoKg: 50 }), HOY).pesoObjetivoKg).toBeTruthy();
    expect(erroresPerfil(perfil({ alturaCm: 1.78 }), HOY).alturaCm).toBeTruthy();
    expect(imc(75, 178)).toBeCloseTo(23.67, 1);
  });
  it('sanea datos importados sin fallar', () => {
    for (const malo of [null, 3, 'x', [], { perfil: 5, semana: 'a', dias: [] }]) {
      const p = normalizarPlan(malo, HOY);
      expect(p.perfil).toBeNull();
      expect(p.semana).toHaveLength(7);
    }
    const p = normalizarPlan({ perfil: { ...perfil(), regulacion: { deficit: 60, proteina: 0 } }, semana: [{ running: { km: -5 } }, { running: { km: 9, tipo: 'raro' } }], dias: { '2026-02-30': {}, [HOY]: fuerza(40) } }, HOY);
    expect(p.perfil?.regulacion.deficit).toBe(20);
    expect(p.perfil?.regulacion.proteina).toBe(1.6);
    expect(p.semana[0].running).toBeNull();
    expect(p.semana[1].running?.tipo).toBe('suave');
    expect(Object.keys(p.dias)).toEqual([HOY]);
    expect(normalizarPlan(JSON.parse(JSON.stringify(p)), HOY)).toEqual(p);
  });
});
