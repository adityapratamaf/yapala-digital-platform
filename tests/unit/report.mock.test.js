import { beforeEach, describe, expect, it } from 'vitest';
import { createApiClient } from '../../src/js/core/api-client.js';
import { createMockAdapter } from '../../src/js/mocks/mock-adapter.js';
import { createInventarisStore } from '../../src/js/mocks/logistik/inventaris.mock.js';
import { monthsBetween } from '../../src/js/mocks/logistik/report.mock.js';
import { periodRange } from '../../src/js/modules/logistik/laporan/report-period.js';

/* Laporan & Dashboard – Fase 7 (api-contract §5.6, D-115 s.d. D-125). Data contoh tetap (seed). */

const user = { name: 'Penguji' };
let api;
const F = { date_from: '2026-07-01', date_to: '2026-12-31' };

beforeEach(() => {
  const store = createInventarisStore();
  api = createApiClient(createMockAdapter({ handlers: store.handlers, latency: { min: 0, max: 0 }, context: { user } }));
});

const req = (op, payload) => api.request(op, payload);

describe('periode (D-119)', () => {
  it('preset dihitung dari tanggal perangkat; bulan inklusif', () => {
    const now = new Date(2027, 0, 15);
    expect(periodRange('6m', {}, now)).toEqual({ date_from: '2026-08-01', date_to: '2027-01-15' });
    expect(periodRange('12m', {}, now).date_from).toBe('2026-02-01');
    expect(periodRange('year', {}, now)).toEqual({ date_from: '2027-01-01', date_to: '2027-01-15' });
    expect(periodRange('last_year', {}, now)).toEqual({ date_from: '2026-01-01', date_to: '2026-12-31' });
    expect(periodRange('custom', { from: '2026-05-02', to: '2026-06-30' }, now)).toEqual({ date_from: '2026-05-02', date_to: '2026-06-30' });
    expect(monthsBetween('2026-11-15', '2027-02-01')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
  });

  it('tanggal tidak valid / lebih dari 24 bulan → VALIDATION_ERROR', async () => {
    expect((await req('report.inventory', { date_from: 'x', date_to: '2026-12-31' })).code).toBe('VALIDATION_ERROR');
    const long = await req('report.inventory', { date_from: '2024-01-01', date_to: '2026-12-31' });
    expect(long.errors[0].message).toBe('Rentang laporan maksimal 24 bulan.');
  });
});

describe('dashboard.summary (D-116)', () => {
  it('kartu, tren dari ledger, perlu perhatian, aktivitas terbaru', async () => {
    const d = (await req('dashboard.summary', F)).data;
    expect(d.cards).toEqual({ total: 156, available: 100, out: 52, maintenance_quarantine: 4 });
    expect(d.trend.months).toHaveLength(6);
    expect(d.trend.total.at(-1)).toBe(d.trend_footer.total); // tren akhir = total stok semua varian (termasuk nonaktif)
    expect(d.trend_footer).toMatchObject({ total: 158, active_stock: 156 });
    expect(d.attention.overdue_transactions.count).toBe(2);
    expect(d.attention.maintenance_needs_action.count).toBe(2);
    expect(d.attention.running_opnames.items[0].opname_number).toBe('SO-2026-003');
    expect(d.recent_activity).toHaveLength(10);
    const sorted = [...d.recent_activity].sort((a, b) => b.at.localeCompare(a.at));
    expect(d.recent_activity).toEqual(sorted);
  });
});

describe('report.* (D-118, D-120, D-125)', () => {
  it('inventaris: saat ini + tren; filter lokasi membatasi stok', async () => {
    const d = (await req('report.inventory', F)).data;
    expect(d.summary).toMatchObject({ variant_count: 14, total: 156 });
    expect(d.by_category[0]).toMatchObject({ category: { name: 'Climbing' } });
    expect(d.rows).toHaveLength(15); // aktif + nonaktif
    const sekre = (await req('report.inventory', { ...F, location_id: 'LOC-002' })).data;
    expect(sekre.summary.total).toBe(6);
    expect(sekre.rows.every((r) => r.stock.total > 0)).toBe(true);
  });

  it('transaksi: per bulan per jenis, status, 5 barang teratas tanpa Batal', async () => {
    const d = (await req('report.transactions', F)).data;
    expect(d.summary).toMatchObject({ total: 6, loan: 4, usage: 2, overdue: 2, cancelled: 1 });
    expect(d.per_month.loan.reduce((s, n) => s + n, 0)).toBe(4);
    expect(d.top_items).toHaveLength(5);
    expect(d.top_items[0].variant.variant_code).toBe('CLB-004-0001');
    const sekre = (await req('report.transactions', { ...F, location_id: 'LOC-002' })).data;
    expect(sekre.rows.length).toBeLessThan(d.rows.length);
  });

  it('stock opname: hasil per opname yang sudah dihitung, status', async () => {
    const d = (await req('report.stock_opname', F)).data;
    expect(d.per_opname.map((o) => o.opname_number)).toEqual(['SO-2026-002', 'SO-2026-003']);
    expect(d.per_opname[1]).toMatchObject({ short: 1 });
    expect(d.by_status).toMatchObject({ review: 1, completed: 1, cancelled: 1 });
  });

  it('perawatan: per bulan, hasil, biaya tanpa Batal', async () => {
    const d = (await req('report.maintenance', F)).data;
    expect(d.summary.cost_total).toBe(85000);
    expect(d.per_month.cost.reduce((s, n) => s + n, 0)).toBe(85000);
    expect(d.by_result).toEqual({ fit: 20, needs_repair: 2, unfit: 0, disposed: 0 });
  });

  it('kategori: hanya data yang memuat barang kategori tsb.', async () => {
    const d = (await req('report.transactions', { ...F, category_id: 'CAT-003' })).data; // Camping
    expect(d.rows.length).toBeGreaterThan(0);
    expect(d.top_items.length).toBeGreaterThan(0);
    expect(d.top_items.every((t) => t.variant.variant_code.startsWith('CMP'))).toBe(true);
  });
});

describe('AI Insight (D-127 s.d. D-129)', () => {
  it('report.insight: belum ada ringkasan hari ini → nonaktif', async () => {
    expect((await req('report.insight', {})).data).toEqual({ available: false, reason: 'NOT_GENERATED' });
  });
});

describe('system.last_updated (D-130)', () => {
  it('waktu terbaru dari semua riwayat', async () => {
    const { last_updated_at: at } = (await req('system.last_updated')).data;
    expect(at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    const mnt = (await req('maintenance.get', { id: 'MNT-00001' })).data.history.map((h) => h.at);
    mnt.forEach((t) => expect(at >= t).toBe(true));
  });
});
