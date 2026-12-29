import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApiClient } from '../../src/js/core/api-client.js';
import { ERROR_CODES, fail, fieldErrorMap, isEnvelope, ok, paginationMeta } from '../../src/js/core/response.js';
import { createMockAdapter } from '../../src/js/mocks/mock-adapter.js';
import { mockHandlers } from '../../src/js/mocks/index.js';
import { demoItemHandlers } from '../../src/js/mocks/dev/demo-items.mock.js';

const NO_LATENCY = { min: 0, max: 0 };

describe('response envelope (D-014)', () => {
  it('ok() sesuai kontrak', () => {
    expect(ok({ id: 'X' })).toEqual({ success: true, message: 'Data berhasil diambil.', data: { id: 'X' }, meta: null });
  });

  it('fail() VALIDATION_ERROR selalu punya errors', () => {
    const res = fail(ERROR_CODES.VALIDATION_ERROR, undefined, [{ field: 'name', message: 'Wajib.' }]);
    expect(res).toMatchObject({ success: false, code: 'VALIDATION_ERROR', data: null, meta: null });
    expect(res.errors).toHaveLength(1);
    expect(fieldErrorMap(res)).toEqual({ name: 'Wajib.' });
  });

  it('fail() kode lain tanpa errors dan memakai pesan default', () => {
    const res = fail(ERROR_CODES.NOT_FOUND);
    expect(res.errors).toBeUndefined();
    expect(res.message).toBe('Data tidak ditemukan.');
  });

  it('fail() menolak kode yang tidak ada di kontrak', () => {
    expect(() => fail('NETWORK_ERROR')).toThrow();
  });

  it('paginationMeta menghitung total_pages', () => {
    expect(paginationMeta({ page: 1, pageSize: 10, totalItems: 328 })).toEqual({ page: 1, page_size: 10, total_items: 328, total_pages: 33 });
    expect(paginationMeta({ page: 1, pageSize: 10, totalItems: 0 }).total_pages).toBe(1);
  });

  it('isEnvelope mendeteksi bentuk yang salah', () => {
    expect(isEnvelope(ok())).toBe(true);
    expect(isEnvelope(fail('SERVER_ERROR'))).toBe(true);
    expect(isEnvelope({ data: [] })).toBe(false);
    expect(isEnvelope({ success: false, message: 'x', data: null, meta: null })).toBe(false); // tanpa code
  });
});

describe('api client + mock adapter', () => {
  let adapter;
  let api;

  beforeEach(() => {
    adapter = createMockAdapter({ handlers: { ...mockHandlers, ...demoItemHandlers }, latency: NO_LATENCY });
    api = createApiClient(adapter);
  });

  it('current_user.get mengembalikan user simulasi (D-008)', async () => {
    const res = await api.request('current_user.get');
    expect(res.success).toBe(true);
    expect(res.data).toMatchObject({ id: 'USR-001', is_simulated: true });
  });

  it('operasi tidak dikenal → SERVER_ERROR', async () => {
    const res = await api.request('tidak_ada.list');
    expect(res).toMatchObject({ success: false, code: 'SERVER_ERROR' });
  });

  it('exception adapter dipetakan ke SERVER_ERROR (OQ-LOG-001)', async () => {
    const broken = createApiClient({ request: () => Promise.reject(new Error('boom')) });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await broken.request('x.get')).toMatchObject({ success: false, code: 'SERVER_ERROR' });
  });

  it('response di luar kontrak ditolak', async () => {
    const weird = createApiClient({ request: async () => ({ items: [] }) });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await weird.request('x.list')).toMatchObject({ success: false, code: 'SERVER_ERROR' });
  });

  it('onError dipanggil untuk response gagal', async () => {
    const onError = vi.fn();
    const client = createApiClient(adapter, { onError });
    await client.request('tidak_ada.list');
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ code: 'SERVER_ERROR' }), 'tidak_ada.list');
  });

  it('scenario memaksa error untuk operasi tertentu', async () => {
    adapter.setScenario({ operation: 'demo_item.list', code: 'FORBIDDEN' });
    expect(await api.request('demo_item.list')).toMatchObject({ success: false, code: 'FORBIDDEN' });
    expect((await api.request('current_user.get')).success).toBe(true);
    adapter.setScenario(null);
    expect((await api.request('demo_item.list')).success).toBe(true);
  });

  it('data mock tidak dapat dimutasi lewat response', async () => {
    const first = await api.request('current_user.get');
    first.data.name = 'DIUBAH';
    const second = await api.request('current_user.get');
    expect(second.data.name).not.toBe('DIUBAH');
  });
});

describe('list standar (D-013) – demo_item.list', () => {
  const api = createApiClient(createMockAdapter({ handlers: demoItemHandlers, latency: NO_LATENCY }));

  it('pagination page/page_size dan meta', async () => {
    const res = await api.request('demo_item.list', { page: 2, page_size: 10 });
    expect(res.data).toHaveLength(10);
    expect(res.data[0].id).toBe('DEMO-011');
    expect(res.meta).toEqual({ page: 2, page_size: 10, total_items: 47, total_pages: 5 });
  });

  it('halaman melebihi total → dikembalikan ke halaman terakhir', async () => {
    const res = await api.request('demo_item.list', { page: 99, page_size: 10 });
    expect(res.meta.page).toBe(5);
    expect(res.data).toHaveLength(7);
  });

  it('search dan filters digabung (AND), nilai array = OR', async () => {
    const res = await api.request('demo_item.list', { search: 'demo 1', filters: { group: ['Grup A'] }, page_size: 50 });
    expect(res.data.every((d) => d.group === 'Grup A' && d.name.toLowerCase().includes('demo 1'))).toBe(true);
    const both = await api.request('demo_item.list', { filters: { group: ['Grup A', 'Grup B'] }, page_size: 50 });
    expect(new Set(both.data.map((d) => d.group))).toEqual(new Set(['Grup A', 'Grup B']));
  });

  it('sort_by/sort_order', async () => {
    const res = await api.request('demo_item.list', { sort_by: 'quantity', sort_order: 'desc', page_size: 50 });
    const q = res.data.map((d) => d.quantity);
    expect(q).toEqual([...q].sort((a, b) => b - a));
  });

  it('sort_by tidak valid → VALIDATION_ERROR dengan errors', async () => {
    const res = await api.request('demo_item.list', { sort_by: 'secret' });
    expect(res).toMatchObject({ success: false, code: 'VALIDATION_ERROR' });
    expect(res.errors[0].field).toBe('sort_by');
  });

  it('hasil kosong tetap success dengan meta', async () => {
    const res = await api.request('demo_item.list', { search: 'tidak-ada-yang-cocok' });
    expect(res.success).toBe(true);
    expect(res.data).toEqual([]);
    expect(res.meta.total_items).toBe(0);
  });
});
