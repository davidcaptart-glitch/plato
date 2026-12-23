/*
 * Lee el texto de una foto en el propio móvil, con Tesseract (Apache-2.0). La foto no sale del navegador.
 * El lector (unos 6 MB) está en ./ocr/ de esta misma web: se baja la primera vez y sw.js lo guarda para usarlo sin conexión.
 */
import type { Page, PSM, Worker } from 'tesseract.js';
import { conRelectura, zonaEnergia } from './etiqueta';

export interface Palabra { texto: string; x0: number; x1: number; y0: number; y1: number; confianza: number }

const LADO = 2200;
const PSM_BLOQUE = '6' as PSM;

/** Inclinación del texto en grados: el giro en el que los renglones quedan mejor separados. */
function inclinacion(tinta: Uint8Array, w: number, h: number): number {
  const puntos: number[] = [];
  const paso = Math.max(1, Math.round(w / 700));
  for (let y = 0; y < h; y += paso) for (let x = 0; x < w; x += paso) if (tinta[y * w + x]) puntos.push(x, y);
  const nota = (grados: number) => {
    const t = Math.tan((grados * Math.PI) / 180);
    const filas = new Uint32Array(Math.ceil((h + 2 * w * Math.abs(t)) / paso) + 2);
    const base = w * Math.abs(t);
    for (let i = 0; i < puntos.length; i += 2) filas[Math.round((puntos[i + 1] - puntos[i] * t + base) / paso)]++;
    return filas.reduce((s, n) => s + n * n, 0);
  };
  const mejor = (de: number, a: number, salto: number) => {
    let r = 0;
    let max = -1;
    for (let g = de; g <= a; g += salto) { const v = nota(g); if (v > max) { max = v; r = g; } }
    return r;
  };
  const g = mejor(-12, 12, 1);
  return mejor(g - 1, g + 1, 0.2);
}

/** Gris sin sombras, de 0 a 255, con la letra oscura sobre fondo claro. */
function limpiar(p: Uint8ClampedArray, w: number, h: number): Uint8Array {
  const gris = new Uint8Array(w * h);
  let suma = 0;
  for (let i = 0; i < gris.length; i++) suma += gris[i] = p[i * 4] * 0.3 + p[i * 4 + 1] * 0.59 + p[i * 4 + 2] * 0.11;
  if (suma / gris.length < 110) for (let i = 0; i < gris.length; i++) gris[i] = 255 - gris[i];
  // Fondo de cada zona: el tono claro de su cuadro. Dividir por él quita las sombras.
  const lado = Math.max(24, Math.round(Math.max(w, h) / 24));
  const cw = Math.ceil(w / lado);
  const ch = Math.ceil(h / lado);
  const fondo = new Float32Array(cw * ch);
  for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) {
    const hist = new Uint32Array(256);
    let n = 0;
    for (let y = cy * lado; y < Math.min(h, (cy + 1) * lado); y += 2) for (let x = cx * lado; x < Math.min(w, (cx + 1) * lado); x += 2) { hist[gris[y * w + x]]++; n++; }
    let v = 255;
    for (let resto = n * 0.15; v > 0 && (resto -= hist[v]) > 0;) v--;
    fondo[cy * cw + cx] = Math.max(40, v);
  }
  const en = (cx: number, cy: number) => fondo[Math.min(ch - 1, Math.max(0, cy)) * cw + Math.min(cw - 1, Math.max(0, cx))];
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = y / lado - 0.5;
    const iy = Math.floor(fy);
    const ty = fy - iy;
    for (let x = 0; x < w; x++) {
      const fx = x / lado - 0.5;
      const ix = Math.floor(fx);
      const tx = fx - ix;
      const f = (en(ix, iy) * (1 - tx) + en(ix + 1, iy) * tx) * (1 - ty) + (en(ix, iy + 1) * (1 - tx) + en(ix + 1, iy + 1) * tx) * ty;
      out[y * w + x] = Math.min(255, (gris[y * w + x] / f) * 255);
    }
  }
  return out;
}

/** Borra las rayas de la tabla: tramos oscuros mucho más largos que una letra y muy finos. */
function quitarRayas(g: Uint8Array, w: number, h: number) {
  const OSCURO = 190;
  const borrar = (largo: number, otro: number, i: (a: number, b: number) => number, minimo: number, grueso: number) => {
    const marcas: number[] = [];
    for (let b = 0; b < otro; b++) {
      for (let a = 0, desde = 0; a <= largo; a++) {
        if (a < largo && g[i(a, b)] < OSCURO) continue;
        if (a - desde >= minimo) for (let k = desde; k < a; k++) {
          // Fina de verdad en ese punto: no es el trazo de una letra que la cruza.
          let alto = 1;
          for (let q = b - 1; q >= 0 && g[i(k, q)] < OSCURO && alto <= grueso; q--) alto++;
          for (let q = b + 1; q < otro && g[i(k, q)] < OSCURO && alto <= grueso; q++) alto++;
          if (alto > grueso) continue;
          marcas.push(i(k, b));
          // Y su borde difuminado, hasta que deja de aclararse.
          for (const paso of [-1, 1]) for (let q = b + paso, previo = g[i(k, b)], n = 0; q >= 0 && q < otro && n < 2 * grueso && g[i(k, q)] >= previo && g[i(k, q)] < 250; q += paso, n++) {
            previo = g[i(k, q)];
            marcas.push(i(k, q));
          }
        }
        desde = a + 1;
      }
    }
    for (const m of marcas) g[m] = 255;
  };
  const grueso = Math.max(6, Math.round(w / 180));
  borrar(w, h, (a, b) => b * w + a, Math.round(w / 14), grueso);
  borrar(h, w, (a, b) => a * w + b, Math.round(w / 14), grueso);
}

/** Endereza, quita sombras y rayas. */
export async function preparar(foto: Blob): Promise<HTMLCanvasElement> {
  const img = await createImageBitmap(foto);
  // Las pequeñas se amplían un poco: Tesseract falla con letra de menos de unos 20 píxeles.
  const escala = Math.min(2, LADO / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * escala));
  const h = Math.max(1, Math.round(img.height * escala));
  const lienzo = document.createElement('canvas');
  lienzo.width = w;
  lienzo.height = h;
  const c = lienzo.getContext('2d', { willReadFrequently: true })!;
  c.imageSmoothingQuality = 'high';
  c.drawImage(img, 0, 0, w, h);

  const giro = inclinacion(limpiar(c.getImageData(0, 0, w, h).data, w, h).map((v) => (v < 150 ? 1 : 0)), w, h);
  if (Math.abs(giro) >= 0.3) {
    c.fillStyle = '#fff';
    c.fillRect(0, 0, w, h);
    c.translate(w / 2, h / 2);
    c.rotate((-giro * Math.PI) / 180);
    c.drawImage(img, -w / 2, -h / 2, w, h);
    c.setTransform(1, 0, 0, 1, 0, 0);
  }
  img.close();
  const datos = c.getImageData(0, 0, w, h);
  const g = limpiar(datos.data, w, h);
  quitarRayas(g, w, h);
  for (let i = 0; i < g.length; i++) {
    datos.data[i * 4] = datos.data[i * 4 + 1] = datos.data[i * 4 + 2] = g[i];
    datos.data[i * 4 + 3] = 255;
  }
  c.putImageData(datos, 0, 0);
  return lienzo;
}

let lector: Promise<Worker> | null = null;
let avisar: (parte: number) => void = () => undefined;

async function crear(): Promise<Worker> {
  const { createWorker, OEM } = await import('tesseract.js');
  const base = new URL(`./ocr/${__OCR_VERSION__}/`, document.baseURI).href;
  return createWorker('spa', OEM.LSTM_ONLY, {
    workerPath: `${base}worker.min.js`,
    corePath: `${base}tesseract-core-simd-lstm.wasm.js`,
    langPath: base.replace(/\/$/, ''),
    workerBlobURL: false,
    // Lo guarda sw.js: así no deja otra base de datos en el dominio que comparte con Táper.
    cacheMethod: 'none',
    logger: (m) => { if (m.status === 'recognizing text') avisar(m.progress); },
    errorHandler: () => undefined,
  });
}

/** Palabras de la foto con su sitio. `progreso` va de 0 a 1 cuando ya está leyendo. */
export async function leerFoto(foto: Blob, progreso: (parte: number) => void = () => undefined): Promise<Palabra[]> {
  const lienzo = await preparar(foto);
  lector ??= crear();
  let worker: Worker;
  try {
    worker = await lector;
  } catch (e) {
    lector = null;
    throw e;
  }
  avisar = progreso;
  // Un solo bloque de texto: es el modo que mejor respeta las filas de una tabla.
  await worker.setParameters({ tessedit_pageseg_mode: PSM_BLOQUE });
  const leer = async (rectangle?: { left: number; top: number; width: number; height: number }) => deBloques((await worker.recognize(lienzo, rectangle ? { rectangle } : {}, { blocks: true, text: false })).data);
  const palabras = await leer();
  const zona = zonaEnergia(palabras, lienzo.width);
  return zona ? conRelectura(palabras, zona, await leer(zona)) : palabras;
}

const deBloques = (data: Page): Palabra[] =>
  (data.blocks ?? []).flatMap((b) => b.paragraphs).flatMap((x) => x.lines).flatMap((l) => l.words)
    .map((w) => ({ texto: w.text, x0: w.bbox.x0, x1: w.bbox.x1, y0: w.bbox.y0, y1: w.bbox.y1, confianza: w.confidence }));

/** Libera la memoria del lector. */
export async function cerrarLector() {
  const l = lector;
  lector = null;
  await (await l?.catch(() => null))?.terminate();
}
