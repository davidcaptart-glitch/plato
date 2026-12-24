import { describe, expect, it } from 'vitest';
import { evaluar, ritmoBuscado } from '@/plan/ajuste';
import { normalizarPlan, objetivoDelDia, REGULACION, SIN_CARGA } from '@/plan/calculo';
import { alternarMeta, entenderMeta, estrategia, extraDe, METAS, objetivoDeMetas, semanaObjetivo, tituloMetas, validarMetas } from '@/plan/metas';
import { senales, tocaPreguntar, veredicto, type Carrera, type Marca } from '@/plan/senales';
import type { Meta, Perfil, Plan } from '@/plan/tipos';

const HOY = '2027-01-12';
const perfil = (metas: Meta[], mas: Partial<Perfil> = {}): Perfil => ({
  objetivo: objetivoDeMetas(metas), metas, sexo: 'hombre', nacimiento: '1990-06-15', alturaCm: 178, pesoKg: 75, presupuestoSemana: 40,
  excluidos: [], alergenos: [], minutosCocina: 20, diasTaper: [], avisoSalud: false, regulacion: REGULACION, ...mas,
});
const planDe = (metas: Meta[], mas: Partial<Plan> = {}, p: Partial<Perfil> = {}) => ({ ...normalizarPlan({ perfil: perfil(metas, p) }, HOY), ...mas });
const kcal = (p: Perfil, peso = 75) => objetivoDelDia(p, SIN_CARGA, peso, HOY).kcal;
const dia = (n: number) => new Date(Date.parse(HOY) + n * 86_400_000).toISOString().slice(0, 10);
const pesos = (porSemana: number) => Array.from({ length: 28 }, (_, i) => ({ weight: 75 + ((i - 27) * porSemana) / 7, date: new Date(`${dia(i - 27)}T08:00:00`).getTime() }));

describe('metas', () => {
  it('entiende el objetivo dicho con palabras', () => {
    const casos: Array<[string, Meta[]]> = [
      ['estar agil pero a la vez musculado, no necesito estar muy musculado, pero quiero sentirme ágil', ['agilidad', 'musculo']],
      ['quiero adelgazar y tener más elasticidad', ['elasticidad', 'adelgazar']],
      ['coger volumen', ['volumen']],
      ['estar fibrado y correr mejor', ['fibrado', 'correr']],
      ['perder 5 kilos', ['adelgazar']],
      ['ganar músculo sin volumen', ['musculo']],
      ['más fuerte y con menos cansancio', ['fuerza', 'energia']],
      ['no quiero correr', []],
      ['ser feliz', []],
    ];
    for (const [t, metas] of casos) expect(entenderMeta(t), t).toEqual(metas);
  });
  it('no deja juntar metas opuestas ni más de tres', () => {
    expect(alternarMeta(['volumen'], 'adelgazar')).toMatchObject({ metas: ['adelgazar'], aviso: expect.stringContaining('lo contrario') });
    expect(alternarMeta(['agilidad', 'fuerza', 'correr'], 'energia').metas).toHaveLength(3);
    expect(alternarMeta(['agilidad'], 'agilidad').metas).toEqual([]);
    expect(validarMetas(['volumen', 'adelgazar', 'x', 'volumen', 'agilidad'])).toEqual(['agilidad', 'volumen']);
    // Llegue por donde llegue, la pantalla y lo guardado dan lo mismo.
    for (const [a] of METAS) for (const [b] of METAS) if (a !== b) { const m = alternarMeta([a], b).metas; expect(validarMetas(m)).toEqual(m); }
  });
  it('cada mezcla pide la energía que toca', () => {
    const v = (m: Meta[]) => objetivoDeMetas(m);
    expect([v(['agilidad', 'musculo']), v(['fibrado', 'musculo']), v(['adelgazar', 'musculo']), v(['elasticidad']), v(['volumen'])]).toEqual(['musculo', 'mantener', 'grasa', 'mantener', 'musculo']);
    const [mantener, suave, normal, volumen] = [['mantener'], ['agilidad', 'musculo'], ['musculo'], ['volumen']].map((m) => kcal(perfil(m as Meta[])));
    expect(suave).toBeGreaterThan(mantener);
    expect(normal).toBeGreaterThan(suave);
    expect(volumen).toBeGreaterThan(normal);
    expect(volumen / mantener).toBeLessThanOrEqual(1.151);
  });
  it('los límites de salud mandan sobre cualquier meta', () => {
    for (const m of ['adelgazar', 'fibrado'] as const) {
      expect(kcal(perfil([m], { avisoSalud: true }))).toBe(kcal(perfil(['mantener'])));
      expect(kcal(perfil([m]), 57)).toBe(kcal(perfil(['mantener']), 57));
    }
    expect(kcal(perfil(['volumen']), 110)).toBe(kcal(perfil(['musculo']), 110));
  });
  it('un perfil antiguo sigue igual y una copia incoherente se corrige', () => {
    const viejo = { ...perfil([]), metas: undefined, objetivo: 'musculo' as const };
    expect(extraDe(viejo)).toBe('normal');
    expect(normalizarPlan({ perfil: viejo }, HOY).perfil).toMatchObject({ objetivo: 'musculo' });
    expect(normalizarPlan({ perfil: { ...perfil(['adelgazar']), objetivo: 'musculo' } }, HOY).perfil!.objetivo).toBe('grasa');
  });
  it('el ritmo que se busca acompaña a la meta', () => {
    expect(ritmoBuscado('musculo', 75, 'suave')).toEqual([0, 0.15]);
    const kc = new Map(Array.from({ length: 21 }, (_, i) => [dia(i - 21), kcal(perfil(['agilidad', 'musculo']))]));
    expect(evaluar(planDe(['agilidad', 'musculo']), pesos(0.08), kc, HOY)?.estado).toBe('bien');
    expect(evaluar(planDe(['agilidad', 'musculo']), pesos(0.4), kc, HOY)?.cambio).toBeLessThan(0);
    expect(evaluar(planDe(['volumen']), pesos(0.3), new Map([...kc].map(([d]) => [d, kcal(perfil(['volumen']))])), HOY)?.estado).toBe('bien');
  });
  it('explica la propuesta y avisa de lo que no hace la comida', () => {
    expect(tituloMetas(['agilidad', 'musculo'])).toBe('Ágil y con algo de músculo');
    expect(estrategia(['elasticidad']).ademas).toMatch(/estirando/);
    expect(estrategia(['adelgazar']).ademas).toBeUndefined();
  });
  it('cuenta las semanas', () => {
    expect(semanaObjetivo({ metaDesde: dia(-14) }, HOY)).toEqual({ semana: 3, de: 12, acabado: false });
    expect(semanaObjetivo({ metaDesde: dia(-14), fechaMeta: dia(14) }, HOY)).toEqual({ semana: 3, de: 4, acabado: false });
    expect(semanaObjetivo({ metaDesde: dia(-90) }, HOY)?.acabado).toBe(true);
    expect(semanaObjetivo({}, HOY)).toBeNull();
  });
});

describe('señales', () => {
  const marcas: Marca[] = [{ fecha: dia(-20), cadena: 'tiron_v', nombre: 'Tirón vertical', nivel: 2 }, { fecha: dia(-3), cadena: 'tiron_v', nombre: 'Tirón vertical', nivel: 2.4 }];
  const carreras: Carrera[] = [-24, -18, -9, -2].map((n) => ({ fecha: dia(n), km: 8, minutos: n < -14 ? 48 : 46.4, suave: true }));
  const cuerpo = { cintura: { [dia(-28)]: 84, [dia(0)]: 84 }, sensaciones: { [dia(-7)]: { agilidad: 3 }, [dia(0)]: { agilidad: 4 } } };
  const de = (plan: Plan, w = pesos(0.08)) => senales(plan, w, marcas, carreras, HOY);
  it('junta lo que se siente con lo que se mide', () => {
    const l = de(planDe(['agilidad', 'musculo'], cuerpo));
    expect(l.map((s) => [s.id, s.estado])).toEqual([['agilidad', 'bien'], ['peso', 'bien'], ['cintura', 'bien'], ['fuerza', 'bien'], ['ritmo', 'bien']]);
    expect(l.at(-1)!.texto).toContain('12 segundos');
    expect(veredicto(planDe(['agilidad', 'musculo']), l)).toMatchObject({ tono: 'bien', titulo: 'Vas bien' });
  });
  it('si la cintura sube buscando agilidad, lo dice', () => {
    const plan = planDe(['agilidad', 'musculo'], { ...cuerpo, cintura: { [dia(-28)]: 84, [dia(0)]: 86 } });
    expect(veredicto(plan, de(plan)).tono).toBe('atencion');
  });
  it('sin datos no se inventa nada, y con aviso de salud no juzga', () => {
    const plan = planDe(['agilidad']);
    const l = senales(plan, [], [], [], HOY);
    expect(l.every((s) => s.estado === 'falta')).toBe(true);
    expect(veredicto(plan, l).titulo).toBe('Estamos empezando');
    const salud = planDe(['agilidad', 'musculo'], cuerpo, { avisoSalud: true });
    expect(veredicto(salud, de(salud)).texto).toMatch(/médico/);
    expect(de(salud).filter((s) => s.id === 'peso' || s.id === 'cintura').every((s) => s.estado === 'igual')).toBe(true);
  });
  it('pregunta una vez por semana y solo lo que buscas', () => {
    const ids = (p: Plan) => tocaPreguntar(p, HOY).map(([id]) => id);
    expect(ids(planDe(['agilidad', 'elasticidad']))).toEqual(['agilidad', 'elasticidad']);
    expect(ids(planDe(['agilidad'], { sensaciones: { [dia(-3)]: { agilidad: 3 } } }))).toEqual([]);
    expect(ids(planDe(['agilidad'], { sensaciones: { [dia(-7)]: { agilidad: 3 } } }))).toEqual(['agilidad']);
    expect(ids(planDe(['adelgazar']))).toEqual([]);
  });
});
