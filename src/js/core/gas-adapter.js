/**
 * Adapter data ke backend Google Apps Script lewat google.script.run (OQ-001 → D-061).
 * Kontrak sama dengan mock adapter: request(operation, payload) → Promise<envelope>.
 * Payload & response dikirim sebagai JSON string agar tipe data tidak berubah di perjalanan.
 */

/** true bila halaman berjalan di dalam web app Apps Script. */
export function isGasRuntime(win = globalThis) {
  return Boolean(win.google && win.google.script && win.google.script.run);
}

export function createGasAdapter(win = globalThis) {
  return {
    request(operation, payload = {}) {
      return new Promise((resolve, reject) => {
        win.google.script.run
          .withSuccessHandler((json) => {
            try {
              resolve(typeof json === 'string' ? JSON.parse(json) : json);
            } catch (error) {
              reject(error);
            }
          })
          // Kegagalan transport/eksekusi → api-client memetakannya ke SERVER_ERROR (OQ-LOG-001).
          .withFailureHandler((error) => reject(error instanceof Error ? error : new Error(String(error))))
          .api(operation, JSON.stringify(payload ?? {}));
      });
    },
  };
}
