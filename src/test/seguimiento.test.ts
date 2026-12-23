import { describe, expect, it } from 'vitest';
import { GENERICOS } from '@/data/genericos';
import { leerPesos, soloNuevos, textoDe } from '@/data/pesosCsv';
import { toDayKey } from '@/lib/dates';
import { metaAgua, sumarAgua } from '@/plan/agua';
import { normalizarPlan } from '@/plan/calculo';
import { evolucion } from '@/plan/contornos';
import { MICROS, resumirMicros } from '@/plan/micros';

const HOY = '2026-12-23';
const AHORA = new Date(2026, 11, 23, 12).getTime();
const leer = (t: string, o = {}) => leerPesos(t, o, AHORA);
const corto = (t: string, o = {}) => leer(t, o)!.pesajes.map((p) => {
  const d = new Date(p.date);
  return `${toDayKey(d)} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')} ${p.weight}`;
});

describe('pesajes desde un CSV', () => {
  it('cabeceras de básculas: elige el peso y no la grasa ni el objetivo', () => {
    const t = 'Hora de medición,Peso objetivo(kg),Peso(kg),IMC,Grasa corporal(%),Peso sin grasa(kg)\n2026-12-20 07:05:10,72,75.35,23.8,18.1,61.7\n2026-12-20 22:00:00,72,76.4,24,18,61\n2026-12-21 07:10:00,72,75.1,23.7,18,61.5';
    expect(corto(t)).toEqual(['2026-12-20 7:05 75.35', '2026-12-21 7:10 75.1']);
  });
  it('separador «;» o tabulador, coma decimal, y la hora en otra columna', () => {
    expect(corto('Fecha;Hora;Peso\n20/12/2026;07:05;75,4 kg')).toEqual(['2026-12-20 7:05 75.4']);
    expect(corto('Date\tTime\tWeight (lb)\n12/20/2026\t7:05 PM\t165.3')).toEqual(['2026-12-20 19:05 74.98']);
  });
  it('Garmin: la fecha en una fila y los pesajes debajo', () => {
    const t = 'Time,Weight,Change,BMI,Body Fat,\n" Dec 20, 2026",\n7:05 AM,75.4 kg,0.2 kg,23.8,--,\n" Dec 19, 2026",\n8:00 AM,75.2 kg,0.1 kg,23.7,--,\n';
    expect(corto(t)).toEqual(['2026-12-19 8:00 75.2', '2026-12-20 7:05 75.4']);
  });
  it('meses escritos: «mar» puede ser martes', () => {
    expect(corto('Fecha,Peso (kg)\n"mar, 22 dic 2026",75\n"3 de marzo de 2026",76\n"20 ago 2026 6:30",77')).toEqual(['2026-03-03 8:00 76', '2026-08-20 6:30 77', '2026-12-22 8:00 75']);
  });
  it('si no se sabe el orden del día y el mes, lo pregunta; si otra fila lo aclara, no', () => {
    const duda = 'Fecha,Peso (kg)\n03/04/2026,75';
    expect(leer(duda)!.dudaOrden).toBe('3/4/2026');
    expect(corto(duda, { orden: 'dm' })).toEqual(['2026-04-03 8:00 75']);
    expect(corto(duda, { orden: 'md' })).toEqual(['2026-03-04 8:00 75']);
    expect(leer(`${duda}\n04/25/2026,75`)!.dudaOrden).toBeUndefined();
    expect(corto(`${duda}\n04/25/2026,75`)).toEqual(['2026-03-04 8:00 75', '2026-04-25 8:00 75']);
    expect(leer('Fecha,Peso (kg)\n05/05/2026,75')!.dudaOrden).toBeUndefined();
  });
  it('si no dice la unidad, lo pregunta', () => {
    const t = 'Date,Weight\n2026-12-20,165.3';
    expect(leer(t)!.dudaUnidad).toBe(true);
    expect(corto(t, { unidad: 'lb' })).toEqual(['2026-12-20 8:00 74.98']);
    expect(leer('Date,Weight (kg)\n2026-12-20,75')!.dudaUnidad).toBe(false);
  });
  it('descarta lo imposible y no confunde otros archivos', () => {
    expect(leer('Fecha,Peso (kg)\n2026-12-20,7.5\n2027-01-01,75\n2026-02-31,75\nayer,75\n2026-12-19,75\n2026-12-18,--')).toMatchObject({ descartados: 4, pesajes: [{ weight: 75 }] });
    expect(leer('Tipo de actividad,Fecha,Distancia\nCarrera,2026-12-20,10')).toBeNull();
    expect(leer('')).toBeNull();
  });
  it('no toca los días que ya tienen pesaje', () => {
    const { pesajes } = leer('Fecha,Peso (kg)\n2026-12-20,75\n2026-12-21,76')!;
    expect(soloNuevos(pesajes, [{ id: 'x', weight: 74, date: new Date(2026, 11, 20, 23).getTime() }]).map((p) => p.weight)).toEqual([76]);
  });
  it('lee UTF-16 y avisa si es Excel', async () => {
    const t = '\uFEFFFecha,Peso (kg)\n2026-12-20,75';
    const b = new Uint8Array(new Uint16Array([...t].map((c) => c.charCodeAt(0))).buffer);
    expect(corto(await textoDe(new Blob([b])))).toEqual(['2026-12-20 8:00 75']);
    await expect(textoDe(new Blob([new Uint8Array([0x50, 0x4b, 3, 4])]))).rejects.toThrow('excel');
  });
});

describe('agua y medidas', () => {
  const base = normalizarPlan({}, HOY);
  const perfil = (p: object) => ({ perfil: { sexo: 'hombre', avisoSalud: false, ...p } as never });
  it('suma, no baja de cero y borra el día vacío', () => {
    expect(sumarAgua(sumarAgua(base, HOY, 500), HOY, 250).agua).toEqual({ [HOY]: 750 });
    expect(sumarAgua(sumarAgua(base, HOY, 250), HOY, -500).agua).toEqual({});
  });
  it('la meta es una referencia; con aviso de salud no se propone', () => {
    expect([metaAgua(perfil({})), metaAgua(perfil({ sexo: 'mujer' })), metaAgua(perfil({ avisoSalud: true }))]).toEqual([2000, 1600, null]);
    expect(metaAgua({ ...perfil({ avisoSalud: true }), aguaMeta: 1200 })).toBe(1200);
  });
  it('al importar se quedan solo los valores posibles', () => {
    const p = normalizarPlan({ agua: { [HOY]: 750, x: 5, '2026-12-22': -3 }, aguaMeta: 90_000, contornos: { [HOY]: { brazo: 34.52, muslo: 500, otro: 3 }, '2026-12-22': { pecho: 'a' } } }, HOY);
    expect(p).toMatchObject({ agua: { [HOY]: 750 }, contornos: { [HOY]: { brazo: 34.5 } } });
    expect(Object.keys(p.contornos)).toEqual([HOY]);
    expect(p.aguaMeta).toBeUndefined();
  });
  it('compara cada medida con la primera', () => {
    expect(evolucion({ [HOY]: { brazo: 35 }, '2026-11-01': { brazo: 34 }, '2026-12-01': { pecho: 100 } }, 'brazo')).toMatchObject({ cambio: 1, veces: 2, ultima: { cm: 35 } });
    expect(evolucion({}, 'brazo')).toBeUndefined();
  });
});

describe('vitaminas y minerales', () => {
  const codigo = (n: string) => GENERICOS.find((g) => g.food.name === n)!.food.barcode;
  const item = (foodId: string, servingSize: number, calories: number) => ({ foodId, servingSize, calories });
  it('todas las fichas tienen los nueve huecos, con cifras posibles', () => {
    for (const g of GENERICOS) {
      expect(g.micros.length, g.food.name).toBe(MICROS.length);
      for (const v of g.micros) if (v !== null) expect(v).toBeGreaterThanOrEqual(0);
    }
  });
  it('hace la media por día y dice cuánto cubre', () => {
    const r = resumirMicros([item(codigo('Leche entera'), 500, 300), item('8480000', 100, 100)], 2);
    expect(r[0]).toMatchObject({ nombre: 'Calcio', media: 282.5, cobertura: 0.75 });
  });
  it('sin dato no es cero', () => {
    const sinD = GENERICOS.find((g) => g.micros[6] === null)!;
    expect(resumirMicros([item(sinD.food.barcode, 100, 100)], 1)[6].cobertura).toBe(0);
    expect(resumirMicros([], 0).every((m) => m.cobertura === 0 && m.media === 0)).toBe(true);
  });
});
