import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));

// D-017: seluruh source code berada di src/ (Vite root = src).
// D-021: build menghasilkan satu file dist/index.html agar dapat disajikan oleh
//        Google Apps Script HtmlService (JS, CSS, dan font di-inline).
export default defineConfig({
  root: 'src',
  publicDir: 'public',
  plugins: [tailwindcss(), viteSingleFile()],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true,
  },
  test: {
    root: projectRoot,
    include: ['tests/unit/**/*.test.js'],
    environment: 'node',
  },
});
