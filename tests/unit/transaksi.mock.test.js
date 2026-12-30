import { beforeEach, describe, expect, it } from 'vitest';
import { createApiClient } from '../../src/js/core/api-client.js';
import { createMockAdapter } from '../../src/js/mocks/mock-adapter.js';
import { createInventarisStore } from '../../src/js/mocks/logistik/inventaris.mock.js';
import { validateReturnTransaction, validateTransactionInfo, validateTransactionItems } from '../../src/js/services/logistik/transaksi.validation.js';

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

const baseInfo = (over = {}) => ({
  type: 'LOAN',
  borrower_name: 'Rizki Maulana',
  borrower_type: 'MEMBER',
  activity: 'Latihan Panjat Tebing',
  activity_location: 'Tebing Citatah',
  transaction_date: TODAY,
  due_date: daysFromToday(5),
  notes: null,
  pic_name: null,
  pic_phone: null,
  ...over,
});

async function createLoan(over = {}) {
  const v4 = (await req('equipment_variant.get', { id: 'VAR-0004' })).data;
  const res = await req('transaction.create', {
    ...baseInfo(over),
    items: over.items ?? [
      { variant_id: 'VAR-0001', location_id: 'LOC-001', quantity: 3 },
      { variant_id: 'VAR-0004', unit_ids: [v4.units[0].id, v4.units[1].id] },
    ],
  });
  return res;
}

describe('transaction.create (D-067 s.d. D-071)', () => {
  it('nomor otomatis per jenis per tahun, stok pindah ke Peminjaman / Penggunaan (D-056, D-070)', async () => {
    const year = TODAY.slice(0, 4);
    const expected = (await req('transaction.next_number', { type: 'LOAN', transaction_date: TODAY })).data.transaction_number;
    expect(expected).toMatch(new RegExp(`^LN-${year}-[0-9]{3}$`));
    const loan = await createLoan();
    expect(loan.success).toBe(true);
    expect(loan.data).toMatchObject({ transaction_number: expected, status: 'ONGOING', item_count: 2, unit_count: 5 });
    expect(await stock('VAR-0001')).toMatchObject({ AVAILABLE: 4, BORROWED: 3, total: 7 });
    expect(await stock('VAR-0004')).toMatchObject({ AVAILABLE: 2, BORROWED: 2, total: 4 });

    const usage = await req('transaction.create', { ...baseInfo({ type: 'USAGE' }), items: [{ variant_id: 'VAR-0001', location_id: 'LOC-001', quantity: 1 }] });
    expect(usage.data.transaction_number).toMatch(new RegExp(`^US-${year}-[0-9]{3}$`));
    expect(await stock('VAR-0001')).toMatchObject({ AVAILABLE: 3, IN_USE: 1, BORROWED: 3 });
  });

  it('menolak stok melebihi Tersedia, unit tidak tersedia, dan varian nonaktif', async () => {
    const over = await req('transaction.create', { ...baseInfo(), items: [{ variant_id: 'VAR-0001', location_id: 'LOC-001', quantity: 99 }] });
    expect(over.code).toBe('VALIDATION_ERROR');
    expect(over.errors[0]).toEqual({ field: 'items[0].quantity', message: 'Stok tersedia di lokasi ini tinggal 7.' });

    await createLoan();
    const v4 = (await req('equipment_variant.get', { id: 'VAR-0004' })).data;
    const taken = await req('transaction.create', { ...baseInfo(), items: [{ variant_id: 'VAR-0004', unit_ids: [v4.units[0].id] }] });
    expect(taken.errors[0].field).toBe('items[0].unit_ids');
    expect(taken.errors[0].message).toMatch(/sudah tidak tersedia/);

    const inactive = await req('transaction.create', { ...baseInfo(), items: [{ variant_id: 'VAR-0015', unit_ids: ['UNT-99999'] }] });
    expect(inactive.errors[0].message).toMatch(/nonaktif/);
  });

  it('validasi info: wajib, maks 100 karakter, jatuh tempo ≥ tanggal, no. kontak (D-076)', () => {
    const errors = validateTransactionInfo(baseInfo({ borrower_name: ' ', borrower_type: '', activity: 'x'.repeat(101), due_date: daysFromToday(-1), pic_phone: '0812abc' }));
    expect(errors.map((e) => e.field)).toEqual(['borrower_name', 'borrower_type', 'activity', 'due_date', 'pic_phone']);
    expect(validateTransactionItems([])).toEqual([{ field: 'items', message: 'Pilih minimal satu inventaris.' }]);
    expect(validateTransactionItems([{ variant_id: 'V', location_id: 'L', quantity: 1 }, { variant_id: 'V', location_id: 'L', quantity: 2 }]).map((e) => e.field)).toEqual(['items[1].location_id']);
  });
});

describe('transaction.list / summary', () => {
  it('data contoh: 6 transaksi dengan semua status (transaksi.data.js)', async () => {
    const res = await req('transaction.list', { page_size: 50 });
    expect(res.data.map((r) => [r.transaction_number, r.status])).toEqual([
      ['US-2026-002', 'ONGOING'],
      ['LN-2026-004', 'ONGOING'],
      ['LN-2026-003', 'ONGOING'],
      ['LN-2026-002', 'CANCELLED'],
      ['US-2026-001', 'COMPLETED'],
      ['LN-2026-001', 'COMPLETED'],
    ]);
    // Data contoh tidak berisi barang hilang → total stok tetap.
    expect((await req('equipment_variant.summary', {})).data.total).toBe(156);
    expect(await stock('VAR-0007')).toMatchObject({ AVAILABLE: 2, MAINTENANCE: 1, total: 3 });
  });

  it('filter tab, terlambat, varian; statistik mengabaikan filter status (D-076)', async () => {
    const before = (await req('transaction.summary', {})).data;
    const loan = (await createLoan({ borrower_name: 'Penguji Batal' })).data;
    await req('transaction.create', { ...baseInfo({ type: 'USAGE', borrower_name: 'Tim Uji', borrower_type: 'GROUP', transaction_date: daysFromToday(-10), due_date: daysFromToday(-3) }), items: [{ variant_id: 'VAR-0002', location_id: 'LOC-001', quantity: 1 }] });
    await req('transaction.cancel', { id: loan.id, updated_at: loan.updated_at, reason: 'Kegiatan batal' });

    const overdue = await req('transaction.list', { page_size: 50, filters: { is_overdue: true } });
    expect(overdue.data.map((r) => r.borrower_name)).toContain('Tim Uji');
    expect(overdue.data.every((r) => r.is_overdue)).toBe(true);

    const cancelled = await req('transaction.list', { page_size: 50, filters: { status: ['CANCELLED'] } });
    expect(cancelled.data.map((r) => r.borrower_name)).toContain('Penguji Batal');
    expect(cancelled.data.every((r) => r.status === 'CANCELLED')).toBe(true);

    const summary = (await req('transaction.summary', { filters: { status: ['CANCELLED'] } })).data;
    expect(summary.total - before.total).toBe(2);
    expect(summary.ongoing - before.ongoing).toBe(1);
    expect(summary.cancelled - before.cancelled).toBe(1);
    expect(summary.overdue - before.overdue).toBe(1);

    // D-077: OVERDUE di filter status; beberapa nilai digabung OR.
    const overdueOrCancelled = await req('transaction.list', { page_size: 50, filters: { status: ['OVERDUE', 'CANCELLED'] } });
    expect(overdueOrCancelled.data.every((r) => r.is_overdue || r.status === 'CANCELLED')).toBe(true);
    expect(overdueOrCancelled.data.map((r) => r.borrower_name)).toEqual(expect.arrayContaining(['Tim Uji', 'Penguji Batal']));
    const ongoing = await req('transaction.list', { page_size: 50, filters: { status: ['ONGOING'] } });
    expect(ongoing.data.map((r) => r.borrower_name)).toContain('Tim Uji'); // Berjalan mencakup yang terlambat

    const byVariant = await req('transaction.list', { filters: { variant_id: 'VAR-0004' } });
    expect(byVariant.data.map((r) => [r.transaction_number, r.variant_unit_count])).toEqual([[loan.transaction_number, 2]]);
    const search = await req('transaction.list', { search: 'tim uji' });
    expect(search.data).toHaveLength(1);
  });

  it('available_items hanya varian aktif dengan stok Tersedia', async () => {
    const res = await req('transaction.available_items', { page_size: 50 });
    expect(res.data.every((r) => r.available > 0)).toBe(true);
    expect(res.data.find((r) => r.variant.id === 'VAR-0015')).toBeUndefined();
    const helm = res.data.find((r) => r.variant.id === 'VAR-0008');
    expect(helm.units.length).toBe(helm.available);
  });
});

describe('transaction.update / cancel (D-071)', () => {
  it('edit hanya data info, tercatat di riwayat; batal mengembalikan stok', async () => {
    const t = (await createLoan()).data;
    const up = await req('transaction.update', { id: t.id, updated_at: t.updated_at, activity: 'Latihan Rutin', due_date: daysFromToday(7), pic_name: 'Dimas', pic_phone: '0812-3456' });
    expect(up.success).toBe(true);
    expect(up.data.history.at(-1).summary).toMatch(/Kegiatan, Jatuh tempo, Nama penanggung jawab, No. kontak/);

    const stale = await req('transaction.cancel', { id: t.id, updated_at: t.updated_at, reason: 'x' });
    expect(stale.code).toBe('CONFLICT');

    const noReason = await req('transaction.cancel', { id: t.id, updated_at: up.data.updated_at, reason: ' ' });
    expect(noReason.errors[0].field).toBe('reason');

    const cancel = await req('transaction.cancel', { id: t.id, updated_at: up.data.updated_at, reason: 'Salah input' });
    expect(cancel.data.status).toBe('CANCELLED');
    expect(await stock('VAR-0001')).toMatchObject({ AVAILABLE: 7, BORROWED: 0 });
    expect(await stock('VAR-0004')).toMatchObject({ AVAILABLE: 4, BORROWED: 0 });

    const again = await req('transaction.update', { id: t.id, updated_at: cancel.data.updated_at, activity: 'x', due_date: TODAY });
    expect(again.code).toBe('CONFLICT');
  });
});

describe('transaction.return (D-064, D-072, D-074)', () => {
  it('tanpa parsial: semua baris & unit wajib dicatat', async () => {
    const t = (await createLoan()).data;
    const res = await req('transaction.return', { id: t.id, updated_at: t.updated_at, return_date: TODAY, lines: [{ line_id: t.lines[0].id, outcomes: [{ condition: 'GOOD', quantity: 2 }] }] });
    expect(res.errors.map((e) => e.field)).toEqual(['lines[0].outcomes', 'lines']);
  });

  it('Baik → Tersedia, Rusak → Perawatan/Karantina, Hilang → keluar stok + ledger LOSS', async () => {
    const t = (await createLoan()).data;
    const [ns, sr] = t.lines;
    const res = await req('transaction.return', {
      id: t.id,
      updated_at: t.updated_at,
      return_date: TODAY,
      lines: [
        { line_id: ns.id, outcomes: [{ condition: 'GOOD', quantity: 1 }, { condition: 'DAMAGED', quantity: 1, destination: 'MAINTENANCE', notes: 'Sobek' }, { condition: 'LOST', quantity: 1, notes: 'Jatuh ke jurang' }] },
        { line_id: sr.id, units: [{ unit_id: sr.units[0].id, condition: 'DAMAGED', destination: 'QUARANTINE', notes: 'Retak' }, { unit_id: sr.units[1].id, condition: 'GOOD' }] },
      ],
    });
    expect(res.success).toBe(true);
    expect(res.data.status).toBe('COMPLETED');
    expect(res.data.summary).toMatchObject({ returned_count: 4, damaged_count: 2, lost_count: 1, outstanding_count: 0 });
    expect(await stock('VAR-0001')).toMatchObject({ AVAILABLE: 5, BORROWED: 0, MAINTENANCE: 1, total: 6 });
    expect(await stock('VAR-0004')).toMatchObject({ AVAILABLE: 3, QUARANTINE: 1, BORROWED: 0, total: 4 });
    const ledger = await req('stock_transaction.list', { filters: { variant_id: 'VAR-0001' } });
    expect(ledger.data[0]).toMatchObject({ type: 'LOSS', lines: [expect.objectContaining({ quantity: -1 })] });

    const twice = await req('transaction.return', { id: t.id, updated_at: res.data.updated_at, return_date: TODAY, lines: [] });
    expect(twice.code).toBe('CONFLICT');
  });

  it('unit Serialized hilang tidak dihitung stok tetapi tetap tampil sebagai LOST', async () => {
    const v4 = (await req('equipment_variant.get', { id: 'VAR-0004' })).data;
    const t = (await req('transaction.create', { ...baseInfo(), items: [{ variant_id: 'VAR-0004', unit_ids: [v4.units[0].id] }] })).data;
    await req('transaction.return', { id: t.id, updated_at: t.updated_at, return_date: TODAY, lines: [{ line_id: t.lines[0].id, units: [{ unit_id: v4.units[0].id, condition: 'LOST', notes: 'Hilang' }] }] });
    const after = (await req('equipment_variant.get', { id: 'VAR-0004' })).data;
    expect(after.stock.total).toBe(3);
    expect(after.units.find((u) => u.id === v4.units[0].id).availability).toBe('LOST');
  });

  it('validasi pengembalian: tujuan & keterangan rusak, tanggal tidak melewati hari ini', () => {
    const lines = [{ id: 'L1', tracking_type: 'NON_SERIALIZED', quantity: 2, unit_ids: [] }];
    const errors = validateReturnTransaction(
      { return_date: daysFromToday(1), lines: [{ line_id: 'L1', outcomes: [{ condition: 'DAMAGED', quantity: 2 }] }] },
      lines,
      { transactionDate: TODAY, today: TODAY },
    );
    expect(errors.map((e) => e.field)).toEqual(['return_date', 'lines[0].outcomes[0].destination', 'lines[0].outcomes[0].notes']);
  });
});
