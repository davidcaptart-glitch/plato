import { describe, expect, it } from 'vitest';
import { normalizarPlan, REGULACION } from '@/plan/calculo';
import type { Perfil, Plan } from '@/plan/tipos';
import { choques, crearSemana, evitaPierna, fijarDia, leerEntrenos, leerGarmin, minutosDeSeries, proponer, responder, type Entreno } from '@/suite/entrenos';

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

describe('boxeo de Box-E', () => {
  const box = { id: 'x', fecha: '2026-12-21', estado: 'realizada', tipo: 'saco', minutos: 24, minutosTrabajo: 15, asaltos: 5, intensidad: 'dura' };
  const boxe = (...datos: object[]) => leerEntrenos({ esquema: 'boxe.carga.v1', datos })!;
  it('se suma al día sin tocar la carrera ni la fuerza', () => {
    const [p] = proponer(planDe(), boxe({ ...box, fecha: '2026-12-22' }), HOY);
    expect(p.despues).toEqual({ running: { tipo: 'duro', km: 8 }, fuerza: null, boxeo: { tipo: 'saco', minutos: 24, intensidad: 'dura' } });
    const si = normalizarPlan(responder(planDe(), [p], true), HOY);
    expect(si.dias['2026-12-22'].boxeo?.minutos).toBe(24);
    expect(proponer(si, boxe({ ...box, fecha: '2026-12-22' }), HOY)).toEqual([]);
  });
  it('dos sesiones del día suman, y manda el tipo más largo', () => {
    const [p] = proponer(planDe(), boxe(box, { ...box, id: 'y', tipo: 'pies', minutos: 30, intensidad: 'suave' }), HOY);
    expect(p.despues.boxeo).toEqual({ tipo: 'pies', minutos: 54, intensidad: 'dura' });
  });
  it('ignora lo que no entiende', () => {
    expect(boxe({ ...box, tipo: 'karate' }, { ...box, minutos: 0 }, { ...box, minutos: 'x' }, { ...box, fecha: 'ayer' }, { ...box, tipo: 'descanso' })).toEqual([]);
    expect(boxe({ ...box, tipo: 'mixta', intensidad: 'bestia' })[0].boxeo).toEqual({ tipo: 'sombra', minutos: 24, intensidad: 'media' });
  });
  it('si el reloj trae el mismo entreno, no se cuenta dos veces', () => {
    const { entrenos, otros } = leerGarmin('Activity Type,Date,Distance,Calories,Time\nBoxing,2026-12-21 19:00:00,0,260,00:26:00\nKickboxing,2026-12-20 19:00:00,0,0,00:40:00')!;
    expect(otros).toBe(0);
    const ps = proponer(planDe(), [...boxe(box), ...entrenos], HOY);
    expect(ps.map((p) => p.despues.boxeo)).toEqual([{ tipo: 'sombra', minutos: 40, intensidad: 'media' }, { tipo: 'saco', minutos: 26, intensidad: 'dura', kcalReloj: 260 }]);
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

describe('cambios que van y vienen', () => {
  const f = '2026-12-24';
  const con = (minutos: number) => dominada({ ...sesion, fecha: f, estado: 'planificada', minutos });
  const usar = (p: Plan, es: Entreno[]) => responder(p, proponer(p, es, HOY), true);
  it('si un entreno cambia y luego vuelve a como estaba, se propone otra vez', () => {
    const p = usar(usar(planDe(), con(70)), con(90));
    expect(p.dias[f].fuerza?.minutos).toBe(90);
    expect(proponer(p, con(90), HOY)).toEqual([]);
    expect(usar(p, con(70)).dias[f].fuerza?.minutos).toBe(70);
  });
  it('una segunda sesión del mismo día se suma aunque llegue después', () => {
    const una = { ...sesion, fecha: HOY, minutos: 30 };
    const p = usar(planDe(), dominada(una));
    expect(usar(p, dominada(una, { ...una, minutos: 25 })).dias[HOY].fuerza?.minutos).toBe(55);
  });
  it('lo que cambias a mano manda hasta que la app diga otra cosa', () => {
    const p = fijarDia(usar(planDe(), con(70)), f, { running: null, fuerza: null }, con(70));
    expect(proponer(p, con(70), HOY)).toEqual([]);
    expect(proponer(p, con(80), HOY)).toHaveLength(1);
    const tipo = fijarDia(p, f, null, con(70));
    expect(tipo.dias[f]).toBeUndefined();
    expect(proponer(tipo, con(70), HOY)).toEqual([]);
  });
});

describe('semana común para Dominada y Zancada', () => {
  // Semana tipo de estas pruebas: martes duro de 8 km y jueves fuerza.
  const de = (p: Partial<Perfil>, resto = {}, es = dominada()) => crearSemana(planDe(p, resto), es, [], HOY, 'g', '0.5.0')!;
  it('va de ayer a dos semanas, con cuatro datos y sin peso ni calorías', () => {
    const s = de({});
    expect([s.desde, s.hasta, s.datos.length]).toEqual(['2026-12-22', '2027-01-05', 15]);
    expect(Object.keys(s.datos[0])).toEqual(['fecha', 'deficit', 'carrera', 'evita_pierna', 'pierna_dura']);
    expect(s.datos.every((d) => d.deficit)).toBe(true);
  });
  it('no hay déficit al mantener, con aviso de salud ni al ajustar el gasto real', () => {
    const hay = (s: ReturnType<typeof de>) => s.datos.some((d) => d.deficit);
    expect(hay(de({ objetivo: 'musculo' }))).toBe(false);
    expect(hay(de({ avisoSalud: true }))).toBe(false);
    expect(hay(de({ objetivo: 'mantener' }, { ajustes: [{ fecha: '2026-12-01', kcal: -150, aceptado: true, motivo: '' }] }))).toBe(false);
  });
  it('evita pierna el día de la carrera dura y el anterior', () => {
    const plan = planDe();
    expect(['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30'].map((d) => evitaPierna(plan, d))).toEqual([false, true, true, false]);
  });
  it('cuenta a Zancada la pierna dura hecha, no la prevista', () => {
    const es = dominada({ ...sesion, fecha: '2026-12-22', piernaDura: true }, { ...sesion, fecha: '2026-12-24', estado: 'planificada', piernaDura: true });
    expect(de({}, {}, es).datos.filter((d) => d.pierna_dura).map((d) => d.fecha)).toEqual(['2026-12-22']);
  });
  it('ve los choques de los próximos siete días', () => {
    const prev = (fecha: string, grupos = ['pierna']) => ({ ...sesion, fecha, estado: 'planificada', grupos });
    const es = dominada(prev('2026-12-24'), prev('2026-12-28'), prev('2026-12-29', ['espalda']), prev('2027-01-04'));
    expect(choques(planDe(), es, HOY)).toEqual([{ fecha: '2026-12-28', carrera: '2026-12-29', tipo: 'dura' }]);
  });
  it('un descanso previsto en Dominada quita la fuerza de ese día', () => {
    const [p] = proponer(planDe(), dominada({ fecha: '2026-12-24', tipo: 'descanso', estado: 'planificada' }), HOY);
    expect(p.despues).toEqual({ running: null, fuerza: null });
  });
});
