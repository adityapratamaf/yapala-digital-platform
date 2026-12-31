import { beforeEach, describe, expect, it } from 'vitest';
import { createApiClient } from '../../src/js/core/api-client.js';
import { createMockAdapter } from '../../src/js/mocks/mock-adapter.js';
import { createInventarisStore } from '../../src/js/mocks/logistik/inventaris.mock.js';
import { validateCompleteMaintenance, validateMaintenanceInfo, validateMaintenanceItems } from '../../src/js/services/logistik/perawatan.validation.js';

/* Perawatan – Fase 5 (api-contract §5.4, D-080 s.d. D-097). */

const user = { name: 'Penguji' };
let api;

const pad = (n) => String(n).padStart(2, '0');
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const TODAY = isoDate(new Date());
const daysFromToday = (n) => isoDate(new Date(Date.now() + n * 86400000));

beforeEach(() => {
  const store = createInventarisStore();
  api = createApiClient(createMockAdapter({ handlers: store.handlers, latency: { min: 0, max: 0 }, context: { user } }));
});

const req = (op, payload) => api.request(op, payload);
const stock = async (id) => (await req('equipment_variant.get', { id })).data.stock;
const unitsOf = async (id) => (await req('equipment_variant.get', { id })).data.units;

const baseInfo = (over = {}) => ({
  status: 'SCHEDULED',
  maintenance_type: 'INSPECTION',
  name: 'Pemeriksaan Rutin',
  priority: 'NORMAL',
  scheduled_date: TODAY,
  target_date: null,
  description: null,
  executor_name: 'Tim Logistik',
  pic_name: 'Dimas',
  pic_phone: null,
  work_location: null,
  plan_notes: null,
  next_maintenance_date: null,
  cost: null,
  ...over,
});

/** Webbing Biru (3 Tersedia) + 2 unit Carabiner VAR-0004. */
async function createMaintenance(over = {}) {
  const units = (await unitsOf('VAR-0004')).filter((u) => u.availability === 'AVAILABLE').slice(0, 2).map((u) => u.id);
  const res = await req('maintenance.create', {
    ...baseInfo(over),
    items: [
      { variant_id: 'VAR-0002', location_id: 'LOC-001', source: 'AVAILABLE', quantity: 3, planned_action: 'CLEANING' },
      { variant_id: 'VAR-0004', unit_ids: units },
    ],
  });
  expect(res.success, JSON.stringify(res.errors)).toBe(true);
  return res.data;
}

describe('data contoh & daftar (D-093, D-096)', () => {
  it('6 perawatan contoh, statistik, total stok tetap 156', async () => {
    const sum = (await req('maintenance.summary', {})).data;
    expect(sum).toMatchObject({ total: 6, scheduled: 2, in_progress: 1, completed: 2, cancelled: 1 });
    expect(sum.needs_action).toBeGreaterThanOrEqual(2);
    expect((await req('equipment_variant.summary', {})).data.total).toBe(156);
    expect(await stock('VAR-0011')).toMatchObject({ MAINTENANCE: 2, total: 100 });
  });

  it('filter status NEEDS_ACTION (OR) & alasan Perlu Tindakan', async () => {
    const res = await req('maintenance.list', { page_size: 50, filters: { status: ['NEEDS_ACTION'] } });
    const byNumber = Object.fromEntries(res.data.map((r) => [r.maintenance_number, r.needs_action_reasons]));
    expect(byNumber['PR-2026-001']).toEqual(['NEEDS_REPAIR']);
    expect(byNumber['PR-2026-004']).toEqual(['LATE_START']);
    const both = await req('maintenance.list', { page_size: 50, filters: { status: ['CANCELLED', 'IN_PROGRESS'] } });
    expect(both.data.map((r) => r.status).sort()).toEqual(['CANCELLED', 'IN_PROGRESS']);
  });

  it('nomor PR-YYYY-NNN per tahun tanggal perawatan', async () => {
    expect((await req('maintenance.next_number', { scheduled_date: '2026-12-31' })).data.maintenance_number).toBe('PR-2026-006');
    expect((await req('maintenance.next_number', { scheduled_date: '2027-02-01' })).data.maintenance_number).toBe('PR-2027-002');
  });

  it('filter varian/equipment untuk Riwayat Perawatan + variant_unit_count', async () => {
    const res = await req('maintenance.list', { filters: { variant_id: 'VAR-0011' } });
    expect(res.data).toHaveLength(1);
    expect(res.data[0]).toMatchObject({ maintenance_number: 'PR-2026-001', variant_unit_count: 20 });
  });

  it('sort tidak valid → VALIDATION_ERROR', async () => {
    expect((await req('maintenance.list', { sort_by: 'cost' })).code).toBe('VALIDATION_ERROR');
  });
});

describe('available_items (D-080, D-089)', () => {
  it('per kelompok Tersedia/Perawatan/Karantina; barang keluar tidak tampil', async () => {
    const res = await req('maintenance.available_items', { page_size: 50, filters: { variant_id: ['VAR-0011', 'VAR-0012'] } });
    const rope = res.data.find((r) => r.variant.id === 'VAR-0011');
    // 100 − 40 (US-2026-002 berjalan) − 2 (hasil Perlu Perbaikan PR-2026-001).
    expect(rope.locations[0]).toMatchObject({ AVAILABLE: 58, MAINTENANCE: 2, QUARANTINE: 0 });
    const pole = res.data.find((r) => r.variant.id === 'VAR-0012');
    // 1 unit dipinjam (LN-2026-004) dan 1 unit dipegang perawatan Berjalan (PR-2026-003) → tidak tampil.
    expect(pole.units).toHaveLength(2);
    expect(pole.units.every((u) => u.availability === 'AVAILABLE')).toBe(true);
  });

  it('all = true → tanpa pagination, hanya varian aktif', async () => {
    const res = await req('maintenance.available_items', { all: true, filters: { category_id: 'CAT-001' } });
    expect(res.data.length).toBeGreaterThan(5);
    expect(res.data.some((r) => r.variant.id === 'VAR-0015')).toBe(false);
    const withInactive = await req('maintenance.available_items', { page_size: 50, filters: { variant_id: ['VAR-0015'] } });
    expect(withInactive.data).toHaveLength(1);
  });
});

describe('create / start / complete / cancel', () => {
  it('Terjadwal tidak memindahkan stok; Mulai memindahkan Tersedia → Perawatan', async () => {
    const m = await createMaintenance();
    expect(m).toMatchObject({ status: 'SCHEDULED', started_date: null });
    expect(m.maintenance_number).toMatch(/^PR-\d{4}-\d{3}$/);
    expect(await stock('VAR-0002')).toMatchObject({ AVAILABLE: 3, MAINTENANCE: 0 });
    const started = await req('maintenance.start', { id: m.id, updated_at: m.updated_at });
    expect(started.data).toMatchObject({ status: 'IN_PROGRESS', started_date: TODAY });
    expect(await stock('VAR-0002')).toMatchObject({ AVAILABLE: 0, MAINTENANCE: 3, total: 3 });
    expect((await unitsOf('VAR-0004')).filter((u) => u.availability === 'MAINTENANCE')).toHaveLength(2);
    // Barang dipegang perawatan Berjalan tidak bisa masuk perawatan lain.
    const again = await req('maintenance.create', { ...baseInfo({ status: 'IN_PROGRESS' }), items: [{ variant_id: 'VAR-0004', unit_ids: [started.data.lines[1].units[0].id] }] });
    expect(again.errors[0].message).toMatch(/sedang dirawat/);
  });

  it('Berjalan langsung (D-092) tidak boleh bertanggal di masa depan', async () => {
    const res = await req('maintenance.create', { ...baseInfo({ status: 'IN_PROGRESS', scheduled_date: daysFromToday(2) }), items: [{ variant_id: 'VAR-0002', location_id: 'LOC-001', source: 'AVAILABLE', quantity: 1 }] });
    expect(res.errors.map((e) => e.field)).toContain('scheduled_date');
  });

  it('jumlah melebihi kelompok asal ditolak', async () => {
    const res = await req('maintenance.create', { ...baseInfo(), items: [{ variant_id: 'VAR-0002', location_id: 'LOC-001', source: 'QUARANTINE', quantity: 1 }] });
    expect(res.errors).toEqual([{ field: 'items[0].quantity', message: 'Tidak ada stok Karantina di lokasi ini yang dapat dirawat.' }]);
  });

  it('selesai: Layak/Tidak Layak/Dihapuskan → kelompok tujuan + ledger DISPOSAL + unit DISPOSED (D-083, D-094)', async () => {
    const m = await createMaintenance({ status: 'IN_PROGRESS' });
    const [ns, sr] = m.lines;
    const res = await req('maintenance.complete', {
      id: m.id,
      updated_at: m.updated_at,
      completed_date: TODAY,
      cost: 75000,
      lines: [
        { line_id: ns.id, outcomes: [{ result: 'FIT', action: 'CLEANING', quantity: 1 }, { result: 'UNFIT', action: 'NONE', quantity: 1 }, { result: 'DISPOSED', action: 'NONE', quantity: 1, notes: 'Putus' }] },
        { line_id: sr.id, units: [{ unit_id: sr.units[0].id, result: 'NEEDS_REPAIR', action: 'REPAIR' }, { unit_id: sr.units[1].id, result: 'DISPOSED', action: 'NONE', notes: 'Retak' }] },
      ],
    });
    expect(res.success, JSON.stringify(res.errors)).toBe(true);
    expect(res.data).toMatchObject({ status: 'COMPLETED', cost: 75000, needs_action: true, needs_action_reasons: ['NEEDS_REPAIR'] });
    expect(res.data.summary).toMatchObject({ fit: 1, needs_repair: 1, unfit: 1, disposed: 2 });
    expect(await stock('VAR-0002')).toMatchObject({ AVAILABLE: 1, QUARANTINE: 1, MAINTENANCE: 0, total: 2 });
    expect(await stock('VAR-0004')).toMatchObject({ MAINTENANCE: 1, total: 3 });
    expect((await unitsOf('VAR-0004')).find((u) => u.id === sr.units[1].id).availability).toBe('DISPOSED');
    const ledger = (await req('stock_transaction.list', { filters: { variant_id: 'VAR-0002' } })).data[0];
    expect(ledger).toMatchObject({ type: 'DISPOSAL', lines: [expect.objectContaining({ quantity: -1 })] });
    // Selesai terkunci.
    expect((await req('maintenance.update', { id: m.id, updated_at: res.data.updated_at, ...baseInfo() })).code).toBe('CONFLICT');
  });

  it('tindak lanjut Perlu Perbaikan menghapus penanda Perlu Tindakan (D-091)', async () => {
    const list = await req('maintenance.list', { page_size: 50, filters: { variant_id: 'VAR-0011' } });
    const done = list.data[0];
    expect(done.needs_action).toBe(true);
    const follow = await req('maintenance.create', { ...baseInfo({ maintenance_type: 'REPAIR' }), items: [{ variant_id: 'VAR-0011', location_id: 'LOC-001', source: 'MAINTENANCE', quantity: 2 }] });
    expect(follow.success).toBe(true);
    expect((await req('maintenance.get', { id: done.id })).data.needs_action).toBe(false);
    // Bila tindak lanjut dibatalkan, penanda kembali.
    await req('maintenance.cancel', { id: follow.data.id, updated_at: follow.data.updated_at, reason: 'Salah input' });
    expect((await req('maintenance.get', { id: done.id })).data.needs_action).toBe(true);
  });

  it('batal dari Berjalan mengembalikan yang tadinya Tersedia', async () => {
    const m = await createMaintenance({ status: 'IN_PROGRESS' });
    expect((await req('maintenance.cancel', { id: m.id, updated_at: m.updated_at, reason: ' ' })).code).toBe('VALIDATION_ERROR');
    const res = await req('maintenance.cancel', { id: m.id, updated_at: m.updated_at, reason: 'Ditunda' });
    expect(res.data.status).toBe('CANCELLED');
    expect(await stock('VAR-0002')).toMatchObject({ AVAILABLE: 3, MAINTENANCE: 0 });
    expect((await unitsOf('VAR-0004')).filter((u) => u.availability === 'AVAILABLE')).toHaveLength(4);
  });

  it('update: Terjadwal boleh ubah barang; Berjalan hanya info; optimistic locking', async () => {
    const m = await createMaintenance();
    const up = await req('maintenance.update', { id: m.id, updated_at: m.updated_at, ...baseInfo({ name: 'Pemeriksaan Ulang' }), items: [{ variant_id: 'VAR-0002', location_id: 'LOC-001', source: 'AVAILABLE', quantity: 2 }] });
    expect(up.data).toMatchObject({ name: 'Pemeriksaan Ulang', unit_count: 2 });
    expect(up.data.history.at(-1).summary).toMatch(/Nama perawatan, Daftar barang/);
    expect((await req('maintenance.update', { id: m.id, updated_at: m.updated_at, ...baseInfo() })).code).toBe('CONFLICT');
    const started = (await req('maintenance.start', { id: m.id, updated_at: up.data.updated_at })).data;
    const locked = await req('maintenance.update', { id: m.id, updated_at: started.updated_at, ...baseInfo(), items: [] });
    expect(locked.errors.map((e) => e.field)).toContain('items');
    const info = await req('maintenance.update', { id: m.id, updated_at: started.updated_at, ...baseInfo({ executor_name: 'Bengkel A', cost: 10000 }), scheduled_date: started.scheduled_date });
    expect(info.data).toMatchObject({ executor_name: 'Bengkel A', cost: 10000, status: 'IN_PROGRESS' });
  });

  it('start mengecek ulang ketersediaan (Terjadwal tidak memesan stok)', async () => {
    const m = await createMaintenance();
    // Unit yang sama dipinjam setelah perawatan dijadwalkan.
    const loan = await req('transaction.create', {
      type: 'LOAN', borrower_name: 'Rizki', borrower_type: 'MEMBER', activity: 'Latihan', activity_location: null,
      transaction_date: TODAY, due_date: TODAY, notes: null, pic_name: null, pic_phone: null,
      items: [{ variant_id: 'VAR-0004', unit_ids: [m.lines[1].units[0].id] }],
    });
    expect(loan.success).toBe(true);
    const res = await req('maintenance.start', { id: m.id, updated_at: m.updated_at });
    expect(res.code).toBe('VALIDATION_ERROR');
    expect(res.errors[0].message).toMatch(/sedang dipinjam/);
  });
});

describe('validasi perawatan', () => {
  it('info wajib & biaya', () => {
    const errors = validateMaintenanceInfo({ cost: -1 }, { today: TODAY });
    expect(errors.map((e) => e.field)).toEqual(expect.arrayContaining(['status', 'maintenance_type', 'name', 'priority', 'scheduled_date', 'executor_name', 'pic_name', 'cost']));
  });

  it('barang: minimal satu, kombinasi unik, kelompok wajib', () => {
    expect(validateMaintenanceItems([])[0].field).toBe('items');
    const dup = validateMaintenanceItems([
      { variant_id: 'V', location_id: 'L', source: 'AVAILABLE', quantity: 1 },
      { variant_id: 'V', location_id: 'L', source: 'AVAILABLE', quantity: 1 },
      { variant_id: 'V', location_id: 'L', quantity: 1 },
    ]);
    expect(dup.map((e) => e.field)).toEqual(['items[1].source', 'items[2].source']);
  });

  it('selesai: total per baris, Dihapuskan wajib keterangan, semua baris', () => {
    const lines = [{ id: 'L1', tracking_type: 'NON_SERIALIZED', quantity: 3, unit_ids: [] }, { id: 'L2', tracking_type: 'SERIALIZED', quantity: 1, unit_ids: ['U1'] }];
    const errors = validateCompleteMaintenance(
      { completed_date: TODAY, lines: [{ line_id: 'L1', outcomes: [{ result: 'FIT', action: 'NONE', quantity: 1 }, { result: 'DISPOSED', action: 'NONE', quantity: 1 }] }] },
      lines,
      { startedDate: TODAY, today: TODAY },
    );
    expect(errors.map((e) => e.field)).toEqual(['lines[0].outcomes[1].notes', 'lines[0].outcomes', 'lines']);
  });
});
