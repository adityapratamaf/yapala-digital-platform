import { beforeEach, describe, expect, it } from 'vitest';
import { createApiClient } from '../../src/js/core/api-client.js';
import { createMockAdapter } from '../../src/js/mocks/mock-adapter.js';
import { createInventarisStore } from '../../src/js/mocks/logistik/inventaris.mock.js';
import { validateCreatePayload, validateStockInPayload } from '../../src/js/services/logistik/inventaris.validation.js';

const user = { name: 'Penguji' };
let api;

beforeEach(() => {
  const store = createInventarisStore();
  api = createApiClient(createMockAdapter({ handlers: store.handlers, latency: { min: 0, max: 0 }, context: { user } }));
});

const req = (op, payload) => api.request(op, payload);

describe('master data', () => {
  it('kategori, merk, satuan, lokasi aktif', async () => {
    for (const op of ['category.list', 'brand.list', 'uom.list', 'location.list']) {
      const res = await req(op);
      expect(res.success).toBe(true);
      expect(res.data.length).toBeGreaterThan(0);
      expect(res.data.every((x) => x.is_active)).toBe(true);
    }
  });
});

describe('equipment_variant.list (D-028, D-035)', () => {
  it('satu baris = satu varian, dengan ringkasan stok', async () => {
    const res = await req('equipment_variant.list', { page: 1, page_size: 50 });
    expect(res.meta.total_items).toBe(15);
    const web = res.data.find((r) => r.variant_code === 'CLB-001-0001');
    expect(web).toMatchObject({ id: 'VAR-0001', catalog_code: 'CLB-001', name: 'Webbing', tracking_type: 'NON_SERIALIZED', is_active: true });
    expect(web.stock).toMatchObject({ AVAILABLE: 7, BORROWED: 0, total: 7 });
  });

  it('stok di beberapa lokasi dijumlahkan (D-033)', async () => {
    const res = await req('equipment_variant.list', { search: 'CLB-001-0003' });
    expect(res.data[0].stock.total).toBe(6);
  });

  it('filter digabung: kategori + tracking + status aktif', async () => {
    const res = await req('equipment_variant.list', { page_size: 50, filters: { category_id: 'CAT-001', tracking_type: ['SERIALIZED'], is_active: ['true'] } });
    expect(res.data.map((r) => r.variant_code)).toEqual(['CLB-002-0001', 'CLB-002-0002']);
  });

  it('filter nonaktif', async () => {
    const res = await req('equipment_variant.list', { filters: { is_active: [false] } });
    expect(res.data.map((r) => r.variant_code)).toEqual(['CLB-002-0003']);
  });

  it('filter ketersediaan: hanya varian yang punya stok di kelompok tsb', async () => {
    // Data contoh transaksi (transaksi.data.js): varian yang sedang dipinjam.
    const res = await req('equipment_variant.list', { page_size: 50, filters: { availability: ['BORROWED'] } });
    expect(res.data.map((r) => r.variant_code)).toEqual(['CLB-001-0003', 'CLB-002-0002', 'CMP-001-0001', 'CMP-002-0001', 'HKG-001-0001', 'LGT-001-0001']);
  });

  it('search mencakup merk dan kategori', async () => {
    const res = await req('equipment_variant.list', { search: 'eiger', page_size: 50 });
    expect(res.data.map((r) => r.variant_code)).toEqual(['SFT-001-0001']);
    const camping = await req('equipment_variant.list', { search: 'camping', page_size: 50 });
    expect(camping.data.map((r) => r.variant_code).sort()).toEqual(['CMP-001-0001', 'CMP-002-0001']);
  });

  it('sort stok total desc dan sort tidak valid', async () => {
    const res = await req('equipment_variant.list', { sort_by: 'stock_total', sort_order: 'desc', page_size: 3 });
    expect(res.data[0].variant_code).toBe('CLB-004-0001');
    expect((await req('equipment_variant.list', { sort_by: 'harga' })).code).toBe('VALIDATION_ERROR');
  });
});

describe('summary (D-046)', () => {
  it('menghitung per unit untuk varian aktif saja', async () => {
    const res = await req('equipment_variant.summary', {});
    // CLB-002-0003 (nonaktif, 2 unit) tidak ikut dihitung.
    expect(res.data.variant_count).toBe(14);
    expect(res.data.total).toBe(res.data.AVAILABLE + res.data.IN_USE + res.data.BORROWED + res.data.MAINTENANCE + res.data.QUARANTINE);
    expect(res.data.total).toBe(156);
  });
});

describe('equipment_variant.get', () => {
  it('detail Serialized berisi unit dengan kode otomatis', async () => {
    const res = await req('equipment_variant.get', { id: 'VAR-0004' });
    expect(res.data.units.map((u) => u.inventory_code)).toEqual(['CLB-002-0001-01', 'CLB-002-0001-02', 'CLB-002-0001-03', 'CLB-002-0001-04']);
    expect(res.data.effective_unit_price).toBe(165000);
    expect(res.data.equipment.variant_count).toBe(3);
  });

  it('harga varian kosong mengikuti harga default (§2.4)', async () => {
    const res = await req('equipment_variant.get', { id: 'VAR-0002' });
    expect(res.data.unit_price).toBeNull();
    expect(res.data.effective_unit_price).toBe(75000);
  });

  it('ID tidak ditemukan → NOT_FOUND', async () => {
    expect((await req('equipment_variant.get', { id: 'VAR-9999' })).code).toBe('NOT_FOUND');
    expect((await req('equipment_variant.get', {})).code).toBe('NOT_FOUND');
  });
});

describe('equipment.create (D-029, D-062)', () => {
  const newEquipment = {
    equipment: { name: 'Pulley', category_id: 'CAT-001', uom_id: 'UOM-001', tracking_type: 'SERIALIZED', description: '', default_unit_price: 300000 },
    variants: [
      { brand_id: 'BRD-001', color: 'Oranye', unit_price: null, procurement_year: 2026, funding_source_id: 'FND-002', units: [{ location_id: 'LOC-001', serial_number: 'SN-1', acquisition_date: '2026-12-01', acquisition_price: 280000 }, { location_id: 'LOC-002' }] },
      { brand_id: null, model: 'Ganda', units: [] },
    ],
  };

  it('membuat equipment + varian + unit dengan kode otomatis dan stok awal', async () => {
    const res = await req('equipment.create', newEquipment);
    expect(res.success).toBe(true);
    // Climbing (CLB) sudah punya CLB-001 s.d. CLB-004 → katalog baru CLB-005
    expect(res.data.variants.map((v) => v.variant_code)).toEqual(['CLB-005-0001', 'CLB-005-0002']);
    expect(res.data.variants[0].stock.AVAILABLE).toBe(2);
    expect(res.data.variants[1].stock.total).toBe(0);
    const detail = await req('equipment_variant.get', { id: res.data.variants[0].id });
    expect(detail.data.units.map((u) => u.inventory_code)).toEqual(['CLB-005-0001-01', 'CLB-005-0001-02']);
    expect(detail.data.created_by).toBe('Penguji');
    const ledger = await req('stock_transaction.list', { filters: { variant_id: res.data.variants[0].id } });
    expect(ledger.data[0]).toMatchObject({ type: 'INITIAL_STOCK' });
  });

  it('kode katalog dibuat dari kode kategori; kiriman client diabaikan (D-062)', async () => {
    const res = await req('equipment.create', { ...newEquipment, equipment: { ...newEquipment.equipment, category_id: 'CAT-002', catalog_code: 'pu l' } });
    expect(res.success).toBe(true);
    expect(res.data.variants[0].catalog_code).toBe('SFT-002');
    const camping = await req('equipment.create', { equipment: { name: 'Matras', category_id: 'CAT-003', uom_id: 'UOM-001', tracking_type: 'NON_SERIALIZED' }, variants: [{}] });
    expect(camping.data.variants[0].variant_code).toBe('CMP-003-0001');
  });

  it('kategori tidak dapat diubah lewat update (D-062)', async () => {
    const v = (await req('equipment_variant.get', { id: 'VAR-0001' })).data;
    const res = await req('equipment_variant.update', {
      id: v.id,
      updated_at: v.updated_at,
      equipment: { name: v.name, category_id: 'CAT-002', uom_id: v.uom.id },
      variant: {},
    });
    expect(res.code).toBe('VALIDATION_ERROR');
    expect(res.errors.map((e) => e.field)).toContain('equipment.category_id');
  });

  it('menambah varian ke equipment yang ada melanjutkan nomor varian', async () => {
    const res = await req('equipment.create', { equipment_id: 'EQP-001', variants: [{ color: 'Merah', length: '3 m', procurement_year: 2026, funding_source_id: 'FND-005', initial_stock: [{ location_id: 'LOC-002', quantity: 5 }] }] });
    expect(res.data.variants[0].variant_code).toBe('CLB-001-0004');
    expect(res.data.variants[0].stock.AVAILABLE).toBe(5);
  });

  it('validasi: nama spasi, harga negatif, stok ≤ 0, lokasi ganda, tanpa varian', async () => {
    const res = await req('equipment.create', {
      equipment: { catalog_code: 'XYZ', name: '   ', category_id: 'CAT-001', uom_id: 'UOM-001', tracking_type: 'NON_SERIALIZED', default_unit_price: -1 },
      variants: [{ unit_price: -5, initial_stock: [{ location_id: 'LOC-001', quantity: 0 }, { location_id: 'LOC-001', quantity: 1.5 }] }],
    });
    const fields = res.errors.map((e) => e.field);
    expect(fields).toEqual(
      expect.arrayContaining([
        'equipment.name',
        'equipment.default_unit_price',
        'variants[0].unit_price',
        'variants[0].initial_stock[0].quantity',
        'variants[0].initial_stock[1].location_id',
        'variants[0].initial_stock[1].quantity',
      ]),
    );
    const empty = await req('equipment.create', { equipment_id: 'EQP-001', variants: [] });
    expect(empty.errors.map((e) => e.field)).toContain('variants');
  });
});

describe('update + optimistic locking (D-026, D-040)', () => {
  it('update varian dan field equipment; versi varian saudara ikut berubah', async () => {
    const before = (await req('equipment_variant.get', { id: 'VAR-0001' })).data;
    const sibling = (await req('equipment_variant.get', { id: 'VAR-0002' })).data;
    const res = await req('equipment_variant.update', {
      id: 'VAR-0001',
      updated_at: before.updated_at,
      equipment: { name: 'Webbing Tubular', category_id: 'CAT-001', uom_id: 'UOM-001', description: before.equipment.description, default_unit_price: 80000 },
      variant: { brand_id: null, color: 'Orange Neon', length: '1 m', size: null, model: null, specification: before.attributes.specification, unit_price: null },
    });
    expect(res.success).toBe(true);
    expect(res.data.name).toBe('Webbing Tubular');
    expect(res.data.attributes.color).toBe('Orange Neon');
    // update kedua dengan updated_at lama → CONFLICT
    const stale = await req('equipment_variant.update', { id: 'VAR-0002', updated_at: sibling.updated_at, equipment: { name: 'X', category_id: 'CAT-001', uom_id: 'UOM-001' }, variant: {} });
    expect(stale.code).toBe('CONFLICT');
    const logs = await req('change_log.list', { filters: { entity_id: 'VAR-0001' } });
    expect(logs.data[0].summary).toContain('Nama');
  });

  it('tidak bisa mengubah tracking type / stok lewat update', async () => {
    const before = (await req('equipment_variant.get', { id: 'VAR-0001' })).data;
    const res = await req('equipment_variant.update', {
      id: 'VAR-0001',
      updated_at: before.updated_at,
      equipment: { name: 'Webbing', category_id: 'CAT-001', uom_id: 'UOM-001', tracking_type: 'SERIALIZED' },
      variant: { stock: 999 },
    });
    expect(res.data.tracking_type).toBe('NON_SERIALIZED');
    expect(res.data.stock.total).toBe(7);
  });
});

describe('activate/deactivate (D-037)', () => {
  it('nonaktifkan banyak sekaligus, semua-atau-tidak', async () => {
    const a = (await req('equipment_variant.get', { id: 'VAR-0001' })).data;
    const b = (await req('equipment_variant.get', { id: 'VAR-0002' })).data;
    const conflict = await req('equipment_variant.deactivate', { items: [{ id: a.id, updated_at: a.updated_at }, { id: b.id, updated_at: 'lama' }] });
    expect(conflict.code).toBe('CONFLICT');
    expect((await req('equipment_variant.get', { id: 'VAR-0001' })).data.is_active).toBe(true);

    const res = await req('equipment_variant.deactivate', { items: [{ id: a.id, updated_at: a.updated_at }, { id: b.id, updated_at: b.updated_at }] });
    expect(res.success).toBe(true);
    expect((await req('equipment_variant.get', { id: 'VAR-0002' })).data.is_active).toBe(false);
  });
});

describe('stock_in (D-032, D-047)', () => {
  it('Non-Serialized: menambah stok per lokasi dan mencatat ledger', async () => {
    const v = (await req('equipment_variant.get', { id: 'VAR-0001' })).data;
    const res = await req('equipment_variant.stock_in', { id: v.id, updated_at: v.updated_at, date: '2026-12-29', procurement_year: 2026, funding_source_id: 'FND-004', notes: 'Pembelian Des 2026', quantities: [{ location_id: 'LOC-002', quantity: 3 }] });
    expect(res.success).toBe(true);
    expect(res.data.stock.AVAILABLE).toBe(10);
    expect(res.data.locations).toHaveLength(2);
    const ledger = await req('stock_transaction.list', { filters: { variant_id: v.id } });
    expect(ledger.data[0]).toMatchObject({ type: 'STOCK_IN', notes: 'Pembelian Des 2026', procurement_year: 2026, funding_source: { id: 'FND-004', name: 'Iuran Bersama' } });
  });

  it('Serialized: unit baru mendapat kode lanjutan', async () => {
    const v = (await req('equipment_variant.get', { id: 'VAR-0004' })).data;
    const res = await req('equipment_variant.stock_in', { id: v.id, updated_at: v.updated_at, date: '2026-12-29', procurement_year: 2025, funding_source_id: 'FND-005', notes: 'Hibah', units: [{ location_id: 'LOC-001', serial_number: null }] });
    expect(res.data.units.at(-1).inventory_code).toBe('CLB-002-0001-05');
    // D-063: data pengadaan tersimpan per unit
    expect(res.data.units.at(-1)).toMatchObject({ procurement_year: 2025, funding_source: { id: 'FND-005', name: 'Sumbangan' } });
  });

  it('keterangan wajib, varian nonaktif ditolak', async () => {
    const v = (await req('equipment_variant.get', { id: 'VAR-0001' })).data;
    const bad = await req('equipment_variant.stock_in', { id: v.id, updated_at: v.updated_at, date: '2026-12-29', notes: ' ', quantities: [] });
    expect(bad.errors.map((e) => e.field)).toEqual(expect.arrayContaining(['notes', 'quantities', 'funding_source_id']));
    const inactive = (await req('equipment_variant.get', { id: 'VAR-0015' })).data;
    const res = await req('equipment_variant.stock_in', { id: inactive.id, updated_at: inactive.updated_at, date: '2026-12-29', notes: 'x', units: [{ location_id: 'LOC-001' }] });
    expect(res.code).toBe('CONFLICT');
  });
});

describe('validation helper (dipakai UI)', () => {
  it('validateCreatePayload untuk equipment yang ada tidak memeriksa field equipment', () => {
    expect(validateCreatePayload({ equipment_id: 'EQP-001', variants: [{ initial_stock: [] }] }, { trackingType: 'NON_SERIALIZED' })).toEqual([]);
  });
  it('validateStockInPayload tanggal wajib', () => {
    expect(validateStockInPayload({ notes: 'a', procurement_year: 2026, funding_source_id: 'FND-001', quantities: [{ location_id: 'L', quantity: 1 }] }, 'NON_SERIALIZED').map((e) => e.field)).toEqual(['date']);
  });
});

describe('Tahun Pengadaan & Sumber Pendanaan (D-063)', () => {
  const nextYear = new Date().getFullYear() + 1;

  it('data contoh: varian membawa tahun & sumber pendanaan dari stok awal', async () => {
    const res = await req('equipment_variant.list', { page_size: 50 });
    const v1 = res.data.find((r) => r.id === 'VAR-0001');
    expect(v1.procurement_years).toEqual([2025]);
    expect(v1.funding_sources).toEqual([{ id: 'FND-002', name: 'Sekolah' }]);
  });

  it('wajib bila ada stok awal; tahun tidak boleh melebihi tahun ini; sumber harus valid', async () => {
    const base = { equipment_id: 'EQP-001', variants: [{ color: 'Ungu', initial_stock: [{ location_id: 'LOC-001', quantity: 2 }] }] };
    const missing = await req('equipment.create', base);
    expect(missing.errors.map((e) => e.field)).toEqual(expect.arrayContaining(['variants[0].procurement_year', 'variants[0].funding_source_id']));
    const future = await req('equipment.create', { ...base, variants: [{ ...base.variants[0], procurement_year: nextYear, funding_source_id: 'FND-999' }] });
    expect(future.errors).toEqual(expect.arrayContaining([
      { field: 'variants[0].procurement_year', message: 'Tahun pengadaan tidak boleh melebihi tahun ini.' },
      { field: 'variants[0].funding_source_id', message: 'Sumber pendanaan tidak valid atau nonaktif.' },
    ]));
  });

  it('tidak wajib bila stok awal kosong (stok 0)', async () => {
    const res = await req('equipment.create', { equipment_id: 'EQP-001', variants: [{ color: 'Abu', initial_stock: [] }] });
    expect(res.success).toBe(true);
    expect(res.data.variants[0].procurement_years).toEqual([]);
  });

  it('filter tahun & sumber pendanaan: varian yang pernah menerima stok dari tahun/sumber tsb.', async () => {
    const byFunding = await req('equipment_variant.list', { page_size: 50, filters: { funding_source_id: ['FND-005'] } });
    expect(byFunding.data.map((r) => r.id).sort()).toEqual(['VAR-0007', 'VAR-0012']);
    const byYear = await req('equipment_variant.list', { page_size: 50, filters: { procurement_year: 2024 } });
    expect(byYear.data.map((r) => r.id).sort()).toEqual(['VAR-0006', 'VAR-0008', 'VAR-0009']);
    const v = (await req('equipment_variant.get', { id: 'VAR-0006' })).data;
    await req('equipment_variant.stock_in', { id: v.id, updated_at: v.updated_at, date: '2026-12-29', procurement_year: 2026, funding_source_id: 'FND-005', notes: 'Sumbangan alumni', quantities: [{ location_id: 'LOC-001', quantity: 1 }] });
    const after = await req('equipment_variant.list', { page_size: 50, filters: { funding_source_id: 'FND-005', procurement_year: [2026] } });
    expect(after.data.map((r) => r.id).sort()).toEqual(['VAR-0006', 'VAR-0007']);
  });

  it('funding_source.list, procurement_year.list, dan master_summary funding', async () => {
    expect((await req('funding_source.list')).data.map((f) => f.name)).toEqual(['Anggota', 'Sekolah', 'Alumni', 'Iuran Bersama', 'Sumbangan']);
    expect((await req('procurement_year.list')).data).toEqual([2026, 2025, 2024, 2023]);
    const summary = await req('catalog.master_summary', { type: 'funding' });
    expect(summary.data.find((m) => m.id === 'FND-005')).toMatchObject({ name: 'Sumbangan', variant_count: 2, catalog_count: 2 });
  });
});
