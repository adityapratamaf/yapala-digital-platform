/**
 * Entry bundle backend GAS (D-061, spike backend). Di-bundle oleh vite.gas.config.js menjadi
 * dist/gas/Server.js berbentuk IIFE → global `YDP` yang dipakai Code.js & Setup.js.
 *
 * Logika bisnis TIDAK ditulis ulang: memakai inventaris.mock.js (validasi, kode otomatis,
 * optimistic locking, ledger stok, riwayat) yang sama dengan frontend, sehingga perilaku
 * mock dan backend identik. Lapisan ini hanya memetakan tabel ↔ sheet.
 */
import { createInventarisStore, DB_TABLES } from '../../js/mocks/logistik/inventaris.mock.js';
import { ERROR_CODES, fail, isEnvelope, ok } from '../../js/core/response.js';
import { buildInsightInput, buildInsightPrompt, INSIGHT_SECTIONS, parseInsightText } from './insight.js';

export { ok, fail };

/** Operasi yang mengubah data → dijalankan di bawah LockService dan disimpan ke Sheets. */
export const WRITE_OPERATIONS = [
  'equipment.create',
  'equipment_variant.update',
  'equipment_variant.activate',
  'equipment_variant.deactivate',
  'equipment_variant.stock_in',
  // Fase 4 – Transaksi
  'transaction.create',
  'transaction.update',
  'transaction.cancel',
  'transaction.return',
  // Fase 5 – Perawatan
  'maintenance.create',
  'maintenance.update',
  'maintenance.start',
  'maintenance.complete',
  'maintenance.cancel',
  // Fase 6 – Stock Opname
  'stock_opname.create',
  'stock_opname.update',
  'stock_opname.start',
  'stock_opname.save_count',
  'stock_opname.submit_count',
  'stock_opname.adjust',
  'stock_opname.finalize',
  'stock_opname.cancel',
  'equipment_variant.recover',
];

/* ---------- skema sheet (nama tabel/kolom bahasa Inggris, PRD §8) ---------- */

const s = (key) => ({ key, type: 'string' });
const n = (key) => ({ key, type: 'number' });
const b = (key) => ({ key, type: 'boolean' });
const j = (key) => ({ key, type: 'json' });
/** JSON yang boleh kosong → null (bukan []), mis. hasil pengembalian. */
const jn = (key) => ({ key, type: 'json', nullable: true });
const q = (bucket) => ({
  key: `qty_${bucket.toLowerCase()}`,
  type: 'number',
  get: (row) => row.quantities?.[bucket] ?? 0,
  set: (row, v) => {
    row.quantities = row.quantities ?? {};
    row.quantities[bucket] = v ?? 0;
  },
});

export const SCHEMA = {
  categories: { sheet: 'CATEGORIES', columns: [s('id'), s('code'), s('name'), b('is_active')] }, // code: D-062
  brands: { sheet: 'BRANDS', columns: [s('id'), s('name'), b('is_active')] },
  uoms: { sheet: 'UOMS', columns: [s('id'), s('name'), b('is_active')] },
  locations: { sheet: 'LOCATIONS', columns: [s('id'), s('name'), s('description'), b('is_active')] },
  fundingSources: { sheet: 'FUNDING_SOURCES', columns: [s('id'), s('name'), b('is_active')] }, // D-063
  equipment: {
    sheet: 'EQUIPMENT',
    columns: [s('id'), s('catalog_code'), s('name'), s('category_id'), s('uom_id'), s('tracking_type'), s('description'), n('default_unit_price'), s('created_at'), s('updated_at'), s('created_by'), s('updated_by')],
  },
  variants: {
    sheet: 'EQUIPMENT_VARIANTS',
    columns: [s('id'), s('equipment_id'), s('variant_code'), s('brand_id'), s('color'), s('length'), s('size'), s('model'), s('specification'), n('unit_price'), b('is_active'), j('photos'), s('created_at'), s('updated_at'), s('created_by'), s('updated_by')],
  },
  balances: {
    sheet: 'STOCK_BALANCES',
    columns: [s('variant_id'), s('location_id'), q('AVAILABLE'), q('IN_USE'), q('BORROWED'), q('MAINTENANCE'), q('QUARANTINE')],
  },
  units: {
    sheet: 'EQUIPMENT_UNITS',
    columns: [s('id'), s('variant_id'), s('inventory_code'), s('serial_number'), s('location_id'), s('acquisition_date'), n('acquisition_price'), n('procurement_year'), s('funding_source_id'), s('availability'), s('created_at')],
  },
  stockTransactions: { sheet: 'STOCK_TRANSACTIONS', columns: [s('id'), s('variant_id'), s('type'), s('date'), n('procurement_year'), s('funding_source_id'), s('notes'), j('lines'), s('created_at'), s('created_by')] },
  // Fase 4 – Transaksi (api-contract §5.3)
  transactions: {
    sheet: 'TRANSACTIONS',
    columns: [
      s('id'), s('transaction_number'), s('type'), s('status'), s('borrower_name'), s('borrower_type'), s('activity'), s('activity_location'),
      s('transaction_date'), s('due_date'), s('notes'), s('pic_name'), s('pic_phone'),
      s('return_date'), s('return_notes'), s('returned_at'), s('returned_by'), s('cancel_reason'), s('cancelled_at'), s('cancelled_by'),
      s('created_at'), s('created_by'), s('updated_at'), s('updated_by'),
    ],
  },
  transactionLines: {
    sheet: 'TRANSACTION_LINES',
    columns: [s('id'), s('transaction_id'), s('variant_id'), s('location_id'), n('quantity'), j('unit_ids'), jn('return')],
  },
  transactionHistory: { sheet: 'TRANSACTION_HISTORY', columns: [s('id'), s('transaction_id'), s('action'), s('summary'), s('at'), s('by')] },
  // Fase 5 – Perawatan (api-contract §5.4)
  maintenances: {
    sheet: 'MAINTENANCES',
    columns: [
      s('id'), s('maintenance_number'), s('maintenance_type'), s('name'), s('priority'), s('status'),
      s('scheduled_date'), s('target_date'), s('started_date'), s('completed_date'),
      s('description'), s('executor_name'), s('pic_name'), s('pic_phone'), s('work_location'), s('plan_notes'), s('next_maintenance_date'),
      n('cost'), s('source_transaction_id'), s('result_summary'), s('follow_up'), s('completed_at'), s('completed_by'),
      s('cancel_reason'), s('cancelled_at'), s('cancelled_by'), s('created_at'), s('created_by'), s('updated_at'), s('updated_by'),
    ],
  },
  maintenanceLines: {
    sheet: 'MAINTENANCE_LINES',
    columns: [s('id'), s('maintenance_id'), s('variant_id'), s('location_id'), s('source'), n('quantity'), j('unit_ids'), jn('unit_sources'), s('planned_action'), jn('result')],
  },
  maintenanceHistory: { sheet: 'MAINTENANCE_HISTORY', columns: [s('id'), s('maintenance_id'), s('action'), s('summary'), s('at'), s('by')] },
  // Fase 6 – Stock Opname (api-contract §5.5)
  stockOpnames: {
    sheet: 'STOCK_OPNAMES',
    columns: [
      s('id'), s('opname_number'), s('name'), s('status'), j('location_ids'), s('organizer_name'), s('description'), s('scope'), j('variant_ids'),
      s('period_start'), s('period_end'), s('started_date'), s('completed_date'), s('summary_notes'), s('completed_at'), s('completed_by'),
      s('cancel_reason'), s('cancelled_at'), s('cancelled_by'), s('created_at'), s('created_by'), s('updated_at'), s('updated_by'),
    ],
  },
  stockOpnameLines: {
    sheet: 'STOCK_OPNAME_LINES',
    // found_unit_ids null = belum dihitung (bukan []) → jn.
    columns: [s('id'), s('opname_id'), s('variant_id'), s('location_id'), n('system_quantity'), j('unit_ids'), n('physical_quantity'), jn('found_unit_ids'), s('notes'), jn('adjustment')],
  },
  stockOpnameHistory: { sheet: 'STOCK_OPNAME_HISTORY', columns: [s('id'), s('opname_id'), s('action'), s('summary'), s('at'), s('by')] },
  // Fase 7 – AI Insight (D-127): satu baris per pembuatan harian; diisi src/gas/Insight.js.
  aiInsights: {
    sheet: 'AI_INSIGHTS',
    columns: [s('id'), s('generated_date'), s('generated_at'), s('period_from'), s('period_to'), s('status'), s('model'), jn('sections'), s('error')],
  },
  changeLogs: { sheet: 'CHANGE_LOGS', columns: [s('id'), s('entity_id'), s('action'), s('summary'), s('changed_at'), s('changed_by')] },
};

/* ---------- serialisasi: semua sel disimpan sebagai teks (format '@') ---------- */

function encode(col, value) {
  if (value === null || value === undefined) return '';
  if (col.type === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (col.type === 'json') return JSON.stringify(value);
  return String(value);
}

function decode(col, raw) {
  const str = raw === null || raw === undefined ? '' : String(raw);
  if (col.type === 'boolean') return str.toUpperCase() === 'TRUE';
  if (str === '') return col.type === 'json' && !col.nullable ? [] : null;
  if (col.type === 'number') {
    const num = Number(str);
    return Number.isFinite(num) ? num : null;
  }
  if (col.type === 'json') {
    try {
      return JSON.parse(str);
    } catch {
      return [];
    }
  }
  return str;
}

export function headerFor(table) {
  return SCHEMA[table].columns.map((c) => c.key);
}

/** Objek tabel → baris 2D (tanpa header). */
export function toRows(table, list) {
  const cols = SCHEMA[table].columns;
  return list.map((row) => cols.map((c) => encode(c, c.get ? c.get(row) : row[c.key])));
}

/** Nilai sheet 2D (dengan header di baris pertama) → objek tabel. Kolom dicocokkan lewat header. */
export function fromValues(table, values) {
  if (!values || values.length < 2) return [];
  const header = values[0].map((h) => String(h).trim());
  const cols = SCHEMA[table].columns;
  return values
    .slice(1)
    .filter((r) => r.some((cell) => String(cell).trim() !== ''))
    .map((r) => {
      const row = {};
      cols.forEach((c) => {
        const idx = header.indexOf(c.key);
        const value = decode(c, idx >= 0 ? r[idx] : '');
        if (c.set) c.set(row, value);
        else row[c.key] = value;
      });
      return row;
    });
}

/* ---------- eksekusi operasi ---------- */

/**
 * Jalankan satu operasi terhadap db yang dimuat dari Sheets.
 * @returns {{ response: object, changedTables: string[], db: object }}
 */
export function handle(operation, payload, db, user) {
  const before = Object.fromEntries(DB_TABLES.map((t) => [t, JSON.stringify(db[t] ?? [])]));
  const store = createInventarisStore({ initialDb: db });
  const handler = store.handlers[operation];
  let response;
  if (!handler) {
    response = fail(ERROR_CODES.SERVER_ERROR, `Operasi "${operation}" belum tersedia di backend.`);
  } else {
    response = handler(JSON.parse(JSON.stringify(payload ?? {})), { user, operation });
    if (!isEnvelope(response)) response = fail(ERROR_CODES.SERVER_ERROR);
  }
  const changedTables = DB_TABLES.filter((t) => JSON.stringify(store.db[t]) !== before[t]);
  return { response, changedTables, db: store.db };
}

/** Data contoh (sama dengan mock) untuk mengisi Sheets pertama kali (D-061). */
export function buildSeedDb() {
  const { db } = createInventarisStore();
  return Object.fromEntries(DB_TABLES.map((t) => [t, db[t]]));
}

export const TABLES = DB_TABLES;

/* ---------- AI Insight (D-127 s.d. D-129) ---------- */

export { INSIGHT_SECTIONS, parseInsightText };

/** Periode insight: 6 bulan terakhir (awal bulan ke-5 sebelumnya s.d. hari ini), semua lokasi. */
export function insightPeriod(todayIso) {
  const [y, m] = todayIso.split('-').map(Number);
  const start = new Date(y, m - 1 - 5, 1);
  const from = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-01`;
  return { date_from: from, date_to: todayIso };
}

/** Prompt untuk Gemini dari db Sheets (read-only). */
export function insightPrompt(db, todayIso) {
  const filter = insightPeriod(todayIso);
  const report = (op, f) => {
    const res = handle(op, f, db, { name: 'AI Insight' }).response;
    if (!res.success) throw new Error(`${op}: ${res.message}`);
    return res.data;
  };
  return { filter, prompt: buildInsightPrompt(buildInsightInput(report, filter)) };
}
