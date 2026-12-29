/**
 * Instance API client yang dipakai seluruh service.
 * Pemilihan adapter berdasarkan appConfig.dataAdapter – UI tidak pernah memilih adapter.
 */
import { appConfig } from '../config/app.config.js';
import { createApiClient } from '../core/api-client.js';
import { createMockAdapter } from '../mocks/mock-adapter.js';
import { mockContext, mockHandlers } from '../mocks/index.js';

function createAdapter() {
  switch (appConfig.dataAdapter) {
    case 'mock':
      return createMockAdapter({ handlers: mockHandlers, latency: appConfig.mock.latency, context: mockContext });
    default:
      throw new Error(`Adapter data "${appConfig.dataAdapter}" belum tersedia (OQ-001).`);
  }
}

export const dataAdapter = createAdapter();
export const api = createApiClient(dataAdapter);
