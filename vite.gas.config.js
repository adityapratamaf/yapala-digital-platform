import { defineConfig } from 'vite';

// D-061: bundle logika backend (src/gas/server/index.js) menjadi dist/gas/Server.js berformat IIFE.
// Hasilnya mendefinisikan global `YDP` yang dipakai Code.js & Setup.js di Google Apps Script.
export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist/gas',
    emptyOutDir: false,
    minify: false,
    target: 'es2019',
    lib: {
      entry: 'src/gas/server/index.js',
      name: 'YDP',
      formats: ['iife'],
      fileName: () => 'Server.js',
    },
  },
});
