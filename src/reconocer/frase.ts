/*
 * Separa «dos huevos y 80 g de arroz» en alimentos con su cantidad, sin conexión y sin IA.
 * Adaptado de meal_description_parser.dart, de dietry (https://github.com/tcriess/dietry), MIT, © 2026 tcriess.
 * Cambios: solo español, números compuestos y fracciones, más medidas, y nombres con «y» o «con» que no se parten.
 */

export interface Trozo {
  /** Lo que escribió la persona, para enseñárselo. */
  texto: string;
  /** El alimento, sin cantidades ni medidas. */
  consulta: string;
  cantidad: number;
  /** g, ml o una medida casera («vaso»). Sin ella, son unidades. */
  medida?: string;
  /** Había un número o una medida. */
  explicita: boolean;
}

export const plano = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export const NUMEROS: Record<string, number> = {
  un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15,
  veinte: 20, veinticinco: 25, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90,
  cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500, doscientas: 200, trescientas: 300,
  medio: 0.5, media: 0.5, cuarto: 0.25, par: 2, docena: 12,
};
const FRACCIONES: Record<string, string> = { '½': '0,5', '¼': '0,25', '¾': '0,75' };

/** Palabra → medida. Las que no son g ni ml se convierten luego con los gramos aproximados de cada alimento. */
const MEDIDAS: Record<string, string> = Object.fromEntries(
  Object.entries({
    g: 'g gr grs gramo gramos', kg: 'kg kilo kilos kilogramo kilogramos', ml: 'ml mililitro mililitros', cl: 'cl centilitro centilitros', l: 'l litro litros',
    u: 'unidad unidades ud uds pieza piezas', r: 'racion raciones porcion porciones',
    cucharada: 'cucharada cucharadas cda cdas cuchara cucharas', cucharadita: 'cucharadita cucharaditas cdta cdtas', cacito: 'cacito cacitos cazo cazos scoop scoops medidor',
    vaso: 'vaso vasos', taza: 'taza tazas', copa: 'copa copas', caña: 'cana canas', jarra: 'jarra jarras', botella: 'botella botellas', botellín: 'botellin botellines quinto quintos', tercio: 'tercio tercios', brik: 'brik briks',
    plato: 'plato platos', bol: 'bol boles cuenco cuencos', puñado: 'punado punados punadito', loncha: 'loncha lonchas', rebanada: 'rebanada rebanadas', rodaja: 'rodaja rodajas', tajada: 'tajada tajadas raja rajas',
    trozo: 'trozo trozos pedazo pedazos', cuña: 'cuna cunas', taco: 'taco tacos', filete: 'filete filetes', lomo: 'lomo lomos', lata: 'lata latas', bote: 'bote botes', bolsa: 'bolsa bolsas', barra: 'barra barras', bocadillo: 'bocadillo bocadillos', pincho: 'pincho pinchos',
    diente: 'diente dientes', hoja: 'hoja hojas', racimo: 'racimo racimos', bola: 'bola bolas', onza: 'onza onzas', tableta: 'tableta tabletas', chorro: 'chorro chorros', chorrito: 'chorrito chorritos', pizca: 'pizca pizcas', sobre: 'sobre sobres', terrón: 'terron terrones',
  }).flatMap(([medida, palabras]) => palabras.split(' ').map((p) => [p, medida])),
);

/** Relleno que no nombra ningún alimento. */
const SOBRA = new Set(`de del el la los las lo al algo poco poca unos unas mas he hemos comido comi desayunado desayune cenado cene merendado merende almorzado almorce tomado tome bebido bebi me
  hoy para desayunar comer cenar merendar desayuno almuerzo merienda cena luego despues tambien y con e casi aproximadamente aprox`.split(/\s+/));

const NUMERO = /^(\d+(?:[.,]\d+)?)([a-z]*)$/;

/** `nombres`: alimentos conocidos. Los que llevan «y», «con» o comas dentro no se parten («café con leche»). */
export function leerFrase(frase: string, nombres: readonly string[] = []): Trozo[] {
  let t = ` ${frase.replace(/[½¼¾]/g, (c) => ` ${FRACCIONES[c]}`).replace(/\s+/g, ' ').trim()} `;
  t = t.replace(/(\d+)\s*\/\s*(\d+)/g, (todo, a, b) => (Number(b) > 0 ? String(Math.round((Number(a) / Number(b)) * 1000) / 1000) : todo));
  // «Uno y medio» y «treinta y cinco» son un solo número. «+» une y «_» protege.
  t = t.replace(/ y (medi[oa])(?=[ ,.;])/gi, ' +$1').replace(/(treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa) y (un[oa]?|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)(?= )/gi, '$1 +$2');
  for (const n of [...nombres].filter((x) => / (y|con|e) |,/i.test(x)).sort((a, b) => b.length - a.length)) {
    const i = plano(t).indexOf(` ${plano(n)}`);
    const fin = i + 1 + n.length;
    // `plano` puede cambiar el largo de textos raros: entonces no se toca nada.
    if (i >= 0 && plano(t).length === t.length && /[\s,.;]/.test(t[fin] ?? ' ')) t = t.slice(0, i + 1) + t.slice(i + 1, fin).replace(/ /g, '_').replace(/,/g, '\u0001') + t.slice(fin);
  }
  return t
    .split(/ y | e | con | más | mas | \+ |;|\n|,(?!\d)|\.(?!\d)/i)
    .map((x) => leerTrozo(x.trim()))
    .filter((x): x is Trozo => x !== null);
}

function leerTrozo(texto: string, original = texto): Trozo | null {
  let cantidad: number | null = null;
  let medida: string | undefined;
  let palabraMedida = '';
  const nombre: string[] = [];
  // «Arroz 100 g»: la cantidad detrás del nombre vale igual.
  const detras = /^(.*\p{L}.*?) (\d+(?:[.,]\d+)? ?(?:g|gr|grs|gramos?|kg|kilos?|ml|cl|l|ud|uds|unidades)?)$/iu.exec(texto);
  if (detras && !/^\d/.test(texto)) return leerTrozo(`${detras[2]} ${detras[1]}`, texto);
  const sumar = (n: number) => { cantidad = (cantidad ?? 0) + n; };
  for (const crudo of texto.split(' ')) {
    const suma = crudo.startsWith('+');
    const w = crudo.replace(/^[^\p{L}\d]+|[^\p{L}\d%]+$/gu, '');
    if (!w) continue;
    const p = plano(w);
    const num = NUMERO.exec(p);
    if (num && !nombre.length && (!num[2] || MEDIDAS[num[2]])) {
      const n = Number(num[1].replace(',', '.'));
      cantidad = cantidad === null ? n : cantidad * n;
      if (num[2]) medida = MEDIDAS[num[2]];
    } else if (NUMEROS[p] !== undefined && !nombre.length) {
      const n = NUMEROS[p];
      if (suma) cantidad = (cantidad ?? 1) + n;
      // «Media docena», «un par», «un cuarto» multiplican; «ciento cincuenta» suma.
      else if (cantidad !== null && (n < 1 || p === 'par' || p === 'docena')) cantidad *= n;
      else sumar(n);
    } else if (!medida && MEDIDAS[p] && !nombre.length) {
      medida = MEDIDAS[p];
      palabraMedida = w;
    } else if (!(SOBRA.has(p) && (!nombre.length || p !== 'de'))) nombre.push(w.replace(/_/g, ' ').replace(/\u0001/g, ','));
  }
  const explicita = cantidad !== null || medida !== undefined;
  // «Una caña» o «dos filetes»: la medida es también el alimento.
  const consulta = nombre.join(' ') || (medida && !['g', 'kg', 'ml', 'cl', 'l', 'u', 'r'].includes(medida) ? palabraMedida : '');
  if (!consulta) return null;
  let n: number = cantidad ?? 1;
  const FACTOR: Record<string, [string, number]> = { kg: ['g', 1000], l: ['ml', 1000], cl: ['ml', 10] };
  if (medida && FACTOR[medida]) { n *= FACTOR[medida][1]; medida = FACTOR[medida][0]; }
  // Nadie come 150 unidades de pollo: son gramos.
  if (!medida && n >= 25) medida = 'g';
  return { texto: original.replace(/_/g, ' ').replace(/\+/g, 'y ').replace(/\u0001/g, ','), consulta, cantidad: n, ...(medida ? { medida } : {}), explicita };
}

/** ¿Parece una lista de lo comido, y no una búsqueda suelta? */
export const pareceFrase = (trozos: Trozo[]) => trozos.length > 1 || trozos.some((t) => t.explicita);
