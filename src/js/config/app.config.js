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
   * Adapter data yang dipakai service.
   * 'mock' = tahap frontend. Adapter API ke Google Apps Script ditambahkan pada tahap
   * backend setelah OQ-001 (transport) diputuskan.
   */
  dataAdapter: 'mock',

  mock: {
    latency: { min: 250, max: 650 },
  },

  /** Halaman demo komponen hanya ada di mode development (D-027). */
  isDev: import.meta.env.DEV,

  defaultRoute: '/dashboard',
});
