// Prueba completa en Chrome con tamaño de móvil: npm run build && npm run e2e
// Con PLATO_URL=https://… prueba una web ya publicada.
// Sirve dist/ bajo /plato/, igual que GitHub Pages. Cada bloque usa un navegador limpio y corren a la vez.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const CAPTURAS = 'scripts/capturas';
mkdirSync(CAPTURAS, { recursive: true });
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8' };
const servidor = createServer((req, res) => {
  const ruta = new URL(req.url, 'http://x').pathname;
  try {
    if (!ruta.startsWith('/plato/')) throw 0;
    const archivo = path.join('dist', ruta.slice(7) || 'index.html');
    const datos = readFileSync(archivo);
    res.writeHead(200, { 'content-type': TIPOS[path.extname(archivo)] ?? 'application/octet-stream' }).end(datos);
  } catch {
    res.writeHead(404).end('404');
  }
});
await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
const BASE = process.env.PLATO_URL ?? `http://localhost:${servidor.address().port}/plato/`;
const chrome = await chromium.launch({ channel: 'chrome' });

async function abrir() {
  const ctx = await chrome.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  ctx.setDefaultTimeout(5000);
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', (e) => errores.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
  await p.goto(BASE);
  return { ctx, p, errores };
}
const foto = (p, n) => p.screenshot({ path: `${CAPTURAS}/${n}.png` });
const boton = (p, n, exact = true) => p.getByRole('button', { name: n, exact });
const sinDesborde = async (p, donde) =>
  assert.ok(await p.evaluate(() => { const m = document.getElementById('main-scroll') ?? document.documentElement; return m.scrollWidth <= m.clientWidth; }), `se desborda a lo ancho: ${donde}`);

async function configurar(p, { capturas = false, salud = false } = {}) {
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
  await p.getByText('Elige qué buscas.').waitFor();
  await p.getByText(salud ? 'Perder grasa' : 'Ganar músculo', { exact: true }).click();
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
  if (capturas) await foto(p, '5-cocina');
  await boton(p, 'Ver qué como hoy').click();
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
    await p.reload();
    await p.getByTestId('kcal').waitFor();
    assert.equal(await kcal(p), duro, 'se conserva al recargar');
    assert.deepEqual(errores, []);
  },
  async 'registrar comida, peso, copia y borrado'() {
    const { p, errores } = await abrir();
    await configurar(p);
    await p.getByRole('link', { name: 'Registrar comida' }).click();
    await boton(p, 'Añadir alimento a Comida').click();
    await p.getByPlaceholder('Buscar en tus alimentos…').fill('Lentejas');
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
      await p.getByRole('link', { name: 'Registrar' }).click();
      await p.getByRole('link', { name: enlace }).click();
      await p.getByRole('heading', { name: titulo, exact: true }).waitFor();
      await sinDesborde(p, titulo);
    }
    await p.getByRole('link', { name: 'Hoy' }).click();
    await p.getByText('registrados').first().waitFor();
    assert.ok(!(await p.getByText('0,00 € de 40,00 €').count()), 'el coste cuenta en el presupuesto');

    const antes = await kcal(p);
    await p.getByRole('link', { name: 'Progreso' }).click();
    await boton(p, 'Anotar').click();
    await p.getByLabel('Peso en kilos').fill('80');
    await boton(p, 'Guardar').click();
    await p.getByText('80 kg', { exact: true }).first().waitFor();
    await sinDesborde(p, 'Progreso');
    await foto(p, '10-progreso');
    await p.getByRole('link', { name: 'Hoy' }).click();
    await p.waitForFunction((k) => Number(document.querySelector('[data-testid=kcal]')?.innerText.replace(/[^\d]/g, '')) > k, antes);

    await p.getByRole('link', { name: 'Ajustes' }).click();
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
    await p.getByTestId('kcal').waitFor();
    assert.ok((await kcal(p)) > antes, 'recupera perfil y peso');
    assert.deepEqual(errores, []);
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
    await p.reload();
    await p.getByTestId('kcal').waitFor();
    assert.equal(await kcal(p), k);
    await cargaHoy(p, 'Duro o series', '12');
    await p.getByRole('link', { name: 'Registrar', exact: true }).click();
    await foto(p, '12-sin-conexion');
    await ctx.setOffline(false);
    // Lo que hace hoy Táper al actualizarse: borrar las cachés de las demás apps.
    await p.evaluate(async () => { for (const x of await caches.keys()) await caches.delete(x); });
    await p.reload();
    await p.waitForFunction(async (n) => {
      const x = (await caches.keys()).find((y) => y.startsWith('plato-'));
      return x && (await (await caches.open(x)).keys()).length === n;
    }, total);
    await ctx.setOffline(true);
    await p.goto(BASE);
    await p.getByTestId('kcal').waitFor();
    assert.deepEqual(errores, []);
  },
  async 'con aviso de salud no hay déficit'() {
    const { p, errores } = await abrir();
    await configurar(p, { salud: true });
    await p.getByText('Marcaste una condición de salud.').waitFor();
    await p.getByText('No aplico déficit porque').waitFor();
    assert.equal(await p.getByText('Tu objetivo', { exact: true }).count(), 0);
    assert.deepEqual(errores, []);
  },
};

const res = await Promise.allSettled(Object.values(pruebas).map((f) => f()));
res.forEach((r, i) => console.log(r.status === 'fulfilled' ? 'BIEN ' : 'FALLA', Object.keys(pruebas)[i], r.reason?.stack ?? ''));
await chrome.close();
servidor.close();
process.exit(res.every((r) => r.status === 'fulfilled') ? 0 : 1);
