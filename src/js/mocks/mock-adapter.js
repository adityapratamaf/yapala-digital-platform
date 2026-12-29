/**
 * Mock adapter (api-contract.md §4).
 * - Mengembalikan envelope yang sama persis dengan kontrak.
 * - Data disimpan di memory selama sesi; BUKAN persistence (hilang saat reload).
 * - Mensimulasikan latency agar loading state terlihat.
 * - Dapat dipaksa mengembalikan error tertentu untuk menguji state UI (setScenario).
 * - Payload dan response di-clone agar UI tidak dapat memutasi data mock (meniru jaringan).
 *
 * Handler: (payload, ctx) → envelope | Promise<envelope>
 */
import { ERROR_CODES, fail } from '../core/response.js';
import { deepClone, sleep } from '../core/utils.js';

export function createMockAdapter({ handlers = {}, latency = { min: 250, max: 650 }, context = {} } = {}) {
  const registry = { ...handlers };
  let scenario = null; // { operation: string | '*', code, message?, errors? }
  let currentLatency = latency;

  function delay() {
    const { min, max } = currentLatency;
    if (!max) return Promise.resolve();
    return sleep(min + Math.random() * (max - min));
  }

  return {
    async request(operation, payload = {}) {
      await delay();

      if (scenario && (scenario.operation === '*' || scenario.operation === operation)) {
        return fail(scenario.code, scenario.message, scenario.errors);
      }

      const handler = registry[operation];
      if (!handler) {
        return fail(ERROR_CODES.SERVER_ERROR, `Operasi "${operation}" belum tersedia di mock service.`);
      }
      // context (mis. user simulasi) meniru informasi sesi yang di backend diambil dari autentikasi.
      const response = await handler(deepClone(payload), { ...context, operation });
      return deepClone(response);
    },

    /** Daftarkan handler tambahan (mis. per module). */
    register(newHandlers) {
      Object.assign(registry, newHandlers);
    },

    /** Paksa error untuk pengujian UI. null = normal. */
    setScenario(next) {
      scenario = next;
    },
    getScenario() {
      return scenario;
    },
    setLatency(next) {
      currentLatency = next;
    },
  };
}
