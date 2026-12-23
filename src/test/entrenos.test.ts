import { describe, expect, it } from 'vitest';
import { normalizarPlan, REGULACION } from '@/plan/calculo';
import type { Perfil } from '@/plan/tipos';
import { crearEnergia, leerEntrenos, leerGarmin, minutosDeSeries, proponer, responder } from '@/suite/entrenos';

const HOY = '2026-12-23'; // miércoles
const planDe = (perfil: Partial<Perfil> = {}, resto = {}) => normalizarPlan({
  perfil: { objetivo: 'grasa', sexo: 'hombre', nacimiento: '1990-06-15', alturaCm: 178, pesoKg: 80, presupuestoSemana: 0, excluidos: [], minutosCocina: 20, diasTaper: [], avisoSalud: false, regulacion: REGULACION, ...perfil },
  semana: [null, { running: { tipo: 'duro', km: 8 } }, null, { fuerza: { minutos: 60, intensidad: 'media' } }],
  ...resto,
}, HOY);
// El ejemplo de docs/contrato.md de Dominada.
const sesion = { fecha: '2026-12-21', origen: 'dominada', tipo: 'fuerza', sesion: 'tiron', estado: 'realizada', grupos: ['espalda'], seriesEfectivas: 16, intensidad: 'dura', piernaDura: false };
const dominada = (...datos: object[]) => leerEntrenos({ esquema: 'dominada.carga.v1', datos })!;
const zancada = (...datos: object[]) => leerEntrenos({ esquema: 'zancada.carga.v1', datos })!;
const carrera = { fecha: '2026-12-22', estado: 'realizada', tipo: 'rodaje', intensidad: 'suave', cargaPierna: 'media', km: 10 };

describe('entrenos de Dominada y Zancada', () => {
  it('una sesión real sustituye al descanso previsto, con minutos calculados', () => {
    const [p] = proponer(planDe(), dominada(sesion), HOY);
    expect(p.antes).toEqual({ running: null, fuerza: null });
    expect(p.despues.fuerza).toEqual({ minutos: minutosDeSeries(16), intensidad: 'dura' });
    expect(minutosDeSeries(16)).toBe(50);
  });
  it('si ya habías puesto los minutos, solo cambia la intensidad', () => {
    const [p] = proponer(planDe(), dominada({ ...sesion, fecha: '2026-12-17' }), HOY);
    expect(p.despues.fuerza).toEqual({ minutos: 60, intensidad: 'dura' });
  });
  it('lee carreras y descansos previstos', () => {
    const ps = proponer(planDe(), zancada(carrera, { fecha: '2026-12-29', estado: 'planificada', tipo: 'descanso' }), HOY);
    expect(ps.map((p) => [p.fecha, p.hecho, p.despues.running])).toEqual([['2026-12-22', true, { tipo: 'suave', km: 10 }], ['2026-12-29', false, null]]);
  });
  it('sin distancia conserva la del plan, y si no la hay no inventa nada', () => {
    const { km: _, ...sinKm } = carrera;
    expect(proponer(planDe(), zancada(sinKm), HOY)[0].despues.running).toEqual({ tipo: 'suave', km: 8 });
    expect(proponer(planDe(), zancada({ ...sinKm, fecha: '2026-12-20' }), HOY)).toEqual([]);
  });
  it('dos carreras del mismo día suman y manda la más dura', () => {
    const [p] = proponer(planDe(), zancada(carrera, { ...carrera, tipo: 'series', km: 5 }), HOY);
    expect(p.despues.running).toEqual({ tipo: 'duro', km: 15 });
  });
  it('lo hecho manda sobre lo previsto, y lo previsto que ya pasó no cuenta', () => {
    const hoy = { ...sesion, fecha: HOY };
    expect(proponer(planDe(), dominada({ ...hoy, estado: 'planificada', intensidad: 'suave' }, hoy), HOY)[0].despues.fuerza?.intensidad).toBe('dura');
    expect(proponer(planDe(), dominada({ ...sesion, estado: 'planificada' }), HOY)).toEqual([]);
  });
  it('no toca nada hasta responder, y no vuelve a preguntar lo mismo', () => {
    const es = dominada(sesion);
    const plan = planDe();
    const ps = proponer(plan, es, HOY);
    const no = responder(plan, ps, false);
    expect(no.dias).toEqual({});
    expect(proponer(no, es, HOY)).toEqual([]);
    const si = normalizarPlan(responder(plan, ps, true), HOY);
    expect(si.dias['2026-12-21'].fuerza?.intensidad).toBe('dura');
    // Si luego lo cambias a mano, se respeta. Si el entreno cambia, se vuelve a proponer.
    const mano = { ...si, dias: {} };
    expect(proponer(mano, es, HOY)).toEqual([]);
    expect(proponer(mano, dominada({ ...sesion, seriesEfectivas: 8 }), HOY)).toHaveLength(1);
  });
  it('ignora lo que no entiende y acota los números', () => {
    expect(leerEntrenos(null)).toBeNull();
    expect(leerEntrenos({ esquema: 'dominada.carga.v2', datos: [] })).toBeNull();
    expect(dominada({ ...sesion, fecha: '2026-13-40' }, { ...sesion, estado: 'x' }, { ...sesion, seriesEfectivas: 0 }, null as never)).toEqual([]);
    expect(zancada({ ...carrera, km: 9999 }, { ...carrera, tipo: 'constructor' })).toMatchObject([{ running: { km: 100 } }]);
  });
  it('olvida las respuestas antiguas', () => {
    expect(planDe({}, { entrenosVistos: ['2026-01-01|x', '2026-12-20|x', 7, 'nada'] }).entrenosVistos).toEqual(['2026-12-20|x']);
  });
});

describe('CSV de Garmin', () => {
  const cab = 'Activity Type,Date,Favorite,Title,Distance,Calories,Time,Avg HR';
  it('lee running y fuerza, y cuenta lo demás', () => {
    const g = leerGarmin(`\uFEFF${cab}\r\nTrail Running,2026-12-20 08:15:00,false,"Sierra, con ""amigos""","12.40","1,034","01:15:20","150"\r\nStrength Training,2026-12-21 19:00:00,false,Fuerza,"0.00","310","00:49:40","110"\r\nCycling,2026-12-19 10:00:00,false,Bici,"30.1","700","01:20:00","120"\r\nRunning,ayer,false,X,"5","300","00:30:00","1"\r\n`)!;
    expect(g.entrenos).toEqual([
      { fecha: '2026-12-20', origen: 'garmin', hecho: true, running: { km: 12.4, kcalReloj: 1034 } },
      { fecha: '2026-12-21', origen: 'garmin', hecho: true, fuerza: { minutos: 50 } },
    ]);
    expect([g.otros, g.dudosas]).toEqual([1, 1]);
  });
  it('entiende cabeceras y números en español', () => {
    const g = leerGarmin('Tipo de actividad;Fecha;Distancia;Calorías;Tiempo\nCarrera;2026-12-20 08:15:00;8,02;1.034;45:12\n')!;
    expect(g.entrenos[0].running).toEqual({ km: 8.02, kcalReloj: 1034 });
  });
  it('rechaza otros archivos', () => {
    expect(leerGarmin('')).toBeNull();
    expect(leerGarmin('nombre,precio\npan,1\n')).toBeNull();
  });
  it('conserva el tipo del plan y completa lo de Zancada y Dominada', () => {
    const { entrenos } = leerGarmin(`${cab}\nRunning,2026-12-22 08:00:00,false,X,9.5,700,00:50:00,1\nStrength Training,2026-12-21 08:00:00,false,X,0,300,00:42:00,1`)!;
    const ps = proponer(planDe(), [...zancada({ ...carrera, tipo: 'series' }), ...dominada(sesion), ...entrenos], HOY);
    expect(ps.map((p) => p.despues)).toEqual([
      { running: null, fuerza: { minutos: 42, intensidad: 'dura' } },
      { running: { tipo: 'duro', km: 9.5, kcalReloj: 700 }, fuerza: null },
    ]);
  });
});

describe('aviso de déficit para Dominada', () => {
  const de = (p: Partial<Perfil>, resto = {}) => { const plan = planDe(p, resto); return crearEnergia(plan, [], HOY, 'g', '0.4.0')!; };
  it('solo dice sí o no, sin peso ni calorías', () => {
    const e = de({});
    expect(e.datos).toHaveLength(14);
    expect(e.datos.every((d) => d.deficit)).toBe(true);
    expect(Object.keys(e.datos[0])).toEqual(['fecha', 'deficit']);
  });
  it('no hay déficit al mantener, con aviso de salud ni al ajustar el gasto real', () => {
    expect(de({ objetivo: 'musculo' }).datos.some((d) => d.deficit)).toBe(false);
    expect(de({ avisoSalud: true }).datos.some((d) => d.deficit)).toBe(false);
    expect(de({ objetivo: 'mantener' }, { ajustes: [{ fecha: '2026-12-01', kcal: -150, aceptado: true, motivo: '' }] }).datos.some((d) => d.deficit)).toBe(false);
  });
});
