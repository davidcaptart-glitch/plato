/// <reference types="vitest" />
import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const { version } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));

const listar = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? listar(path.join(dir, f.name)) : [path.join(dir, f.name)]));

/** Genera sw.js con la lista exacta de archivos y una versión que cambia si cambia cualquiera. */
function serviceWorker(): Plugin {
  return {
    name: 'plato-sw',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const plantilla = readFileSync(path.join(root, 'scripts/sw.js'), 'utf8');
      const hash = createHash('sha256').update(plantilla);
      const archivos: string[] = [];
      for (const nombre of Object.keys(bundle).sort()) {
        const f = bundle[nombre];
        hash.update(nombre).update(f.type === 'chunk' ? f.code : f.source);
        archivos.push(`./${nombre}`);
      }
      const publico = path.join(root, 'public');
      for (const ruta of listar(publico).sort()) {
        hash.update(readFileSync(ruta));
        archivos.push(`./${path.relative(publico, ruta).split(path.sep).join('/')}`);
      }
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: plantilla.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('= __ARCHIVOS__', `= ${JSON.stringify([...new Set(archivos)])}`),
      });
    },
  };
}

export default defineConfig({
  root,
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [react(), serviceWorker()],
  resolve: { alias: { '@': path.join(root, 'src') } },
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 1500 },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
