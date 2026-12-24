/*
 * De una frase en español a lo que se pide. Son reglas fijas: sin IA, sin conexión y siempre con el mismo resultado.
 * Lo que no encaja devuelve `null` y Plato lo dice; no se adivina.
 */
import type { MealType, Nutriente } from '@/data/types';
import { addDays, daysBetween, isValidDayKey, type DayKey } from '@/lib/dates';
import { diaSemana } from '@/plan/calculo';
import { NUMEROS, plano } from '@/reconocer/frase';

export type Tipo =
  | 'faltan' | 'objetivo' | 'porque' | 'comido' | 'resumen' | 'quecomo' | 'alimento' | 'peso' | 'entreno' | 'agua' | 'gasto' | 'meta'
  | 'apuntar_agua' | 'apuntar_peso' | 'apuntar_comida' | 'cambiar_entreno' | 'repetir' | 'cambiar_calorias' | 'salud' | 'ayuda';

export interface Periodo { desde: DayKey; hasta: DayKey; nombre: string }

export interface Intencion {
  tipo: Tipo;
  /** Lo escrito, sin tildes ni signos y en minúsculas. */
  texto: string;
  /** Día nombrado. Sin él, cada respuesta usa hoy. */
  dia?: DayKey;
  /** Segundo día, en «pasa la tirada del domingo al sábado». */
  otroDia?: DayKey;
  periodo?: Periodo;
  nutriente?: Nutriente;
  comida?: MealType;
  /** ml de agua o kg de peso. */
  n?: number;
  /** El alimento por el que se pregunta, o lo que se ha comido. */
  frase?: string;
}

const DIAS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export const limpiar = (s: string) => ` ${plano(s).replace(/(\d)[.,](\d)/g, '$1.$2').replace(/[^a-z0-9.%€ ]+/g, ' ').replace(/\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim()} `;

/** Días que nombra la frase, en orden. `atras`: «el lunes» es el último que pasó, no el que viene. */
export function diasEn(t: string, hoy: DayKey, atras: boolean): DayKey[] {
  const out: Array<[number, DayKey]> = [];
  const pon = (re: RegExp, dia: (m: RegExpMatchArray) => DayKey | null) => {
    t = t.replace(re, (...a) => {
      const i = a.findIndex((x) => typeof x === 'number');
      const d = dia(a.slice(0, i) as unknown as RegExpMatchArray);
      if (d) out.push([a[i] as number, d]);
      return ' '.repeat((a[0] as string).length);
    });
  };
  // «Hace un año»: sin esto se respondería con lo de hoy.
  pon(/(?<! desde) hace (\d+|[a-z]+) (dia|semana|mes|ano)(?:e?s)?(?= )/g, (m) => {
    const n = Number(m[1]) || NUMEROS[m[1]] || (/^(un|una)$/.test(m[1]) ? 1 : 0);
    return n ? addDays(hoy, -n * { dia: 1, semana: 7, mes: 30, ano: 365 }[m[2] as 'dia']) : addDays(hoy, -365);
  });
  pon(/ (el|del) ano pasado(?= )/g, () => addDays(hoy, -365));
  pon(/ pasado manana(?= )/g, () => addDays(hoy, 2));
  pon(/ (anteayer|antes de ayer|antier)(?= )/g, () => addDays(hoy, -2));
  pon(/ (ayer|anoche)(?= )/g, () => addDays(hoy, -1));
  pon(/ (hoy|esta manana|esta tarde|esta noche|este mediodia)(?= )/g, () => hoy);
  pon(/ (por|de|a) la manana(?= )| media manana(?= )/g, () => null);
  pon(/ manana(?= )/g, () => addDays(hoy, 1));
  pon(new RegExp(` (${DIAS.join('|')})( pasado| que viene| proximo)?(?= )`, 'g'), (m) => {
    const pasado = m[2] === ' pasado' || (atras && !m[2]);
    const salto = (DIAS.indexOf(m[1]) - diaSemana(hoy) + 7) % 7;
    if (pasado) return addDays(hoy, salto === 0 && m[2] ? -7 : salto === 0 ? 0 : salto - 7);
    return addDays(hoy, salto === 0 && m[2] ? 7 : salto);
  });
  pon(new RegExp(` (?:el|dia|del|al) (?:dia )?(\\d{1,2})(?: de (${MESES.join('|')}))?(?= )(?! (?:g|gr|gramos|kg|km|kilometros|min|minutos|ml|kcal|euros)\\b)`, 'g'), (m) => {
    const [a, mes] = hoy.split('-').map(Number);
    const de = (x: number, y: number) => {
      const f = new Date(x, y - 1, 1);
      const k = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
      return isValidDayKey(k) ? k : null;
    };
    const opciones = (m[2] ? [-1, 0, 1].map((k) => de(a + k, MESES.indexOf(m[2]) + 1)) : [-1, 0, 1].map((k) => de(a, mes + k))).filter((x): x is string => !!x);
    return (atras ? opciones.filter((x) => x <= hoy).at(-1) : opciones.find((x) => x >= hoy)) ?? null;
  });
  return out.sort((a, b) => a[0] - b[0]).map((x) => x[1]);
}

function periodoEn(t: string, hoy: DayKey): Periodo | undefined {
  const ultimos = (n: number, nombre: string): Periodo => ({ desde: addDays(hoy, -n), hasta: hoy, nombre });
  if (/ (semana pasada|semana anterior|pasada semana) /.test(t)) {
    const lunes = addDays(hoy, -diaSemana(hoy) - 7);
    return { desde: lunes, hasta: addDays(lunes, 6), nombre: 'la semana pasada' };
  }
  const m = / (?:ultim[oa]s|estos|estas|en|desde hace|de los|pasados) (?:ultim[oa]s )?(\d+|[a-z]+) (dias|semanas|meses)/.exec(t);
  const n = m && (Number(m[1]) || NUMEROS[m[1]]);
  if (m && n) {
    const dias = Math.min(90, Math.round(n * { dias: 1, semanas: 7, meses: 30 }[m[2] as 'dias']));
    return ultimos(dias, dias === 1 ? 'el último día' : `los últimos ${dias} días`);
  }
  if (/ (esta semana|la semana|semanal|semana) /.test(t.replace(/ fin de semana /, ' '))) return { desde: addDays(hoy, -diaSemana(hoy)), hasta: hoy, nombre: 'esta semana' };
  if (/ (mes|mensual) /.test(t)) return ultimos(30, 'los últimos 30 días');
  if (/ (ultimos dias|estos dias|ultimamente|de media|promedio|al dia de media|a diario) /.test(t)) return ultimos(7, 'los últimos 7 días');
  return undefined;
}

const NUTRIENTES: Array<[Nutriente, RegExp]> = [
  ['protein', / (proteinas?|prote|protes|proteico|proteica) /],
  ['carbs', / (hidratos?|carbohidratos?|carbos?) /],
  ['fiber', / fibra /],
  ['sugar', / azucar(es)? /],
  ['sodium', / (sodio|sal) /],
  ['fat', / grasas? /],
  ['calories', / (calorias?|kcals?|kilocalorias|cal) /],
];
const nutrienteEn = (t: string) => NUTRIENTES.find(([, re]) => re.test(t))?.[0];

export function comidaEn(t: string): MealType | undefined {
  if (/ (desayun\w*) /.test(t)) return 'breakfast';
  if (/ (cen(a|as|ar|o|e|ado|amos|aria)|anoche|esta noche) /.test(t)) return 'dinner';
  if (/ (merend\w*|meriend\w*|picoteo|picar|picado|snack|tentempie|entre horas|media manana|media tarde) /.test(t)) return 'snack';
  if (/ (almuerzo|almorzar|almorzado|almorce|mediodia|la comida|para comer|de comida|a comer) /.test(t)) return 'lunch';
  return undefined;
}

/** Pasa a cifras los números escritos: «setenta y cinco coma tres» → 75.3, «litro y medio» → «1.5 litro». */
export function conCifras(t: string): string {
  let x = t.replace(/ (treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa) y (uno|una|un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)(?= )/g, (_, a, b) => ` ${NUMEROS[a] + NUMEROS[b]}`)
    .replace(/ (ciento) (\w+)(?= )/g, (todo, _a, b) => (Number(b) || NUMEROS[b] ? ` ${100 + (Number(b) || NUMEROS[b])}` : todo))
    .replace(/ (tres|3) cuartos? de /g, ' 0.75 ')
    .replace(/ (?:un )?cuarto de /g, ' 0.25 ')
    .replace(/ (litro|vaso|hora|botella) y medi[oa](?= )/g, ' 1.5 $1')
    .replace(/ ([a-z]+)(?= )/g, (todo, w) => (NUMEROS[w] !== undefined && !['par', 'docena', 'cuarto'].includes(w) ? ` ${NUMEROS[w]}` : todo));
  // «1 1.5 litro», «dos litros y medio».
  x = x.replace(/ 1 1\.5 /g, ' 1.5 ').replace(/ (\d+) (litros|vasos|horas|botellas|km|kilometros?) y 0\.5(?= )/g, (_, n, u) => ` ${Number(n) + 0.5} ${u}`).replace(/ (\d+) y 0\.5(?= )/g, (_, n) => ` ${Number(n) + 0.5}`);
  return x;
}

const ML: Array<[RegExp, number]> = [[/^(litros?|l)$/, 1000], [/^(ml|mililitros?)$/, 1], [/^(cl|centilitros?)$/, 10], [/^vas(o|os|ito|itos)$/, 250], [/^botell(a|as)$/, 500], [/^botellin(es)?$/, 330], [/^(tazas?|copas?)$/, 200], [/^(jarras?)$/, 1000]];
function mlEn(t: string): number | undefined {
  let total = 0;
  // «una botella de litro y medio»: manda el tamaño, no el envase.
  const x = conCifras(t).replace(/ (\d+ )?(?:botellas?|botellines|botellin|vasos?|latas?|jarras?|cantimploras?) de (?:agua de )?(?=[\d.]+ (l|litros?|ml|cl) )/g, (_, n) => (n && n.trim() !== '1' ? ` ${n}veces ` : ' ')).replace(/ (?:1 )?botella de litro /g, ' 1 litro ');
  const veces = Number(/ (\d+) veces /.exec(x)?.[1] ?? 1);
  for (const m of x.matchAll(/ (?:([\d.]+) ?)?([a-z]+)(?= )/g)) {
    const u = ML.find(([re]) => re.test(m[2]))?.[1];
    if (u) total += (m[1] ? Number(m[1]) : 1) * u;
  }
  // «Agua 250»: son mililitros.
  if (!total) total = Number(/ (\d{2,4})(?= )/.exec(x)?.[1] ?? 0);
  total = Math.round(total * veces);
  return total > 0 ? total : undefined;
}

function kgEn(t: string): number | undefined {
  const x = conCifras(t).replace(/ (\d{2,3}) (?:con|coma|punto|y) (\d)(?= )/g, ' $1.$2').replace(/ (\d{2,3}) (?:kilos?|kg) (?:con|y) (\d)00(?: gramos| g)?(?= )/g, ' $1.$2 kg').replace(/ (\d{2,3}) (?:kilos?|kg) y 0\.5(?= )/g, ' $1.5 kg').replace(/ (\d{2,3}) (?:kilos?|kg) (?:con|y) (\d)(?= )/g, ' $1.$2 kg');
  for (const m of x.matchAll(/ (\d{2,3}(?:\.\d+)?)(?: ?(kg|kilos?))?(?= )/g)) {
    const n = Number(m[1]);
    if (n >= 35 && n <= 250) return n;
  }
  return undefined;
}

const SALUD = / (embaraz\w*|lactancia|dando el pecho|diabet\w*|insulina|metformina|ozempic|wegovy|semaglutida|medicacion|medicamentos?|medicinas|(mi|la|una|tomo) medicina|antibiotic\w*|pastillas?|sintrom|ibuprofeno|hipertens\w*|tension (alta|baja)|colesterol|trigliceridos|acido urico|rinon(es)?|renal|tiroides?|hipotiroid\w*|anemia|mare(o|os|a|ado|ada|e)|desmay\w*|vomit\w*|diarrea|nauseas?|fiebre|gripe|dolor(es)?|duelen?|palpitaciones|taquicardia|enferm\w*|atracon(es)?|anorexi\w*|bulimi\w*|trastorno|purg\w*|laxantes?|ayun(o|os|ar|ando)|me encuentro (mal|fatal)|sin comer|dejar de comer|culpable|sin la regla|se me ha (ido|retirado) la regla|operad[oa]|operacion|lesion\w*|estrenimiento|hinchad[oa]) /;
/** Lo que pide un trato más cuidadoso: ni cifras ni consejos. */
export const CONDUCTA = / (atracon(es)?|anorexi\w*|bulimi\w*|trastorno|purg\w*|vomit\w*|laxantes?|dejar de comer|culpable|sin comer|ayun\w+) /;

const PREGUNTA = /^ (y |oye |hola |a ver |dime |plato )*(que|cual|cuales|cuant[oa]s?|como|cuando|por ?que|donde|quien|a cuant[oa]s?|de cuant[oa]s?|en que|tengo que|debo|deberia|puedo|me toca|toca|llevo|voy (bien|mal)) /;
const CORRER = / (corr(o|er|i|ido|emos|iendo|ere|io)|carreras?|rodaje|rodar|trot(e|ar|o)|tiradas?|series|km|kms|kilometros?|\d+k|footing|running|run|fartlek|intervalos|maraton) /;
const FUERZA = / (fuerza|pesas|gimnasio|gym|dominadas|sentadillas|piernas?|torso|pecho y|crossfit|calistenia|musculacion|sesion de) /;
const BOXEO = / (boxe(o|ar|ado|amos|e)|boxing|kickboxing) /;
const DESCANSO = / (descans(o|ar|are|amos)|no (voy a |puedo |pienso )?(entren\w+|hacer nada|hago nada)|dia libre|dia off) /;
const ENTRENO = / (entren\w*|ejercicio|deporte|sesion) /;
const COMIDO = / (he|hemos|me he|nos hemos|acabo de|yo) (\w+ )?(comido|desayunado|cenado|merendado|almorzado|tomado|picado|bebido|zampado|zampar(me)?|picar|beber(me)?|comerme|comer|cenar|desayunar|merendar|tomarme|tomar|echado)( |$)| (comi|desayune|cene|merende|almorce|tome|me comi|pique) /;
const APUNTA = / (apunta(me|r|lo)?|anota(me|r)?|registra(me|r)?|anade(me)?|anadir|suma(me|r)?|mete(me|r)?|agrega(me|r)?|pon(me)?) /;

/** Quita de la frase lo que no es comida. */
const soloComida = (original: string) => original
  .replace(/^[\s¡¿]*(oye|hola|plato|vale|bueno|a ver)[\s,]+/i, '')
  .replace(/\b(por favor|porfa|acabo de|yo|también)\b/gi, ' ')
  .replace(/\b(ap[uú]nta|an[oó]ta|reg[ií]stra|a[ñn][aá]de|s[uú]ma|m[eé]te|agr[eé]ga|pon)(me|lo|r)?\b( que)?/gi, ' ')
  .replace(/\b(me |nos )?(he|hemos) (comido|desayunado|cenado|merendado|almorzado|tomado|picado|bebido|zampado)\b/gi, ' ')
  .replace(/(^|\s)(me )?(com[ií]|desayun[eé]|cen[eé]|merend[eé]|almorc[eé]|tom[eé]|piqu[eé])(?=\s)/gi, ' ')
  .replace(/\bme acabo de\b/gi, ' ').replace(/\b(zampar(me)?|picar|beber(me)?|comerme|comer|cenar|desayunar|merendar|tomarme|tomar)\b/gi, ' ')
  .replace(/\b(para|en|de|a|al) (el |la |las )?(desayuno|comida|cena|merienda|almuerzo|picoteo|media mañana|mediod[ií]a)\b/gi, ' ')
  .replace(/\b(hoy|ayer|anoche|anteayer|esta (mañana|tarde|noche)|a mediod[ií]a)\b/gi, ' ')
  .replace(/^[\s,:.]+|[\s,:.]+$/g, '').replace(/\s+/g, ' ');

/** El alimento de una pregunta: «¿cuánta proteína tienen 150 g de pollo?» → «150 g de pollo». */
const alimentoDe = (original: string) => original
  .replace(/[¿?¡!]/g, ' ').replace(/\s+/g, ' ').trim()
  .replace(/^(oye|hola|y|dime|sabes|a ver)[\s,]+/i, '')
  .replace(/\b(cu[aá]nt[oa]s?|qu[eé]|calor[ií]as?|kcals?|prote[ií]nas?|hidratos( de carbono)?|carbohidratos|grasas?|fibra|az[uú]car(es)?|sodio|macros|valores|informaci[oó]n|nutricional(es)?|engordan?)\b/gi, ' ')
  .replace(/\b(tiene|tienen|hay en|hay|lleva|llevan|aportan?|contienen?|son|es|puedo|podr[ií]a|comer(me)?|tomar(me)?|soy|cel[ií]ac[oa]|al[eé]rgic[oa]|alergia|apto|apta|para m[ií]|con mis?|a la|gluten|lactosa|mucha?|muy|sano|sana|si|buen[oa]|mal[oa]|me|sienta|bien|van?|alergias?)\b/gi, ' ')
  .replace(/\s+/g, ' ').trim().replace(/^((de|en|del|la|el|los|las|a|al|y|por|cada)\s+)+/i, '').replace(/(\s+(de|en|y|a|o|por|con))+$/i, '').trim();

/** Palabras de relleno: si solo queda esto, la frase es una pregunta corta sobre la app («¿cuánto me queda?»). */
const RELLENO = new Set('cuanto cuanta cuantos cuantas me queda quedan que aun todavia y ya mas algo falta faltan margen tengo hoy ayer anoche para de el la los las lo a en por mucho mucha dime oye plato resta sobra o no'.split(' '));
const soloRelleno = (t: string) => t.trim().split(' ').every((w) => RELLENO.has(w));

/** `conoce`: si en ese texto se reconoce algún alimento. Sin eso no se propone apuntar comida. */
export function entender(original: string, hoy: DayKey, conoce: (frase: string) => boolean = () => true): Intencion | null {
  const t = limpiar(original);
  if (!t.trim()) return null;
  // «¿Puedes cancelar la carrera?» es una petición.
  const peticion = / (puedes|podrias|quieres|me (puedes|podrias)) (\w+me |\w+[aei]r(me|lo|la)? )/.test(t);
  const pregunta = !peticion && (/[?¿]/.test(original) || PREGUNTA.test(t));
  const nutriente = nutrienteEn(t);
  const comida = comidaEn(t);
  const periodo = periodoEn(t, hoy);
  const con = (tipo: Tipo, extra: Partial<Intencion> = {}, atras = false): Intencion => {
    const [dia, otroDia] = diasEn(t, hoy, atras);
    return {
      tipo, texto: t,
      ...(dia ? { dia } : {}), ...(otroDia && otroDia !== dia ? { otroDia } : {}),
      ...(nutriente ? { nutriente } : {}), ...(comida ? { comida } : {}), ...(periodo ? { periodo } : {}), ...extra,
    };
  };

  if (/^ (ayuda|que puedes hacer|que sabes hacer|que te puedo preguntar|que puedo preguntar(te)?|como funcionas?|hola|buenas|help) $/.test(t)) return con('ayuda');
  if (SALUD.test(t)) return con('salud');

  const correr = CORRER.test(t);
  const fuerza = FUERZA.test(t);
  const entreno = correr || fuerza || BOXEO.test(t) || DESCANSO.test(t) || ENTRENO.test(t);
  const comio = COMIDO.test(t);
  const apunta = APUNTA.test(t);
  const dias = diasEn(t, hoy, false).length > 0;
  const agua = / agua /.test(t);

  if (/ (quien|quienes|musica|gasolina|estudi[aeo]\w*|universidad|temperatura|comprar(me|lo|la)?|compro) | (ha|han|habia) (comido|cenado|bebido|desayunado) /.test(t)) return null;
  const queda = / (me queda|me quedan|queda|quedan|me falta|me faltan|falta|faltan|me sobra|me sobran|sobran|margen|me he pasado|me paso|puedo comer (algo )?(aun|todavia|mas|hoy)|cuanto (mas )?puedo (comer|tomar)|restan?|restantes?|llegar a|por comer|me da para) /.test(t) || (/ puedo /.test(t) && / (aun|todavia) /.test(t));
  const meta = / (carrera|maraton|competicion|prueba|evento|triatlon|10k|fecha|dia d) /.test(t);
  if ((/ (cuenta atras|a tiempo) /.test(t) && meta) || / fecha (objetivo|meta) /.test(t) || / (en que fecha|que fecha|fecha de (mi|la)) /.test(t) || (/ cuanto tiempo /.test(t) && meta) || (!nutriente && / (dias|semanas|meses) (me )?(queda|quedan|falta|faltan) /.test(t)) || (/ (cuando|que dia) (es|era|sera|tengo) /.test(t) && (meta || / (mi|la) (objetivo|meta) /.test(t)))) return con('meta');
  if (queda && / (carreras?|meta|maraton|competicion|prueba|evento|triatlon|10k) /.test(t) && / (cuanto|cuantos|cuantas|dias|semanas|meses|mucho|poco) /.test(t) && !nutriente) return con('meta');

  // Apuntar y cambiar. Una pregunta nunca llega a proponer un cambio.
  const asignada = /=\s*(el|la|lo) de/i.test(original);
  if ((asignada || / (repite|repetir|repiteme|copia(me|r)?|duplica(me|r)?|clona|(la|el) mism[oa] (desayuno|comida|cena|merienda)|lo mismo (que|de)|igual que (ayer|anoche|el|la)|vuelve a (apuntar|poner)|otra vez (lo|la|el) (de|mismo|desayuno|comida|cena|merienda)|vuelve a meter|(desayuno|comida|cena|merienda) (igual a |igual que |como )(el|la|lo) (de|del)) /.test(t)) && !entreno && (!!comida || dias || / (ayer|anteayer|comida|dia|siempre|desayun\w+) /.test(t))) return con('repetir', {}, true);
  if (!pregunta) {
    if (/ (beberme|beber|bebido|bebi) .*(botella|vaso|litro|ml)/.test(t) && !/ (leche|zumo|cerveza|vino|cafe|refresco|batido|cola) /.test(t)) return con('apuntar_agua', { n: mlEn(t) }, true);
    if (agua && (comio || apunta || / (bebi|llevo|vasos?|litros?|botellas?|\d*ml|bebid[oa]) /.test(t) || / agua \d+ $| \d+ (de )?agua $/.test(t))) return con('apuntar_agua', { n: mlEn(t) }, true);
    const kg = kgEn(t);
    if (kg !== undefined && !entreno && !/ (meta|objetivo|quiero|llegar|gustaria|g|gramos) /.test(t) && (/ (peso|pesado|pesaje|bascula|pese|pesaba) /.test(t) || / pesar(me)? /.test(t) || (/ [\d.]+ ?(kg|kilos?) /.test(t) && (/ (estaba|estoy|marca|marcaba|he bajado|he subido|bajado a|subido a|guarda(lo)?) /.test(t) || t.trim().split(' ').length <= 5)))) return con('apuntar_peso', { n: kg }, true);
  }
  const macro = nutriente || / (deficit|superavit|macros|objetivo|meta diaria|(mas|menos) (de )?comida) /.test(t);
  if (!pregunta && !comio && macro && / (mas|menos) \w+ y (mas|menos) /.test(t)) return con('cambiar_calorias');
  if (!comio && macro && / (sube(me)?|subir(me)?|baja(me)?|bajar(me)?|reduce|reducir|aumenta(r|me)?|recorta(r|me)?|quita(r|me)?|cambia(r|me)?|pon(er|me)?|ajusta(r|me)?|quiero (comer|tomar|\d+|mas|menos|un)|dame (mas|menos)|dejame en|limita(r)?|dejame|darme|dame) /.test(t)
    && !/ (deberia|tengo que|toca|hace falta|haria falta|conviene|necesito|por ?que) /.test(t)) return con('cambiar_calorias');
  const quita = / (no|quita(r|me)?|cancela(r|me)?|anula(r|me)?|elimina(r)?|borra(r)?|salto|saltar(me)?|descans\w+|libre|cambia(r|me)?|pasa(r|me)?|mueve(me)?|mover) /.test(t);
  const hace = / (voy|vamos|hago|hare|haremos|corro|correre|corri|corrido|hecho|entrenado|entreno \d+|entrene|meto|mete(me)?|pon(me|er)?|anade(me)?|anadir|apunta(me)?|hice|ido|fui|sali|salgo|salido|toca|tengo|quiero) /.test(t);
  if (!pregunta && entreno && !nutriente && ((quita && (dias || !/ (musica|cancion) /.test(t))) || (hace && !/ o (descans\w+|no) /.test(t) && (dias || /\d/.test(conCifras(t)))) || (dias && /\d+ ?(km|k|min|minutos) /.test(t)) || / (voy|salgo) a (correr|rodar|trotar) /.test(t))) {
    const pasado = / (corri|he corrido|hice|he hecho|he entrenado|entrene|he ido|fui|sali|he salido) /.test(t);
    if (!/ (cuando|que toca|dime|recuerdame|mi plan|plan de) /.test(t)) return con('cambiar_entreno', {}, pasado);
  }
  // «Un batido de proteínas» es comida; «he comido mucha proteína» no dice cuál.
  if (!pregunta && (comio || apunta) && !queda && !(nutriente && / (mucha|muchas|mucho|muchos|poca|pocas|poco|pocos|bastante|bastantes|demasiad\w+) /.test(t))) {
    const frase = soloComida(original);
    if (frase && conoce(frase)) return con('apuntar_comida', { frase }, true);
  }

  // Preguntas.
  const pideIdea = / (ideas?|recetas?|sugier\w*|sugerencias?|recomiend\w*|recomendacion(es)?|propon(me)?|tengo (mucha )?hambre|se te ocurre\w*) /.test(t) && (!entreno || !!comida)
    || / (que|no se que|donde|algo|ideas?) .*\b(como|ceno|desayuno|meriendo|almuerzo|comer|cenar|desayunar|merendar|almorzar|picar)\b/.test(t)
    || (!!comida && / (algo|que) /.test(t) && / (algo|preparo|preparar|cocino|cocinar|hago|tomo|tomar|pongo|meto) /.test(t))
    || (queda && / (con que|que (me )?(tomo|pongo|meto)|como (lo|la) completo) /.test(t));
  const gasta = / (gastad[oa]|gast(o|e|ando|amos)|dinero|euros?|€|presupuesto|pasta que|me (dejo|he dejado|deje) (en|al)|pelas|supermercado|sale la comida|la compra) /.test(t) && !/ (quem\w+|calorias|kcal|gasto (calorico|energetico|base)) /.test(t);
  if ((gasta || (/ (me sale|costo|costado|coste|cuesta|cuestan) /.test(t) && / (comer|comi|comida|comido|desayuno|cena|merienda|menu|dia|semana|mes) /.test(t))) && !/ (gasolina|ropa|luz|alquiler|movil|coche|viaje|regalos?|cine|cancion) /.test(t)) return con('gasto', {}, true);
  const tengoEnCasa = / (nevera|despensa|en casa) /.test(t) && / (que|con) /.test(t);
  if (!comio && (pideIdea || tengoEnCasa) && !/ (traje|ropa|vestido|vestir\w*|regalo|musica|pelicula|serie) /.test(t) && !(macro && / (dime|objetivo|meta) /.test(t) && !/ (idea|algo) /.test(t)) && !/ (por ?que|preguntar\w*) /.test(t) && !/ que (tengo que|debo|me toca) comer /.test(t) && !(nutriente && / (cuant[oa]s?|tengo que|debo) /.test(t))) return con('quecomo');

  const porque = / (por ?que|a que se debe|como es que|de donde (sale|salen|sacas)|explica(me)?|como (calculas|lo calculas|se calculan?|has calculado)|y eso|no entiendo|no me cuadran?|a que viene|a cuento de que) /.test(t);
  const pesoCorporal = / (mi peso|peso|bascula|adelgaz\w*|engord(o|ando|ado|e)|kilos?|cintura|barriga|perd(iendo|ido|er) (peso|grasa)|gan(ando|ado|ar) (peso|musculo)|estancad[oa]|tendencia|(la|mi) (bajada|subida)) /.test(t);
  if ((pesoCorporal || / (pesaba|pesare|he (perdido|bajado|subido|ganado)) /.test(t)) && !agua) return con('peso');
  if (/ (deberia|tengo que|toca|hace falta|conviene|necesito) .*\b(subir|bajar|cambiar|ajustar|recortar|aumentar)\b/.test(t) && macro) return con('peso');
  if (porque && (macro || entreno || / (comer|como|come|mas|menos|tanto|tanta|tan|numeros?|cifras?|cuentas?|cantidad|hoy|hambre) /.test(t))) return con('porque');

  // Un alimento concreto: «calorías de», «cuánta proteína tiene», «puedo comer».
  if (!comio && ((nutriente || / (macros|valores|nutricional) /.test(t)) && / (tiene|tienen|hay en|lleva|llevan|aporta|aportan|contiene|contienen|de un|de una|de 1|de la|del|por cada|en un|en una|\d+ g|\d+ gramos) /.test(t) && !dias && !/ (del dia|de hoy|de manana|de ayer|de la semana|de la cena|de la comida|del desayuno|de la noche|me queda|me quedan|me falta|me faltan|llevo) /.test(t)
    || / (gluten|lactosa|alergi\w+|celiac\w+|engordan?) /.test(t) || (!!nutriente && !dias && !periodo && !queda && / (es|son|cuant\w+) /.test(t) && !/ (tengo que|debo|deberia|toca|tocan|objetivo|necesito|llevo) /.test(t) && conoce(alimentoDe(original)))
    || (/ (sano|sana|saludable|sanos|sanas) /.test(t) && conoce(alimentoDe(original)))
    || (/ puedo (comer|tomar)(me)? /.test(t) && !/ (cuant[oa]s?|que puedo|hoy|aun|todavia|mas) /.test(t)))) {
    const frase = alimentoDe(original);
    if (frase) return con('alimento', { frase });
  }
  if ((agua && !/ (caer|llover|lluvia|piscina|factura|cuesta|hierve|hervir|mar|grifo|caliente) /.test(t)) || / (bebi|hidratad[oa]|hidratacion|he bebido|bebido|litros?|vasos?) /.test(t)) return con('agua', {}, true);
  const deComida = !!macro || !!comida || / (comer|comida|comid[oa]|comerme|dia|cerrar|hoy) /.test(t);
  if (queda && (deComida || soloRelleno(t))) return con('faltan');
  if (entreno && !macro && !comio) return con('entreno', {}, / (entrene|corri|hice|hizo) /.test(t));
  if (!comio && / (que|qué) (me )?toca /.test(t) && !macro) return con('entreno');

  if (macro && / (la mayoria de|todos|cada|cuantos) (los )?dias /.test(t) && !/ (tengo que|debo|deberia|toca) /.test(t)) return con('resumen', {}, true);
  const pasado = comio || / (llevo|comido|consumid[oa]s?|tomad[oa]s?|cenado|desayunado|registrad[oa]s?|apuntad[oa]s?|comia) /.test(t) || ((!!macro || soloRelleno(t)) && / (ayer|anoche|anteayer|fue|fueron|cumpli|llegue|pase) /.test(t));
  if (periodo && !/ (tengo que|debo|deberia|me toca|me tocan|objetivo) /.test(t) && (pasado || nutriente || / (como|que tal|resumen|media|balance|voy|vamos|he ido|semana|dias) /.test(t))) return con('resumen', {}, true);
  if (macro && / (total|totales) /.test(t) && dias && !/ (tengo que|debo|deberia) /.test(t)) return con('comido', {}, true);
  if (/ (resumen|balance|estadisticas|que tal voy|que tal lo llevo|como lo llevo|como voy|voy bien|como lo estoy haciendo|que tal lo estoy haciendo|he cumplido|estoy cumpliendo|racha) /.test(t)) return con(diasEn(t, hoy, true).length ? 'comido' : 'resumen', {}, true);
  if (pasado) return con('comido', {}, true);
  if ((macro && (pregunta || / (objetivo|toca|tocan|dime|cuant\w+|mis|para) /.test(t) || (dias && t.trim().split(' ').length <= 5))) || / (cuanto|que) (tengo que|debo|deberia|toca|me toca) (comer|tomar)? ?/.test(t) || / cuanto (como|comer|comere|he de comer) /.test(t) || / objetivos? /.test(t)) return con('objetivo');
  // Sin verbo ni pregunta: «dos huevos y una tostada», «pechuga de pollo».
  if (!pregunta && !apunta && !comio && original.trim().length < 120 && conoce(original)) return / \d/.test(conCifras(t)) || / y /.test(t) ? con('apuntar_comida', { frase: original.trim() }, true) : con('alimento', { frase: original.trim() });
  return null;
}

/** «hoy», «mañana», «el jueves 24». */
export function nombreDia(dia: DayKey, hoy: DayKey): string {
  const d = daysBetween(hoy, dia);
  if (d === 0) return 'hoy';
  if (d === 1) return 'mañana';
  if (d === -1) return 'ayer';
  const [a, m, n] = dia.split('-').map(Number);
  return `el ${new Date(a, m - 1, n).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', ...(Math.abs(d) > 6 ? { month: 'long' } : {}) })}`.replace(',', '');
}
