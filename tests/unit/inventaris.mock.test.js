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
    const web = res.data.find((r) => r.variant_code === 'WEB-0001');
    expect(web).toMatchObject({ id: 'VAR-0001', catalog_code: 'WEB', name: 'Webbing', tracking_type: 'NON_SERIALIZED', is_active: true });
    // D-056: 2 unit keluar lewat transaksi Peminjaman LN-2026-047 (simulasi D-057)
    expect(web.stock).toMatchObject({ AVAILABLE: 5, BORROWED: 2, total: 7 });
  });

  it('stok di beberapa lokasi dijumlahkan (D-033)', async () => {
    const res = await req('equipment_variant.list', { search: 'WEB-0003' });
    expect(res.data[0].stock.total).toBe(6);
  });

  it('filter digabung: kategori + tracking + status aktif', async () => {
    const res = await req('equipment_variant.list', { page_size: 50, filters: { category_id: 'CAT-001', tracking_type: ['SERIALIZED'], is_active: ['true'] } });
    expect(res.data.map((r) => r.variant_code)).toEqual(['CAR-0001', 'CAR-0002']);
  });

  it('filter nonaktif', async () => {
    const res = await req('equipment_variant.list', { filters: { is_active: [false] } });
    expect(res.data.map((r) => r.variant_code)).toEqual(['CAR-0003']);
  });

  it('filter ketersediaan: hanya varian yang punya stok di kelompok tsb', async () => {
    const res = await req('equipment_variant.list', { filters: { availability: ['BORROWED'] } });
    expect(res.data.map((r) => r.variant_code)).toEqual(['CAR-0001', 'FIG-0002', 'TEN-0001', 'TRP-0001', 'WEB-0001']);
  });

  it('search mencakup merk dan kategori', async () => {
    const res = await req('equipment_variant.list', { search: 'eiger', page_size: 50 });
    expect(res.data.map((r) => r.variant_code)).toEqual(['HEL-0001']);
    const camping = await req('equipment_variant.list', { search: 'camping', page_size: 50 });
    expect(camping.data.map((r) => r.variant_code).sort()).toEqual(['SLB-0001', 'TEN-0001']);
  });

  it('sort stok total desc dan sort tidak valid', async () => {
    const res = await req('equipment_variant.list', { sort_by: 'stock_total', sort_order: 'desc', page_size: 3 });
    expect(res.data[0].variant_code).toBe('ROP-0001');
    expect((await req('equipment_variant.list', { sort_by: 'harga' })).code).toBe('VALIDATION_ERROR');
  });
});

describe('summary (D-046)', () => {
  it('menghitung per unit untuk varian aktif saja', async () => {
    const res = await req('equipment_variant.summary', {});
    // CAR-0003 (nonaktif, 2 unit) tidak ikut dihitung.
    expect(res.data.variant_count).toBe(14);
    expect(res.data.total).toBe(res.data.AVAILABLE + res.data.IN_USE + res.data.BORROWED + res.data.MAINTENANCE + res.data.QUARANTINE);
    expect(res.data.total).toBe(156);
  });
});

describe('equipment_variant.get', () => {
  it('detail Serialized berisi unit dengan kode otomatis', async () => {
    const res = await req('equipment_variant.get', { id: 'VAR-0004' });
    expect(res.data.units.map((u) => u.inventory_code)).toEqual(['CAR-0001-01', 'CAR-0001-02', 'CAR-0001-03', 'CAR-0001-04']);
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

describe('equipment.create (D-029, D-030)', () => {
  const newEquipment = {
    equipment: { catalog_code: 'PUL', name: 'Pulley', category_id: 'CAT-001', uom_id: 'UOM-001', tracking_type: 'SERIALIZED', description: '', default_unit_price: 300000 },
    variants: [
      { brand_id: 'BRD-001', color: 'Oranye', unit_price: null, units: [{ location_id: 'LOC-001', serial_number: 'SN-1', acquisition_date: '2026-12-01', acquisition_price: 280000 }, { location_id: 'LOC-002' }] },
      { brand_id: null, model: 'Ganda', units: [] },
    ],
  };

  it('membuat equipment + varian + unit dengan kode otomatis dan stok awal', async () => {
    const res = await req('equipment.create', newEquipment);
    expect(res.success).toBe(true);
    expect(res.data.variants.map((v) => v.variant_code)).toEqual(['PUL-0001', 'PUL-0002']);
    expect(res.data.variants[0].stock.AVAILABLE).toBe(2);
    expect(res.data.variants[1].stock.total).toBe(0);
    const detail = await req('equipment_variant.get', { id: res.data.variants[0].id });
    expect(detail.data.units.map((u) => u.inventory_code)).toEqual(['PUL-0001-01', 'PUL-0001-02']);
    expect(detail.data.created_by).toBe('Penguji');
    const ledger = await req('stock_transaction.list', { filters: { variant_id: res.data.variants[0].id } });
    expect(ledger.data[0]).toMatchObject({ type: 'INITIAL_STOCK' });
  });

  it('kode katalog harus unik dan huruf kapital', async () => {
    const dup = await req('equipment.create', { ...newEquipment, equipment: { ...newEquipment.equipment, catalog_code: 'WEB' } });
    expect(dup.code).toBe('VALIDATION_ERROR');
    expect(dup.errors.map((e) => e.field)).toContain('equipment.catalog_code');
    const lower = await req('equipment.create', { ...newEquipment, equipment: { ...newEquipment.equipment, catalog_code: 'pu l' } });
    expect(lower.errors.map((e) => e.field)).toContain('equipment.catalog_code');
  });

  it('menambah varian ke equipment yang ada melanjutkan nomor varian', async () => {
    const res = await req('equipment.create', { equipment_id: 'EQP-001', variants: [{ color: 'Merah', length: '3 m', initial_stock: [{ location_id: 'LOC-002', quantity: 5 }] }] });
    expect(res.data.variants[0].variant_code).toBe('WEB-0004');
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
    const res = await req('equipment_variant.stock_in', { id: v.id, updated_at: v.updated_at, date: '2026-12-29', notes: 'Pembelian Des 2026', quantities: [{ location_id: 'LOC-002', quantity: 3 }] });
    expect(res.success).toBe(true);
    expect(res.data.stock.AVAILABLE).toBe(8); // 5 tersedia + 3 baru
    expect(res.data.locations).toHaveLength(2);
    const ledger = await req('stock_transaction.list', { filters: { variant_id: v.id } });
    expect(ledger.data[0]).toMatchObject({ type: 'STOCK_IN', notes: 'Pembelian Des 2026' });
  });

  it('Serialized: unit baru mendapat kode lanjutan', async () => {
    const v = (await req('equipment_variant.get', { id: 'VAR-0004' })).data;
    const res = await req('equipment_variant.stock_in', { id: v.id, updated_at: v.updated_at, date: '2026-12-29', notes: 'Hibah', units: [{ location_id: 'LOC-001', serial_number: null }] });
    expect(res.data.units.at(-1).inventory_code).toBe('CAR-0001-05');
  });

  it('keterangan wajib, varian nonaktif ditolak', async () => {
    const v = (await req('equipment_variant.get', { id: 'VAR-0001' })).data;
    const bad = await req('equipment_variant.stock_in', { id: v.id, updated_at: v.updated_at, date: '2026-12-29', notes: ' ', quantities: [] });
    expect(bad.errors.map((e) => e.field)).toEqual(expect.arrayContaining(['notes', 'quantities']));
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
    expect(validateStockInPayload({ notes: 'a', quantities: [{ location_id: 'L', quantity: 1 }] }, 'NON_SERIALIZED').map((e) => e.field)).toEqual(['date']);
  });
});

describe('status ketersediaan mengikuti transaksi (D-056, simulasi D-057)', () => {
  it('Peminjaman → BORROWED, Penggunaan → IN_USE', async () => {
    const helm = (await req('equipment_variant.get', { id: 'VAR-0008' })).data;
    expect(helm.stock).toMatchObject({ AVAILABLE: 3, IN_USE: 3, total: 6 });
    expect(helm.units.filter((u) => u.availability === 'IN_USE').map((u) => u.inventory_code)).toEqual(['HEL-0001-01', 'HEL-0001-02', 'HEL-0001-03']);
    const car = (await req('equipment_variant.get', { id: 'VAR-0004' })).data;
    expect(car.units.find((u) => u.inventory_code === 'CAR-0001-01').availability).toBe('BORROWED');
  });

  it('sudah dikembalikan → AVAILABLE; rusak saat kembali → MAINTENANCE', async () => {
    const web2 = (await req('equipment_variant.get', { id: 'VAR-0002' })).data;
    expect(web2.stock).toMatchObject({ AVAILABLE: 3, BORROWED: 0 });
    const hlp = (await req('equipment_variant.get', { id: 'VAR-0010' })).data;
    expect(hlp.units.find((u) => u.inventory_code === 'HLP-0001-01').availability).toBe('MAINTENANCE');
    expect(hlp.stock).toMatchObject({ AVAILABLE: 4, MAINTENANCE: 1 });
  });

  it('loan.list per varian menampilkan jumlah, unit, status, dan exception', async () => {
    const res = await req('loan.list', { filters: { variant_id: 'VAR-0010' } });
    expect(res.data).toHaveLength(1);
    expect(res.data[0]).toMatchObject({ number: 'LN-2026-046', transaction_type: 'LOAN', is_returned: true, quantity: 1, inventory_codes: ['HLP-0001-01'] });
    expect(res.data[0].return_exceptions[0]).toMatchObject({ to: 'MAINTENANCE' });
    const web = await req('loan.list', { filters: { variant_id: 'VAR-0001' } });
    expect(web.data.map((t) => [t.number, t.quantity, t.is_returned])).toEqual([['LN-2026-047', 2, false]]);
  });
});