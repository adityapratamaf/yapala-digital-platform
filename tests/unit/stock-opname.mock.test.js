import { beforeEach, describe, expect, it } from 'vitest';
import { createApiClient } from '../../src/js/core/api-client.js';
import { createMockAdapter } from '../../src/js/mocks/mock-adapter.js';
import { createInventarisStore } from '../../src/js/mocks/logistik/inventaris.mock.js';
import { validateCreateOpname, validateRecover, validateSaveCount } from '../../src/js/services/logistik/stock-opname.validation.js';

/* Stock Opname – Fase 6 (api-contract §5.5, D-098 s.d. D-114). */

const user = { name: 'Penguji' };
let api;

const pad = (n) => String(n).padStart(2, '0');
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const TODAY = isoDate(new Date());

beforeEach(() => {
  const store = createInventarisStore();
  api = createApiClient(createMockAdapter({ handlers: store.handlers, latency: { min: 0, max: 0 }, context: { user } }));
});

const req = (op, payload) => api.request(op, payload);
const variant = async (id) => (await req('equipment_variant.get', { id })).data;

const base = (over = {}) => ({ name: 'Opname Uji', period_start: TODAY, period_end: TODAY, location_ids: ['LOC-001'], organizer_name: 'Dimas', description: null, scope: 'SELECTED', ...over });

/** Webbing Biru VAR-0002 (3) + Carabiner VAR-0004 (4 unit) di Gudang, langsung Mulai Hitung. */
async function started() {
  const created = await req('stock_opname.create', base({ variant_ids: ['VAR-0002', 'VAR-0004'] }));
  expect(created.success, JSON.stringify(created.errors)).toBe(true);
  const res = await req('stock_opname.start', { id: created.data.id, updated_at: created.data.updated_at });
  expect(res.success, JSON.stringify(res.errors)).toBe(true);
  return res.data;
}

const lineOf = (d, variantId) => d.lines.find((l) => l.variant.id === variantId);

describe('data contoh & daftar (D-110, D-114)', () => {
  it('5 opname contoh, statistik, total stok tetap 156', async () => {
    expect((await req('stock_opname.summary', {})).data).toMatchObject({ total: 5, draft: 1, counting: 0, review: 1, completed: 2, cancelled: 1 });
    expect((await req('equipment_variant.summary', {})).data.total).toBe(156);
    const res = await req('stock_opname.list', { page_size: 50 });
    expect(res.data.map((r) => r.opname_number)).toEqual(['SO-2027-001', 'SO-2026-003', 'SO-2026-004', 'SO-2026-002', 'SO-2026-001']);
  });

  it('filter status OR, lokasi, dan riwayat per varian', async () => {
    const both = await req('stock_opname.list', { filters: { status: ['REVIEW', 'CANCELLED'] } });
    expect(both.data.map((r) => r.status).sort()).toEqual(['CANCELLED', 'REVIEW']);
    const sekre = await req('stock_opname.list', { filters: { location_id: 'LOC-002' } });
    expect(sekre.data.map((r) => r.opname_number).sort()).toEqual(['SO-2026-003', 'SO-2027-001']);
    const hist = await req('stock_opname.list', { filters: { variant_id: 'VAR-0007' } });
    expect(hist.data[0]).toMatchObject({ opname_number: 'SO-2026-002', variant_line: { system: 3, physical: 4, state: 'OVER' } });
  });

  it('nomor SO-YYYY-NNN per tahun periode', async () => {
    expect((await req('stock_opname.next_number', { period_start: '2026-12-31' })).data.opname_number).toBe('SO-2026-005');
    expect((await req('stock_opname.next_number', { period_start: '2027-03-01' })).data.opname_number).toBe('SO-2027-002');
  });

  it('opname Review mengunci barangnya (VAR-0014 di Sekretariat) dari transaksi & tambah stok (D-100, D-114 #3)', async () => {
    const trx = await req('transaction.available_items', { page_size: 50 });
    expect(trx.data.some((r) => r.variant.id === 'VAR-0014')).toBe(false);
    const v = await variant('VAR-0014');
    const res = await req('equipment_variant.stock_in', { id: v.id, updated_at: v.updated_at, date: TODAY, notes: 'x', procurement_year: 2026, funding_source_id: 'FND-001', quantities: [{ location_id: 'LOC-002', quantity: 1 }] });
    expect(res.code).toBe('VALIDATION_ERROR');
    expect(res.errors[0].message).toContain('SO-2026-003');
  });
});

describe('alur create → start → hitung → review → finalisasi', () => {
  it('create: line per varian × lokasi; Draf belum mengunci, stok sistem live', async () => {
    const res = await req('stock_opname.create', base({ location_ids: ['LOC-001', 'LOC-002'], variant_ids: ['VAR-0003'] }));
    expect(res.data).toMatchObject({ status: 'DRAFT', line_count: 2, item_count: 1, counts: { system: null } });
    expect(res.data.lines.map((l) => l.location.id).sort()).toEqual(['LOC-001', 'LOC-002']);
  });

  it('Semua Peralatan di Lokasi mengambil seluruh varian yang ada di lokasi', async () => {
    const res = await req('stock_opname.create', base({ location_ids: ['LOC-002'], scope: 'ALL_IN_LOCATIONS' }));
    expect(res.data.lines.map((l) => l.variant.variant_code).sort()).toEqual(['CKG-001-0001', 'CLB-001-0003', 'CMP-001-0001']);
  });

  it('Mulai Hitung ditolak bila barang masih dipinjam (D-099) dan menyebut transaksinya', async () => {
    const created = await req('stock_opname.create', base({ variant_ids: ['VAR-0003'] }));
    const res = await req('stock_opname.start', { id: created.data.id, updated_at: created.data.updated_at });
    expect(res.code).toBe('VALIDATION_ERROR');
    expect(res.errors[0].blockers[0]).toMatchObject({ type: 'TRANSACTION', variant_code: 'CLB-001-0003' });
  });

  it('start: snapshot + kunci barang; Simpan Sementara sebagian; Selesai Hitung wajib semua terisi', async () => {
    let d = await started();
    expect(d).toMatchObject({ status: 'COUNTING', started_date: TODAY });
    expect(lineOf(d, 'VAR-0002')).toMatchObject({ system_quantity: 3, state: 'PENDING' });
    expect((await req('transaction.available_items', { page_size: 50 })).data.some((r) => r.variant.id === 'VAR-0002')).toBe(false);
    const mnt = await req('maintenance.create', { status: 'SCHEDULED', maintenance_type: 'INSPECTION', name: 'x', priority: 'NORMAL', scheduled_date: TODAY, executor_name: 'a', pic_name: 'b', items: [{ variant_id: 'VAR-0002', location_id: 'LOC-001', source: 'AVAILABLE', quantity: 1 }] });
    expect(mnt.errors[0].message).toContain(d.opname_number);

    d = (await req('stock_opname.save_count', { id: d.id, updated_at: d.updated_at, lines: [{ line_id: lineOf(d, 'VAR-0002').id, physical_quantity: 2, notes: '1 dibawa Budi' }] })).data;
    expect(d.summary.pending).toBe(1);
    const early = await req('stock_opname.submit_count', { id: d.id, updated_at: d.updated_at });
    expect(early.errors[0].message).toBe('1 barang belum dihitung.');
    const carabiner = lineOf(d, 'VAR-0004');
    d = (await req('stock_opname.save_count', { id: d.id, updated_at: d.updated_at, lines: [{ line_id: carabiner.id, found_unit_ids: carabiner.units.map((u) => u.id) }] })).data;
    d = (await req('stock_opname.submit_count', { id: d.id, updated_at: d.updated_at })).data;
    expect(d.status).toBe('REVIEW');
    expect(lineOf(d, 'VAR-0002')).toMatchObject({ difference: -1, state: 'SHORT', notes: '1 dibawa Budi' });
    expect(lineOf(d, 'VAR-0004').state).toBe('MATCH');
  });

  it('Review: barang ketemu → ubah hasil jadi cocok → Finalisasi tanpa penyesuaian (D-101)', async () => {
    let d = await started();
    const web = lineOf(d, 'VAR-0002');
    const car = lineOf(d, 'VAR-0004');
    d = (await req('stock_opname.save_count', { id: d.id, updated_at: d.updated_at, lines: [{ line_id: web.id, physical_quantity: 2 }, { line_id: car.id, found_unit_ids: car.units.map((u) => u.id) }] })).data;
    d = (await req('stock_opname.submit_count', { id: d.id, updated_at: d.updated_at })).data;
    const blocked = await req('stock_opname.finalize', { id: d.id, updated_at: d.updated_at });
    expect(blocked.errors[0].message).toBe('1 barang kurang belum disesuaikan.');
    d = (await req('stock_opname.save_count', { id: d.id, updated_at: d.updated_at, lines: [{ line_id: web.id, physical_quantity: 3 }] })).data;
    d = (await req('stock_opname.finalize', { id: d.id, updated_at: d.updated_at, summary_notes: 'ok' })).data;
    expect(d).toMatchObject({ status: 'COMPLETED', completed_date: TODAY });
    expect((await variant('VAR-0002')).stock.total).toBe(3);
    expect((await req('transaction.available_items', { page_size: 50 })).data.some((r) => r.variant.id === 'VAR-0002')).toBe(true);
  });

  it('Penyesuaian Stok: Non-Serialized berkurang, Serialized jadi Hilang, ledger OPNAME_ADJUSTMENT; tidak bisa Batal (D-102, D-111)', async () => {
    let d = await started();
    const web = lineOf(d, 'VAR-0002');
    const car = lineOf(d, 'VAR-0004');
    d = (await req('stock_opname.save_count', { id: d.id, updated_at: d.updated_at, lines: [{ line_id: web.id, physical_quantity: 1 }, { line_id: car.id, found_unit_ids: car.units.slice(1).map((u) => u.id) }] })).data;
    d = (await req('stock_opname.submit_count', { id: d.id, updated_at: d.updated_at })).data;
    const noReason = await req('stock_opname.adjust', { id: d.id, updated_at: d.updated_at, line_id: web.id, reason: ' ' });
    expect(noReason.code).toBe('VALIDATION_ERROR');
    d = (await req('stock_opname.adjust', { id: d.id, updated_at: d.updated_at, line_id: web.id, reason: 'Tidak ditemukan' })).data;
    d = (await req('stock_opname.adjust', { id: d.id, updated_at: d.updated_at, line_id: car.id, reason: 'Tidak ditemukan' })).data;
    expect(lineOf(d, 'VAR-0002')).toMatchObject({ state: 'ADJUSTED', adjustment: { quantity: 2, reason: 'Tidak ditemukan' } });
    expect((await variant('VAR-0002')).stock).toMatchObject({ AVAILABLE: 1, total: 1 });
    const units = (await variant('VAR-0004')).units;
    expect(units.find((u) => u.id === car.units[0].id).availability).toBe('LOST');
    const ledger = (await req('stock_transaction.list', { filters: { variant_id: 'VAR-0002' } })).data;
    expect(ledger[0]).toMatchObject({ type: 'OPNAME_ADJUSTMENT' });
    const cancel = await req('stock_opname.cancel', { id: d.id, updated_at: d.updated_at, reason: 'x' });
    expect(cancel.code).toBe('CONFLICT');
    const again = await req('stock_opname.save_count', { id: d.id, updated_at: d.updated_at, lines: [{ line_id: web.id, physical_quantity: 3 }] });
    expect(again.code).toBe('VALIDATION_ERROR');
    expect((await req('stock_opname.finalize', { id: d.id, updated_at: d.updated_at })).data.status).toBe('COMPLETED');
  });

  it('Batal dari Penghitungan melepas kunci; stok tidak berubah', async () => {
    const d = await started();
    const res = await req('stock_opname.cancel', { id: d.id, updated_at: d.updated_at, reason: 'Dijadwalkan ulang' });
    expect(res.data).toMatchObject({ status: 'CANCELLED', cancel_info: { reason: 'Dijadwalkan ulang' } });
    expect((await req('transaction.available_items', { page_size: 50 })).data.some((r) => r.variant.id === 'VAR-0002')).toBe(true);
  });

  it('Edit: Draf boleh ubah barang; Penghitungan hanya info', async () => {
    const created = (await req('stock_opname.create', base({ variant_ids: ['VAR-0002'] }))).data;
    const upd = await req('stock_opname.update', { id: created.id, updated_at: created.updated_at, ...base({ variant_ids: ['VAR-0002', 'VAR-0001'] }) });
    expect(upd.data.line_count).toBe(2);
    const st = (await req('stock_opname.start', { id: upd.data.id, updated_at: upd.data.updated_at })).data;
    const bad = await req('stock_opname.update', { id: st.id, updated_at: st.updated_at, name: 'Baru', period_end: TODAY, organizer_name: 'Dimas', description: null, variant_ids: ['VAR-0002'] });
    expect(bad.code).toBe('VALIDATION_ERROR');
    const okInfo = await req('stock_opname.update', { id: st.id, updated_at: st.updated_at, name: 'Baru', period_end: TODAY, organizer_name: 'Dimas', description: null });
    expect(okInfo.data.name).toBe('Baru');
  });

  it('satu varian × lokasi hanya di satu opname berjalan (D-114 #6)', async () => {
    await started();
    const other = (await req('stock_opname.create', base({ variant_ids: ['VAR-0002'] }))).data;
    const res = await req('stock_opname.start', { id: other.id, updated_at: other.updated_at });
    expect(res.errors[0].blockers[0].type).toBe('OPNAME');
  });
});

describe('Ditemukan Kembali (D-104, D-113)', () => {
  it('Non-Serialized maksimal sisa hilang; Serialized unit Hilang → Tersedia; ledger FOUND', async () => {
    let d = await started();
    const web = lineOf(d, 'VAR-0002');
    const car = lineOf(d, 'VAR-0004');
    d = (await req('stock_opname.save_count', { id: d.id, updated_at: d.updated_at, lines: [{ line_id: web.id, physical_quantity: 1 }, { line_id: car.id, found_unit_ids: car.units.slice(1).map((u) => u.id) }] })).data;
    d = (await req('stock_opname.submit_count', { id: d.id, updated_at: d.updated_at })).data;
    d = (await req('stock_opname.adjust', { id: d.id, updated_at: d.updated_at, line_id: web.id, reason: 'hilang' })).data;
    d = (await req('stock_opname.adjust', { id: d.id, updated_at: d.updated_at, line_id: car.id, reason: 'hilang' })).data;
    await req('stock_opname.finalize', { id: d.id, updated_at: d.updated_at });

    let v = await variant('VAR-0002');
    expect(v.lost).toEqual([{ location: expect.objectContaining({ id: 'LOC-001' }), quantity: 2 }]);
    const tooMany = await req('equipment_variant.recover', { id: v.id, updated_at: v.updated_at, date: TODAY, notes: 'ketemu', quantities: [{ location_id: 'LOC-001', quantity: 3 }] });
    expect(tooMany.errors[0].message).toBe('Sisa hilang di lokasi ini 2.');
    v = (await req('equipment_variant.recover', { id: v.id, updated_at: v.updated_at, date: TODAY, notes: 'ketemu', quantities: [{ location_id: 'LOC-001', quantity: 2 }] })).data;
    expect(v.stock).toMatchObject({ AVAILABLE: 3 });
    expect(v.lost).toEqual([]);

    let c = await variant('VAR-0004');
    c = (await req('equipment_variant.recover', { id: c.id, updated_at: c.updated_at, date: TODAY, notes: 'ketemu', unit_ids: [car.units[0].id] })).data;
    expect(c.units.find((u) => u.id === car.units[0].id).availability).toBe('AVAILABLE');
    expect((await req('stock_transaction.list', { filters: { variant_id: 'VAR-0004' } })).data[0].type).toBe('FOUND');
    expect((await req('equipment_variant.summary', {})).data.total).toBe(156);
  });
});

describe('validasi', () => {
  it('create: nama, penyelenggara, periode, lokasi, barang', () => {
    const fields = validateCreateOpname({ name: ' ', organizer_name: '', period_start: '2026-12-31', period_end: '2026-12-30', location_ids: [], scope: 'SELECTED', variant_ids: [] }).map((e) => e.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'organizer_name', 'period_end', 'location_ids', 'variant_ids']));
  });

  it('hasil hitung: bilangan bulat ≥ 0; unit harus milik line', () => {
    const lines = [{ id: 'L1', tracking_type: 'NON_SERIALIZED', unit_ids: [], adjusted: false }, { id: 'L2', tracking_type: 'SERIALIZED', unit_ids: ['U1'], adjusted: false }];
    expect(validateSaveCount({ lines: [{ line_id: 'L1', physical_quantity: -1 }] }, lines)[0].field).toBe('lines[0].physical_quantity');
    expect(validateSaveCount({ lines: [{ line_id: 'L2', found_unit_ids: ['U9'] }] }, lines)[0].field).toBe('lines[0].found_unit_ids');
    expect(validateSaveCount({ lines: [{ line_id: 'L1', physical_quantity: null }] }, lines)).toEqual([]);
  });

  it('ditemukan kembali: keterangan wajib, tanggal tidak di masa depan', () => {
    const fields = validateRecover({ date: '2999-01-01', notes: '', quantities: [] }, 'NON_SERIALIZED', { today: '2027-01-01' }).map((e) => e.field);
    expect(fields).toEqual(['date', 'notes', 'quantities']);
  });
});
