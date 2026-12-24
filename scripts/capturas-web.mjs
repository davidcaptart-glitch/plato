// Capturas de la web de presentación, con una persona inventada: npm run build && node scripts/capturas-web.mjs
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const servidor = createServer((req, res) => {
  try {
    const f = path.join('dist', decodeURIComponent(new URL(req.url, 'http://x').pathname));
    const archivo = /[\\/]$/.test(f) ? path.join(f, 'index.html') : f;
    res.writeHead(200, { 'content-type': TIPOS[path.extname(archivo)] ?? 'application/octet-stream' }).end(readFileSync(archivo));
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
const BASE = `http://localhost:${servidor.address().port}/`;
const DESTINO = 'public/landing/img';
const chrome = await chromium.launch({ channel: 'chrome' });
const ctx = await chrome.newContext({ viewport: { width: 360, height: 730 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-ES', timezoneId: 'Europe/Madrid', serviceWorkers: 'block' });
ctx.setDefaultTimeout(8000);
const p = await ctx.newPage();
// Martes 12 de enero de 2027, por la tarde.
const AHORA = new Date('2027-01-12T19:30:00+01:00');
await p.clock.install({ time: AHORA });

const dia = (n) => new Date(AHORA.getTime() - n * 864e5);
const clave = (d) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
const nada = { running: null, fuerza: null };
const corre = (tipo, km) => ({ running: { tipo, km }, fuerza: null });
const pesas = { running: null, fuerza: { minutos: 60, intensidad: 'media' } };
const semana = [pesas, corre('suave', 8), nada, corre('duro', 7), pesas, nada, corre('larga', 14)];
const apunta = (n, mealType, name, g, [calories, protein, carbs, fat, fiber], price) => ({
  id: `${n}-${mealType}-${name}`, day: clave(dia(n)), mealType, position: 1, createdAt: dia(n).getTime(),
  item: { id: `${n}-${mealType}-${name}`, foodId: '', name, servingSize: g, servingUnit: 'g', calories, protein, carbs, fat, fiber, sugar: 0, sodium: 0, price, currency: 'EUR' },
});
const entries = [
  apunta(0, 'breakfast', 'Avena con yogur y plátano', 350, [520, 28, 82, 9, 10], 0.9),
  apunta(0, 'lunch', 'Arroz con pollo y verduras', 520, [790, 52, 104, 17, 9], 2.6),
  apunta(0, 'snack', 'Bocadillo de pavo', 160, [330, 21, 45, 6, 4], 1.1),
];
// Tres semanas cerca del objetivo, con días mejores y peores.
const KCAL = [2700, 2850, 2400, 2870, 2700, 2380, 3450];
for (let n = 1; n <= 21; n++) {
  const k = KCAL[(dia(n).getDay() + 6) % 7] * (1 + [0.02, -0.05, 0.04, -0.14, 0.01][n % 5]);
  entries.push(apunta(n, 'lunch', 'Comida del día', 900, [Math.round(k), 138 + (n % 4) * 4, Math.round((k - 560 - 720) / 4), 80, 32], 5.4));
}
const weights = Array.from({ length: 22 }, (_, n) => ({ id: `p${n}`, weight: Math.round((75.4 - n * 0.012 + [0.2, -0.2, 0.1][n % 3]) * 10) / 10, date: dia(n).getTime() - 12 * 36e5 }));

await p.goto(BASE);
await p.getByRole('button', { name: 'Seguir', exact: true }).waitFor();
const plan = {
  perfil: { objetivo: 'musculo', metas: ['agilidad', 'musculo'], metaDesde: clave(dia(36)), sexo: 'hombre', nacimiento: '1990-06-15', alturaCm: 178, pesoKg: 75, presupuestoSemana: 0, excluidos: [], alergenos: [], minutosCocina: 20, diasTaper: [], avisoSalud: false },
  semana, agua: { [clave(AHORA)]: 1250 }, desde: clave(dia(36)),
  cintura: { [clave(dia(28))]: 84, [clave(dia(1))]: 83.5 },
  sensaciones: { [clave(dia(33))]: { agilidad: 3 }, [clave(dia(12))]: { agilidad: 3 }, [clave(dia(3))]: { agilidad: 4, energia: 4, hambre: 2 } },
};
await p.goto(`${BASE}#/import`);
await p.locator('input[type=file]').setInputFiles({ name: 'copia.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'plato-copia', version: Number(process.env.COPIA ?? 1), foods: [], meals: [], entries, weights, recent: [], plan })) });
await p.getByRole('button', { name: 'Recuperar copia' }).click();
await p.getByTestId('objetivo').waitFor();
// Lo que dejan Dominada y Zancada en el buzón: cuatro semanas entrenando.
const fuerza = [24, 21, 17, 14, 10, 7, 3, 0].map((n, i) => ({ fecha: clave(dia(n)), tipo: 'fuerza', estado: 'realizada', seriesEfectivas: 16, intensidad: 'media', minutos: 60, marcas: [{ cadena: 'tiron_v', nombre: 'Tirón vertical', nivel: 3 + i * 0.08 }, { cadena: 'empuje_h', nombre: 'Empuje horizontal', nivel: 4 + i * 0.06 }] }));
const carreras = [[27, 8, 46.2], [23, 14, 82], [20, 8, 46], [16, 14, 81.5], [13, 8, 45.4], [9, 14, 80], [6, 8, 45], [2, 14, 79.4]].map(([n, km, min]) => ({ fecha: clave(dia(n)), estado: 'realizada', tipo: km > 10 ? 'tirada_larga' : 'rodaje', intensidad: km > 10 ? 'media' : 'suave', km, min }));
await p.evaluate((docs) => new Promise((ok, mal) => {
  const q = indexedDB.open('suite');
  q.onerror = () => mal(q.error);
  q.onsuccess = () => { const t = q.result.transaction('buzon', 'readwrite'); docs.forEach((d) => t.objectStore('buzon').put(d, d.esquema)); t.oncomplete = () => { q.result.close(); ok(); }; };
}), [['dominada', fuerza], ['zancada', carreras]].map(([origen, datos]) => ({ esquema: `${origen}.carga.v1`, origen, generado: AHORA.toISOString(), datos })));
await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
await p.waitForTimeout(500);
const ir = async (ruta) => { await p.evaluate((r) => { location.hash = r; }, ruta); await p.waitForTimeout(300); };

const guardar = async (nombre) => {
  await p.waitForTimeout(400);
  const png = (await p.screenshot()).toString('base64');
  const webp = await p.evaluate(async (b) => {
    const i = new Image();
    i.src = `data:image/png;base64,${b}`;
    await i.decode();
    const c = document.createElement('canvas');
    c.width = i.width; c.height = i.height;
    c.getContext('2d').drawImage(i, 0, 0);
    return c.toDataURL('image/webp', 0.86).split(',')[1];
  }, png);
  writeFileSync(`${DESTINO}/${nombre}.webp`, Buffer.from(webp, 'base64'));
};
const arriba = (l) => l.evaluate((e) => { const m = document.getElementById('main-scroll'); m.scrollTop += e.getBoundingClientRect().top - 14; });
// Lo que ya se ha avisado no debe tapar nada.
await p.addStyleTag({ content: '[data-sonner-toaster]{display:none!important}' });
await guardar('consulta');
await arriba(p.getByTestId('revision'));
await guardar('revision');
await ir('/plan');
await guardar('plan');
await ir('/datos');
await arriba(p.getByRole('heading', { name: /^Deporte/ }));
await guardar('datos');
await ir('/objetivo');
await arriba(p.getByText('Tus metas, hasta 3'));
await guardar('objetivo');

// Imagen para compartir el enlace: la portada, a 1200 × 630.
const q = await chrome.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
await q.route('**/img/consulta.webp', (r) => r.fulfill({ path: `${DESTINO}/consulta.webp` }));
await q.goto(`${BASE}landing/`);
await q.addStyleTag({ content: '.top,.ejem,.ctas{display:none!important}.hero{padding-top:70px!important;align-items:start!important}.hero>div:first-child{padding-top:70px}.chips{margin-top:28px}' });
await q.waitForTimeout(500);
await q.screenshot({ path: `${DESTINO}/compartir.png` });
await chrome.close();
servidor.close();
