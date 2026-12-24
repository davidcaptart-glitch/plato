import { describe, expect, it } from 'vitest';
import type { Entry } from '@/data/types';
import { pasarComido, sinCerrar } from '@/suite/comido';
import { avance, leerEntrenos } from '@/suite/entrenos';
import { leerMenu, type Comido, type PlatoMenu } from '@/suite/taper';

const HOY = '2027-01-12';
const plato = (receta: string): PlatoMenu => ({ momento: 'comida', receta, nombre: receta, taper: false, raciones: 1, kcal: 700, proteina_g: 45, hidratos_g: 80, grasa_g: 20, coste_eur: 2, excluidos: [] });
const comido = (fecha: string, receta = 'arroz'): Comido => ({ fecha, momento: 'comida', estado: 'comido', plato: plato(receta) });

describe('comer sin apuntar', () => {
  it('pasa lo comido una sola vez, y lo borrado no vuelve', () => {
    const p = pasarComido([comido('2027-01-11'), comido(HOY)], ['2027-01-10|comida'], [], HOY)!;
    expect(p.guardar.map((e) => [e.id, e.day, e.mealType, e.item.calories])).toEqual([['taper-2027-01-11-comida', '2027-01-11', 'lunch', 700], ['taper-2027-01-12-comida', HOY, 'lunch', 700]]);
    expect(pasarComido([comido('2027-01-11'), comido(HOY)], p.vistos, p.guardar, HOY)).toBeNull();
    expect(pasarComido([comido('2027-01-11'), comido(HOY)], p.vistos, [], HOY)).toBeNull();
  });
  it('la primera vez no mezcla con días antiguos', () => {
    const p = pasarComido([comido('2027-01-05'), comido('2027-01-11')], [], [], HOY)!;
    expect(p.guardar.map((e) => e.day)).toEqual(['2027-01-11']);
    expect(p.vistos).toHaveLength(2);
  });
  it('no duplica lo apuntado a mano y corrige lo que cambia en Táper', () => {
    const [puesto] = pasarComido([comido(HOY)], ['x'], [], HOY)!.guardar;
    const aMano: Entry = { ...puesto, id: 'otro' };
    expect(pasarComido([comido(HOY)], ['x'], [aMano], HOY)!.guardar).toEqual([]);
    expect(pasarComido([{ fecha: HOY, momento: 'comida', estado: 'otra' }], [`${HOY}|comida`], [puesto], HOY)).toMatchObject({ quitar: [puesto], vistos: [] });
    expect(pasarComido([comido(HOY, 'pasta')], [`${HOY}|comida`], [puesto], HOY)!.guardar[0].item.foodId).toBe('taper:pasta');
  });
  it('un día con solo el menú no cuenta hasta cerrarlo', () => {
    const [e] = pasarComido([comido(HOY)], ['x'], [], HOY)!.guardar;
    expect([...sinCerrar([e], [])]).toEqual([HOY]);
    expect(sinCerrar([e], [HOY]).size).toBe(0);
    expect(sinCerrar([e, { ...e, id: 'pan' }], []).size).toBe(0);
  });
  it('lee lo comido y lo comprado, y descarta lo raro', () => {
    const base = { esquema: 'taper.menu.v1', generado: '2027-01-12T10:00:00Z' };
    const m = leerMenu({ ...base, datos: { dias: [], comido: [{ fecha: HOY, estado: 'comido', ...plato('arroz') }, { fecha: HOY, momento: 'cena', estado: 'otra' }, { fecha: 'ayer', momento: 'cena', estado: 'otra' }, { fecha: HOY, momento: 'cena', estado: 'comido' }],
      compras: [{ fecha: '2027-01-02', coste_eur: null, productos: ['Arroz', 3] }, { fecha: '2027-01-09', coste_eur: 41.2, productos: [] }, { fecha: 'x' }] } })!;
    expect(m.datos.comido).toHaveLength(2);
    expect(m.datos.compras).toEqual([{ fecha: '2027-01-09', coste_eur: 41.2, productos: [] }, { fecha: '2027-01-02', coste_eur: null, productos: ['Arroz'] }]);
    // Un Táper de antes no manda nada de esto.
    expect(leerMenu({ ...base, datos: { dias: [] } })!.datos).toMatchObject({ comido: [], compras: [] });
  });
  it('lee marcas y tiempos de Dominada y Zancada, solo de lo hecho', () => {
    const d = leerEntrenos({ esquema: 'dominada.carga.v1', datos: [{ fecha: HOY, estado: 'realizada', tipo: 'fuerza', seriesEfectivas: 9, marcas: [{ cadena: 'tiron_v', nombre: 'Tirón vertical', nivel: 2.4 }, { cadena: 'x', nivel: 'mucho' }] }] })!;
    const z = leerEntrenos({ esquema: 'zancada.carga.v1', datos: [{ fecha: HOY, estado: 'realizada', tipo: 'rodaje', intensidad: 'suave', km: 8, min: 46.4 }, { fecha: '2027-01-13', estado: 'planificada', tipo: 'rodaje', km: 8, min: 40 }] })!;
    expect(avance([...d, ...z])).toEqual({ marcas: [{ fecha: HOY, cadena: 'tiron_v', nombre: 'Tirón vertical', nivel: 2.4 }], carreras: [{ fecha: HOY, km: 8, minutos: 46.4, suave: true }] });
  });
});
