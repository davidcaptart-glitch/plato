// Genera src/data/genericos.json y docs/alimentos-genericos.md con lista.txt y las tablas de USDA FoodData Central.
// 1. Descarga de https://fdc.nal.usda.gov/download-datasets y descomprime «SR Legacy» (2018-04) y «FNDDS» (2024-10-31) en CSV.
// 2. node scripts/genericos/generar.mjs <carpeta SR> <carpeta FNDDS>
import { readFileSync, writeFileSync } from 'node:fs';

const [dirSr, dirFn] = process.argv.slice(2);
if (!dirFn) throw new Error('Uso: node scripts/genericos/generar.mjs <carpeta SR> <carpeta FNDDS>');

/** Lector de CSV con comillas. */
function csv(archivo) {
  const filas = [];
  let fila = [''], comillas = false;
  const t = readFileSync(archivo, 'utf8').replace(/\r/g, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (comillas) {
      if (c !== '"') fila[fila.length - 1] += c;
      else if (t[i + 1] === '"') { fila[fila.length - 1] += '"'; i++; } else comillas = false;
    } else if (c === '"') comillas = true;
    else if (c === ',') fila.push('');
    else if (c === '\n') { filas.push(fila); fila = ['']; } else fila[fila.length - 1] += c;
  }
  if (fila.length > 1) filas.push(fila);
  const [cab, ...resto] = filas;
  return resto.map((f) => Object.fromEntries(cab.map((k, i) => [k, f[i]])));
}

// kcal, proteína, hidratos totales, grasa, fibra, azúcar, sodio. FNDDS usa el número corto en vez del id.
const NUTRIENTES = { 1008: 0, 208: 0, 1003: 1, 203: 1, 1005: 2, 205: 2, 1004: 3, 204: 3, 1079: 4, 291: 4, 2000: 5, 269: 5, 1093: 6, 307: 6 };
// Calcio, hierro, magnesio, potasio, zinc, vitamina C, vitamina D, B12 y folato propio del alimento (sin el añadido).
const MICROS = { 1087: 0, 301: 0, 1089: 1, 303: 1, 1090: 2, 304: 2, 1092: 3, 306: 3, 1095: 4, 309: 4, 1162: 5, 401: 5, 1114: 6, 328: 6, 1178: 7, 418: 7, 1187: 8, 432: 8 };
function tabla(dir, tipo) {
  const foods = csv(`${dir}/food.csv`).filter((f) => f.data_type === tipo).map((f) => ({ id: f.fdc_id, desc: f.description, bajo: f.description.toLowerCase(), n: Array(7).fill(null), v: Array(9).fill(null) }));
  const porId = new Map(foods.map((f) => [f.id, f]));
  for (const x of csv(`${dir}/food_nutrient.csv`)) {
    const f = porId.get(x.fdc_id), k = NUTRIENTES[x.nutrient_id], m = MICROS[x.nutrient_id];
    if (f && m !== undefined && x.amount !== '') f.v[m] = Number(x.amount);
    if (f && k !== undefined && x.amount !== '') f.n[k] = Number(x.amount);
  }
  return foods;
}
const sr = tabla(dirSr, 'sr_legacy_food'), fn = tabla(dirFn, 'survey_fndds_food');

function buscar(consulta) {
  const q = consulta.replace(/^F:/, '').toLowerCase(), donde = consulta.startsWith('F:') ? fn : sr;
  let c = donde.filter((f) => f.bajo.includes(q));
  if (!c.length) { const p = q.split(/[,\s]+/).filter(Boolean); c = donde.filter((f) => p.every((w) => f.bajo.includes(w))); }
  const inicio = q.split(',')[0];
  c.sort((a, b) => b.bajo.startsWith(inicio) - a.bajo.startsWith(inicio) || a.bajo.length - b.bajo.length);
  if (!c[0]) throw new Error(`Sin ficha: ${consulta}`);
  return c[0];
}

const r1 = (n) => Math.round(n * 10) / 10;
const alimentos = [], filas = [], usados = new Map();
for (const linea of readFileSync('scripts/genericos/lista.txt', 'utf8').split('\n')) {
  if (linea.startsWith('## ')) { filas.push(['', linea.slice(3)]); continue; }
  if (!linea.trim() || linea.startsWith('#')) continue;
  const [nombre, sinonimos, consulta, grupo, medidas, nota = ''] = linea.split('|').map((x) => x.trim());
  const estados = /^\p{L}+=/u.test(consulta) ? consulta.split(';').map((x) => x.trim().split(/=(.*)/s).slice(0, 2)) : [['', consulta]];
  estados.forEach(([estado, q], i) => {
    const f = buscar(q);
    const [kcal, p, hTotal, g, fibra, azucar, sodio] = f.n;
    if ([kcal, p, hTotal, g].some((x) => x === null)) throw new Error(`Faltan macros: ${f.desc}`);
    // USDA cuenta la fibra dentro de los hidratos; en las etiquetas europeas va aparte.
    const h = fibra === null ? hTotal : Math.max(0, hTotal - fibra);
    const n = usados.get(f.id) ?? 0;
    usados.set(f.id, n + 1);
    const m = Object.fromEntries(medidas.split(',').map((x) => x.trim().split('=')).map(([k, v]) => [k, Number(v.split('/')[i] ?? v.split('/')[0])]).filter(([, v]) => v > 0));
    alimentos.push({
      id: f.id, ...(n ? { copia: n + 1 } : {}), t: q.startsWith('F:') ? 'fndds' : 'sr', nombre, ...(estado ? { estado } : {}), ...(estados.length > 1 ? { par: 1 } : {}),
      ...(sinonimos ? { s: sinonimos.split(';').map((x) => x.trim()) } : {}), g: grupo, n: [kcal, p, h, g, fibra, azucar, sodio].map((x) => (x === null ? null : r1(x))), v: f.v.map((x) => (x === null ? null : Number(x.toPrecision(3)))), m, ...(nota ? { nota } : {}),
    });
    filas.push([`${nombre}${estado ? ` ${estado}` : ''}`, sinonimos.replaceAll(';', ','), Math.round(kcal), r1(p), r1(h), r1(g), Object.entries(m).map(([k, v]) => `${{ u: 'unidad', r: 'ración' }[k] ?? k} ${v}`).join(', '), `[${f.desc.replaceAll('|', '/')}](https://fdc.nal.usda.gov/food-details/${f.id}/nutrients)${nota ? `. ${nota}` : ''}`]);
  });
}
writeFileSync('src/data/genericos.json', `[\n${alimentos.map((a) => JSON.stringify(a)).join(',\n')}\n]\n`);
writeFileSync('docs/alimentos-genericos.md', `# Alimentos genéricos de Plato

${alimentos.length} fichas con valores por 100 g de [USDA FoodData Central](https://fdc.nal.usda.gov/) (dominio público): tablas SR Legacy (abril de 2018) y FNDDS (octubre de 2024). La app incluye también nueve vitaminas y minerales, que aquí no se muestran. Son valores de EE. UU., donde algunos panes y leches van enriquecidos. Los hidratos no incluyen la fibra, como en las etiquetas europeas. **Los gramos por medida son aproximaciones de Plato**, no datos de USDA.

Este archivo se genera solo. Para cambiar un nombre, un sinónimo o una medida, edita [lista.txt](../scripts/genericos/lista.txt) y ejecuta \`scripts/genericos/generar.mjs\`.
${filas.map((f) => (f[0] === '' ? `\n## ${f[1]}\n\n| Alimento | También se encuentra como | kcal | Proteína | Hidratos | Grasa | Gramos aproximados | Ficha original |\n|---|---|---|---|---|---|---|---|` : `| ${f.join(' | ')} |`)).join('\n')}
`);
console.log(alimentos.length, 'fichas');
