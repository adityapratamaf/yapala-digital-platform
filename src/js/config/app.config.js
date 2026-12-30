/**
 * Konfigurasi aplikasi. Tidak boleh berisi credential atau secret.
 */
export const appConfig = Object.freeze({
  appName: 'YAPALA Digital Platform',
  appShortName: 'YDP',
  orgName: 'YAPALA',
  orgTagline: 'Pecinta Alam',
  /** Teks di bawah logo sidebar (D-049). */
  brandSubtitle: 'Digital Platform',

  /**
   * Adapter data yang dipakai service (D-061):
   * 'auto' = otomatis saat runtime → 'gas' bila berjalan di web app Apps Script
   *          (google.script.run tersedia), selain itu 'mock' (npm run dev / preview).
   * Bisa dipaksa 'mock' atau 'gas' untuk keperluan khusus.
   */
  dataAdapter: 'auto',

  mock: {
    latency: { min: 250, max: 650 },
  },

  /** Halaman demo komponen hanya ada di mode development (D-027). */
  isDev: import.meta.env.DEV,

  defaultRoute: '/dashboard',
});
