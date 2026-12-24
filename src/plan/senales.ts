/*
 * Señales de avance: datos reales que dicen si el objetivo va bien. La agilidad no se mide con un
 * número: se junta lo que se siente con la cintura, la fuerza y el ritmo al correr.
 * Funciones puras. Solo informan; las calorías las cambia ajuste.ts y siempre con tu permiso.
 */
import { conSigno, diasEntre, ritmoBuscado, ritmoPeso, sumarDias, tendenciaPeso, type Pesaje } from './ajuste';
import { leerCintura } from './cintura';
import { extraDe, metasDe, miraFuerza, miraRitmo } from './metas';
import type { Meta, Plan, Sensacion } from './tipos';

/** Marca de un ejercicio de fuerza. `nivel` crece al mejorar, aunque cambie el ejercicio. */
export interface Marca { fecha: string; cadena: string; nombre: string; nivel: number }
export interface Carrera { fecha: string; km: number; minutos: number; suave: boolean }

export type EstadoSenal = 'bien' | 'igual' | 'atencion' | 'falta';
export interface Senal {
  id: 'peso' | 'cintura' | 'fuerza' | 'ritmo' | 'agilidad' | 'elasticidad' | 'energia';
  nombre: string;
  estado: EstadoSenal;
  texto: string;
}

const VENTANA = 28;
const media = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
const y = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} y ${l.at(-1)}` : l[0]);

function peso(plan: Plan, pesajes: readonly Pesaje[], hoy: string): Senal {
  const base = { id: 'peso', nombre: 'Peso' } as const;
  const puntos = tendenciaPeso(pesajes).filter((p) => p.dia > sumarDias(hoy, -VENTANA) && p.dia <= hoy);
  const r = ritmoPeso(puntos);
  if (!r || puntos.length < 5 || diasEntre(puntos[0].dia, puntos.at(-1)!.dia) < 10) return { ...base, estado: 'falta', texto: 'Pésate dos o tres días por semana para ver hacia dónde vas.' };
  if (r.error > 0.25) return { ...base, estado: 'igual', texto: 'Tus pesajes varían mucho: todavía no se ve una tendencia clara.' };
  const cuanto = conSigno(r.ritmo) === '0' ? 'No cambia' : `${conSigno(r.ritmo)} kg por semana`;
  if (plan.perfil!.avisoSalud) return { ...base, estado: 'igual', texto: `${cuanto}.` };
  const [min, max] = ritmoBuscado(plan.perfil!.objetivo, puntos.at(-1)!.tendencia, extraDe(plan.perfil!));
  return r.ritmo >= min && r.ritmo <= max ? { ...base, estado: 'bien', texto: `${cuanto}: el ritmo que buscamos.` }
    : { ...base, estado: 'atencion', texto: `${cuanto}. Buscamos entre ${conSigno(min)} y ${conSigno(max)} kg por semana.` };
}

function cintura(plan: Plan, pesajes: readonly Pesaje[]): Senal {
  const base = { id: 'cintura', nombre: 'Cintura' } as const;
  const l = leerCintura(plan, pesajes);
  if (!l) return { ...base, estado: 'falta', texto: 'Mídetela hoy: es la mejor pista de si ganas o pierdes grasa.' };
  if (l.cambio === undefined) return { ...base, estado: 'falta', texto: l.texto };
  const cuanto = l.cambio === 0 ? `Igual que hace ${l.dias} días` : `${conSigno(l.cambio, 1)} cm en ${l.dias} días`;
  if (plan.perfil!.avisoSalud) return { ...base, estado: 'igual', texto: `${cuanto}.` };
  const baja = plan.perfil!.objetivo === 'grasa' || metasDe(plan.perfil!).includes('fibrado');
  if (l.cambio >= 1) return { ...base, estado: 'atencion', texto: `${cuanto}: parte de lo que ganas puede ser grasa.` };
  if (l.cambio <= -1) return { ...base, estado: 'bien', texto: `${cuanto}: buena señal de que pierdes grasa.` };
  return { ...base, estado: baja ? 'igual' : 'bien', texto: baja ? `${cuanto}: sin un cambio claro todavía.` : `${cuanto}: se mantiene, como buscamos.` };
}

/** Lo de las dos últimas semanas frente a las dos anteriores. */
const mitades = <T extends { fecha: string }>(l: readonly T[], hoy: string) => {
  const corte = sumarDias(hoy, -14);
  const v = l.filter((x) => x.fecha > sumarDias(hoy, -VENTANA - 1) && x.fecha <= hoy);
  return [v.filter((x) => x.fecha <= corte), v.filter((x) => x.fecha > corte)] as const;
};

function fuerza(marcas: readonly Marca[], hoy: string): Senal {
  const base = { id: 'fuerza', nombre: 'Fuerza' } as const;
  const [antes, ahora] = mitades(marcas, hoy);
  const mejor = (l: readonly Marca[], c: string) => Math.max(...l.filter((m) => m.cadena === c).map((m) => m.nivel));
  const comunes = [...new Set(ahora.map((m) => m.cadena))].filter((c) => antes.some((m) => m.cadena === c));
  if (!comunes.length) return { ...base, estado: 'falta', texto: marcas.length ? 'Necesito cuatro semanas de Dominada para comparar.' : 'Entrena con Dominada y te diré si subes.' };
  // Un cambio pequeño puede ser un mal día.
  const cambio = (c: string) => mejor(ahora, c) - mejor(antes, c);
  const nombre = (c: string) => ahora.find((m) => m.cadena === c)!.nombre.toLowerCase();
  const suben = comunes.filter((c) => cambio(c) > 0.05);
  const bajan = comunes.filter((c) => cambio(c) < -0.15);
  if (suben.length && suben.length >= bajan.length) return { ...base, estado: 'bien', texto: `Subes en ${y(suben.slice(0, 3).map(nombre))}.` };
  if (bajan.length) return { ...base, estado: 'atencion', texto: `Bajas en ${y(bajan.slice(0, 3).map(nombre))}. Mira si descansas y comes bastante.` };
  return { ...base, estado: 'igual', texto: 'Mantienes tus marcas de hace dos semanas.' };
}

function ritmo(carreras: readonly Carrera[], hoy: string): Senal {
  const base = { id: 'ritmo', nombre: 'Ritmo al correr' } as const;
  // Solo rodajes: comparar unas series con un rodaje no dice nada.
  const v = carreras.filter((c) => c.suave && c.km >= 2 && c.minutos / c.km >= 2.5 && c.minutos / c.km <= 12);
  const [antes, ahora] = mitades(v, hoy);
  if (antes.length < 2 || ahora.length < 2) return { ...base, estado: 'falta', texto: 'Necesito dos rodajes con su tiempo en cada quincena para comparar.' };
  const seg = (l: readonly Carrera[]) => (l.reduce((s, c) => s + c.minutos, 0) / l.reduce((s, c) => s + c.km, 0)) * 60;
  const [a, b] = [seg(antes), seg(ahora)];
  const dif = Math.round(b - a);
  if (Math.abs(b / a - 1) < 0.015) return { ...base, estado: 'igual', texto: 'Tus rodajes van al mismo ritmo que hace dos semanas.' };
  return dif < 0 ? { ...base, estado: 'bien', texto: `Tus rodajes van ${-dif} segundos por kilómetro más rápidos.` }
    : { ...base, estado: 'igual', texto: `Tus rodajes van ${dif} segundos por kilómetro más lentos. Puede ser cansancio, calor o que los haces más suaves.` };
}

type Semanal = 'agilidad' | 'elasticidad';
/** Lo que se pregunta una vez por semana, si está en tu objetivo. */
export const SEMANALES: ReadonlyArray<readonly [Semanal, string, string, string, string]> = [
  ['agilidad', 'Te sientes ágil', '¿Cómo de ágil te sientes hoy?', 'Pesado', 'Muy ágil'],
  ['elasticidad', 'Te notas suelto', '¿Cómo de suelto te notas hoy?', 'Rígido', 'Muy suelto'],
];
const respuestas = (plan: Pick<Plan, 'sensaciones'>, clave: keyof Sensacion, hoy: string) =>
  Object.entries(plan.sensaciones).flatMap(([dia, s]) => (s[clave] && dia <= hoy ? [{ dia, nota: s[clave]! }] : [])).sort((a, b) => a.dia.localeCompare(b.dia));

function semanal(plan: Plan, [id, nombre]: (typeof SEMANALES)[number], hoy: string): Senal {
  const base = { id, nombre };
  const v = respuestas(plan, id, hoy);
  const ultima = v.at(-1);
  if (!ultima) return { ...base, estado: 'falta', texto: 'Contéstame hoy y tendremos el punto de partida.' };
  const previas = v.slice(-5, -1).map((r) => r.nota);
  const t = `${ultima.nota} de 5`;
  if (!previas.length) return { ...base, estado: 'igual', texto: `${t}: es el punto de partida. Te lo preguntaré cada semana.` };
  const dif = ultima.nota - media(previas);
  if (dif >= 0.5) return { ...base, estado: 'bien', texto: `${t}, mejor que las semanas anteriores.` };
  if (dif <= -0.5) return { ...base, estado: 'atencion', texto: `${t}, peor que las semanas anteriores.` };
  return { ...base, estado: ultima.nota >= 4 ? 'bien' : 'igual', texto: `${t}, como las semanas anteriores.` };
}

function energia(plan: Plan, hoy: string): Senal {
  const base = { id: 'energia', nombre: 'Energía' } as const;
  const v = respuestas(plan, 'energia', hoy).map((r) => ({ fecha: r.dia, nota: r.nota }));
  const [antes, ahora] = mitades(v, hoy);
  if (ahora.length < 4) return { ...base, estado: 'falta', texto: 'Apunta tu energía unos días por semana y veré si mejora.' };
  const m = media(ahora.map((x) => x.nota));
  const t = `${m.toFixed(1).replace('.', ',')} de 5 estas dos semanas`;
  const dif = antes.length >= 4 ? m - media(antes.map((x) => x.nota)) : null;
  if (m <= 2 || (dif !== null && dif <= -0.5)) return { ...base, estado: 'atencion', texto: `${t}${dif !== null && dif <= -0.5 ? ', menos que las anteriores' : ''}. Mira si duermes y comes bastante.` };
  return { ...base, estado: m >= 3.8 || (dif !== null && dif >= 0.4) ? 'bien' : 'igual', texto: `${t}${dif !== null && dif >= 0.4 ? ', más que las anteriores' : ''}.` };
}

/** Preguntas de la semana que tocan hoy. El mismo día se quedan a la vista, para poder corregir. */
export function tocaPreguntar(plan: Plan, hoy: string) {
  const metas = plan.perfil ? metasDe(plan.perfil) : [];
  return SEMANALES.filter(([id]) => {
    if (!metas.includes(id)) return false;
    const ultima = respuestas(plan, id, hoy).at(-1);
    return !ultima || ultima.dia === hoy || diasEntre(ultima.dia, hoy) >= 7;
  });
}

export function senales(plan: Plan, pesajes: readonly Pesaje[], marcas: readonly Marca[], carreras: readonly Carrera[], hoy: string): Senal[] {
  if (!plan.perfil) return [];
  const metas: Meta[] = metasDe(plan.perfil);
  return [
    ...SEMANALES.filter(([id]) => metas.includes(id)).map((s) => semanal(plan, s, hoy)),
    ...(metas.includes('energia') ? [energia(plan, hoy)] : []),
    peso(plan, pesajes, hoy),
    cintura(plan, pesajes),
    ...(miraFuerza(metas) ? [fuerza(marcas, hoy)] : []),
    ...(miraRitmo(metas) ? [ritmo(carreras, hoy)] : []),
  ];
}

export interface Veredicto { tono: 'bien' | 'atencion' | 'falta'; titulo: string; texto: string }
/** Una frase para abrir la consulta, a partir de las señales. */
export function veredicto(plan: Plan, l: readonly Senal[]): Veredicto {
  if (plan.perfil?.avisoSalud) return { tono: 'falta', titulo: 'Estos son tus datos', texto: 'Marcaste una condición de salud, así que no juzgo tu avance. Enséñaselos a tu médico o dietista.' };
  const con = l.filter((s) => s.estado !== 'falta');
  const bien = con.filter((s) => s.estado === 'bien');
  const mal = con.filter((s) => s.estado === 'atencion');
  if (con.length < 2) return { tono: 'falta', titulo: 'Estamos empezando', texto: 'Aún faltan datos para decirte si funciona. Con dos semanas de peso, cintura y entrenos podré opinar.' };
  const pesado = plan.perfil?.objetivo === 'musculo' && extraDe(plan.perfil) === 'suave' && mal.some((s) => s.id === 'cintura' || s.id === 'agilidad');
  if (pesado) return { tono: 'atencion', titulo: 'Ganas peso, pero no como queremos', texto: 'Tu cintura o tu agilidad empeoran. Si sigue así en la próxima medida, cambia el objetivo a mantenerte unas semanas.' };
  if (mal.length > bien.length) return { tono: 'atencion', titulo: 'Hay algo que corregir', texto: `Mira ${y(mal.map((s) => s.nombre.toLowerCase()))}.` };
  if (bien.length) return { tono: 'bien', titulo: mal.length ? 'Vas bien, con un detalle' : 'Vas bien', texto: mal.length ? `${bien.length} de ${con.length} señales acompañan. Vigila ${y(mal.map((s) => s.nombre.toLowerCase()))}.` : `${bien.length} de ${con.length} señales acompañan a tu objetivo.` };
  return { tono: 'falta', titulo: 'Sin cambios claros', texto: 'Tus datos se mantienen. Dale un par de semanas más.' };
}
