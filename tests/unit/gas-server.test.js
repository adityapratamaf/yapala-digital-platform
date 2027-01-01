import { describe, expect, it } from 'vitest';
import { buildSeedDb, fromValues, handle, headerFor, SCHEMA, TABLES, toRows, WRITE_OPERATIONS } from '../../src/gas/server/index.js';
import { createGasAdapter, isGasRuntime } from '../../src/js/core/gas-adapter.js';

/** Simulasikan penyimpanan Sheets: tabel → nilai 2D teks (header + baris) → tabel. */
function roundTrip(db) {
  return Object.fromEntries(TABLES.map((t) => [t, fromValues(t, [headerFor(t), ...toRows(t, db[t])])]));
}

describe('backend GAS – pemetaan sheet (D-061)', () => {
  it('setiap tabel punya sheet dengan nama bahasa Inggris huruf besar', () => {
    TABLES.forEach((t) => expect(SCHEMA[t].sheet).toMatch(/^[A-Z_]+$/));
  });

  it('round-trip seluruh data contoh tanpa kehilangan nilai', () => {
    const seed = buildSeedDb();
    const back = roundTrip(seed);
    TABLES.forEach((t) => expect(back[t]).toEqual(JSON.parse(JSON.stringify(seed[t]))));
  });

  it('semua sel disimpan sebagai teks; null jadi sel kosong', () => {
    const rows = toRows('variants', buildSeedDb().variants);
    rows.flat().forEach((cell) => expect(typeof cell).toBe('string'));
    const header = headerFor('variants');
    expect(rows[0][header.indexOf('brand_id')]).toBe(''); // CLB-001-0001 tanpa merk
    expect(rows[0][header.indexOf('is_active')]).toBe('TRUE');
  });

  it('kolom dicocokkan lewat header (urutan kolom di sheet boleh berubah)', () => {
    const values = [['name', 'is_active', 'id'], ['Climbing', 'TRUE', 'CAT-001']];
    expect(fromValues('categories', values)).toEqual([{ id: 'CAT-001', code: null, name: 'Climbing', is_active: true }]); // kolom code tidak ada di sheet → null (D-062)
  });
});

describe('backend GAS – eksekusi operasi', () => {
  const user = { name: 'owner@example.com' };

  it('operasi baca tidak mengubah tabel', () => {
    const db = roundTrip(buildSeedDb());
    const { response, changedTables } = handle('equipment_variant.list', { page_size: 5 }, db, user);
    expect(response.success).toBe(true);
    expect(response.meta.total_items).toBe(15);
    expect(changedTables).toEqual([]);
  });

  it('operasi tulis melaporkan tabel yang berubah dan memakai user dari sesi', () => {
    const db = roundTrip(buildSeedDb());
    const v = handle('equipment_variant.get', { id: 'VAR-0001' }, db, user).response.data;
    const { response, changedTables, db: next } = handle(
      'equipment_variant.stock_in',
      { id: v.id, updated_at: v.updated_at, date: '2026-12-30', procurement_year: 2026, funding_source_id: 'FND-001', notes: 'Uji spike', quantities: [{ location_id: 'LOC-001', quantity: 2 }] },
      db,
      user,
    );
    expect(response.success).toBe(true);
    expect(changedTables.sort()).toEqual(['balances', 'changeLogs', 'stockTransactions', 'variants']);
    expect(next.stockTransactions.at(-1).created_by).toBe('owner@example.com');
    // Disimpan lalu dimuat ulang (simulasi request berikutnya) → data tetap ada & ID lanjut
    const reloaded = roundTrip(next);
    const again = handle('equipment_variant.get', { id: 'VAR-0001' }, reloaded, user).response.data;
    expect(again.stock.AVAILABLE).toBe(9);
    expect(reloaded.stockTransactions.at(-1).id).toBe('STX-00016');
  });

  it('daftar operasi tulis sesuai cakupan spike', () => {
    expect(WRITE_OPERATIONS).toEqual([
      'equipment.create', 'equipment_variant.update', 'equipment_variant.activate', 'equipment_variant.deactivate', 'equipment_variant.stock_in',
      'transaction.create', 'transaction.update', 'transaction.cancel', 'transaction.return',
      'maintenance.create', 'maintenance.update', 'maintenance.start', 'maintenance.complete', 'maintenance.cancel',
      'stock_opname.create', 'stock_opname.update', 'stock_opname.start', 'stock_opname.save_count', 'stock_opname.submit_count',
      'stock_opname.adjust', 'stock_opname.finalize', 'stock_opname.cancel', 'equipment_variant.recover',
    ]);
  });

  it('operasi tidak dikenal → SERVER_ERROR tanpa mengubah data', () => {
    const { response, changedTables } = handle('loan.create', {}, roundTrip(buildSeedDb()), user);
    expect(response).toMatchObject({ success: false, code: 'SERVER_ERROR' });
    expect(changedTables).toEqual([]);
  });
});

describe('adapter GAS di frontend', () => {
  it('mendeteksi runtime GAS', () => {
    expect(isGasRuntime({})).toBe(false);
    expect(isGasRuntime({ google: { script: { run: {} } } })).toBe(true);
  });

  it('mengirim payload sebagai JSON string dan mem-parse response', async () => {
    let received;
    const run = {
      withSuccessHandler(fn) {
        this.ok = fn;
        return this;
      },
      withFailureHandler(fn) {
        this.err = fn;
        return this;
      },
      api(op, json) {
        received = { op, json };
        this.ok(JSON.stringify({ success: true, message: 'ok', data: { echo: JSON.parse(json) }, meta: null }));
      },
    };
    const adapter = createGasAdapter({ google: { script: { run } } });
    const res = await adapter.request('equipment_variant.get', { id: 'VAR-0001' });
    expect(received).toEqual({ op: 'equipment_variant.get', json: '{"id":"VAR-0001"}' });
    expect(res.data.echo).toEqual({ id: 'VAR-0001' });
  });
});

describe('backend GAS – Transaksi (Fase 4)', () => {
  const user = { name: 'owner@example.com' };

  it('transaksi & hasil pengembalian tetap utuh setelah ditulis ke sheet dan dimuat ulang', () => {
    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    let db = roundTrip(buildSeedDb());
    const v4 = handle('equipment_variant.get', { id: 'VAR-0004' }, db, user).response.data;
    const created = handle(
      'transaction.create',
      { type: 'LOAN', borrower_name: 'Rizki', borrower_type: 'MEMBER', activity: 'Latihan', transaction_date: iso, due_date: iso, items: [{ variant_id: 'VAR-0001', location_id: 'LOC-001', quantity: 2 }, { variant_id: 'VAR-0004', unit_ids: [v4.units[0].id] }] },
      db,
      user,
    );
    expect(created.response.success).toBe(true);
    expect(created.changedTables.sort()).toEqual(['balances', 'transactionHistory', 'transactionLines', 'transactions', 'units']);
    db = roundTrip(created.db);
    const t = handle('transaction.get', { id: created.response.data.id }, db, user).response.data;
    expect(t.lines.map((l) => l.return)).toEqual([null, null]);
    const returned = handle(
      'transaction.return',
      { id: t.id, updated_at: t.updated_at, return_date: iso, lines: [{ line_id: t.lines[0].id, outcomes: [{ condition: 'GOOD', quantity: 2 }] }, { line_id: t.lines[1].id, units: [{ unit_id: v4.units[0].id, condition: 'LOST', notes: 'Hilang' }] }] },
      db,
      user,
    );
    expect(returned.response.success).toBe(true);
    db = roundTrip(returned.db);
    const after = handle('transaction.get', { id: t.id }, db, user).response.data;
    expect(after.status).toBe('COMPLETED');
    expect(after.lines[1].return.units[0]).toMatchObject({ condition: 'LOST' });
    expect(handle('equipment_variant.get', { id: 'VAR-0004' }, db, user).response.data.units[0].availability).toBe('LOST');
  });
});
