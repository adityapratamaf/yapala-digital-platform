/**
 * Instance API client yang dipakai seluruh service.
 * Pemilihan adapter berdasarkan appConfig.dataAdapter – UI tidak pernah memilih adapter.
 * D-061: 'auto' → backend GAS bila berjalan di Apps Script, mock bila lokal.
 */
import { appConfig } from '../config/app.config.js';
import { createApiClient } from '../core/api-client.js';
import { createGasAdapter, isGasRuntime } from '../core/gas-adapter.js';
import { createMockAdapter } from '../mocks/mock-adapter.js';
import { mockContext, mockHandlers } from '../mocks/index.js';

export function resolveAdapterName(setting = appConfig.dataAdapter) {
  if (setting === 'auto') return isGasRuntime() ? 'gas' : 'mock';
  return setting;
}

function createAdapter() {
  const name = resolveAdapterName();
  switch (name) {
    case 'mock':
      return createMockAdapter({ handlers: mockHandlers, latency: appConfig.mock.latency, context: mockContext });
    case 'gas':
      return createGasAdapter();
    default:
      throw new Error(`Adapter data "${name}" tidak dikenal.`);
  }
}

export const adapterName = resolveAdapterName();
export const dataAdapter = createAdapter();
export const api = createApiClient(dataAdapter);
