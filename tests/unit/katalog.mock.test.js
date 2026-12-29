import { beforeEach, describe, expect, it } from 'vitest';
import { createApiClient } from '../../src/js/core/api-client.js';
import { createMockAdapter } from '../../src/js/mocks/mock-adapter.js';
import { createInventarisStore } from '../../src/js/mocks/logistik/inventaris.mock.js';

let api;
let handlers;

beforeEach(() => {
  handlers = createInventarisStore().handlers;
  api = createApiClient(createMockAdapter({ handlers, latency: { min: 0, max: 0 }, context: { user: { name: 'Penguji' } } }));
});

const req = (op, payload) => api.request(op, payload);

describe('Katalog read-only (D-059)', () => {
  it('tidak ada operasi tulis untuk katalog', () => {
    const catalogOps = Object.keys(handlers).filter((k) => k.startsWith('catalog.'));
    expect(catalogOps.sort()).toEqual(['catalog.export', 'catalog.get', 'catalog.list', 'catalog.master_summary', 'catalog.summary']);
  });

  it('satu baris = satu equipment, status aktif bila ≥ 1 varian aktif', async () => {
    const res = await req('catalog.list', { page_size: 50 });
    expect(res.meta.total_items).toBe(10);
    const car = res.data.find((r) => r.catalog_code === 'CAR');
    expect(car).toMatchObject({ name: 'Carabiner', variant_count: 3, active_variant_count: 2, is_active: true, tracking_type: 'SERIALIZED' });
    expect(car.brands.map((b) => b.name).sort()).toEqual(['Black Diamond', 'Petzl']);
    expect(res.data.find((r) => r.catalog_code === 'WEB').stock.total).toBe(16);
  });

  it('default urut nama A–Z; filter & search', async () => {
    const res = await req('catalog.list', { page_size: 50 });
    const names = res.data.map((r) => r.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'id')));
    const climbing = await req('catalog.list', { page_size: 50, filters: { category_id: 'CAT-001', tracking_type: ['NON_SERIALIZED'] } });
    expect(climbing.data.map((r) => r.catalog_code).sort()).toEqual(['FIG', 'ROP', 'WEB']);
    const petzl = await req('catalog.list', { search: 'petzl', page_size: 50 });
    expect(petzl.data.map((r) => r.catalog_code).sort()).toEqual(['CAR', 'FIG']);
    expect((await req('catalog.list', { filters: { is_active: [false] } })).data).toHaveLength(0);
    expect((await req('catalog.list', { sort_by: 'harga' })).code).toBe('VALIDATION_ERROR');
  });

  it('summary: total katalog, kategori, varian, serialized/non-serialized', async () => {
    const res = await req('catalog.summary', {});
    expect(res.data).toEqual({ catalog_count: 10, category_count: 6, variant_count: 15, serialized_count: 5, non_serialized_count: 5 });
  });

  it('detail berisi varian; ID tidak ada → NOT_FOUND', async () => {
    const res = await req('catalog.get', { id: 'EQP-001' });
    expect(res.data.variants.map((v) => v.variant_code)).toEqual(['WEB-0001', 'WEB-0002', 'WEB-0003']);
    expect((await req('catalog.get', { id: 'EQP-999' })).code).toBe('NOT_FOUND');
  });

  it('master summary kategori/merek/satuan dengan jumlah pemakaian', async () => {
    const cat = await req('catalog.master_summary', { type: 'category' });
    expect(cat.data.find((c) => c.name === 'Climbing')).toMatchObject({ catalog_count: 4, variant_count: 9 });
    const brand = await req('catalog.master_summary', { type: 'brand' });
    expect(brand.data.find((b) => b.name === 'Petzl')).toMatchObject({ catalog_count: 2, variant_count: 3 });
    expect((await req('catalog.master_summary', { type: 'lokasi' })).code).toBe('VALIDATION_ERROR');
  });

  it('riwayat stok & perubahan digabung dari semua varian equipment', async () => {
    const ledger = await req('stock_transaction.list', { filters: { equipment_id: 'EQP-001' } });
    expect(ledger.data.map((t) => t.variant_code).sort()).toEqual(['WEB-0001', 'WEB-0002', 'WEB-0003']);
    const logs = await req('change_log.list', { filters: { equipment_id: 'EQP-001' } });
    expect(new Set(logs.data.map((c) => c.variant_code))).toEqual(new Set(['WEB-0001', 'WEB-0002', 'WEB-0003']));
  });
});
