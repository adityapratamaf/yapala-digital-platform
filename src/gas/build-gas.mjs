/**
 * Menyusun folder deploy Apps Script: dist/gas/  (rootDir clasp, D-061)
 *   index.html       ← dist/index.html (build frontend single-file)
 *   Server.js        ← bundle src/gas/server/index.js (dibuat vite.gas.config.js)
 *   Code.js, Setup.js, appsscript.json ← disalin dari src/gas/
 * File ini (build-gas.mjs) dan folder server/ TIDAK ikut dikirim ke Apps Script.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..');
const out = join(root, 'dist', 'gas');

mkdirSync(out, { recursive: true });

const frontend = join(root, 'dist', 'index.html');
if (!existsSync(frontend)) {
  console.error('dist/index.html tidak ditemukan. Jalankan `vite build` terlebih dahulu.');
  process.exit(1);
}
if (!existsSync(join(out, 'Server.js'))) {
  console.error('dist/gas/Server.js tidak ditemukan. Jalankan `vite build --config vite.gas.config.js` terlebih dahulu.');
  process.exit(1);
}

copyFileSync(frontend, join(out, 'index.html'));
const copied = ['index.html', 'Server.js'];
for (const file of readdirSync(here)) {
  if (file.endsWith('.js') || file === 'appsscript.json') {
    copyFileSync(join(here, file), join(out, file));
    copied.push(file);
  }
}
console.log(`dist/gas siap untuk clasp push: ${copied.join(', ')}`);
