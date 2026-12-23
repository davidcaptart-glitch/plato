// Genera los PNG del icono a partir de public/icons/plato.svg: node scripts/iconos.mjs
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
const svg = readFileSync('public/icons/plato.svg', 'utf8');
const b = await chromium.launch({ channel: 'chrome' });
for (const [nombre, lado, radio] of [['icon-180', 180, 0], ['icon-192', 192, 22], ['icon-512', 512, 22], ['icon-maskable-512', 512, 0]]) {
  const p = await b.newPage({ viewport: { width: lado, height: lado } });
  await p.setContent(`<style>*{margin:0}svg{display:block;width:100vw;height:100vh;border-radius:${radio}%}</style>${svg}`);
  await p.screenshot({ path: `public/icons/${nombre}.png`, omitBackground: true });
}
await b.close();
