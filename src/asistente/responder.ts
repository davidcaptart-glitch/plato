/*
 * Responde con los mismos cálculos que el resto de Plato. Funciones puras: no guardan nada.
 * Un cambio sale siempre como propuesta y solo se aplica si la persona pulsa el botón.
 */
import { avisoAlergenos, nombrar, type Alergeno } from '@/data/alergenos';
import { buildDayView } from '@/data/dayView';
import { MEAL_LABELS, MEAL_TYPES, mealForTime, type Entry, type FoodItem, type Meal, type MealType, type NutritionalInfo, type Nutriente } from '@/data/types';
import { formatPrice } from '@/lib/currency';
import { addDays, daysBetween, type DayKey } from '@/lib/dates';
import { cifra, nutritionFor, sumItems } from '@/lib/nutrition';
import { conSigno, tendenciaPeso, type Evaluacion, type Pesaje } from '@/plan/ajuste';
import { AGUA_MAX, litros, metaAgua } from '@/plan/agua';
import { cargaDe, diaSemana, normalizarCarga, objetivoDe, RANGOS, SIN_CARGA, type ObjetivoDia } from '@/plan/calculo';
import { leerCintura } from '@/plan/cintura';
import { textoCarga } from '@/plan/textoCarga';
import type { Carga, Intensidad, Perfil, Plan, TipoRunning } from '@/plan/tipos';
import { borradorDe } from '@/reconocer/borrador';
import { CUOTA, type Menu } from '@/suite/taper';
import { conCifras, CONDUCTA, nombreDia, type Intencion } from './entender';
import { hueco, ideas } from './ideas';

export interface Datos {
  hoy: DayKey;
  ahora: Date;
  plan: Plan;
  perfil: Perfil;
  pesajes: readonly Pesaje[];
  /** Diario desde `desde` hasta hoy. */
  entradas: readonly Entry[];
  desde: DayKey;
  foods: FoodItem[];
  meals: Meal[];
  usos: (codigo: string) => number;
  evaluacion?: Evaluacion;
  menu?: Menu | null;
}

export type Cambio =
  | { tipo: 'agua'; dia: DayKey; ml: number }
  | { tipo: 'peso'; dia: DayKey; kg: number }
  | { tipo: 'entreno'; dias: Array<{ dia: DayKey; carga: Carga }> }
  | { tipo: 'alimentos'; dia: DayKey; comida: MealType; items: Array<{ food: FoodItem; grams: number }> }
  | { tipo: 'repetir'; dia: DayKey; entradas: Entry[] };

export interface Propuesta { titulo: string; detalle?: string; boton: string; cambio: Cambio }

export interface Respuesta {
  texto: string[];
  filas?: Array<[string, string]>;
  propuestas?: Propuesta[];
  /** Abre el borrador de comida con esta frase. */
  borrador?: { frase: string; dia: DayKey; comida: MealType };
  enlace?: { a: string; texto: string };
  /** Preguntas que se pueden tocar. */
  ejemplos?: string[];
}

export const EJEMPLOS = ['¿Cuánto me queda hoy?', '¿Por qué hoy esas calorías?', '¿Qué ceno?', '¿Cómo voy esta semana?', '¿Cómo va mi peso?', 'Mañana corro 8 km', 'He bebido dos vasos de agua', 'He comido 150 g de pollo y arroz'];

export const NO_ENTIENDO: Respuesta = {
  texto: ['No lo he entendido. Respondo sobre tus objetivos, lo que has comido, tu peso, tus entrenos, el agua y el gasto. También apunto cosas si me lo confirmas.'],
  ejemplos: EJEMPLOS,
};

/** En el texto se reconoce algún alimento, sin quitarle palabras. */
export const reconoce = (foods: FoodItem[]) => (frase: string) => {
  const l = borradorDe(frase, foods);
  return l.some((x) => x.opciones.length > 0 && !x.dudoso);
};

const UNIDAD: Record<Nutriente, string> = { calories: 'kcal', protein: 'g', carbs: 'g', fat: 'g', fiber: 'g', sugar: 'g', sodium: 'mg' };
const NOMBRE: Record<Nutriente, string> = { calories: 'Calorías', protein: 'Proteína', carbs: 'Hidratos', fat: 'Grasa', fiber: 'Fibra', sugar: 'Azúcar', sodium: 'Sodio' };
const DE: Partial<Record<Nutriente, (o: ObjetivoDia) => number>> = { calories: (o) => o.kcal, protein: (o) => o.proteina, carbs: (o) => o.hidratos, fat: (o) => o.grasa, fiber: (o) => o.fibra };
const MACROS: Nutriente[] = ['calories', 'protein', 'carbs', 'fat'];
const mayus = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const es = (n: number, dec = 1) => n.toLocaleString('es-ES', { maximumFractionDigits: dec });
const con = (n: number, k: Nutriente) => `${Math.round(n)} ${UNIDAD[k]}`;
const cantidad = (n: NutritionalInfo, k: Nutriente) => `${cifra(n, k)} ${UNIDAD[k]}`;
const y = (v: string[]) => (v.length < 2 ? v.join('') : `${v.slice(0, -1).join(', ')} y ${v.at(-1)}`);
/** «hoy no has apuntado», «el lunes 21 no apuntaste». */
const verbo = (dia: DayKey, hoy: DayKey, ahora: string, antes: string) => (dia === hoy ? ahora : antes);

const objetivo = (d: Datos, dia: DayKey, plan = d.plan) => objetivoDe(plan, d.perfil, dia, d.pesajes);
const delDia = (d: Datos, dia: DayKey) => buildDayView(d.entradas.filter((e) => e.day === dia));
const incompleto = (n: NutritionalInfo, ks: Nutriente[]) => (n.sinDato?.some((k) => ks.includes(k)) ? ['«≥» quiere decir que a algún alimento le falta ese dato, así que en realidad es más.'] : []);

export function responder(q: Intencion, d: Datos): Respuesta {
  switch (q.tipo) {
    case 'ayuda': return { texto: ['Pregúntame por tus objetivos, comidas, peso, entrenos, agua o gasto. También puedo apuntar cosas o cambiar un entreno: te enseño el cambio y tú lo aceptas.'], ejemplos: EJEMPLOS };
    case 'salud': return salud(q);
    case 'faltan': return faltan(q, d);
    case 'objetivo': return elObjetivo(q, d);
    case 'porque': return porque(q, d);
    case 'comido': return comido(q, d);
    case 'resumen': return resumen(q, d);
    case 'quecomo': return queComo(q, d);
    case 'alimento': return alimento(q, d);
    case 'peso': return peso(d);
    case 'entreno': return entreno(q, d);
    case 'agua': return agua(q, d);
    case 'gasto': return gasto(q, d);
    case 'meta': return meta(d);
    case 'apuntar_agua': return apuntarAgua(q, d);
    case 'apuntar_peso': return apuntarPeso(q, d);
    case 'apuntar_comida': return { texto: ['Esto es lo que he entendido. Corrígelo y añádelo.'], borrador: { frase: q.frase!, dia: pasadoOHoy(q, d), comida: q.comida ?? mealForTime(d.ahora) } };
    case 'cambiar_entreno': return cambiarEntreno(q, d);
    case 'repetir': return repetir(q, d);
    case 'cambiar_calorias': return {
      texto: ['No cambio tus calorías ni tus macros desde aquí: salen de tu peso, tu objetivo y lo que entrenas, con un mínimo seguro.', 'Puedes cambiar el objetivo en Consulta y los gramos por kilo en Ajustes. Si tu peso no va como buscas, Plato te propone un ajuste en Progreso.'],
      enlace: { a: '/ajustes', texto: 'Abrir Ajustes' },
    };
  }
}

const pasadoOHoy = (q: Intencion, d: Datos) => (q.dia && q.dia < d.hoy ? q.dia : d.hoy);

function salud(q: Intencion): Respuesta {
  if (CONDUCTA.test(q.texto)) {
    return { texto: ['Prefiero no darte cifras ni consejos sobre esto. Si comer te preocupa o te hace sentir mal, háblalo con tu médico o con alguien de confianza: tiene tratamiento y no hay que esperar a estar peor.', 'Si te encuentras muy mal ahora, llama al 112.'] };
  }
  return { texto: ['Eso debe valorarlo tu médico o dietista: Plato no conoce tu caso y no da consejos de salud.', 'Si es algo fuerte o repentino, como un desmayo o dolor en el pecho, llama al 112.', 'Si tienes una condición de salud, márcala en Ajustes y no aplicaré déficit ni ajustes automáticos.'], enlace: { a: '/ajustes', texto: 'Abrir Ajustes' } };
}

function faltan(q: Intencion, d: Datos): Respuesta {
  const dia = q.dia ?? d.hoy;
  if (dia !== d.hoy) return dia < d.hoy ? comido({ ...q, dia }, d) : elObjetivo({ ...q, dia }, d);
  const o = objetivo(d, dia);
  const n = delDia(d, dia).nutrition;
  const uno = q.nutriente;
  if (uno && !DE[uno]) return { texto: [`No tengo un objetivo de ${NOMBRE[uno].toLowerCase()}. Hoy llevas ${cantidad(n, uno)}.`, ...incompleto(n, [uno])] };
  const queda = (k: Nutriente) => DE[k]!(o) - n[k];
  // Si falta un dato, lo que queda es un máximo.
  const tope = (k: Nutriente) => (n.sinDato?.includes(k) ? 'como mucho ' : '');
  if (uno) {
    const x = Math.round(queda(uno));
    return {
      texto: [x > 0 ? `Te ${x === 1 ? 'queda' : 'quedan'} ${tope(uno)}${con(x, uno)} de ${NOMBRE[uno].toLowerCase()}: llevas ${cantidad(n, uno)} de ${con(DE[uno]!(o), uno)}.` : `Ya has llegado: llevas ${cantidad(n, uno)} de ${NOMBRE[uno].toLowerCase()} y tu objetivo es ${con(DE[uno]!(o), uno)}.`,
        ...(uno === 'protein' && x < 0 ? ['Pasarte un poco de proteína no es un problema.'] : [])],
      ejemplos: x > 0 ? ['¿Qué como ahora?'] : undefined,
    };
  }
  const kcal = Math.round(queda('calories'));
  return {
    texto: [kcal > 0 ? `Hoy te quedan ${tope('calories')}${kcal} kcal.` : kcal < -o.kcal * 0.05 ? `Hoy has pasado tu objetivo en ${-kcal} kcal. Por un día no pasa nada: no hace falta compensarlo mañana.` : 'Ya has llegado a tus calorías de hoy.'],
    filas: (['protein', 'carbs', 'fat', 'fiber'] as const).map((k) => [NOMBRE[k], queda(k) >= 0.5 ? `${tope(k) ? 'hasta ' : ''}${con(queda(k), k)}` : 'completo']),
    ejemplos: kcal > 100 ? ['¿Qué como ahora?'] : undefined,
  };
}

function elObjetivo(q: Intencion, d: Datos): Respuesta {
  const dia = q.dia ?? d.hoy;
  const o = objetivo(d, dia);
  const cuando = mayus(nombreDia(dia, d.hoy));
  const uno = q.nutriente;
  const carga = `Entreno: ${textoCarga(cargaDe(d.plan, dia)).toLowerCase()}.`;
  if (uno && !DE[uno]) return { texto: [`No pongo objetivo de ${NOMBRE[uno].toLowerCase()}.`] };
  if (uno && uno !== 'calories') return { texto: [`${cuando} ${verbo(dia, d.hoy, 'te tocan', dia < d.hoy ? 'te tocaban' : 'te tocan')} ${con(DE[uno]!(o), uno)} de ${NOMBRE[uno].toLowerCase()}.${uno === 'protein' ? ` Intenta llegar a ${o.proteinaComida} g en cada comida principal.` : ''}`, carga] };
  return { texto: [`${cuando} ${dia < d.hoy ? 'te tocaban' : 'te tocan'} ${o.kcal} kcal. ${carga}`], filas: (['protein', 'carbs', 'fat', 'fiber'] as const).map((k) => [NOMBRE[k], con(DE[k]!(o), k)]), ejemplos: [`¿Por qué ${nombreDia(dia, d.hoy)} esas calorías?`] };
}

const PASO: Record<ObjetivoDia['pasos'][number]['clave'], string> = { base: 'Gasto base', running: 'Running', fuerza: 'Fuerza', boxeo: 'Boxeo', objetivo: 'Tu objetivo', ajuste: 'Ajuste por tu peso', minimo: 'Mínimo seguro' };
function porque(q: Intencion, d: Datos): Respuesta {
  const dia = q.dia ?? d.hoy;
  // «Más que ayer»: se compara con ese día; si no, con el anterior.
  const otro = q.otroDia ?? addDays(dia, -1);
  const [a, b] = [objetivo(d, dia), objetivo(d, otro)];
  const dif = a.kcal - b.kcal;
  const nd = nombreDia(dia, d.hoy);
  const no = nombreDia(otro, d.hoy);
  const partes = (['base', 'running', 'fuerza', 'boxeo', 'objetivo', 'ajuste', 'minimo'] as const).flatMap((k) => {
    const x = (a.pasos.find((p) => p.clave === k)?.kcal ?? 0) - (b.pasos.find((p) => p.clave === k)?.kcal ?? 0);
    return Math.abs(x) >= 10 ? [`${PASO[k].toLowerCase()} (${conSigno(x, 0)})`] : [];
  });
  return {
    texto: [
      dif ? `${mayus(nd)} son ${a.kcal} kcal, ${Math.abs(dif)} ${dif > 0 ? 'más' : 'menos'} que ${no}. Cambia: ${y(partes)}.` : `${mayus(nd)} son ${a.kcal} kcal, igual que ${no}.`,
      'La proteína no cambia de un día a otro. Los hidratos suben cuando corres.', ...a.notas,
    ],
    filas: a.pasos.map((p, i) => [`${PASO[p.clave]}: ${p.texto}`, i === 0 ? String(p.kcal) : conSigno(p.kcal, 0)]),
  };
}

function comido(q: Intencion, d: Datos): Respuesta {
  const dia = q.dia ?? d.hoy;
  if (dia > d.hoy) return elObjetivo(q, d);
  if (dia < d.desde) return { texto: [`Aquí solo miro los últimos ${daysBetween(d.desde, d.hoy)} días. Los anteriores están en tu diario.`], enlace: { a: '/diary', texto: 'Abrir el diario' } };
  const v = delDia(d, dia);
  const cuando = nombreDia(dia, d.hoy);
  const comidas = (q.comida ? [q.comida] : MEAL_TYPES).filter((c) => v.meals[c].entries.length);
  if (!comidas.length) return { texto: [`${mayus(cuando)} no hay nada apuntado${q.comida ? ` en ${MEAL_LABELS[q.comida]}` : ''}.`] };
  const n = q.comida ? v.meals[q.comida].nutrition : v.nutrition;
  if (q.nutriente && n.sinDato?.includes(q.nutriente) && n[q.nutriente] < 0.5) {
    return { texto: [`No sé ${/a$/.test(NOMBRE[q.nutriente]) ? 'cuánta' : 'cuánto'} ${NOMBRE[q.nutriente].toLowerCase()} ${verbo(dia, d.hoy, 'llevas hoy', `tomaste ${cuando}`)}: a lo que tienes apuntado le falta ese dato.`] };
  }
  const o = objetivo(d, dia);
  const ks = q.nutriente ? [q.nutriente] : MACROS;
  const frase = `${mayus(cuando)}${q.comida ? `, en ${MEAL_LABELS[q.comida]},` : ''} ${verbo(dia, d.hoy, 'llevas', 'tomaste')}`;
  return {
    texto: [
      q.nutriente
        ? `${frase} ${cantidad(n, q.nutriente)} de ${NOMBRE[q.nutriente].toLowerCase()}${!q.comida && DE[q.nutriente] ? ` de un objetivo de ${con(DE[q.nutriente]!(o), q.nutriente)}` : ''}.`
        : `${frase} ${y(MACROS.map((k, i) => (i ? `${cantidad(n, k)} de ${NOMBRE[k].toLowerCase()}` : cantidad(n, k))))}.${q.comida ? '' : ` El objetivo ${verbo(dia, d.hoy, 'es', 'era')} de ${o.kcal} kcal.`}`,
      ...incompleto(n, ks),
    ],
    filas: comidas.map((c) => [MEAL_LABELS[c], v.meals[c].entries.map((e) => `${e.item.name}${q.nutriente && q.nutriente !== 'calories' ? ` (${cantidad(e.item, q.nutriente)})` : ''}`).join(', ')]),
  };
}

function resumen(q: Intencion, d: Datos): Respuesta {
  const p = q.periodo ?? { desde: addDays(d.hoy, -7), hasta: d.hoy, nombre: 'los últimos 7 días' };
  const desde = p.desde < d.desde ? d.desde : p.desde;
  const dias = [...new Set(d.entradas.map((e) => e.day))].filter((x) => x >= desde && x <= p.hasta && x !== d.hoy).sort();
  // El lunes aún no hay días cerrados esta semana.
  if (!dias.length) return { texto: [`En ${p.nombre.replace(/^en /, '')} no hay días terminados con comida apuntada. Hoy no lo cuento porque aún no ha acabado.`], ejemplos: ['¿Cuánto llevo hoy?', '¿Cómo voy en los últimos 7 días?'] };
  const tot = dias.map((x) => ({ n: delDia(d, x).nutrition, o: objetivo(d, x) }));
  const media = (f: (x: (typeof tot)[number]) => number) => tot.reduce((s, x) => s + f(x), 0) / tot.length;
  const falta = (k: Nutriente) => tot.some((x) => x.n.sinDato?.includes(k));
  const fila = (k: Nutriente): [string, string] => [NOMBRE[k], `${falta(k) && media((x) => x.n[k]) < 0.5 ? 'sin datos' : `${falta(k) ? '≥' : ''}${con(media((x) => x.n[k]), k)}`}${DE[k] ? ` de ${con(media((x) => DE[k]!(x.o)), k)}` : ''}`];
  const kcal = tot.filter((x) => Math.abs(x.n.calories / x.o.kcal - 1) <= 0.1).length;
  const prot = tot.filter((x) => x.n.protein >= x.o.proteina * 0.9).length;
  const ks: Nutriente[] = q.nutriente ? [q.nutriente] : [...MACROS, 'fiber'];
  return {
    texto: [
      `Media de ${p.nombre}, con ${dias.length} ${dias.length === 1 ? 'día terminado y apuntado' : 'días terminados y apuntados'}:`,
      `Cerca de tus calorías ${kcal} de ${tot.length} ${tot.length === 1 ? 'día' : 'días'}, y con la proteína cubierta ${prot}.`,
      ...(ks.some(falta) ? ['«≥» quiere decir que a algún alimento le falta ese dato.'] : []),
    ],
    filas: ks.map(fila),
    enlace: { a: '/stats', texto: 'Ver mi comida al detalle' },
  };
}

const MOMENTO: Record<keyof typeof CUOTA, MealType> = { desayuno: 'breakfast', almuerzo: 'snack', comida: 'lunch', merienda: 'snack', cena: 'dinner' };
function queComo(q: Intencion, d: Datos): Respuesta {
  const dia = q.dia && q.dia > d.hoy ? q.dia : d.hoy;
  const v = delDia(d, dia);
  const o = objetivo(d, dia);
  const comida = q.comida ?? (dia === d.hoy ? mealForTime(d.ahora) : 'lunch');
  const h = hueco(o, v.nutrition, comida, new Set(MEAL_TYPES.filter((c) => v.meals[c].entries.length)));
  const menu = d.menu?.datos.dias.find((x) => x.fecha === dia)?.platos.filter((x) => MOMENTO[x.momento] === comida) ?? [];
  const deMenu = menu.length ? [`En tu menú de Táper ${nombreDia(dia, d.hoy)} toca ${y(menu.map((x) => `${x.nombre} (${Math.round(x.kcal)} kcal, ${Math.round(x.proteina_g)} g de proteína)`))}.`] : [];
  // El menú de Táper puede traer algo que se excluyó: nunca se nombra sin decirlo.
  const lleva = [...new Set(menu.flatMap((x) => x.excluidos))];
  if (lleva.length) deMenu.push(`Ojo: ese plato lleva algo que no comes (${lleva.join(', ')}). Cámbialo en Táper.`);
  const enlace = menu.length ? { a: '/taper', texto: 'Abrir el menú' } : undefined;
  if (h.kcal < 60) {
    const p = Math.round(o.proteina - v.nutrition.protein);
    return { texto: [...deMenu, `Ya has llegado a tus calorías de hoy.${p > 10 ? ` Te faltan ${p} g de proteína: si tienes hambre, algo ligero como queso batido, clara de huevo o pavo.` : ' Si tienes hambre, come: un día por encima no cambia nada.'}`], enlace };
  }
  const giro = Math.abs(daysBetween('2026-01-01', d.hoy));
  const lista = ideas({ perfil: d.perfil, meals: d.meals, foods: d.foods, usos: d.usos, h, comida, giro });
  const hay = lista.length > 0;
  const sinApuntar = dia === d.hoy ? (['breakfast', 'lunch'] as const).filter((c) => MEAL_TYPES.indexOf(c) < MEAL_TYPES.indexOf(comida) && !v.meals[c].entries.length) : [];
  return {
    texto: [
      ...deMenu,
      hay ? `Para ${{ breakfast: 'el desayuno', lunch: 'la comida', snack: 'picar algo', dinner: 'la cena' }[comida]} te encajan unas ${Math.round(h.kcal / 10) * 10} kcal y ${Math.round(h.proteina)} g de proteína. ${lleva.length ? 'En su lugar:' : menu.length ? 'Si prefieres otra cosa:' : 'Por ejemplo:'}` : 'No encuentro ideas que encajen con lo que evitas. Puedes guardar platos tuyos en Platos y los tendré en cuenta.',
      ...(hay && sinApuntar.length ? [`No has apuntado ${y(sinApuntar.map((c) => MEAL_LABELS[c].toLowerCase()))}. Si has comido, apúntalo antes: la cuenta cambia.`] : []),
      ...(hay && d.perfil.alergenos.length ? [`Evito lo que lleva ${nombrar(d.perfil.alergenos)} según su ficha. Comprueba siempre la etiqueta.`] : []),
    ],
    propuestas: lista.map((i) => ({
      titulo: i.plato ? `${i.nombre} (plato tuyo)` : i.items.map((x) => `${es(x.grams, 0)} g de ${x.food.name.charAt(0).toLowerCase()}${x.food.name.slice(1)}`).join(', '),
      detalle: `${cantidad(i.total, 'calories')} · ${cantidad(i.total, 'protein')} de proteína`,
      boton: `Añadir a ${MEAL_LABELS[comida]}`,
      cambio: { tipo: 'alimentos', dia, comida, items: i.items },
    })),
    enlace,
  };
}

const ALERGENO: Array<[RegExp, Alergeno]> = [[/ (gluten|celiac\w+) /, 'gluten'], [/ lactosa /, 'lacteos']];
function alimento(q: Intencion, d: Datos): Respuesta {
  const l = borradorDe(q.frase!, d.foods, d.usos).filter((x) => x.opciones.length);
  if (!l.length) return { texto: [`No encuentro «${q.frase}» entre tus alimentos ni en los genéricos. Puedes buscarlo por su código de barras o crearlo en Alimentos.`], enlace: { a: '/food', texto: 'Abrir Alimentos' } };
  // Lo que tiene marcado y aquello por lo que pregunta.
  const pide = ALERGENO.flatMap(([re, a]) => (re.test(q.texto) ? [a] : []));
  const evita = [...new Set([...d.perfil.alergenos, ...pide])];
  const filas: Array<[string, string]> = [];
  const texto: string[] = [];
  for (const x of l.slice(0, 3)) {
    for (const f of x.elegirEstado ? x.opciones.slice(0, 2) : [x.food ?? x.opciones[0]]) {
      const g = x.trozo.explicita && x.gramos > 0 ? x.gramos : 100;
      const n = nutritionFor(f, g);
      const ks = q.nutriente && q.nutriente !== 'calories' ? [q.nutriente, 'calories' as const] : MACROS;
      filas.push([`${f.name}, ${es(g)} g${x.aproximado && g !== 100 ? ' aprox.' : ''}`, ks.map((k) => (k === 'calories' ? cantidad(n, k) : `${n.sinDato?.includes(k) && !n[k] ? '?' : `${n.sinDato?.includes(k) ? '≥' : ''}${es(n[k])}`} ${UNIDAD[k]} de ${NOMBRE[k].toLowerCase()}`)).join(' · ')]);
    }
    if (x.dudoso) texto.push(`Solo he reconocido una parte de «${x.consulta}».`);
    const f = x.food ?? x.opciones[0];
    const a = avisoAlergenos(evita, [f]);
    if (a) texto.push({ contiene: `${f.name}: contiene ${nombrar(a.cuales)}.${a.cuales.some((c) => d.perfil.alergenos.includes(c)) ? ' No te conviene.' : ''}`, trazas: `${f.name}: puede llevar trazas de ${nombrar(a.cuales)}.`, desconocido: `${f.name}: no sé si lleva ${nombrar(a.cuales)}. Mira la etiqueta.`, no_declarado: `${f.name}: en su ficha no consta ${nombrar(a.cuales)}. Compruébalo en la etiqueta.` }[a.nivel]);
  }
  if (!evita.length && / (gluten|lactosa|alergi\w+|celiac\w+) /.test(q.texto)) texto.push('No tienes alergias marcadas. Márcalas en Ajustes y te avisaré con cada alimento. Mientras tanto, mira siempre la etiqueta.');
  if (/ puedo /.test(q.texto) && !texto.length) {
    const queda = Math.round(objetivo(d, d.hoy).kcal - delDia(d, d.hoy).nutrition.calories);
    texto.push(`Ningún alimento engorda por sí solo: cuenta el día entero. ${queda > 0 ? `Hoy te quedan ${queda} kcal.` : 'Hoy ya has llegado a tus calorías.'}`);
  }
  return { texto: texto.length ? texto : ['Esto es lo que tiene:'], filas };
}

function peso(d: Datos): Respuesta {
  const s = tendenciaPeso(d.pesajes);
  if (!s.length) return { texto: ['Aún no hay pesajes. Apunta el primero diciendo, por ejemplo, «peso 75,3».'] };
  const u = s.at(-1)!;
  const e = d.evaluacion;
  const c = leerCintura(d.plan, d.pesajes);
  const mes = s.filter((p) => daysBetween(p.dia, u.dia) >= 25).at(-1);
  return {
    texto: [
      `Tu último pesaje es de ${es(u.peso)} kg, ${nombreDia(u.dia, d.hoy)}. La tendencia, que suaviza las subidas y bajadas de cada día, está en ${es(u.tendencia)} kg.`,
      ...(e ? [`${e.titulo}. ${e.texto}`] : []),
      ...(c ? [`Cintura: ${c.cambio !== undefined ? `${conSigno(c.cambio, 1)} cm en ${c.dias} días. ` : ''}${c.texto}`] : []),
    ],
    ...(mes ? { filas: [[mayus(nombreDia(mes.dia, d.hoy)), `${es(mes.peso)} kg`], [mayus(nombreDia(u.dia, d.hoy)), `${es(u.peso)} kg`]] as Array<[string, string]> } : {}),
    enlace: { a: '/', texto: e?.estado === 'propuesta' ? 'Ver la propuesta en Consulta' : 'Abrir Consulta' },
  };
}

function entreno(q: Intencion, d: Datos): Respuesta {
  if (q.periodo || (!q.dia && / (semana|proximos|cuando) /.test(q.texto))) {
    const lunes = addDays(d.hoy, -diaSemana(d.hoy));
    return { texto: ['Tu semana de entrenos:'], filas: Array.from({ length: 7 }, (_, i) => addDays(lunes, i)).map((x) => [mayus(nombreDia(x, d.hoy)), `${textoCarga(cargaDe(d.plan, x))} · ${objetivo(d, x).kcal} kcal`]) };
  }
  const dia = q.dia ?? d.hoy;
  return { texto: [`${mayus(nombreDia(dia, d.hoy))}: ${textoCarga(cargaDe(d.plan, dia)).toLowerCase()}. Objetivo, ${objetivo(d, dia).kcal} kcal.`] };
}

function agua(q: Intencion, d: Datos): Respuesta {
  const dia = q.dia && q.dia <= d.hoy ? q.dia : d.hoy;
  if (q.periodo) {
    const v = Object.entries(d.plan.agua).filter(([k]) => k >= q.periodo!.desde && k <= q.periodo!.hasta && k !== d.hoy).map(([, ml]) => ml);
    return { texto: [v.length ? `Media de ${litros(v.reduce((s, x) => s + x, 0) / v.length)} al día en ${q.periodo.nombre}, con ${v.length} ${v.length === 1 ? 'día anotado' : 'días anotados'}.` : `En ${q.periodo.nombre} no hay agua anotada en días terminados.`] };
  }
  const ml = d.plan.agua[dia] ?? 0;
  const m = metaAgua(d.plan);
  const queda = m ? m - ml : 0;
  return {
    texto: [`${mayus(nombreDia(dia, d.hoy))} ${verbo(dia, d.hoy, 'llevas', 'bebiste')} ${litros(ml)} de agua${m ? ` de ${litros(m)}` : ''}.${dia === d.hoy && m ? (queda > 0 ? ` Te quedan ${litros(queda)}.` : ' Ya has llegado.') : ''}`,
      ...(m ? [] : ['Marcaste una condición de salud: pregunta a tu médico cuánto te conviene beber.'])],
  };
}

function gasto(q: Intencion, d: Datos): Respuesta {
  const lunes = addDays(d.hoy, -diaSemana(d.hoy));
  const desde = q.dia ?? q.periodo?.desde ?? lunes;
  const hasta = q.dia ?? q.periodo?.hasta ?? d.hoy;
  const nombre = q.dia ? nombreDia(q.dia, d.hoy) : q.periodo?.nombre ?? 'esta semana';
  const lista = d.entradas.filter((e) => e.day >= desde && e.day <= hasta);
  const { cost } = sumItems(lista.map((e) => e.item));
  const sin = lista.filter((e) => !e.item.price).length;
  const tope = d.perfil.presupuestoSemana;
  return {
    texto: [
      `${mayus(nombre)}, lo apuntado cuesta ${formatPrice(cost, 'EUR')}.${tope > 0 && desde === lunes && !q.dia ? ` Tu presupuesto es de ${formatPrice(tope, 'EUR')} a la semana.` : ''}`,
      ...(sin ? [`${sin} de ${lista.length} alimentos no tienen precio, así que en realidad es más.`] : []),
    ],
  };
}

function meta(d: Datos): Respuesta {
  const f = d.perfil.fechaMeta;
  if (!f) return { texto: ['No tienes una fecha meta. Puedes ponerla en tu objetivo.'], enlace: { a: '/objetivo', texto: 'Abrir mi objetivo' } };
  const n = daysBetween(d.hoy, f);
  const fecha = new Date(`${f}T12:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  return { texto: [n > 0 ? `${n === 1 ? 'Falta 1 día' : `Faltan ${n} días`} para tu fecha meta, el ${fecha}${n >= 14 ? `. Son unas ${Math.round(n / 7)} semanas` : ''}.` : n === 0 ? 'Tu fecha meta es hoy.' : `Tu fecha meta ya pasó, el ${fecha}. Puedes poner otra en Ajustes.`] };
}

/* ---------- Cambios ---------- */

function apuntarAgua(q: Intencion, d: Datos): Respuesta {
  const dia = pasadoOHoy(q, d);
  const hay = d.plan.agua[dia] ?? 0;
  if (q.n && (q.n > 5000 || hay + q.n > AGUA_MAX)) return { texto: [`${litros(q.n)} de una vez parece un error. Escríbelo de nuevo, por ejemplo «medio litro de agua».`] };
  const opciones = q.n ? [q.n] : [250, 500];
  return {
    texto: [q.n ? `${mayus(nombreDia(dia, d.hoy))} pasarías de ${litros(hay)} a ${litros(hay + q.n)}.` : '¿Cuánta agua apunto?'],
    propuestas: opciones.map((ml) => ({ titulo: `${ml < 1000 ? `${ml} ml` : litros(ml)} de agua`, detalle: mayus(nombreDia(dia, d.hoy)), boton: 'Apuntar', cambio: { tipo: 'agua', dia, ml } })),
  };
}

function apuntarPeso(q: Intencion, d: Datos): Respuesta {
  if (!q.n) return { texto: ['¿Cuánto pesas? Escríbelo así: «peso 75,3».'] };
  const kg = Math.round(q.n * 10) / 10;
  const dia = pasadoOHoy(q, d);
  const ultimo = tendenciaPeso(d.pesajes).at(-1);
  const salto = ultimo && Math.abs(kg - ultimo.peso) > Math.max(3, ultimo.peso * 0.05);
  return {
    texto: [ultimo ? `Tu último pesaje es de ${es(ultimo.peso)} kg, ${nombreDia(ultimo.dia, d.hoy)}.${salto ? ' Es mucha diferencia: comprueba el número antes de apuntarlo.' : ''}` : 'Será tu primer pesaje.'],
    propuestas: [{ titulo: `${es(kg)} kg`, detalle: mayus(nombreDia(dia, d.hoy)), boton: 'Apuntar', cambio: { tipo: 'peso', dia, kg } }],
  };
}

/** La carga que pide la frase, a partir de la que ya había. Texto = lo que falta por saber. */
export function cargaPedida(texto: string, actual: Carga): Carga | string {
  const t = conCifras(texto);
  const corre = / (corr\w+|carreras?|rodaje|rodar|trot\w+|tiradas?|series|kms?|kilometros?|\d+k|footing|running|run|fartlek|intervalos|maraton) |\d ?(km|k) /.test(t);
  const fuerza = / (fuerza|pesas|gimnasio|gym|dominadas|sentadillas|piernas?|torso|pecho|crossfit|calistenia|musculacion) /.test(t);
  const boxea = / (boxe(o|ar|ado|amos|e)|boxing|kickboxing) /.test(t);
  if (!corre && !fuerza && !boxea && / (descans\w+|libre|no (voy a |puedo |pienso )?(entren\w+|hacer nada|hago nada)|no puedo|cancela\w*|quita\w*|salto|anula\w*) /.test(t)) return SIN_CARGA;
  if (boxea && (corre || fuerza)) return 'Dime los entrenos de uno en uno, por ejemplo «hoy 30 minutos de boxeo».';
  if (!corre && !fuerza && !boxea) return 'Dime qué entreno es, por ejemplo «mañana corro 8 km» o «el jueves 60 minutos de fuerza».';
  const quita = / (no|quita\w*|cancela\w*|anula\w*|elimina\w*|borra\w*|(me )?salto|saltar\w*|sin|en vez de|en lugar de) ((voy|puedo|pude|la|el|los|las|a|ir|al|he|sesion|de|me|toca|mi|dia) )*/.exec(t);
  // Lo negado es lo que va justo detrás: «no corro, hago fuerza».
  const tras = quita ? t.slice(quita.index + quita[0].length - 1) : '';
  const negada = (re: RegExp) => !!quita && re.test(tras.split(' ').slice(0, 3).join(' ') + ' ');
  const noCorre = corre && negada(/ (corr|carrera|rodaje|tirada|series|trot|salir)/);
  const noFuerza = fuerza && negada(/ (fuerza|pesas|gim|gym|dominadas|piernas?|torso)/);
  if (boxea) {
    const { boxeo: b, ...resto } = actual;
    if (negada(/ (boxe|boxing)/)) return resto;
    const minutos = Number(/ (\d+) ?(?:min|minutos?)(?= )/.exec(t)?.[1] ?? 0) || Math.round(Number(/ (\d+(?:\.\d+)?) horas? /.exec(t)?.[1] ?? 0) * 60) || b?.minutos;
    if (!minutos) return '¿Cuántos minutos? Escríbelo todo junto, por ejemplo «hoy 30 minutos de boxeo».';
    if (minutos > RANGOS.minutos[1]) return `Como mucho, ${RANGOS.minutos[1]} minutos.`;
    return { ...resto, boxeo: {
      tipo: / saco /.test(t) ? 'saco' : / pies /.test(t) ? 'pies' : / sombra /.test(t) ? 'sombra' : b?.tipo ?? 'sombra', minutos,
      intensidad: / (dur[ao]s?|fuertes?|intens[ao]s?|a tope) /.test(t) ? 'dura' : / (suaves?|liger[ao]s?|tranquil\w+) /.test(t) ? 'suave' : b?.intensidad ?? 'media',
    } };
  }
  let { running, fuerza: f } = actual;
  if (noCorre) running = null;
  else if (corre) {
    const km = / (media maraton) /.test(t) || / 0\.5 maraton /.test(t) ? 21.1 : Number(/ (\d+(?:\.\d+)?) ?(?:kms?|k|kilometros?)(?= )/.exec(t)?.[1]) || (/ maraton /.test(t) ? 42.2 : 0) || running?.km || 0;
    if (!km) return '¿Cuántos kilómetros? Escríbelo todo junto, por ejemplo «mañana corro 8 km».';
    if (km > RANGOS.km[1]) return `Como mucho, ${RANGOS.km[1]} km.`;
    const tipo: TipoRunning = / (series|duro|dura|fuerte|intervalos|fartlek|tempo|umbral|cuestas|calidad|carrera de|maraton|competicion) /.test(t) ? 'duro' : / (tirada|larga|largo) /.test(t) ? 'larga' : / (suaves?|tranquil\w+|rodaje|regenerativo|facil) /.test(t) ? 'suave' : running?.tipo ?? 'suave';
    running = { tipo, km };
  }
  if (noFuerza) f = null;
  else if (fuerza) {
    const horas = Number(/ (\d+(?:\.\d+)?) horas? /.exec(t)?.[1] ?? 0);
    const minutos = Number(/ (\d+) ?(?:min|minutos?)(?= )/.exec(t)?.[1] ?? 0) || Math.round(horas * 60) || f?.minutos || 60;
    if (minutos > RANGOS.minutos[1]) return `Como mucho, ${RANGOS.minutos[1]} minutos.`;
    const intensidad: Intensidad = / (dur[ao]s?|fuertes?|intens[ao]s?|a tope) /.test(t) ? 'dura' : / (suaves?|liger[ao]s?|tranquil\w+) /.test(t) ? 'suave' : f?.intensidad ?? 'media';
    f = { minutos, intensidad };
  }
  return { ...actual, running, fuerza: f };
}

function cambiarEntreno(q: Intencion, d: Datos): Respuesta {
  const dia = q.dia ?? d.hoy;
  let dias: Array<{ dia: DayKey; carga: Carga }>;
  if (q.otroDia && / (pasa\w*|mueve\w*|mover|cambia\w*) /.test(q.texto)) {
    const [de, a] = [cargaDe(d.plan, dia), cargaDe(d.plan, q.otroDia)];
    if (!de.running && !de.fuerza && !de.boxeo) return { texto: [`${mayus(nombreDia(dia, d.hoy))} no tienes nada que mover.`] };
    const soloRun = / (corr\w+|carreras?|rodaje|tiradas?|series) /.test(q.texto);
    const soloBoxeo = / (boxeo|boxing|kickboxing) /.test(q.texto);
    const soloFuerza = !soloRun && / (fuerza|pesas|gimnasio|gym|piernas?) /.test(q.texto);
    dias = [
      { dia, carga: normalizarCarga({ running: soloFuerza || soloBoxeo ? de.running : null, fuerza: soloRun || soloBoxeo ? de.fuerza : null, boxeo: soloRun || soloFuerza ? de.boxeo : null }) },
      { dia: q.otroDia, carga: normalizarCarga({ running: (!soloFuerza && !soloBoxeo && de.running) || a.running, fuerza: (!soloRun && !soloBoxeo && de.fuerza) || a.fuerza, boxeo: (!soloRun && !soloFuerza && de.boxeo) || a.boxeo }) },
    ];
  } else {
    if (q.otroDia) return { texto: ['Has nombrado dos días. Dime los cambios de uno en uno.'] };
    const c = cargaPedida(q.texto, cargaDe(d.plan, dia));
    if (typeof c === 'string') return { texto: [c] };
    if (JSON.stringify(c) === JSON.stringify(cargaDe(d.plan, dia))) return { texto: [`${mayus(nombreDia(dia, d.hoy))} ya está así: ${textoCarga(c).toLowerCase()}.`] };
    dias = [{ dia, carga: c }];
  }
  const conFuerza = dias.map((x) => x.carga.fuerza).find(Boolean);
  const nuevo: Plan = { ...d.plan, dias: { ...d.plan.dias, ...Object.fromEntries(dias.map((x) => [x.dia, x.carga])) } };
  return {
    texto: [`Así quedaría. Solo ${dias.length > 1 ? 'cambian esos días' : 'cambia ese día'}, no tu semana tipo.`],
    filas: dias.map((x) => [mayus(nombreDia(x.dia, d.hoy)), `${textoCarga(cargaDe(d.plan, x.dia))}, ${objetivo(d, x.dia).kcal} kcal → ${textoCarga(x.carga)}, ${objetivo(d, x.dia, nuevo).kcal} kcal`]),
    propuestas: [{ titulo: dias.map((x) => `${mayus(nombreDia(x.dia, d.hoy))}: ${textoCarga(x.carga).toLowerCase()}`).join('. '), detalle: conFuerza ? `Fuerza de intensidad ${conFuerza.intensidad}` : undefined, boton: 'Cambiar', cambio: { tipo: 'entreno', dias } }],
  };
}

function repetir(q: Intencion, d: Datos): Respuesta {
  const de = [q.dia, q.otroDia].find((x) => x && x < d.hoy) ?? addDays(d.hoy, -1);
  const lista = d.entradas.filter((e) => e.day === de && (!q.comida || e.mealType === q.comida));
  const que = `${q.comida ? `${MEAL_LABELS[q.comida]} de ` : ''}${nombreDia(de, d.hoy).replace(/^el /, q.comida ? 'l ' : 'el ')}`.replace('de l ', 'del ');
  if (!lista.length) return { texto: [`No hay nada apuntado en ${que}.`] };
  const { nutrition } = sumItems(lista.map((e) => e.item));
  const ya = d.entradas.some((e) => e.day === d.hoy && (!q.comida || e.mealType === q.comida));
  return {
    texto: [`${mayus(que)}: ${y(lista.map((e) => e.item.name))}.${ya ? ` Hoy ya tienes comida apuntada${q.comida ? ` en ${MEAL_LABELS[q.comida]}` : ''}: se añadiría a lo que hay.` : ''}`],
    propuestas: [{ titulo: `Copiar ${que} a hoy`, detalle: `${cantidad(nutrition, 'calories')} · ${cantidad(nutrition, 'protein')} de proteína`, boton: 'Copiar', cambio: { tipo: 'repetir', dia: d.hoy, entradas: lista } }],
  };
}
