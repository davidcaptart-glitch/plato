// Prueba completa en Chrome con tamaño de móvil: npm run build && npm run e2e
// Con PLATO_URL=https://… prueba una web ya publicada.
// Sirve dist/ bajo /plato/, igual que GitHub Pages. Cada bloque usa un navegador limpio y corren a la vez.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const CAPTURAS = 'scripts/capturas';
mkdirSync(CAPTURAS, { recursive: true });
const TIPOS = { '.html': 'text/html', '.json': 'application/json', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8' };
const TAPER = process.env.TAPER_DIR ?? '../Taper';
const DOMINADA = process.env.DOMINADA_DIR ?? '../Dominada';
const ZANCADA = process.env.ZANCADA_DIR ?? '../Zancada';
const BOXE = process.env.BOXE_DIR ?? '../Box-E';
const APPS = { '/plato/': 'dist', '/taper/': TAPER, '/dominada/': DOMINADA, '/zancada/': ZANCADA, '/Box-E/': BOXE };
const servidor = createServer((req, res) => {
  const ruta = new URL(req.url, 'http://x').pathname;
  try {
    // Las otras apps se sirven al lado, como en GitHub Pages, para probarlas juntas.
    const app = Object.keys(APPS).find((a) => ruta.startsWith(a));
    if (!app) throw 0;
    const archivo = path.join(APPS[app], decodeURIComponent(ruta.slice(app.length)).replace(/(^|\/)$/, '$1index.html'));
    const datos = readFileSync(archivo);
    res.writeHead(200, { 'content-type': TIPOS[path.extname(archivo)] ?? 'application/octet-stream' }).end(datos);
  } catch {
    res.writeHead(404).end('404');
  }
});
await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
const BASE = process.env.PLATO_URL ?? `http://localhost:${servidor.address().port}/plato/`;
const chrome = await chromium.launch({ channel: 'chrome' });

async function abrir(opciones = {}) {
  const ctx = await chrome.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-ES', timezoneId: 'Europe/Madrid', ...opciones });
  ctx.setDefaultTimeout(5000);
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
  await p.goto(BASE);
  return { ctx, p, errores };
}
const foto = (p, n) => p.screenshot({ path: `${CAPTURAS}/${n}.png` });
/** Espera a que lo pendiente esté escrito: la pantalla cambia antes de terminar de guardar. */
const guardado = (p) => p.evaluate(() => new Promise((ok, mal) => {
  const q = indexedDB.open('plato');
  q.onerror = () => mal(q.error);
  // Las escrituras van en cola, así que esta termina después de las anteriores.
  q.onsuccess = () => { const t = q.result.transaction('estado', 'readwrite'); t.objectStore('estado').count(); t.oncomplete = () => { q.result.close(); ok(); }; };
}));
/** Va a una pantalla. El menú de abajo tiene su propia prueba. */
const ir = async (p, ruta) => { await p.evaluate((r) => { location.hash = r; }, ruta); await p.waitForTimeout(60); };
const boton = (p, n, exact = true) => p.getByRole('button', { name: n, exact });
const sinDesborde = async (p, donde) =>
  assert.ok(await p.evaluate(() => { const m = document.getElementById('main-scroll') ?? document.documentElement; return m.scrollWidth <= m.clientWidth; }), `se desborda a lo ancho: ${donde}`);

async function configurar(p, { capturas = false, salud = false, alergenos = [] } = {}) {
  if (capturas) await foto(p, '1-sobre-ti');
  await boton(p, 'Seguir').click();
  assert.equal(await p.getByRole('alert').count(), 4, 'avisa de los cuatro campos vacíos');
  await p.getByText('Hombre', { exact: true }).click();
  await p.getByLabel('Fecha de nacimiento').fill('2015-01-01');
  await p.getByLabel('Altura').fill('178');
  await p.getByLabel('Peso').fill('75,5');
  await boton(p, 'Seguir').click();
  await p.getByText('Plato es solo para mayores de 18 años.').waitFor();
  await p.getByLabel('Fecha de nacimiento').fill('1990-06-15');
  if (salud) await p.getByRole('checkbox').check();
  await boton(p, 'Seguir').click();
  await boton(p, 'Seguir').click();
  await p.getByText('Elige al menos una meta.').waitFor();
  await p.getByText(salud ? 'Adelgazar' : 'Ganar músculo', { exact: true }).click();
  if (capturas) await foto(p, '2-objetivo');
  await boton(p, 'Seguir').click();
  for (const [dia, tipo, km] of [['Martes', 'Suave', '8'], ['Domingo', 'Tirada larga', '16']]) {
    await boton(p, dia, false).click();
    const d = p.getByRole('dialog');
    await d.getByRole('group', { name: 'Running' }).getByText(tipo, { exact: true }).click();
    if (capturas && dia === 'Martes') {
      await boton(d, 'Guardar').click();
      await d.getByRole('alert').waitFor();
      await foto(p, '3-carga');
    }
    await d.getByLabel('Distancia').fill(km);
    await boton(d, 'Guardar').click();
    await d.waitFor({ state: 'detached' });
  }
  if (capturas) await foto(p, '4-semana');
  await boton(p, 'Seguir').click();
  await p.getByLabel('Presupuesto semanal').fill('40');
  await p.getByLabel('Tiempo para cocinar').fill('20');
  await boton(p, 'lunes').click();
  for (const a of alergenos) await boton(p, a).click();
  if (capturas) await foto(p, '5-cocina');
  await boton(p, 'Empezar la consulta').click();
  await p.getByTestId('objetivo').waitFor();
  if (capturas) await foto(p, '5b-consulta');
  await ir(p, '/plan');
  await p.getByTestId('kcal').waitFor();
}
const kcal = async (p) => Number((await p.getByTestId('kcal').innerText()).replace(/[^\d]/g, ''));
async function cargaHoy(p, tipo, km) {
  await boton(p, 'Cambiar').click();
  const d = p.getByRole('dialog');
  await d.getByRole('group', { name: 'Running' }).getByText(tipo, { exact: true }).click();
  if (km) await d.getByLabel('Distancia').fill(km);
  await boton(d, 'Guardar').click();
  await d.waitFor({ state: 'detached' });
}

const pruebas = {
  async 'configurar, ver Hoy y cambiar la carga'() {
    const { p, errores } = await abrir();
    await configurar(p, { capturas: true });
    await cargaHoy(p, 'Nada');
    const descanso = await kcal(p);
    const prote = await p.getByTestId('Proteína').locator('dd').first().innerText();
    assert.equal(prote, '143 g'); // 75,5 kg × 1,9
    await cargaHoy(p, 'Duro o series', '10');
    const duro = await kcal(p);
    assert.ok(duro > descanso + 700, `${descanso} → ${duro}`);
    assert.equal(await p.getByTestId('Proteína').locator('dd').first().innerText(), prote, 'la proteína no cambia');
    await sinDesborde(p, 'Hoy');
    await foto(p, '6-hoy');
    await p.getByRole('heading', { name: 'Esta semana' }).scrollIntoViewIfNeeded();
    await foto(p, '7-hoy-abajo');
    await guardado(p);
    await p.reload();
    await p.getByTestId('kcal').waitFor();
    assert.equal(await kcal(p), duro, 'se conserva al recargar');
    assert.deepEqual(errores, []);
  },
  async 'registrar comida, peso, copia y borrado'() {
    const { p, errores } = await abrir();
    await configurar(p);
    await ir(p, '/diary');
    await boton(p, 'Añadir alimento a Comida').click();
    await p.getByPlaceholder('Busca o escribe qué comes').fill('Lentejas');
    await p.getByText('Crear «Lentejas» a mano').click();
    await foto(p, '8-alimento');
    const campo = (n) => p.getByRole('dialog').locator('label', { hasText: n }).locator('input').first();
    await campo('Calorías').fill('116');
    await campo('Proteína').fill('9');
    await campo('Hidratos').fill('20');
    await campo('Grasa').fill('0,4');
    await campo('Precio del envase').fill('1,20');
    await campo('Envase (g)').fill('400');
    await boton(p, 'Guardar y seguir').click();
    await p.getByRole('dialog').getByRole('button', { name: /^Añadir( a|$)/ }).first().click();
    await p.getByRole('button', { name: 'Editar Lentejas' }).waitFor();
    await sinDesborde(p, 'Registrar');
    await foto(p, '9-registrar');
    for (const [enlace, titulo] of [['Alimentos', 'Alimentos'], ['Platos', 'Platos']]) {
      await ir(p, '/diary');
      await p.getByRole('link', { name: enlace }).click();
      await p.getByRole('heading', { name: titulo, exact: true }).waitFor();
      await sinDesborde(p, titulo);
    }
    await ir(p, '/plan');
    await p.getByText('registrados').first().waitFor();
    assert.match(await p.getByTestId('fibra').innerText(), /^Fibra: \? de \d+ g, con dato en 0 de 1 alimento$/);
    assert.ok(!(await p.getByText('0,00 € de 40,00 €').count()), 'el coste cuenta en el presupuesto');

    // Favorito, y repetir el día anterior desde mañana.
    await ir(p, '/diary');
    await boton(p, 'Añadir alimento a Cena').click();
    await p.getByRole('dialog').getByText('Lentejas').first().click();
    await boton(p, 'Favorito').click();
    await p.locator('[aria-label=Favorito][aria-pressed=true]').waitFor();
    await foto(p, '13-favorito');
    await boton(p, 'Volver').click();
    await boton(p, 'Favoritos').click();
    await p.getByRole('dialog').getByRole('button', { name: /^Añadir .*Lentejas/ }).waitFor();
    await p.keyboard.press('Escape');
    await p.getByRole('dialog').waitFor({ state: 'detached' });
    await p.getByRole('button', { name: /día siguiente/i }).click();
    await boton(p, 'Repetir el día anterior').click();
    await p.getByRole('button', { name: 'Editar Lentejas' }).waitFor();
    await p.getByText('1 alimento copiado').waitFor();
    assert.equal(await boton(p, 'Repetir el día anterior').count(), 0, 'no se puede duplicar');
    await boton(p, 'Deshacer').first().click();
    await boton(p, 'Repetir el día anterior').waitFor();
    await ir(p, '/');
    await boton(p, 'Hambre 2 de 5').click();
    await boton(p, 'Energía 4 de 5').click();
    await p.locator('[aria-label="Hambre 2 de 5"][aria-pressed=true]').waitFor();

    await ir(p, '/plan');
    const antes = await kcal(p);
    await ir(p, '/datos');
    await boton(p, 'Anotar').click();
    await p.getByLabel('Peso en kilos').fill('80');
    await boton(p, 'Guardar').click();
    await p.getByText('80 kg', { exact: true }).first().waitFor();
    await sinDesborde(p, 'Progreso');
    await foto(p, '10-progreso');
    for (const [cm, dias] of [['86', 28], ['84,5', 0]]) {
      await boton(p, 'Anotar cintura').click();
      await p.getByLabel('Cintura en centímetros').fill('845');
      await p.getByText('entre 40 y 200').waitFor();
      assert.ok(await boton(p, 'Guardar').isDisabled());
      await p.getByLabel('Cintura en centímetros').fill(cm);
      const dia = await p.evaluate((n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('sv'); }, dias);
      await p.getByLabel('Día de la medida').fill(dia);
      if (!dias) await foto(p, '45-medir');
      await boton(p, 'Guardar').click();
      await p.getByText(`${cm} cm`, { exact: true }).first().waitFor();
    }
    await p.getByText('−1,5 cm', { exact: true }).waitFor();
    await p.getByText('En 28 días').waitFor();
    await sinDesborde(p, 'Cintura');
    await p.getByRole('heading', { name: 'Cintura' }).evaluate((e) => e.scrollIntoView());
    await p.waitForTimeout(300);
    await foto(p, '46-cintura');
    await p.getByRole('button', { name: /^Eliminar la medida/ }).first().click();
    await ir(p, '/');
    await p.getByText('Han pasado 28 días desde la última medida.').waitFor();
    await p.getByText('Toca medirte la cintura').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await foto(p, '47-toca-medir');
    await p.getByRole('link', { name: 'Toca medirte la cintura' }).click();
    await boton(p, 'Anotar cintura').click();
    await p.getByLabel('Cintura en centímetros').fill('84,5');
    await boton(p, 'Guardar').click();
    await p.getByText('84,5 cm', { exact: true }).first().waitFor();
    await p.getByRole('button', { name: /^Eliminar la medida/ }).last().click();
    await p.getByText('86 cm', { exact: true }).waitFor({ state: 'detached' });
    await ir(p, '/plan');
    await p.waitForFunction((k) => Number(document.querySelector('[data-testid=kcal]')?.innerText.replace(/[^\d]/g, '')) > k, antes);

    await ir(p, '/ajustes');
    await sinDesborde(p, 'Ajustes');
    await foto(p, '11-ajustes');
    await p.getByText('Regular el cálculo').click();
    await p.getByLabel('Recorte para perder grasa').fill('60');
    await boton(p, 'Aplicar').click();
    await p.getByText('Entre 0 y 20').waitFor();
    const [descarga] = await Promise.all([p.waitForEvent('download'), boton(p, 'Guardar copia').click()]);
    const archivo = `${CAPTURAS}/copia.json`;
    await descarga.saveAs(archivo);
    const copia = JSON.parse(readFileSync(archivo, 'utf8'));
    assert.equal(copia.format, 'plato-copia');
    assert.equal(copia.entries.length, 1);
    assert.equal(copia.weights.length, 2);
    assert.equal(copia.plan.favoritos.length, 1);
    assert.deepEqual(Object.values(copia.plan.cintura), [84.5]);
    assert.deepEqual(Object.values(copia.plan.sensaciones), [{ hambre: 2, energia: 4 }]);

    await boton(p, 'Borrar todos mis datos').click();
    await p.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).click();
    await p.getByText('Paso 1 de 4').waitFor();
    await p.getByRole('link', { name: 'Ya tengo una copia de seguridad' }).click();
    writeFileSync(`${CAPTURAS}/mala.json`, '{"foods":[]}');
    await p.locator('input[type=file]').setInputFiles(`${CAPTURAS}/mala.json`);
    await p.getByText('El archivo no es una copia de Plato.').waitFor();
    await p.locator('input[type=file]').setInputFiles(archivo);
    await boton(p, 'Recuperar copia').click();
    await p.getByText('Copia recuperada').waitFor();
    await ir(p, '/plan');
    assert.ok((await kcal(p)) > antes, 'recupera perfil y peso');
    await ir(p, '/datos');
    await p.getByText('84,5 cm', { exact: true }).first().waitFor();
    assert.deepEqual(errores, []);
  },
  async 'alérgenos, fuente y datos que faltan'() {
    const { ctx, p, errores } = await abrir({ serviceWorkers: 'block' });
    await configurar(p, { alergenos: ['Lácteos', 'Soja'] });
    const galletas = { code: '111', product_name: 'Galletas', nutriments: { 'energy-kcal_100g': 450, proteins_100g: 7, carbohydrates_100g: 65, fat_100g: 18 }, allergens_tags: ['en:milk'], traces_tags: [], states_tags: ['en:ingredients-completed'], last_modified_t: 1772531166 };
    const crema = { ...galletas, code: '222', product_name: 'Crema', nutriments: { ...galletas.nutriments, fiber_100g: 4 }, allergens_tags: [], states_tags: [] };
    let pedidos = 0;
    await ctx.route('https://es.openfoodfacts.org/**', (r) => r.fulfill({ json: { products: [galletas, crema] } }));
    await ctx.route('https://world.openfoodfacts.org/api/v3.4/**', (r) => {
      pedidos++;
      return r.fulfill({ json: { status: 'success', result: { id: 'product_found' }, product: { ...crema, traces_tags: ['en:soybeans'], states_tags: ['en:ingredients-completed'] } } });
    });
    await ir(p, '/diary');
    const d = p.getByRole('dialog');
    const anadir = async (nombre, aviso) => {
      await boton(p, 'Añadir alimento a Comida').click();
      await p.getByPlaceholder('Busca o escribe qué comes').fill('dulce');
      await p.getByText('Buscar «dulce» en Open Food Facts').click();
      await d.getByText(nombre, { exact: true }).click();
      await d.getByText(/^Fuente: Open Food Facts, consultado el/).waitFor();
      await d.getByText('Fuente:').evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await foto(p, `50-ficha-${nombre}`);
      await boton(p, 'Guardar y seguir').click();
      await d.getByText(aviso).waitFor();
      await sinDesborde(p, nombre);
      await foto(p, `51-aviso-${nombre}`);
      await d.getByRole('button', { name: /^Añadir( a|$)/ }).first().click();
      await p.getByRole('button', { name: `Editar ${nombre}` }).waitFor();
    };
    await anadir('Galletas', 'Contiene lácteos');
    await anadir('Crema', 'No sé si lleva lácteos y soja. Mira la etiqueta antes de comerlo.');
    await p.getByText('Alérgenos sin confirmar').first().waitFor();
    await foto(p, '52-diario');
    assert.match(await p.getByTestId('fibra').innerText(), /^Fibra: ≥4 de \d+ g, con dato en 1 de 2 alimentos$/);

    // Un alimento guardado se puede volver a consultar.
    await p.getByRole('link', { name: 'Alimentos' }).click();
    await p.getByText('Crema', { exact: true }).click();
    await boton(p, 'Actualizar datos').click();
    await p.getByText('Datos actualizados. Revísalos y guarda.').waitFor();
    await d.getByText('trazas de soja').waitFor();
    await d.getByRole('button', { name: 'Guardar', exact: false }).last().click();
    await p.getByText('Puede llevar trazas de soja').waitFor();
    assert.equal(pedidos, 1);
    await sinDesborde(p, 'Alimentos con avisos');
    await foto(p, '53-alimentos');
    await ir(p, '/ajustes');
    await p.getByText('Alergias e intolerancias (opcional)').evaluate((e) => e.scrollIntoView());
    assert.equal(await p.locator('fieldset button[aria-pressed=true]').filter({ hasText: /Lácteos|Soja/ }).count(), 2);
    await foto(p, '54-alergias');
    assert.deepEqual(errores, []);
  },
  async 'registrar con una frase y con genéricos, sin conexión'() {
    const { ctx, p, errores } = await abrir({ serviceWorkers: 'block' });
    await configurar(p, { alergenos: ['Huevo'] });
    await ctx.route((u) => u.origin !== new URL(BASE).origin, (r) => r.abort());
    await ir(p, '/diary');
    const d = p.getByRole('dialog');
    const buscador = p.getByPlaceholder('Busca o escribe qué comes');
    await boton(p, 'Añadir alimento a Comida').click();
    await foto(p, '60-buscador');
    await buscador.fill('dos huevos y 80 g de arroz, un platillo');
    await boton(p, 'Leer los 3 alimentos').click();
    const fila = (t) => d.getByRole('listitem', { name: t, exact: true });
    await fila('dos huevos').getByText('Contiene huevo').waitFor();
    assert.equal(await fila('dos huevos').getByLabel('Gramos de Huevo').inputValue(), '110');
    await d.getByText('Falta completar: arroz, platillo.').waitFor();
    assert.ok(await boton(d, 'Añadir 3 alimentos').isDisabled());
    await sinDesborde(p, 'Borrador');
    await foto(p, '61-borrador');
    await fila('80 g de arroz').getByRole('button', { name: /^Arroz blanco crudo/ }).click();
    await fila('un platillo').getByPlaceholder('Buscar otro').fill('manzana');
    await fila('un platillo').getByRole('button', { name: 'Manzana', exact: true }).click();
    assert.equal(await d.getByLabel('Gramos de Manzana').inputValue(), '180');
    await d.getByLabel('Gramos de Manzana').fill('');
    assert.ok(await boton(d, 'Añadir 3 alimentos').isDisabled(), 'sin gramos no se añade');
    await d.getByLabel('Gramos de Manzana').fill('200');
    await foto(p, '62-borrador-listo');
    await boton(d, 'Añadir 3 alimentos').click();
    for (const n of ['Huevo', 'Arroz blanco crudo', 'Manzana']) await boton(p, `Editar ${n}`).waitFor();
    await foto(p, '63-diario');
    await boton(p, 'Deshacer').first().click();
    await boton(p, 'Editar Huevo').waitFor({ state: 'detached' });
    assert.equal(await p.getByRole('button', { name: /^Editar / }).count(), 0, 'deshacer quita los tres');

    // La segunda vez ya sabe que pesa el arroz en crudo. Un genérico suelto enseña su fuente y sus medidas.
    await boton(p, 'Añadir alimento a Comida').click();
    await boton(d, 'Escribir o dictar varios').click();
    await d.getByLabel('¿Qué has comido?').fill('60 g de arroz');
    await boton(d, 'Leer').click();
    await d.getByLabel('Gramos de Arroz blanco crudo').waitFor();
    await boton(d, 'Añadir 1 alimento').click();
    await boton(p, 'Editar Arroz blanco crudo').waitFor();
    await boton(p, 'Añadir alimento a Cena').click();
    await buscador.fill('nueces');
    await d.getByText('Nueces', { exact: true }).click();
    await d.getByText('Fuente: USDA FoodData Central, tabla de 2018').waitFor();
    await boton(d, '1 puñado ≈ 30 g').click();
    await foto(p, '64-generico');
    await boton(d, 'Añadir').click();
    await boton(p, 'Editar Nueces').waitFor();
    await guardado(p);
    await p.reload();
    await boton(p, 'Editar Nueces').waitFor();
    await p.getByRole('link', { name: 'Alimentos' }).click();
    await p.getByText('Nueces', { exact: true }).waitFor();
    assert.deepEqual(errores.filter((e) => !/Failed to load resource/.test(e)), []);
  },
  async 'sin conexión, y se repara si otra app borra la caché'() {
    const { ctx, p, errores } = await abrir();
    const lista = () => p.evaluate(async () => {
      const k = (await caches.keys()).find((x) => x.startsWith('plato-'));
      return k ? (await (await caches.open(k)).keys()).length : 0;
    });
    await p.evaluate(() => navigator.serviceWorker.ready);
    const total = await lista();
    assert.ok(total >= 12, `solo ${total} archivos en caché`);
    await configurar(p);
    const k = await kcal(p);
    await ctx.setOffline(true);
    await guardado(p);
    await p.reload();
    await p.getByTestId('kcal').waitFor();
    assert.equal(await kcal(p), k);
    await cargaHoy(p, 'Duro o series', '12');
    await ir(p, '/diary');
    await foto(p, '12-sin-conexion');
    await ctx.setOffline(false);
    // Lo que hace hoy Táper al actualizarse: borrar las cachés de las demás apps.
    await p.evaluate(async () => { for (const x of await caches.keys()) await caches.delete(x); });
    await guardado(p);
    await p.reload();
    await p.waitForFunction(async (n) => {
      const x = (await caches.keys()).find((y) => y.startsWith('plato-'));
      return x && (await (await caches.open(x)).keys()).length === n;
    }, total);
    await ctx.setOffline(true);
    await p.goto(BASE);
    await p.getByTestId('objetivo').waitFor();
    assert.deepEqual(errores, []);
  },
  async 'leer una etiqueta con una foto, también sin conexión'() {
    const { ctx, p, errores } = await abrir();
    await configurar(p);
    await p.evaluate(() => navigator.serviceWorker.ready);
    const guardadas = () => p.evaluate(async () => Object.fromEntries(await Promise.all((await caches.keys()).map(async (k) => [k, (await (await caches.open(k)).keys()).map((r) => r.url)]))));
    const delLector = (c) => Object.values(c).flat().filter((u) => u.includes('/ocr/'));
    assert.deepEqual(delLector(await guardadas()), [], 'el lector no se baja hasta que se usa');
    const ajenas = [];
    ctx.on('request', (r) => { if (/^http/.test(r.url()) && new URL(r.url()).origin !== new URL(BASE).origin) ajenas.push(r.url()); });
    const nuevo = async () => {
      await p.goto(`${BASE}#/food`);
      await boton(p, 'Nuevo alimento').click();
    };
    const campo = (n) => p.getByLabel(n);
    const subir = (archivo) => p.locator('input[aria-label="Foto guardada de la etiqueta"]').setInputFiles(archivo);
    const leido = (t) => p.getByRole('status').filter({ hasText: t }).waitFor({ timeout: 40_000 });

    await nuevo();
    await campo('Nombre').fill('Queso de prueba');
    await boton(p, 'Leer etiqueta').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await foto(p, '80-leer-etiqueta');
    // Una foto sin tabla no inventa nada.
    const vacia = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 400; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 600, 400); return c.toDataURL('image/png').split(',')[1]; });
    await subir({ name: 'vacia.png', mimeType: 'image/png', buffer: Buffer.from(vacia, 'base64') });
    await leido('No he podido leer la tabla');
    assert.equal(await campo('Proteína (g)').inputValue(), '');

    await subir('scripts/etiquetas/ejemplo.jpg');
    await leido('Compara');
    for (const [n, v] of [['Calorías', '207'], ['Proteína (g)', '20.3'], ['Hidratos (g)', '8.1'], ['Grasa (g)', '10.2'], ['Sodio (mg)', '40']]) assert.equal(await campo(n).inputValue(), v, n);
    await sinDesborde(p, 'Etiqueta leída');
    await foto(p, '81-etiqueta-leida');
    // Lo dudoso se marca, y deja de estarlo al corregirlo.
    const dudas = p.getByText('Comprueba', { exact: true });
    const n = await dudas.count();
    assert.ok(n > 0);
    await campo('Azúcar (g)').fill('2,1');
    assert.equal(await dudas.count(), n - 1);
    await p.getByText(/^Fuente: foto de la etiqueta, leída el/).waitFor();
    await boton(p, 'Guardar').click();
    await p.getByText('Queso de prueba', { exact: true }).waitFor();
    assert.equal(delLector(await guardadas()).length, 3, 'el lector queda guardado');

    // Con el lector ya guardado, sin conexión.
    await ctx.setOffline(true);
    await guardado(p);
    await p.reload();
    await nuevo();
    await subir('scripts/etiquetas/ejemplo.jpg');
    await leido('Compara');
    assert.equal(await campo('Calorías').inputValue(), '207');
    assert.deepEqual(ajenas, [], 'la foto y el lector no salen de esta web');
    assert.deepEqual(errores, []);
  },
  async 'agua, otras medidas, pesajes de un archivo y vitaminas'() {
    const { p, errores } = await abrir();
    await configurar(p);
    const agua = p.getByTestId('agua');
    assert.match(await agua.innerText(), /0 l de 2 l/);
    await boton(p, 'Vaso 250 ml').click();
    await boton(p, 'Botella 500 ml').click();
    await p.getByText('0,75 l', { exact: true }).waitFor();
    await boton(p, 'Quitar 500 ml de agua').click();
    await p.getByText('0,25 l', { exact: true }).waitFor();
    await boton(p, 'Cambiar meta').click();
    await p.getByLabel('Meta de agua en litros').fill('9');
    await p.getByText('Entre 0,5 y 5 litros.').waitFor();
    await p.getByLabel('Meta de agua en litros').fill('2,5');
    await boton(p, 'Guardar').click();
    await p.getByText('de 2,5 l').waitFor();
    await sinDesborde(p, 'Agua');
    await agua.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await p.waitForTimeout(300);
    await foto(p, '70-agua');

    await ir(p, '/datos');
    await boton(p, 'Anotar otras medidas').click();
    await p.getByLabel('Brazo').fill('345');
    await p.getByText('Entre 15 y 70 cm.').waitFor();
    await p.getByLabel('Brazo').fill('34,5');
    await foto(p, '71-medidas');
    await boton(p, 'Guardar').click();
    await p.getByText('34,5 cm', { exact: true }).waitFor();

    // Un CSV que no dice la unidad ni aclara el orden de la fecha.
    const anio = new Date().getFullYear() - 1;
    const csv = (texto) => p.getByLabel('Archivo de pesajes').setInputFiles({ name: 'pesos.csv', mimeType: 'text/csv', buffer: Buffer.from(texto) });
    await boton(p, 'Importar de la báscula').click();
    await csv('Fecha,Distancia\n2026-01-01,5');
    await p.getByText('No encuentro una columna de fecha').waitFor();
    await csv(`Date,Weight\n03/04/${anio} 07:00,165\n05/04/${anio} 07:00,164\n05/04/${anio} 21:00,168\n06/04/${anio} 07:00,20`);
    const d = p.getByRole('dialog');
    const importar = d.getByRole('button', { name: /^Importar/ });
    assert.ok(await importar.isDisabled(), 'primero hay que contestar');
    await foto(p, '72-preguntas');
    await boton(d, 'Libras').click();
    await boton(d, 'Día / mes').click();
    await d.getByText('2 pesajes nuevos').waitFor();
    await d.getByText('Una fila no se usa').waitFor();
    await d.getByText(`Del 3 abr ${anio} al 5 abr ${anio}, entre 74,4 kg y 74,8 kg.`).waitFor();
    await foto(p, '73-importar');
    await importar.click();
    await p.getByText('2 pesajes importados').waitFor();
    await p.getByText('74,4 kg').first().waitFor();
    await boton(p, 'Deshacer').first().click();
    await p.getByText('74,4 kg').first().waitFor({ state: 'detached' });

    // Cuatro días con alimentos genéricos, y otro envasado.
    await ir(p, '/ajustes');
    const [descarga] = await Promise.all([p.waitForEvent('download'), boton(p, 'Guardar copia').click()]);
    const archivo = `${CAPTURAS}/micros.json`;
    await descarga.saveAs(archivo);
    const copia = JSON.parse(readFileSync(archivo, 'utf8'));
    assert.deepEqual(Object.values(copia.plan.agua), [250]);
    assert.equal(copia.plan.aguaMeta, 2500);
    assert.deepEqual(Object.values(copia.plan.contornos), [{ brazo: 34.5 }]);
    assert.equal(copia.weights.length, 1);
    const fichas = JSON.parse(readFileSync('src/data/genericos.json', 'utf8'));
    const f = (nombre) => fichas.find((x) => x.nombre === nombre);
    for (let i = 1; i <= 4; i++) {
      const dia = new Date(Date.now() - i * 86400000);
      const day = dia.toLocaleDateString('sv');
      copia.plan.agua[day] = 1000 + i * 250;
      [['Leche entera', 500], ['Lentejas', 100], ['Naranja', 200], [null, 100]].forEach(([n, g], k) => {
        const id = `m${i}${k}`;
        copia.entries.push({ id, day, mealType: 'lunch', position: k, createdAt: +dia, item: { id, foodId: n ? `usda:${f(n).id}` : '8480000', name: n ?? 'Envasado', servingSize: g, servingUnit: 'g', calories: n ? f(n).n[0] * g / 100 : 200, protein: 10, carbs: 10, fat: 5, fiber: 2, sugar: 0, sodium: 0, price: 0, currency: 'EUR' } });
      });
    }
    writeFileSync(archivo, JSON.stringify(copia));
    await p.getByRole('link', { name: 'Recuperar copia' }).click();
    await p.locator('input[type=file]').setInputFiles(archivo);
    await boton(p, 'Recuperar copia').click();
    await p.getByTestId('objetivo').waitFor();
    await ir(p, '/stats');
    const micros = p.locator('section').filter({ has: p.getByRole('heading', { name: 'Vitaminas y minerales' }) });
    const { v: [leche] } = f('Leche entera');
    const calcio = Math.round(leche * 5 + f('Lentejas').v[0] + f('Naranja').v[0] * 2);
    await micros.getByText(`≥ ${calcio} mg`).waitFor();
    await p.getByText('en 4 días anotados').waitFor();
    await sinDesborde(p, 'Vitaminas');
    await micros.evaluate((e) => e.scrollIntoView());
    await p.waitForTimeout(300);
    await foto(p, '74-vitaminas');
    assert.deepEqual(errores, []);
  },
  async 'tres semanas estancado: propone, explica, y solo cambia si aceptas'() {
    const { p, errores } = await abrir();
    await configurar(p);
    // Copia con 21 días comiendo lo pedido y el peso plano, sin entreno para que el objetivo sea fijo.
    await ir(p, '/ajustes');
    const [descarga] = await Promise.all([p.waitForEvent('download'), boton(p, 'Guardar copia').click()]);
    const archivo = `${CAPTURAS}/semanas.json`;
    await descarga.saveAs(archivo);
    const copia = JSON.parse(readFileSync(archivo, 'utf8'));
    copia.plan = { ...copia.plan, semana: [], dias: {}, desde: '' };
    const base = copia.weights[0].date;
    for (let i = 1; i <= 21; i++) {
      const f = new Date(base - i * 86400000);
      const day = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
      copia.plan.sensaciones[day] = { hambre: 1 + (i % 4), energia: 5 - (i % 3) };
      copia.weights.push({ id: `p${i}`, weight: 75.5 + (i % 2 ? 0.3 : -0.3), date: f.getTime() });
      copia.entries.push({ id: `e${i}`, day, mealType: 'lunch', position: 1, createdAt: f.getTime(), item: { id: `e${i}`, foodId: '', name: 'Menú del día', servingSize: 900, servingUnit: 'g', calories: 2370, protein: 140, carbs: 300, fat: 60, fiber: 30, sugar: 0, sodium: 0, price: 6.5, currency: 'EUR' } });
    }
    writeFileSync(archivo, JSON.stringify(copia));
    await p.getByRole('link', { name: 'Recuperar copia' }).click();
    await p.locator('input[type=file]').setInputFiles(archivo);
    await boton(p, 'Recuperar copia').click();
    await p.getByText('Propongo +').waitFor();
    await p.getByText('Gasto medio real').waitFor();
    await sinDesborde(p, 'Consulta con propuesta');
    await p.screenshot({ path: `${CAPTURAS}/14-propuesta.png` });
    await ir(p, '/plan');
    const antes = await kcal(p);
    const prote = await p.getByTestId('Proteína').locator('dd').first().innerText();
    await ir(p, '/datos');
    await p.getByText('7 de 7 días').first().waitFor();
    await foto(p, '17-datos');
    await ir(p, '/stats');
    assert.equal(await p.getByText('Días con la proteína cumplida').count(), 1);
    await sinDesborde(p, 'Progreso con datos');
    await foto(p, '15-revision');
    for (const [titulo, n] of [['Día medio frente al objetivo', '16-adherencia'], ['Hambre y energía', '18-coste']]) {
      await p.getByText(titulo).first().evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await p.waitForTimeout(300);
      await foto(p, n);
    }
    await ir(p, '/plan');
    assert.equal(await kcal(p), antes, 'nada cambia sin aceptar');
    await ir(p, '/');
    await boton(p, 'Aceptar').click();
    await ir(p, '/plan');
    await p.getByText('Ajuste por tu peso').waitFor();
    const despues = await kcal(p);
    assert.ok(despues - antes >= 100 && despues - antes <= 150, `${antes} → ${despues}`);
    assert.equal(await p.getByTestId('Proteína').locator('dd').first().innerText(), prote, 'la proteína no cambia');
    assert.equal(await p.getByText('Propongo +').count(), 0);
    await guardado(p);
    await p.reload();
    await p.getByTestId('kcal').waitFor();
    assert.equal(await kcal(p), despues, 'se conserva al recargar');
    await ir(p, '/');
    await p.getByText('Aún no puedo opinar').waitFor();
    await foto(p, '19-esperando');
    await p.getByText('Cambios anteriores').click();
    await boton(p, 'Quitar los cambios').click();
    await ir(p, '/plan');
    await p.waitForFunction((k) => Number(document.querySelector('[data-testid=kcal]')?.innerText.replace(/[^\d]/g, '')) === k, antes);
    assert.deepEqual(errores, []);
  },
  async 'entrenos de Dominada y de Garmin'() {
    const { p, errores } = await abrir();
    await configurar(p);
    const dia = (k) => p.evaluate((n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, k);
    const [hoy, ayer] = [await dia(0), await dia(-1)];
    const buzon = (modo, valor) => p.evaluate(([m, v]) => new Promise((ok, mal) => {
      const q = indexedDB.open('suite');
      q.onerror = () => mal(q.error);
      q.onsuccess = () => {
        const t = q.result.transaction('buzon', m);
        const r = v.esquema ? t.objectStore('buzon').put(v, v.esquema) : t.objectStore('buzon').get(v);
        t.oncomplete = () => { q.result.close(); ok(r.result); };
      };
    }), [modo, valor]);
    // Ganando músculo no hay déficit, y a las otras apps no les llegan pesos ni calorías.
    await p.waitForTimeout(300);
    const semana = await buzon('readonly', 'plato.semana.v1');
    assert.equal(semana.datos.find((d) => d.fecha === hoy).deficit, false);
    assert.doesNotMatch(JSON.stringify(semana), /peso|kcal/i);

    // Dominada deja una sesión: Hoy avisa y nada cambia hasta aceptarla.
    await cargaHoy(p, 'Nada');
    const antes = await kcal(p);
    await buzon('readwrite', { esquema: 'dominada.carga.v1', origen: 'dominada', datos: [{ fecha: hoy, tipo: 'fuerza', estado: 'realizada', seriesEfectivas: 16, intensidad: 'dura' }] });
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await p.waitForTimeout(200);
    assert.equal(await kcal(p), antes);
    await ir(p, '/');
    await p.getByRole('link', { name: 'Entrenos por revisar' }).waitFor();
    await p.getByRole('link', { name: 'Entrenos por revisar' }).click();
    await p.getByText('50 min de fuerza, intensidad dura').waitFor();
    await p.getByRole('button', { name: 'Usar: Hoy' }).click();
    await p.getByText('Nada por revisar').waitFor();
    await boton(p, 'Deshacer').click();
    await p.getByRole('button', { name: 'Usar: Hoy' }).click();

    // El CSV de Garmin.
    const csv = `${CAPTURAS}/garmin.csv`;
    const abrirCsv = async (t) => { writeFileSync(csv, t); await p.getByLabel('Archivo de entrenos').setInputFiles(csv); };
    await abrirCsv('a,b\n1,2\n');
    await p.getByText('No reconozco ese archivo').waitFor();
    await abrirCsv(`Activity Type,Date,Title,Distance,Calories,Time\nRunning,${ayer} 08:00:00,"Rodaje, suave",9.37,"1,012",00:52:10\nRunning,${hoy} 08:00:00,X,5.00,390,00:28:00\nCycling,${ayer} 18:00:00,Bici,20,500,01:00:00\nRunning,2020-01-01 08:00:00,X,5,300,00:30:00\n`);
    await p.getByText('9,37 km', { exact: false }).waitFor();
    await p.getByText('1 actividad es de otro deporte', { exact: false }).waitFor();
    await sinDesborde(p, 'Entrenos');
    await p.waitForTimeout(400);
    await p.screenshot({ path: `${CAPTURAS}/31-entrenos.png` });
    await p.getByRole('heading', { name: 'Traer de Garmin' }).evaluate((e) => e.scrollIntoView());
    await foto(p, '32-garmin');
    await boton(p, 'Usar todos').click();
    await p.getByText('Nada por revisar').waitFor();
    await guardado(p);
    await p.reload();
    await p.getByText('Nada por revisar').waitFor();
    await ir(p, '/plan');
    await p.getByText('Gasto que marca tu reloj').waitFor();
    await p.getByText('50 min de fuerza, intensidad dura').waitFor();
    assert.ok(await kcal(p) > antes + 500);
    await ir(p, '/');
    assert.equal(await p.getByRole('link', { name: 'Entrenos por revisar' }).count(), 0);
    await p.getByRole('link', { name: 'Tu semana de entrenos' }).waitFor();
    assert.deepEqual(errores, []);
  },
  async 'con aviso de salud no hay déficit'() {
    const { p, errores } = await abrir();
    await configurar(p, { salud: true });
    await p.getByText('Marcaste una condición de salud.').first().waitFor();
    await p.getByText('No aplico déficit porque').waitFor();
    assert.equal(await p.getByText('Tu objetivo', { exact: true }).count(), 0);
    assert.deepEqual(errores, []);
  },
};

// Con Táper al lado (o en la web publicada): orden → menú → ¿cumple? → renegociar.
if (process.env.PLATO_URL || existsSync(path.join(TAPER, 'js/buzon.js'))) pruebas['con Táper: orden, menú, cumplimiento y precio'] = async () => {
  const { ctx, p, errores } = await abrir({ serviceWorkers: 'block' });
  ctx.setDefaultTimeout(15000);
  // Nada de la prueba sale a los servidores de Táper.
  await ctx.route((u) => u.origin !== new URL(BASE).origin, (r) => r.abort());
  await configurar(p, { alergenos: ['Lácteos'] });
  await p.getByRole('link', { name: 'Orden a Táper' }).click();
  await p.getByText('mínimo 26 g en comida y cena').waitFor();
  await foto(p, '20-orden');
  await boton(p, 'Enviar orden a Táper').click();
  await p.getByText('Falta la respuesta de Táper').waitFor();

  const t = await ctx.newPage();
  t.on('pageerror', (e) => errores.push(`Táper: ${e}`));
  await t.goto(new URL('../taper/', BASE).href);
  await t.waitForFunction('typeof R!=="undefined"&&R.length>0&&!document.getElementById("entry")');
  // Una casa sencilla: come y cena en casa cada día.
  await t.evaluate(`(()=>{const s=defaultState();s.onboarded=true;s.seenVersion=APP_VERSION;s.rateShown=todayISO();s.home.cp="08784";s.home.weekTpl=s.home.weekTpl.map(()=>({comida:"cocinar",cena:"cocinar"}));s.people[0].smallSet=true;S=mergeState(s);setPlanStart(todayISO(),null);ensureHorizon();save()})()`);
  const buzon = () => t.evaluate(`suiteTx("readonly",s=>s.get("taper.menu.v1"))`);
  /** Acepta en Táper la orden que haya y vuelve a Plato. */
  const aceptar = async (titulo, captura) => {
    await t.bringToFront();
    await t.reload();
    await t.getByRole('heading', { name: titulo }).waitFor();
    if (captura) await foto(t, `${captura}-taper-hoy`);
    await boton(t, 'Ver qué cambia').click();
    if (captura) { await t.waitForTimeout(400); await foto(t, `${captura}-taper-orden`); }
    await boton(t, 'Rehacer mi menú').click();
    await boton(t, 'Deshacer').waitFor();
    await t.waitForTimeout(1200); // el menú se deja en el buzón al rato de guardar
    await p.bringToFront();
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    return buzon();
  };
  const primero = await aceptar('Plato te dice qué necesitas comer', '21');
  await p.getByTestId('veredicto').waitFor();
  assert.ok(primero.datos.cumplimiento.comidas >= 26, `${primero.datos.cumplimiento.comidas} comidas`);
  assert.equal(primero.datos.cumplimiento.proteina, primero.datos.cumplimiento.comidas, 'todas llegan a la proteína mínima');
  assert.doesNotMatch(JSON.stringify(primero), /peso|weight/i);
  // Táper evita lo excluido, pero su menú es al azar y alguna vez se le cuela. Entonces Plato tiene que decirlo.
  const colados = primero.datos.cumplimiento.excluidos;
  if (colados) console.log(`      ATENCIÓN: Táper ha puesto ${colados} plato(s) con lácteos`);
  assert.ok(colados <= 1, `${colados} platos con lácteos`);
  await p.getByText(colados ? 'Hay platos con algo que no comes' : 'Nada de lo que no comes.', { exact: false }).first().waitFor();
  // Táper entiende los 14 nombres: encuentra todos los platos cuyos ingredientes declaran ese alérgeno.
  const sinVer = await t.evaluate(`(()=>{const n=${JSON.stringify({ gluten: 'gluten', lacteos: 'lácteos', huevo: 'huevo', pescado: 'pescado', crustaceos: 'crustáceos', moluscos: 'moluscos', frutos_cascara: 'frutos de cáscara', cacahuete: 'cacahuete', soja: 'soja', sesamo: 'sésamo', apio: 'apio', mostaza: 'mostaza', sulfitos: 'sulfitos', altramuces: 'altramuces' })};
    if(Object.keys(n).sort().join()!==Object.keys(ALLERGENS).sort().join())return ["otra lista de alérgenos"];
    return Object.entries(n).flatMap(([a,t])=>R.filter(r=>recipeAllergens(r).includes(a)&&!ordenExcluidos(r,[t]).length).map(r=>a+": "+r.id))})()`);
  assert.deepEqual(sinVer, []);
  await sinDesborde(p, 'Menú con Táper');
  const titular = await p.getByRole('heading', { name: /cumple/i }).first().innerText();
  await foto(p, '22-cumple');
  await p.getByRole('heading', { name: 'Día a día' }).evaluate((e) => e.scrollIntoView());
  await foto(p, '23-dias');

  // Los platos se ven en Táper; aquí solo si cumple. Lo comido y lo comprado llega solo.
  assert.equal(await p.getByRole('button', { name: /^Apuntar/ }).count(), 0);
  const conDatos = !!primero.datos.comido;
  if (!conDatos) console.log('      ATENCIÓN: este Táper aún no cuenta lo comido');
  else {
    await t.bringToFront();
    // El plan de la semana ya existía ayer: ayer se comió lo previsto y hoy por la mañana se hizo la compra.
    await t.evaluate(`(()=>{const a=addDays(todayISO(),-1),w=weekStartFor(a);if(!S.plans[w]){S.plans[w]={start:w,slots:{},small:{}};}S.plans[w].createdAt="2000-01-01";S.home.start=null;S.home.startedAt=0;
      const r=R.filter(x=>!x.small&&!x.cap);S.plans[w].slots[a+"|comida"]={recipe:r[0].id};S.plans[w].slots[a+"|cena"]={recipe:r[1].id};
      S.tickets=[{id:"t1",date:a,m:a.slice(0,7),list:"suelta",super:"mercadona",total:21.5,food:20,lines:[{food:true,amount:20,qty:1,desc:"ARROZ",name:"Arroz"}],checks:[]}];save()})()`);
    await t.waitForTimeout(1200);
    const comido = (await buzon()).datos;
    assert.ok(comido.comido.filter((c) => c.estado === 'comido').length >= 2, JSON.stringify(comido.comido));
    await p.bringToFront();
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await ir(p, '/');
    await p.getByText('Ayer, ¿comiste algo fuera del menú?').waitFor();
    await foto(p, '24-ayer');
    await boton(p, 'Nada más').click();
    await p.getByText('Ayer, ¿comiste algo fuera del menú?').waitFor({ state: 'detached' });
    await ir(p, '/datos');
    assert.match(await p.getByTestId('comida').innerText(), /de 1 días/);
    assert.match(await p.getByTestId('compra').innerText(), /1 producto, 20,00/);
    await sinDesborde(p, 'Mis datos con Táper');
  }
  await ir(p, '/plan');
  await p.getByRole('link', { name: 'Orden a Táper' }).evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await foto(p, '24-plan-taper');

  // Con muy poco dinero: pide más barato sin bajar la proteína, y al final lo reconoce.
  await ir(p, '/ajustes');
  await p.getByLabel('Presupuesto semanal').fill('15');
  await boton(p, 'Guardar cambios').click();
  await ir(p, '/plan');
  await p.getByRole('link', { name: 'Orden a Táper' }).click();
  await p.getByText('La orden se ha quedado antigua').waitFor();
  await boton(p, 'Actualizar orden').click();
  const justo = await aceptar('Plato te dice qué necesitas comer');
  console.log('      días que cumplen con 40 €:', titular);
  const costes = [primero.datos.coste_eur, justo.datos.coste_eur];
  for (let ronda = 2; ronda <= 3; ronda++) {
    await boton(p, 'Pedir un menú más barato').click();
    await p.getByText('Falta la respuesta de Táper').waitFor();
    const m = await aceptar('Plato te pide un menú más barato', ronda === 2 ? '25' : undefined);
    assert.equal(m.datos.cumplimiento.proteina, m.datos.cumplimiento.comidas, `ronda ${ronda}: la proteína mínima no se rompe`);
    costes.push(m.datos.coste_eur);
    await p.getByTestId('veredicto').waitFor();
    if (ronda === 2) await foto(p, '26-renegociar');
  }
  await p.getByText('no baja más sin quitarte proteína').waitFor();
  console.log('      coste de los 14 días por ronda:', costes.join(' → '));
  assert.ok(costes.at(-1) < costes[0], costes.join(' → '));

  // Por archivo: otro archivo no vale; el de Táper, sí.
  await p.getByText('¿La orden no aparece en Táper?').click();
  writeFileSync(`${CAPTURAS}/no-menu.json`, '{"esquema":"otra"}');
  await p.getByLabel('Menú de Táper').setInputFiles(`${CAPTURAS}/no-menu.json`);
  await p.getByText('El archivo no es un menú de Táper').waitFor();
  await t.bringToFront();
  await t.evaluate('tab="perfil";accOpen.add("plato");render()');
  await t.locator('[data-acc=plato]').evaluate((e) => e.scrollIntoView());
  await t.waitForTimeout(500);
  await foto(t, '27-taper-perfil');
  const [menu] = await Promise.all([t.waitForEvent('download'), boton(t, 'Guardar el menú en un archivo').click()]);
  await menu.saveAs(`${CAPTURAS}/menu.json`);
  await p.bringToFront();
  await p.getByLabel('Menú de Táper').setInputFiles(`${CAPTURAS}/menu.json`);
  await p.getByText('Menú recibido').waitFor();

  // Dejar de seguir a Plato retira el menú y devuelve la ración de antes.
  await t.bringToFront();
  t.once('dialog', (d) => d.accept());
  await boton(t, 'Dejar de seguir a Plato').click();
  await t.getByText('Táper ya no sigue a Plato').waitFor();
  await t.waitForTimeout(300);
  assert.equal(await buzon() ?? null, null);
  assert.equal(await t.evaluate('me().factor'), 1);
  // Bloquear lo de fuera y lo que ya no existe deja avisos en consola que aquí no importan.
  assert.deepEqual(errores.filter((e) => !/Failed to load resource/.test(e)), []);
};

// El asistente responde con tus datos, sin red, y solo cambia algo cuando lo aceptas.
pruebas['pregunta a Plato'] = async () => {
  const { ctx, p, errores } = await abrir({ serviceWorkers: 'block' });
  await configurar(p);
  const total = await kcal(p);
  await ir(p, '/');
  await p.getByRole('link', { name: 'Pregunta a Plato' }).click();
  await boton(p, '¿Qué ceno?').waitFor();
  await foto(p, '50-preguntar');
  const pedidas = [];
  await ctx.setOffline(true);
  p.on('request', (r) => pedidas.push(r.url()));
  const pregunta = async (t) => {
    await p.getByLabel('Tu pregunta').fill(t);
    await boton(p, 'Preguntar').click();
    const a = p.locator('article').first();
    await a.getByRole('heading', { name: t, exact: true }).waitFor();
    return a;
  };
  let a = await pregunta('¿Cuántas calorías me tocan hoy?');
  assert.match(await a.innerText(), new RegExp(`${total} kcal`));
  a = await pregunta('¿Qué tiempo hace?');
  await a.getByText('No lo he entendido', { exact: false }).waitFor();
  a = await pregunta('tengo mareos');
  assert.equal(await a.getByRole('button').count(), 0);

  // Agua: aceptar y deshacer.
  a = await pregunta('He bebido dos vasos de agua');
  await boton(a, 'Apuntar').click();
  await a.getByText('Aceptado').waitFor();
  assert.match(await (await pregunta('¿Cuánta agua llevo?')).innerText(), /llevas 0,5 l/);
  await boton(p, 'Deshacer').click();
  assert.match(await (await pregunta('¿Cuánta agua llevo hoy?')).innerText(), /llevas 0 l/);

  // Entreno: el objetivo no se mueve hasta aceptar.
  a = await pregunta('Hoy corro 12 km');
  assert.match(await (await pregunta('¿Cuántas calorías me tocan?')).innerText(), new RegExp(`${total} kcal`));
  await boton(p.locator('article').filter({ hasText: 'Hoy corro 12 km' }), 'Cambiar').click();
  assert.doesNotMatch(await (await pregunta('¿Cuántas calorías me tocan ahora?')).innerText(), new RegExp(`${total} kcal`));

  // Comida: sale el borrador de siempre, y se añade desde aquí.
  a = await pregunta('He comido 150 g de lentejas cocidas y una manzana');
  await a.getByRole('button', { name: /^Añadir/ }).last().click();
  await a.getByText('Aceptado').waitFor();
  assert.match(await (await pregunta('¿Qué he comido hoy?')).innerText(), /Lentejas cocidas, Manzana/);
  await sinDesborde(p, 'Preguntar');
  await p.waitForTimeout(4500);
  await foto(p, '51-preguntar-respuestas');
  a = await pregunta('¿Qué ceno?');
  await foto(p, '52-preguntar-ideas');
  await a.getByRole('button', { name: /^Añadir a/ }).first().click();
  await a.getByText('Aceptado').waitFor();
  assert.deepEqual(pedidas, [], 'preguntar no usa la red');
  await ctx.setOffline(false);

  // Volver conserva la conversación; Hoy ya tiene los cambios.
  await ir(p, '/plan');
  assert.notEqual(await kcal(p), total);
  await ir(p, '/');
  await p.getByRole('link', { name: 'Pregunta a Plato' }).click();
  await p.getByRole('heading', { name: '¿Qué ceno?' }).waitFor();
  assert.deepEqual(errores, []);
};

// Las cuatro apps: Zancada y Dominada cuentan sus entrenos, Plato ve el choque, Dominada aplaza la pierna y el menú se actualiza.
if (process.env.PLATO_URL || [DOMINADA, ZANCADA].every((d) => existsSync(path.join(d, 'js/suite.js')))) pruebas['coordina Dominada, Zancada y Táper'] = async () => {
  const { ctx, p, errores } = await abrir({ serviceWorkers: 'block' });
  ctx.setDefaultTimeout(10000);
  await configurar(p);
  const hoyKcal = await kcal(p);
  await p.getByRole('link', { name: 'Orden a Táper' }).click();
  await boton(p, 'Enviar orden a Táper').click();
  await p.getByText('Falta la respuesta de Táper').waitFor();
  const buzon = (k) => p.evaluate((clave) => new Promise((ok, mal) => {
    const q = indexedDB.open('suite');
    q.onerror = () => mal(q.error);
    q.onsuccess = () => { const g = q.result.transaction('buzon').objectStore('buzon').get(clave); g.onsuccess = () => { q.result.close(); ok(g.result); }; };
  }), k);
  const volver = async (x) => { await x.bringToFront(); await x.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await x.waitForTimeout(500); };

  // Zancada: tirada larga mañana. Dominada: hoy cuerpo completo, con pierna.
  const z = await ctx.newPage();
  z.on('pageerror', (e) => errores.push(`Zancada: ${e}`));
  await z.goto(new URL('../zancada/', BASE).href);
  await z.evaluate(`(()=>{const t=todayISO(),l=(dow(t)+1)%7,c={goal:{distKm:10,date:null},startDate:mondayOf(addDaysISO(t,-7)),days:[l,(l+2)%7,(l+4)%7].sort((a,b)=>a-b),longDay:l,level:{weeklyKm:25,longestKm:10,mark:null,easyPace:null},volume:{unit:"km",value:30},limits:{zones:[],noHills:false,noIntervals:false,notes:""},equipment:{watch:true,hr:false,track:false,treadmill:false}};S.config=c;S.plan=generatePlan(c);save();render()})()`);
  await z.waitForTimeout(600);
  const d = await ctx.newPage();
  d.on('pageerror', (e) => errores.push(`Dominada: ${e}`));
  await d.goto(new URL('../dominada/', BASE).href);
  const acc = (a) => d.locator(`[data-acc="${a}"]`).first().click();
  // El alta de Dominada gana pasos con las versiones: se avanza hasta el de los días.
  for (let i = 0; i < 5 && !(await d.locator('[data-dia]').count()); i++) { await acc('alta-sig'); await d.waitForTimeout(150); }
  const quiero = await d.evaluate(() => { const h = (new Date().getDay() + 6) % 7; return [h, (h + 2) % 7, (h + 4) % 7]; });
  for (let i = 0; i < 7; i++) {
    const b = d.locator(`[data-dia="${i}"]`);
    if ((await b.getAttribute('aria-pressed') === 'true') !== quiero.includes(i)) await b.click();
  }
  await acc('alta-sig');
  await acc('alta-fin');
  // Al terminar, la 6 abre Hoy y la 7 abre Plan.
  await d.locator('nav a[href="#hoy"]').click();
  await d.getByRole('heading', { name: 'Cuerpo completo A' }).waitFor();
  await d.waitForTimeout(500);

  // Plato propone, y al aceptar ve el choque.
  await volver(p);
  await ir(p, '/');
  await p.getByRole('link', { name: 'Entrenos por revisar' }).click();
  await boton(p, 'Usar todos').click();
  await p.getByText('Nada por revisar').waitFor();
  await p.getByText('Pierna el día antes de una tirada larga', { exact: false }).first().waitFor();
  await sinDesborde(p, 'Entrenos con las cuatro apps');
  await p.waitForTimeout(4500);
  await p.getByRole('heading', { name: 'Próximos siete días' }).evaluate((e) => e.scrollIntoView());
  await foto(p, '40-semana');
  await p.getByRole('heading', { name: 'Tu menú de Táper' }).evaluate((e) => e.scrollIntoView());
  await foto(p, '41-semana-abajo');
  const orden = await buzon('plato.orden.v1');
  await boton(p, 'Actualizar el menú').click();
  await p.getByRole('heading', { name: 'Tu menú de Táper' }).waitFor({ state: 'detached' });
  const nueva = await buzon('plato.orden.v1');
  assert.ok(nueva.datos.dias[1].hidratos_g > orden.datos.dias[1].hidratos_g + 50, 'la tirada larga de mañana llega al menú');
  assert.ok(nueva.datos.dias[0].kcal > hoyKcal, 'la fuerza de hoy también');

  // Dominada ofrece aplazar la pierna; al aceptar, el choque de hoy desaparece en Plato.
  await volver(d);
  await d.getByText('Mañana tienes tirada larga').waitFor();
  await foto(d, '42-dominada-aviso');
  await acc('sin-pierna');
  await d.getByText('Pierna aplazada').waitFor();
  assert.equal(await d.locator('.previa li').count(), 3);
  await foto(d, '43-dominada-sin-pierna');
  await d.waitForTimeout(400);
  const deHoy = (await buzon('dominada.carga.v1')).datos.find((x) => x.estado === 'planificada');
  assert.ok(!deHoy.grupos.includes('pierna'), 'hoy ya va sin pierna');
  await volver(p);
  const linea = (n) => p.locator('li', { has: p.getByText(n, { exact: true }) }).last();
  assert.doesNotMatch(await linea('Hoy').innerText(), /pierna/i);

  // En automático, una carrera apuntada en Zancada entra sola.
  await p.getByLabel('Cambiar mi plan sin preguntarme', { exact: false }).check();
  await z.bringToFront();
  await z.evaluate('S.log=cleanLog(S.log.concat({date:todayISO(),status:"done",km:7,min:42,realKm:true,realMin:true,feel:"plan",planned:null}));save();render()');
  await z.waitForTimeout(600);
  await foto(z, '44-zancada');
  await z.evaluate('currentTab="ajustes";render()');
  await z.getByRole('heading', { name: 'Plato' }).waitFor();
  await volver(p);
  await p.waitForFunction(() => /7 km suaves/.test(document.body.innerText));
  await p.getByText('Nada por revisar').waitFor();

  // También en automático, lo que cambies a mano se respeta.
  await ir(p, '/plan');
  await cargaHoy(p, 'Duro o series', '12');
  await volver(p);
  assert.match(await p.locator('header p').first().innerText(), /12 km/);
  // Lo que hacen las otras apps se ve en Mis datos.
  await ir(p, '/datos');
  assert.match(await p.getByTestId('deporte').innerText(), /7 km/);
  await ir(p, '/');
  await p.getByRole('link', { name: 'Tu semana de entrenos' }).click();

  // El mismo contenido, por archivo.
  const [archivo] = await Promise.all([z.waitForEvent('download'), boton(z, 'Descargar carreras para Plato').click()]);
  await archivo.saveAs(`${CAPTURAS}/zancada.json`);
  await p.getByLabel('Archivo de entrenos').setInputFiles(`${CAPTURAS}/zancada.json`);
  await p.getByText(/Leídos \d+ entrenos/).waitFor();
  assert.deepEqual(errores.filter((e) => !/Failed to load resource/.test(e)), []);
};

// Box-E: un entreno terminado llega a Plato, se acepta y suma una sola vez. De vuelta, Box-E avisa de la carrera.
if (process.env.PLATO_URL || existsSync(path.join(BOXE, 'js/datos/suite.js'))) pruebas['con Box-E: el boxeo cuenta y vuelve un consejo'] = async () => {
  const { ctx, p, errores } = await abrir({ serviceWorkers: 'block' });
  await configurar(p);
  await cargaHoy(p, 'Nada');
  const antes = await kcal(p);
  const volver = async (x) => { await x.bringToFront(); await x.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await x.waitForTimeout(500); };
  const b = await ctx.newPage();
  b.on('pageerror', (e) => errores.push(`Box-E: ${e}`));
  await b.goto(new URL('../Box-E/', BASE).href);
  // Sin alta ni esperas: se guarda la configuración y una sesión de saco ya terminada, con sus propias funciones.
  await b.evaluate(async () => {
    const [DB, E, { hoyISO }] = await Promise.all(['db', 'estado', 'fechas'].map((m) => import(new URL(`js/datos/${m}.js`, location.href).href)));
    await DB.guardar('estado', E.estadoInicial());
    await DB.guardarSesion({ id: 's1', version: 1, fecha: hoyISO(), inicio: new Date().toISOString(), disciplina: 'saco', plan: 'libre', nombre: 'Saco', previstos: 5, asaltos: [1, 2, 3, 4, 5].map((n) => ({ n, segundos: 180, completo: true })), segundosTrabajo: 900, segundosTotales: 1800, sensacion: 'duro', molestias: true });
  });
  await b.reload();
  await b.getByText('¿Qué entrenamos?').waitFor();
  await b.waitForTimeout(400);

  await volver(p);
  await ir(p, '/');
  await p.getByRole('link', { name: 'Entrenos por revisar' }).click();
  await p.getByText('30 min de boxeo (saco), intensidad dura').waitFor();
  await p.getByText('Recibo tus entrenos de Box-E.', { exact: false }).waitFor();
  await foto(p, '45-boxeo');
  await p.getByRole('button', { name: 'Usar: Hoy' }).click();
  await p.getByText('Nada por revisar').waitFor();
  await ir(p, '/plan');
  const con = await kcal(p);
  assert.ok(con > antes + 150 && con < antes + 350, `el boxeo suma lo justo: ${antes} → ${con}`);
  await volver(b);
  await volver(p);
  assert.equal(await kcal(p), con, 'no se cuenta dos veces');
  await ir(p, '/datos');
  assert.match(await p.getByTestId('deporte').innerText(), /Boxeo\s+1 sesión\s+30 min/);
  await ir(p, '/plan');
  await p.getByText('30 min de saco, intensidad dura', { exact: false }).waitFor();

  // A mano también, y ese mismo día ya hay carrera dura: Box-E lo dice.
  await cargaHoy(p, 'Duro o series', '10');
  await foto(p, '46-plan-boxeo');
  await volver(b);
  await b.getByText('Hoy tienes carrera dura', { exact: false }).waitFor();
  await foto(b, '47-boxe');
  await sinDesborde(b, 'Hoy de Box-E');

  await b.evaluate(() => { location.hash = 'ajustes'; });
  const [archivo] = await Promise.all([b.waitForEvent('download'), boton(b, 'Descargar entrenos para Plato').click()]);
  await archivo.saveAs(`${CAPTURAS}/boxe.json`);
  assert.doesNotMatch(readFileSync(`${CAPTURAS}/boxe.json`, 'utf8'), /molestias|sensacion/);
  await ir(p, '/entrenos');
  await p.getByLabel('Archivo de entrenos').setInputFiles(`${CAPTURAS}/boxe.json`);
  await p.getByText(/Leídos? \d+ entreno/).waitFor();
  assert.deepEqual(errores, []);
};

// La web de presentación: se ve bien, lleva a la app y el service worker no la confunde con ella.
pruebas['web de presentación'] = async () => {
  for (const [nombre, viewport] of [['movil', { width: 360, height: 740 }], ['ordenador', { width: 1280, height: 900 }]]) {
    const { ctx, p, errores } = await abrir({ viewport, isMobile: nombre === 'movil', deviceScaleFactor: 1 });
    const ajenas = [];
    ctx.on('request', (r) => { if (new URL(r.url()).origin !== new URL(BASE).origin) ajenas.push(r.url()); });
    await p.evaluate(() => navigator.serviceWorker.ready);
    for (const ruta of ['landing/', 'landing/index.html']) {
      await p.goto(BASE + ruta);
      await p.getByRole('heading', { level: 1, name: 'Tu nutricionista, en el móvil.' }).waitFor();
    }
    await p.getByRole('tab', { name: 'iPhone' }).click();
    await p.getByText('sin rellenar nada todavía').waitFor();
    // «Instalar» solo sale cuando el navegador lo ofrece.
    await p.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); window.__e = e; e.prompt = () => { window.__pedido = true; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); });
    const instalar = p.locator('#installBtn');
    if (!(await p.evaluate(() => document.getElementById('openBtn').classList.contains('ghost')))) assert.equal(await instalar.isVisible(), false);
    await p.evaluate(() => dispatchEvent(window.__e));
    await instalar.click();
    assert.equal(await p.evaluate(() => window.__pedido), true);
    await instalar.waitFor({ state: 'hidden' });
    // Se recorre entera para que carguen las imágenes y aparezcan los bloques.
    await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 300) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 60)); } });
    await p.evaluate(() => { for (const i of document.images) i.loading = 'eager'; });
    await p.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
    await sinDesborde(p, `web, ${nombre}`);
    await p.waitForTimeout(700);
    await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await p.screenshot({ path: `${CAPTURAS}/90-web-${nombre}.png`, fullPage: true });
    await p.getByRole('link', { name: 'Abrir Plato' }).click();
    await boton(p, 'Seguir').waitFor();
    assert.deepEqual(ajenas, [], 'la web no pide nada fuera');
    assert.deepEqual(errores, []);
  }
};

// El objetivo se desarrolla con Plato: con una frase o eligiendo, y la consulta lo sigue.
pruebas['objetivo combinado, señales y las tres pantallas'] = async () => {
  const { p, errores } = await abrir({ viewport: { width: 360, height: 740 } });
  await configurar(p);
  const normal = await kcal(p);
  const nav = (n) => p.getByRole('navigation').getByRole('link', { name: n, exact: true });
  assert.deepEqual(await p.getByRole('navigation').getByRole('link').allInnerTexts(), ['Consulta', 'Mis datos', 'Mi plan']);
  await nav('Consulta').click();
  await p.getByText('Semana 1 de 12').waitFor();
  await p.getByRole('link', { name: 'Ver o cambiar' }).click();
  await p.getByLabel('Cuéntame qué quieres conseguir').fill('Quiero estar ágil pero musculado, no muy musculado');
  await boton(p, 'Buscar mis metas en la frase').click();
  await p.getByTestId('propuesta').getByText('Ágil y con algo de músculo').waitFor();
  await sinDesborde(p, 'Objetivo');
  await p.waitForTimeout(4500);
  await p.screenshot({ path: `${CAPTURAS}/80-objetivo.png` });
  await p.getByTestId('propuesta').evaluate((e) => e.scrollIntoView());
  await foto(p, '81-propuesta');
  // Metas opuestas y más de tres.
  await p.getByRole('button', { name: /^Mantenerme/ }).click();
  await p.getByText('piden comer lo contrario').waitFor();
  await p.getByRole('button', { name: /^Ganar músculo/ }).click();
  await p.getByRole('button', { name: /^Ganar elasticidad/ }).click();
  await p.getByRole('button', { name: /^Ganar fuerza/ }).click();
  await p.getByText('Como mucho 3 a la vez').waitFor();
  await p.getByRole('button', { name: /^Ganar elasticidad/ }).click();
  await boton(p, 'Guardar objetivo').click();
  assert.equal(await p.getByTestId('objetivo').innerText(), 'Ágil y con algo de músculo');
  await boton(p, 'Agilidad 3 de 5').click();
  await p.getByTestId('revision').getByText('3 de 5: es el punto de partida', { exact: false }).waitFor();
  await sinDesborde(p, 'Consulta');
  await foto(p, '82-consulta');
  await p.getByTestId('revision').evaluate((e) => e.scrollIntoView());
  await foto(p, '83-revision');
  await nav('Mi plan').click();
  await p.getByText('para ganar algo de músculo y seguir ligero').waitFor();
  const suave = await kcal(p);
  assert.ok(suave < normal && suave > normal * 0.93, `${normal} → ${suave}`);
  await foto(p, '84-plan');
  await nav('Mis datos').click();
  await p.getByTestId('deporte').waitFor();
  await sinDesborde(p, 'Mis datos');
  await foto(p, '85-datos');
  await guardado(p);
  await p.reload();
  await nav('Consulta').click();
  assert.equal(await p.getByTestId('objetivo').innerText(), 'Ágil y con algo de músculo');
  assert.deepEqual(errores, []);
};

// SOLO=etiqueta repite solo los bloques cuyo nombre lo contiene.
const elegidas = Object.keys(pruebas).filter((n) => n.includes(process.env.SOLO ?? ''));
const res = await Promise.allSettled(elegidas.map((n) => pruebas[n]()));
res.forEach((r, i) => console.log(r.status === 'fulfilled' ? 'BIEN ' : 'FALLA', elegidas[i], r.reason?.stack ?? ''));
await chrome.close();
servidor.close();
process.exit(res.every((r) => r.status === 'fulfilled') ? 0 : 1);
