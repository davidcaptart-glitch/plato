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
const APPS = { '/plato/': 'dist', '/taper/': TAPER };
const servidor = createServer((req, res) => {
  const ruta = new URL(req.url, 'http://x').pathname;
  try {
    // Táper se sirve al lado, como en GitHub Pages, para probar las dos apps juntas.
    const app = Object.keys(APPS).find((a) => ruta.startsWith(a));
    if (!app) throw 0;
    const archivo = path.join(APPS[app], decodeURIComponent(ruta.slice(app.length)) || 'index.html');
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
    await guardado(p);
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

    // Favorito, y repetir el día anterior desde mañana.
    await p.getByRole('link', { name: 'Registrar', exact: true }).click();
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
    await p.getByRole('link', { name: 'Hoy' }).click();
    await boton(p, 'Hambre 2 de 5').click();
    await boton(p, 'Energía 4 de 5').click();
    await p.locator('[aria-label="Hambre 2 de 5"][aria-pressed=true]').waitFor();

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
    assert.equal(copia.plan.favoritos.length, 1);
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
    await guardado(p);
    await p.reload();
    await p.getByTestId('kcal').waitFor();
    assert.equal(await kcal(p), k);
    await cargaHoy(p, 'Duro o series', '12');
    await p.getByRole('link', { name: 'Registrar', exact: true }).click();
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
    await p.getByTestId('kcal').waitFor();
    assert.deepEqual(errores, []);
  },
  async 'tres semanas estancado: propone, explica, y solo cambia si aceptas'() {
    const { p, errores } = await abrir();
    await configurar(p);
    // Copia con 21 días comiendo lo pedido y el peso plano, sin entreno para que el objetivo sea fijo.
    await p.getByRole('link', { name: 'Ajustes' }).click();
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
    const antes = await kcal(p);
    const prote = await p.getByTestId('Proteína').locator('dd').first().innerText();
    await sinDesborde(p, 'Hoy con propuesta');
    await p.screenshot({ path: `${CAPTURAS}/14-propuesta.png` });
    await p.getByRole('link', { name: 'Progreso' }).click();
    await p.getByText('Gasto medio real').waitFor();
    assert.equal(await p.getByText('Días con la proteína cumplida').count(), 1);
    await sinDesborde(p, 'Progreso con datos');
    await foto(p, '15-revision');
    for (const [titulo, n] of [['Día medio frente al objetivo', '16-adherencia'], ['Pesajes', '17-peso'], ['Hambre y energía', '18-coste']]) {
      await p.getByText(titulo).first().evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await p.waitForTimeout(300);
      await foto(p, n);
    }
    await p.getByRole('link', { name: 'Hoy' }).click();
    assert.equal(await kcal(p), antes, 'nada cambia sin aceptar');
    await boton(p, 'Aceptar').click();
    await p.getByText('Ajuste por tu peso').waitFor();
    const despues = await kcal(p);
    assert.ok(despues - antes >= 100 && despues - antes <= 150, `${antes} → ${despues}`);
    assert.equal(await p.getByTestId('Proteína').locator('dd').first().innerText(), prote, 'la proteína no cambia');
    assert.equal(await p.getByText('Propongo +').count(), 0);
    await guardado(p);
    await p.reload();
    await p.getByTestId('kcal').waitFor();
    assert.equal(await kcal(p), despues, 'se conserva al recargar');
    await p.getByRole('link', { name: 'Progreso' }).click();
    await p.getByText('Aún no puedo opinar').waitFor();
    await foto(p, '19-esperando');
    await p.getByText('Cambios anteriores').click();
    await boton(p, 'Quitar los cambios').click();
    await p.getByRole('link', { name: 'Hoy' }).click();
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
    // Ganando músculo no hay déficit, y a Dominada no le llega nada más.
    const energia = await buzon('readonly', 'plato.energia.v1');
    assert.deepEqual(energia.datos[0], { fecha: hoy, deficit: false });
    assert.doesNotMatch(JSON.stringify(energia), /peso|kcal/i);

    // Dominada deja una sesión: Hoy avisa y nada cambia hasta aceptarla.
    await cargaHoy(p, 'Nada');
    const antes = await kcal(p);
    await buzon('readwrite', { esquema: 'dominada.carga.v1', origen: 'dominada', datos: [{ fecha: hoy, tipo: 'fuerza', estado: 'realizada', seriesEfectivas: 16, intensidad: 'dura' }] });
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await p.getByRole('link', { name: 'Entrenos por revisar' }).waitFor();
    assert.equal(await kcal(p), antes);
    await foto(p, '30-hoy-aviso');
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
    await p.getByRole('link', { name: 'Hoy', exact: true }).last().click();
    await p.getByText('Gasto que marca tu reloj').waitFor();
    await p.getByText('50 min de fuerza, intensidad dura').waitFor();
    assert.ok(await kcal(p) > antes + 500);
    assert.equal(await p.getByRole('link', { name: 'Entrenos por revisar' }).count(), 0);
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

// Con Táper al lado (o en la web publicada): orden → menú → ¿cumple? → renegociar.
if (process.env.PLATO_URL || existsSync(path.join(TAPER, 'js/buzon.js'))) pruebas['con Táper: orden, menú, cumplimiento y precio'] = async () => {
  const { ctx, p, errores } = await abrir({ serviceWorkers: 'block' });
  ctx.setDefaultTimeout(15000);
  // Nada de la prueba sale a los servidores de Táper.
  await ctx.route((u) => u.origin !== new URL(BASE).origin, (r) => r.abort());
  await configurar(p);
  await p.getByRole('link', { name: 'Menú con Táper' }).click();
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
  await sinDesborde(p, 'Menú con Táper');
  const titular = await p.getByRole('heading', { name: /cumple/i }).first().innerText();
  await foto(p, '22-cumple');
  await p.getByRole('heading', { name: 'Día a día' }).evaluate((e) => e.scrollIntoView());
  await foto(p, '23-dias');

  // Un plato del menú va al diario con sus números.
  await p.getByRole('button', { name: /^Apuntar: / }).first().click();
  await p.getByRole('button', { name: /^Apuntado: / }).first().waitFor();
  await p.getByRole('link', { name: 'Hoy', exact: true }).last().click();
  await p.getByRole('link', { name: 'Hoy en Táper' }).waitFor();
  await p.getByRole('heading', { name: 'Esta semana' }).evaluate((e) => e.scrollIntoView());
  await foto(p, '24-hoy-taper');

  // Con muy poco dinero: pide más barato sin bajar la proteína, y al final lo reconoce.
  await p.getByRole('link', { name: 'Ajustes' }).click();
  await p.getByLabel('Presupuesto semanal').fill('15');
  await boton(p, 'Guardar cambios').click();
  await p.getByRole('link', { name: 'Hoy', exact: true }).click();
  await p.getByRole('link', { name: /Menú con Táper|Hoy en Táper/ }).click();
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

const res = await Promise.allSettled(Object.values(pruebas).map((f) => f()));
res.forEach((r, i) => console.log(r.status === 'fulfilled' ? 'BIEN ' : 'FALLA', Object.keys(pruebas)[i], r.reason?.stack ?? ''));
await chrome.close();
servidor.close();
process.exit(res.every((r) => r.status === 'fulfilled') ? 0 : 1);
