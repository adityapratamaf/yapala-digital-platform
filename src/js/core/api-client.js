/**
 * API client – satu-satunya pintu service ke adapter data.
 *
 *   UI → Service → apiClient.request(operation, payload) → Adapter
 *
 * Adapter wajib memiliki method: request(operation, payload) → Promise<envelope>.
 * - Tahap frontend : mock adapter (src/js/mocks/mock-adapter.js).
 * - Tahap backend  : adapter API ke Google Apps Script. Transport (fetch ke Web App URL
 *                    atau google.script.run) belum diputuskan – OQ-001. UI dan service
 *                    tidak perlu berubah saat adapter diganti.
 *
 * Nama operasi: "<resource>.<action>" (api-contract.md §2.5), mis. "current_user.get".
 */
import { ERROR_CODES, fail, isEnvelope } from './response.js';

export function createApiClient(adapter, { onError } = {}) {
  if (!adapter || typeof adapter.request !== 'function') {
    throw new Error('Adapter API tidak valid: method request(operation, payload) wajib ada.');
  }

  return {
    async request(operation, payload = {}) {
      let response;
      try {
        response = await adapter.request(operation, payload);
      } catch (error) {
        // OPEN QUESTION (OQ-LOG-001): pemetaan kegagalan jaringan/timeout belum diputuskan.
        // Sementara semua exception adapter diperlakukan sebagai SERVER_ERROR.
        console.error(`[api] ${operation} gagal:`, error);
        response = fail(ERROR_CODES.SERVER_ERROR);
      }

      if (!isEnvelope(response)) {
        console.error(`[api] ${operation} mengembalikan response yang tidak sesuai kontrak:`, response);
        response = fail(ERROR_CODES.SERVER_ERROR);
      }

      if (!response.success) onError?.(response, operation);
      return response;
    },
  };
}
