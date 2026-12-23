import { describe, expect, it } from 'vitest';
import { sumarDias } from '@/plan/ajuste';
import { normalizarPlan, REGULACION } from '@/plan/calculo';
import type { Perfil } from '@/plan/tipos';
import { crearOrden, CUOTA, cumplimiento, leerMenu, leerOrden, ordenAlDia, renegociar, RONDAS_MAX, type Orden, type PlatoMenu } from '@/suite/taper';

const HOY = '2026-12-23'; // miércoles
const GEN = '2026-12-23T09:00:00.000Z';
const planDe = (perfil: Partial<Perfil> = {}) => normalizarPlan({
  perfil: { objetivo: 'musculo', sexo: 'hombre', nacimiento: '1990-06-15', alturaCm: 178, pesoKg: 75, presupuestoSemana: 40, excluidos: ['champiñón'], minutosCocina: 20, diasTaper: [0, 2], avisoSalud: false, regulacion: REGULACION, ...perfil },
  semana: [null, { running: { tipo: 'suave', km: 8 } }, null, { fuerza: { minutos: 60, intensidad: 'media' } }, null, null, { running: { tipo: 'larga', km: 16 } }],
}, HOY);
const ordenDe = (perfil: Partial<Perfil> = {}, hoy = HOY) => { const p = planDe(perfil); return crearOrden(p, p.perfil!, [], hoy, GEN, '0.3.0'); };

/** Un menú que da exactamente lo que pide la orden en comida y cena. */
const menuDe = (o: Orden, cambia: (p: PlatoMenu, i: number) => Partial<PlatoMenu> = () => ({})) => leerMenu({
  esquema: 'taper.menu.v1', origen: 'taper', versionApp: 124, generado: GEN, desde: o.desde, hasta: o.hasta,
  datos: {
    orden: o.generado, compra: [],
    dias: o.datos.dias.map((d, i) => ({
      fecha: d.fecha,
      platos: d.comidas.map((c): PlatoMenu => {
        const p = { momento: c.momento, receta: 'x', nombre: 'Plato', taper: c.taper, raciones: 1, kcal: c.kcal, proteina_g: c.proteina_g, hidratos_g: c.hidratos_g, grasa_g: c.grasa_g, coste_eur: 2, excluidos: [] };
        return { ...p, ...cambia(p, i) };
      }),
    })),
  },
})!;

describe('orden', () => {
  const o = ordenDe();
  it('cubre 14 días con más hidratos al correr y la misma proteína', () => {
    expect([o.desde, o.hasta, o.datos.dias.length]).toEqual([HOY, sumarDias(HOY, 13), 14]);
    const de = (f: string) => o.datos.dias.find((d) => d.fecha === f)!;
    expect(de('2026-12-27').tipo).toBe('duro');
    expect(de('2026-12-27').hidratos_g).toBeGreaterThan(de(HOY).hidratos_g + 100);
    expect(new Set(o.datos.dias.map((d) => d.proteina_g)).size).toBe(1);
  });
  it('marca los días de táper, el tope de coste y lo excluido', () => {
    expect(o.datos.tapers_fuera).toEqual(['2026-12-23', '2026-12-28', '2026-12-30', '2027-01-04']);
    expect(o.datos.dias[0].comidas.map((c) => [c.momento, c.taper])).toEqual([['comida', true], ['cena', false]]);
    expect(o.datos.dias[0].comidas[0].coste_max_eur).toBe(2);
    expect(o.datos.excluidos).toEqual(['champiñón']);
    expect(ordenDe({ presupuestoSemana: 0 }).datos.dias[0].comidas[0].coste_max_eur).toBeNull();
  });
  it('no lleva ni peso ni salud, tampoco en las notas', () => {
    const t = JSON.stringify(ordenDe({ objetivo: 'grasa', avisoSalud: true }));
    expect(t).not.toMatch(/peso|salud|altura|nacimiento|sexo|déficit|condición|1990|"75"|:75[,}]|178/i);
  });
  it('sabe cuándo hay que enviar otra', () => {
    expect(ordenAlDia(o, ordenDe())).toBe(true);
    expect(ordenAlDia(o, ordenDe({}, sumarDias(HOY, 5)))).toBe(true);
    expect(ordenAlDia(o, ordenDe({}, sumarDias(HOY, 9)))).toBe(false);
    expect(ordenAlDia(o, ordenDe({ presupuestoSemana: 50 }))).toBe(false);
    expect(ordenAlDia(o, ordenDe({ objetivo: 'mantener' }))).toBe(false);
  });
  it('se vuelve a leer tal cual', () => expect(leerOrden(JSON.parse(JSON.stringify(o)))).toEqual(o));
});

describe('menú que llega', () => {
  it('rechaza lo que no es de Táper', () => {
    for (const v of [null, 'x', [], {}, { esquema: 'taper.menu.v1' }, { esquema: 'taper.menu.v2', generado: GEN, datos: { dias: [] } }]) expect(leerMenu(v)).toBeNull();
  });
  it('limpia los valores raros', () => {
    const m = leerMenu({ esquema: 'taper.menu.v1', generado: GEN, datos: { dias: [{ fecha: 'ayer', platos: [] }, { fecha: HOY, platos: [{ momento: 'brunch', nombre: 'A' }, { momento: 'cena', nombre: 'B', kcal: 'mil', proteina_g: -4, coste_eur: Infinity, excluidos: [1, 'x'] }] }] } })!;
    expect(m.datos.dias).toHaveLength(1);
    expect(m.datos.dias[0].platos).toEqual([{ momento: 'cena', receta: '', nombre: 'B', taper: false, raciones: 0, kcal: 0, proteina_g: 0, hidratos_g: 0, grasa_g: 0, coste_eur: 0, excluidos: ['x'] }]);
    expect(m.datos.compra).toEqual([]);
  });
});

describe('cumplimiento', () => {
  const o = ordenDe();
  it('las cuotas del día suman uno', () => expect(Object.values(CUOTA).reduce((a, b) => a + b)).toBeCloseTo(1));
  it('un menú a medida cumple todos los días', () => {
    const c = cumplimiento(o, menuDe(o));
    expect([c.conMenu, c.cumplen, c.pasado, c.proteinaRota]).toEqual([14, 14, false, 0]);
    expect(c.costeSemana).toBeCloseTo(28);
    expect(c.costeMaxSemana).toBeCloseTo(28);
  });
  it('compara solo con las comidas que hay: comer fuera no cuenta como fallo', () => {
    const m = menuDe(o);
    m.datos.dias[0].platos = m.datos.dias[0].platos.filter((p) => p.momento === 'cena');
    m.datos.dias[1].platos = [];
    const c = cumplimiento(o, m);
    expect(c.dias[0]).toMatchObject({ cumple: true, sinPlato: ['comida'] });
    expect(c.dias[1]).toMatchObject({ cumple: false, sinPlato: ['comida', 'cena'] });
    expect([c.conMenu, c.cumplen]).toEqual([13, 13]);
  });
  it('señala la proteína por debajo del mínimo, la energía y lo excluido', () => {
    const c = cumplimiento(o, menuDe(o, (p, i) => (p.momento !== 'cena' ? {} : i === 0 ? { proteina_g: 10 } : i === 1 ? { kcal: p.kcal * 2 } : i === 2 ? { excluidos: ['champiñón'] } : {})));
    expect(c.dias[0].bajoMinimo).toHaveLength(1);
    expect(c.dias[1].kcal).toBe('alto');
    expect(c.excluidos).toEqual(['champiñón']);
    expect(c.cumplen).toBe(11);
  });
});

describe('renegociar', () => {
  const o = ordenDe();
  const caro = (x: Orden) => cumplimiento(x, menuDe(x, () => ({ coste_eur: 3 })));
  it('no hace nada si el menú cabe o no hay límite', () => {
    expect(renegociar(o, cumplimiento(o, menuDe(o)), GEN)).toBeNull();
    const libre = ordenDe({ presupuestoSemana: 0 });
    expect(renegociar(libre, caro(libre), GEN)).toBeNull();
  });
  it('abarata sin tocar la proteína ni el objetivo del día, y se rinde', () => {
    let x: Orden = o;
    for (let ronda = 2; ronda <= RONDAS_MAX; ronda++) {
      const n = renegociar(x, caro(x), GEN)!;
      expect(n.datos.ronda).toBe(ronda);
      n.datos.dias.forEach((d, i) => {
        const a = x.datos.dias[i];
        expect([d.kcal, d.proteina_g, d.hidratos_g, d.grasa_g]).toEqual([a.kcal, a.proteina_g, a.hidratos_g, a.grasa_g]);
        d.comidas.forEach((c, j) => {
          expect([c.proteina_g, c.proteina_min_g]).toEqual([a.comidas[j].proteina_g, a.comidas[j].proteina_min_g]);
          expect(c.coste_max_eur!).toBeLessThan(a.comidas[j].coste_max_eur!);
          expect(c.kcal).toBeLessThan(a.comidas[j].kcal);
        });
      });
      expect(n.datos.proteina_barata).toContain('legumbre');
      x = n;
    }
    expect(renegociar(x, caro(x), GEN)).toBeNull();
    expect(ordenAlDia(x, ordenDe())).toBe(true);
  });
});
