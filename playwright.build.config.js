import { createConfig } from './playwright.config.js';

// Menjalankan test e2e terhadap hasil build single-file (dist/index.html)
// yang disajikan oleh `vite preview` – bentuk yang sama dengan yang di-upload ke GAS.
export default createConfig({
  baseURL: 'http://127.0.0.1:4173',
  webServerCommand: 'npm run build && npm run preview',
  port: 4173,
});
