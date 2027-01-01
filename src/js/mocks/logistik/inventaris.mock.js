/**
 * Logika layanan Inventaris + Katalog + master data (api-contract.md §5.1, §5.2, §5.7).
 * Mensimulasikan perilaku backend: validasi ulang, keunikan kode, optimistic locking
 * (updated_at, D-026), ledger stok (D-032), dan riwayat perubahan (D-041).
 *
 * Dipakai di dua tempat (D-061, spike backend):
 * - Frontend (mock adapter): data di memory dari seed – BUKAN persistence.
 * - Backend GAS: file ini ikut di-bundle ke Server.js; `initialDb` dimuat dari Google Sheets,
 *   handler dijalankan, lalu tabel yang berubah ditulis kembali ke Sheets.
 * Karena itu kode di sini harus bebas API browser/Node (tanpa window, structuredClone, dsb.).
 */
import { ERROR_CODES, fail, ok, paginationMeta } from '../../core/response.js';
import {
  validateCreatePayload,
  validateStockInPayload,
  validateUpdatePayload,
} from '../../services/logistik/inventaris.validation.js';
import * as seed from './inventaris.data.js';
import { createTransaksiHandlers } from './transaksi.mock.js';
import { sampleTransactions } from './transaksi.data.js';
import { createPerawatanHandlers } from './perawatan.mock.js';
import { sampleMaintenances } from './perawatan.data.js';
import { createStockOpnameHandlers } from './stock-opname.mock.js';
import { sampleStockOpnames } from './stock-opname.data.js';
import { createReportHandlers } from './report.mock.js';

export const AVAILABILITY = ['AVAILABLE', 'IN_USE', 'BORROWED', 'MAINTENANCE', 'QUARANTINE'];
const SORTABLE = ['variant_code', 'name', 'category', 'stock_available', 'stock_total'];
const CATALOG_SORTABLE = ['name', 'catalog_code', 'category', 'variant_count'];

/* ---------- util ---------- */

function pad(n, len) {
  return String(n).padStart(len, '0');
}

/** Waktu "server" dalam ISO 8601 dengan offset zona waktu lokal. */
export function nowIso(date = new Date()) {
  const off = -date.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const hh = pad(Math.floor(Math.abs(off) / 60), 2);
  const mm = pad(Math.abs(off) % 60, 2);
  const local = new Date(date.getTime() + off * 60000).toISOString().slice(0, 19);
  return `${local}${sign}${hh}:${mm}`;
}

/**
 * Penanda versi baru (optimistic locking, D-026) yang dijamin LEBIH BESAR dari versi sebelumnya.
 * nowIso() hanya sampai detik; tanpa ini dua perubahan di detik yang sama menghasilkan versi sama
 * sehingga konflik tidak terdeteksi.
 */
export function versionAfter(...previous) {
  const now = nowIso();
  const latest = previous.filter(Boolean).sort().at(-1);
  if (!latest || now > latest) return now;
  return nowIso(new Date(new Date(latest).getTime() + 1000));
}

function emptyBuckets() {
  return Object.fromEntries(AVAILABILITY.map((k) => [k, 0]));
}

function toArray(value) {
  if (value === undefined || value === null || value === '') return [];
  return Array.isArray(value) ? value : [value];
}

function toBoolArray(value) {
  return toArray(value).map((v) => v === true || v === 'true');
}

/** Deep clone berbasis JSON (tersedia di browser, Node, dan GAS V8). */
const clone = (value) => JSON.parse(JSON.stringify(value));

/** Nama tabel dalam db (juga dipakai backend GAS untuk memetakan ke sheet). */
export const DB_TABLES = [
  'categories', 'brands', 'uoms', 'locations', 'fundingSources', 'equipment', 'variants', 'balances', 'units', 'stockTransactions', 'changeLogs',
  'transactions', 'transactionLines', 'transactionHistory', // Fase 4 – Transaksi
  'maintenances', 'maintenanceLines', 'maintenanceHistory', // Fase 5 – Perawatan
  'stockOpnames', 'stockOpnameLines', 'stockOpnameHistory', // Fase 6 – Stock Opname
  'aiInsights', // Fase 7 – AI Insight Laporan (ditulis oleh job harian GAS, D-127)
];

/** Hitung nomor urut ID berikutnya dari data yang sudah ada (ID stabil, bukan nomor baris). */
function seqFromDb(db) {
  const maxOf = (list) => Math.max(0, ...list.map((x) => Number(String(x.id).split('-').pop()) || 0));
  return {
    equipment: maxOf(db.equipment ?? []),
    variant: maxOf(db.variants ?? []),
    unit: maxOf(db.units ?? []),
    stx: maxOf(db.stockTransactions ?? []),
    chg: maxOf(db.changeLogs ?? []),
    trx: maxOf(db.transactions ?? []),
    txl: maxOf(db.transactionLines ?? []),
    txh: maxOf(db.transactionHistory ?? []),
    mnt: maxOf(db.maintenances ?? []),
    mnl: maxOf(db.maintenanceLines ?? []),
    mnh: maxOf(db.maintenanceHistory ?? []),
    sop: maxOf(db.stockOpnames ?? []),
    sol: maxOf(db.stockOpnameLines ?? []),
    soh: maxOf(db.stockOpnameHistory ?? []),
  };
}

/* ---------- store ---------- */

/**
 * @param {{ initialDb?: object }} [options]
 *   initialDb – data dari penyimpanan (mis. Google Sheets). Bila tidak diberikan, dibangun dari seed.
 */
export function createInventarisStore({ initialDb } = {}) {
  const fromStorage = Boolean(initialDb);
  const db = fromStorage
    ? { ...Object.fromEntries(DB_TABLES.map((t) => [t, initialDb[t] ?? []])), seq: seqFromDb(initialDb) }
    : {
        categories: clone(seed.categories),
        brands: clone(seed.brands),
        uoms: clone(seed.uoms),
        locations: clone(seed.locations),
        fundingSources: clone(seed.fundingSources), // D-063
        equipment: [],
        variants: [],
        balances: [], // { variant_id, location_id, quantities: {AVAILABLE,...} }
        units: [], // { id, variant_id, inventory_code, serial_number, location_id, acquisition_date, acquisition_price, procurement_year, funding_source_id, availability, created_at }
        stockTransactions: [], // { id, variant_id, type, date, procurement_year, funding_source_id, notes, lines: [...], created_at, created_by }
        changeLogs: [], // { id, entity_id, action, summary, changed_at, changed_by }
        transactions: [], // Fase 4 – lihat transaksi.mock.js
        transactionLines: [],
        transactionHistory: [],
        maintenances: [], // Fase 5 – lihat perawatan.mock.js
        maintenanceLines: [],
        maintenanceHistory: [],
        stockOpnames: [], // Fase 6 – lihat stock-opname.mock.js
        stockOpnameLines: [],
        stockOpnameHistory: [],
        aiInsights: [], // diisi job harian GAS (src/gas/Insight.js); lokal selalu kosong (D-129)
        seq: { variant: 0, unit: 0, stx: 0, chg: 0, equipment: 0, trx: 0, txl: 0, txh: 0, mnt: 0, mnl: 0, mnh: 0, sop: 0, sol: 0, soh: 0 },
      };

  const nextId = (key, prefix, len) => {
    db.seq[key] += 1;
    return `${prefix}-${pad(db.seq[key], len)}`;
  };

  const find = (list, id) => list.find((x) => x.id === id) ?? null;

  /** D-100: opname Penghitungan/Review yang mengunci varian × lokasi, atau null. */
  function opnameLock(variantId, locationId) {
    const line = db.stockOpnameLines.find((l) => l.variant_id === variantId && l.location_id === locationId && ['COUNTING', 'REVIEW'].includes(find(db.stockOpnames, l.opname_id)?.status));
    return line ? find(db.stockOpnames, line.opname_id) : null;
  }

  /**
   * D-113: sisa hilang Non-Serialized per lokasi = Σ LOSS + Σ OPNAME_ADJUSTMENT − Σ FOUND (baris ledger tanpa unit).
   * @returns [{ location_id, quantity }] hanya yang > 0
   */
  function lostByLocation(variantId) {
    const map = new Map();
    db.stockTransactions
      .filter((t) => t.variant_id === variantId && ['LOSS', 'OPNAME_ADJUSTMENT', 'FOUND'].includes(t.type))
      .forEach((t) =>
        (t.lines ?? []).filter((l) => !l.unit_id).forEach((l) => map.set(l.location_id, (map.get(l.location_id) ?? 0) - Number(l.quantity))),
      );
    return [...map.entries()].filter(([, q]) => q > 0).map(([location_id, quantity]) => ({ location_id, quantity }));
  }

  /** D-062: kode katalog = <kode kategori>-<3 digit>, urut per kategori. */
  function nextCatalogCode(category) {
    const prefix = `${category.code}-`;
    const nums = db.equipment
      .filter((e) => typeof e.catalog_code === 'string' && e.catalog_code.startsWith(prefix))
      .map((e) => Number(e.catalog_code.slice(prefix.length)) || 0);
    return `${prefix}${pad(Math.max(0, ...nums) + 1, 3)}`;
  }

  function nextVariantCode(equipment) {
    const nums = db.variants
      .filter((v) => v.equipment_id === equipment.id)
      .map((v) => Number(v.variant_code.split('-').pop()));
    return `${equipment.catalog_code}-${pad(Math.max(0, ...nums) + 1, 4)}`;
  }

  function nextUnitCode(variant) {
    const nums = db.units.filter((u) => u.variant_id === variant.id).map((u) => Number(u.inventory_code.split('-').pop()));
    return `${variant.variant_code}-${pad(Math.max(0, ...nums) + 1, 2)}`;
  }

  function log(entityId, action, summary, at, by) {
    db.changeLogs.push({ id: nextId('chg', 'CHG', 5), entity_id: entityId, action, summary, changed_at: at, changed_by: by });
  }

  function addBalance(variantId, locationId, qty) {
    let bal = db.balances.find((b) => b.variant_id === variantId && b.location_id === locationId);
    if (!bal) {
      bal = { variant_id: variantId, location_id: locationId, quantities: emptyBuckets() };
      db.balances.push(bal);
    }
    bal.quantities.AVAILABLE += qty;
  }

  /**
   * Tambah stok/unit ke varian dan catat ke ledger. type: INITIAL_STOCK | STOCK_IN
   * D-063: tahun pengadaan & sumber pendanaan dicatat per penerimaan (transaksi) dan per unit (Serialized).
   */
  function receiveStock(variant, { type, date, notes, procurement_year = null, funding_source_id = null, quantities = [], units = [] }, at, by) {
    const equipment = find(db.equipment, variant.equipment_id);
    const lines = [];
    if (equipment.tracking_type === 'SERIALIZED') {
      units.forEach((u) => {
        const unit = {
          id: nextId('unit', 'UNT', 5),
          variant_id: variant.id,
          inventory_code: nextUnitCode(variant),
          serial_number: u.serial_number || null,
          location_id: u.location_id,
          acquisition_date: u.acquisition_date || null,
          acquisition_price: u.acquisition_price ?? null,
          procurement_year,
          funding_source_id,
          availability: 'AVAILABLE',
          created_at: at,
        };
        db.units.push(unit);
        lines.push({ unit_id: unit.id, inventory_code: unit.inventory_code, location_id: unit.location_id, quantity: 1 });
      });
    } else {
      quantities.forEach((q) => {
        addBalance(variant.id, q.location_id, q.quantity);
        lines.push({ location_id: q.location_id, quantity: q.quantity });
      });
    }
    if (lines.length > 0) {
      db.stockTransactions.push({ id: nextId('stx', 'STX', 5), variant_id: variant.id, type, date, procurement_year, funding_source_id, notes, lines, created_at: at, created_by: by });
    }
    return lines;
  }

  /* --- seed (hanya bila tidak memuat dari penyimpanan) --- */
  if (!fromStorage) seedDb();

  function seedDb() {
  seed.equipment.forEach((e) => {
    db.equipment.push({ ...clone(e), updated_at: e.created_at, created_by: seed.SEED_USER, updated_by: seed.SEED_USER });
    db.seq.equipment = Math.max(db.seq.equipment, Number(e.id.split('-').pop()));
  });
  seed.variants.forEach((sv) => {
    const { stock = [], units = [], ...rest } = clone(sv);
    const variant = { ...rest, photos: [], updated_at: sv.created_at, created_by: seed.SEED_USER, updated_by: seed.SEED_USER };
    db.variants.push(variant);
    db.seq.variant = Math.max(db.seq.variant, Number(sv.id.split('-').pop()));
    log(variant.id, 'CREATE', 'Data inventaris dibuat pertama kali', sv.created_at, seed.SEED_USER);
    const procurement = seed.seedProcurement[sv.id] ?? {};
    receiveStock(variant, { type: 'INITIAL_STOCK', date: sv.created_at.slice(0, 10), notes: 'Stok awal', ...procurement, quantities: stock, units }, sv.created_at, seed.SEED_USER);
  });
  seed.extraChangeLogs.forEach((c) => {
    log(c.entity_id, c.action, c.summary, c.changed_at, seed.SEED_USER);
    const v = find(db.variants, c.entity_id);
    if (v && c.changed_at > v.updated_at) v.updated_at = c.changed_at;
  });
  }

  /* --- read models --- */

  function stockOf(variant) {
    const equipment = find(db.equipment, variant.equipment_id);
    const total = emptyBuckets();
    const byLocation = new Map();
    const bump = (locId, bucket, qty) => {
      if (!byLocation.has(locId)) byLocation.set(locId, emptyBuckets());
      byLocation.get(locId)[bucket] += qty;
      total[bucket] += qty;
    };
    if (equipment.tracking_type === 'SERIALIZED') {
      // Unit hilang (LOST, D-076) / dihapuskan (DISPOSED, D-094) tidak dihitung di stok, tetap tampil di daftar unit.
      db.units.filter((u) => u.variant_id === variant.id && AVAILABILITY.includes(u.availability)).forEach((u) => bump(u.location_id, u.availability, 1));
    } else {
      db.balances.filter((b) => b.variant_id === variant.id).forEach((b) => AVAILABILITY.forEach((k) => bump(b.location_id, k, b.quantities[k])));
    }
    const withTotal = (q) => ({ ...q, total: AVAILABILITY.reduce((s, k) => s + q[k], 0) });
    return {
      summary: withTotal(total),
      locations: [...byLocation.entries()]
        .map(([locId, q]) => ({ location: pickLocation(locId), stock: withTotal(q) }))
        .sort((a, b) => a.location.name.localeCompare(b.location.name)),
    };
  }

  const pickLocation = (id) => {
    const l = find(db.locations, id);
    return l ? { id: l.id, name: l.name, description: l.description } : { id, name: id, description: null };
  };
  const pickNamed = (list, id) => {
    const x = find(list, id);
    return x ? { id: x.id, name: x.name } : null;
  };

  /** D-063: tahun & sumber pendanaan dari seluruh penerimaan stok varian (urut tahun terbaru / nama). */
  function procurementOf(variantId) {
    const txs = db.stockTransactions.filter((t) => t.variant_id === variantId && t.procurement_year);
    const years = [...new Set(txs.map((t) => Number(t.procurement_year)))].sort((a, b) => b - a);
    const sources = [...new Set(txs.map((t) => t.funding_source_id).filter(Boolean))]
      .map((id) => pickNamed(db.fundingSources, id) ?? { id, name: id })
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));
    return { procurement_years: years, funding_sources: sources };
  }

  function row(variant) {
    const e = find(db.equipment, variant.equipment_id);
    return {
      id: variant.id,
      variant_code: variant.variant_code,
      equipment_id: e.id,
      catalog_code: e.catalog_code,
      name: e.name,
      category: pickNamed(db.categories, e.category_id),
      brand: pickNamed(db.brands, variant.brand_id),
      tracking_type: e.tracking_type,
      uom: pickNamed(db.uoms, e.uom_id),
      attributes: {
        color: variant.color,
        length: variant.length,
        size: variant.size,
        model: variant.model,
        specification: variant.specification,
      },
      is_active: variant.is_active,
      stock: stockOf(variant).summary,
      ...procurementOf(variant.id),
      updated_at: variant.updated_at,
    };
  }

  function detail(variant) {
    const base = row(variant);
    const e = find(db.equipment, variant.equipment_id);
    const stock = stockOf(variant);
    return {
      ...base,
      unit_price: variant.unit_price,
      effective_unit_price: variant.unit_price ?? e.default_unit_price ?? null,
      photos: variant.photos,
      equipment: {
        id: e.id,
        catalog_code: e.catalog_code,
        name: e.name,
        description: e.description,
        category: pickNamed(db.categories, e.category_id),
        uom: pickNamed(db.uoms, e.uom_id),
        tracking_type: e.tracking_type,
        default_unit_price: e.default_unit_price,
        variant_count: db.variants.filter((v) => v.equipment_id === e.id).length,
      },
      locations: stock.locations,
      lost: e.tracking_type === 'SERIALIZED' ? [] : lostByLocation(variant.id).map((l) => ({ location: pickLocation(l.location_id), quantity: l.quantity })), // D-113
      units:
        e.tracking_type === 'SERIALIZED'
          ? db.units
              .filter((u) => u.variant_id === variant.id)
              .map((u) => ({
                id: u.id,
                inventory_code: u.inventory_code,
                serial_number: u.serial_number,
                location: pickLocation(u.location_id),
                acquisition_date: u.acquisition_date,
                acquisition_price: u.acquisition_price,
                procurement_year: u.procurement_year ?? null,
                funding_source: u.funding_source_id ? pickNamed(db.fundingSources, u.funding_source_id) : null,
                availability: u.availability,
              }))
          : [],
      created_at: variant.created_at,
      created_by: variant.created_by,
      updated_by: variant.updated_by,
    };
  }

  function searchText(r) {
    return [r.variant_code, r.catalog_code, r.name, r.category?.name, r.brand?.name, ...Object.values(r.attributes)]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
  }

  function filterRows({ search = '', filters = {} } = {}) {
    let rows = db.variants.map(row);
    const term = String(search).trim().toLowerCase();
    if (term) rows = rows.filter((r) => searchText(r).includes(term));
    const cat = toArray(filters.category_id);
    if (cat.length) rows = rows.filter((r) => cat.includes(r.category?.id));
    const brand = toArray(filters.brand_id);
    if (brand.length) rows = rows.filter((r) => brand.includes(r.brand?.id));
    const tracking = toArray(filters.tracking_type);
    if (tracking.length) rows = rows.filter((r) => tracking.includes(r.tracking_type));
    const active = toBoolArray(filters.is_active);
    if (active.length) rows = rows.filter((r) => active.includes(r.is_active));
    const avail = toArray(filters.availability);
    if (avail.length) rows = rows.filter((r) => avail.some((k) => r.stock[k] > 0));
    // D-063: varian yang pernah menerima stok dari tahun / sumber pendanaan tsb.
    const years = toArray(filters.procurement_year).map(Number);
    if (years.length) rows = rows.filter((r) => r.procurement_years.some((y) => years.includes(y)));
    const funding = toArray(filters.funding_source_id);
    if (funding.length) rows = rows.filter((r) => r.funding_sources.some((f) => funding.includes(f.id)));
    return rows;
  }

  function sortRows(rows, sortBy, sortOrder) {
    const dir = sortOrder === 'desc' ? -1 : 1;
    const key = {
      variant_code: (r) => r.variant_code,
      name: (r) => `${r.name} ${r.variant_code}`,
      category: (r) => `${r.category?.name ?? ''} ${r.variant_code}`,
      stock_available: (r) => r.stock.AVAILABLE,
      stock_total: (r) => r.stock.total,
    }[sortBy];
    return [...rows].sort((a, b) => {
      const ka = key(a);
      const kb = key(b);
      if (typeof ka === 'number') return (ka - kb) * dir || a.variant_code.localeCompare(b.variant_code);
      return ka.localeCompare(kb, 'id') * dir;
    });
  }

  function validateSort(sortBy) {
    if (sortBy && !SORTABLE.includes(sortBy)) {
      return fail(ERROR_CODES.VALIDATION_ERROR, 'Parameter tidak valid.', [{ field: 'sort_by', message: 'Kolom tidak dapat diurutkan.' }]);
    }
    return null;
  }

  function masterList(list) {
    const items = list.filter((x) => x.is_active).map((x) => ({ ...x }));
    return ok(items, 'Data berhasil diambil.', paginationMeta({ page: 1, pageSize: Math.max(1, items.length), totalItems: items.length }));
  }

  function checkVersion(variant, updatedAt) {
    if (!variant) return fail(ERROR_CODES.NOT_FOUND, 'Data inventaris tidak ditemukan.');
    if (variant.updated_at !== updatedAt) {
      return fail(ERROR_CODES.CONFLICT, `Data ${variant.variant_code} sudah diubah oleh pengguna lain. Muat ulang data lalu coba lagi.`);
    }
    return null;
  }

  function checkMasterRefs(errors, eq, prefix = 'equipment') {
    if (eq.category_id && !find(db.categories, eq.category_id)?.is_active) errors.push({ field: `${prefix}.category_id`, message: 'Kategori tidak valid atau nonaktif.' });
    if (eq.uom_id && !find(db.uoms, eq.uom_id)?.is_active) errors.push({ field: `${prefix}.uom_id`, message: 'Satuan tidak valid atau nonaktif.' });
  }

  function checkFundingRef(errors, sourceId, prefix) {
    const p = prefix ? `${prefix}.` : '';
    if (sourceId && !find(db.fundingSources, sourceId)?.is_active) errors.push({ field: `${p}funding_source_id`, message: 'Sumber pendanaan tidak valid atau nonaktif.' });
  }

  function checkLocationRefs(errors, rows, prefix) {
    rows.forEach((r, i) => {
      if (r.location_id && !find(db.locations, r.location_id)?.is_active) errors.push({ field: `${prefix}[${i}].location_id`, message: 'Lokasi tidak valid atau nonaktif.' });
    });
  }

  /* --- handlers --- */

  const handlers = {
    'category.list': () => masterList(db.categories),
    'brand.list': () => masterList(db.brands),
    'uom.list': () => masterList(db.uoms),
    'location.list': () => masterList(db.locations),
    'funding_source.list': () => masterList(db.fundingSources),

    /** D-063: daftar tahun pengadaan yang ada di data (untuk filter), terbaru dulu. */
    'procurement_year.list': () => {
      const items = [...new Set(db.stockTransactions.map((t) => Number(t.procurement_year)).filter(Boolean))].sort((a, b) => b - a);
      return ok(items, 'Data berhasil diambil.', paginationMeta({ page: 1, pageSize: Math.max(1, items.length), totalItems: items.length }));
    },

    'equipment.list': () => {
      const items = db.equipment
        .map((e) => ({
          id: e.id,
          catalog_code: e.catalog_code,
          name: e.name,
          category: pickNamed(db.categories, e.category_id),
          uom: pickNamed(db.uoms, e.uom_id),
          tracking_type: e.tracking_type,
          default_unit_price: e.default_unit_price,
          description: e.description,
          variant_count: db.variants.filter((v) => v.equipment_id === e.id).length,
        }))
        .sort((a, b) => a.catalog_code.localeCompare(b.catalog_code));
      return ok(items, 'Data berhasil diambil.', paginationMeta({ page: 1, pageSize: Math.max(1, items.length), totalItems: items.length }));
    },

    'equipment_variant.list': ({ page = 1, page_size: pageSize = 10, search, sort_by: sortBy = 'variant_code', sort_order: sortOrder = 'asc', filters } = {}) => {
      const invalid = validateSort(sortBy);
      if (invalid) return invalid;
      const rows = sortRows(filterRows({ search, filters }), sortBy, sortOrder);
      const size = Number(pageSize) || 10;
      const meta = paginationMeta({ page: 1, pageSize: size, totalItems: rows.length });
      meta.page = Math.min(Math.max(1, Number(page) || 1), meta.total_pages);
      return ok(rows.slice((meta.page - 1) * size, meta.page * size), 'Data berhasil diambil.', meta);
    },

    /** Statistik D-046: dihitung dari varian AKTIF yang cocok dengan search/filter. */
    'equipment_variant.summary': ({ search, filters } = {}) => {
      const rows = filterRows({ search, filters }).filter((r) => r.is_active);
      const totals = emptyBuckets();
      rows.forEach((r) => AVAILABILITY.forEach((k) => (totals[k] += r.stock[k])));
      return ok({ variant_count: rows.length, ...totals, total: AVAILABILITY.reduce((s, k) => s + totals[k], 0) });
    },

    /** Export CSV (D-043): seluruh baris sesuai search/filter/sort, tanpa pagination. ids opsional (export terpilih). */
    'equipment_variant.export': ({ search, sort_by: sortBy = 'variant_code', sort_order: sortOrder = 'asc', filters, ids } = {}) => {
      const invalid = validateSort(sortBy);
      if (invalid) return invalid;
      let rows = sortRows(filterRows({ search, filters }), sortBy, sortOrder);
      if (Array.isArray(ids) && ids.length) rows = sortRows(db.variants.filter((v) => ids.includes(v.id)).map(row), sortBy, sortOrder);
      return ok(rows, 'Data export berhasil disiapkan.');
    },

    'equipment_variant.get': ({ id } = {}) => {
      const variant = typeof id === 'string' ? find(db.variants, id) : null;
      return variant ? ok(detail(variant)) : fail(ERROR_CODES.NOT_FOUND, 'Data inventaris tidak ditemukan.');
    },

    'equipment.create': (payload = {}, { user } = {}) => {
      // D-062: kode katalog tidak diterima dari client (dibuat sistem dari kode kategori).
      if (payload.equipment) delete payload.equipment.catalog_code;
      const existing = payload.equipment_id ? find(db.equipment, payload.equipment_id) : null;
      if (payload.equipment_id && !existing) return fail(ERROR_CODES.VALIDATION_ERROR, 'Data tidak valid.', [{ field: 'equipment_id', message: 'Inventaris tidak ditemukan.' }]);
      const trackingType = existing?.tracking_type ?? payload.equipment?.tracking_type;
      const errors = validateCreatePayload(payload, { trackingType });
      if (!existing && payload.equipment) {
        checkMasterRefs(errors, payload.equipment);
        // D-062: kode katalog dibuat sistem dari kode kategori – tidak diterima dari client.
        const cat = find(db.categories, payload.equipment.category_id);
        if (cat && !cat.code) errors.push({ field: 'equipment.category_id', message: 'Kategori belum memiliki kode; kode katalog tidak dapat dibuat.' });
      }
      (payload.variants ?? []).forEach((v, i) => {
        if (v.brand_id && !find(db.brands, v.brand_id)?.is_active) errors.push({ field: `variants[${i}].brand_id`, message: 'Merk tidak valid atau nonaktif.' });
        checkLocationRefs(errors, v.initial_stock ?? [], `variants[${i}].initial_stock`);
        checkLocationRefs(errors, v.units ?? [], `variants[${i}].units`);
        checkFundingRef(errors, v.funding_source_id, `variants[${i}]`);
      });
      if (errors.length) return fail(ERROR_CODES.VALIDATION_ERROR, 'Periksa kembali isian formulir.', errors);

      const at = nowIso();
      const by = user?.name ?? 'Pengguna';
      let equipment = existing;
      if (!equipment) {
        const e = payload.equipment;
        equipment = {
          id: nextId('equipment', 'EQP', 3),
          catalog_code: nextCatalogCode(find(db.categories, e.category_id)),
          name: e.name.trim(),
          category_id: e.category_id,
          uom_id: e.uom_id,
          tracking_type: e.tracking_type,
          description: e.description?.trim() || null,
          default_unit_price: e.default_unit_price ?? null,
          created_at: at,
          updated_at: at,
          created_by: by,
          updated_by: by,
        };
        db.equipment.push(equipment);
      }
      const created = payload.variants.map((v) => {
        const variant = {
          id: nextId('variant', 'VAR', 4),
          equipment_id: equipment.id,
          variant_code: nextVariantCode(equipment),
          brand_id: v.brand_id || null,
          color: v.color?.trim() || null,
          length: v.length?.trim() || null,
          size: v.size?.trim() || null,
          model: v.model?.trim() || null,
          specification: v.specification?.trim() || null,
          unit_price: v.unit_price ?? null,
          is_active: true,
          photos: [],
          created_at: at,
          updated_at: at,
          created_by: by,
          updated_by: by,
        };
        db.variants.push(variant);
        log(variant.id, 'CREATE', 'Data inventaris dibuat pertama kali', at, by);
        receiveStock(
          variant,
          { type: 'INITIAL_STOCK', date: at.slice(0, 10), notes: 'Stok awal', procurement_year: v.procurement_year ?? null, funding_source_id: v.funding_source_id || null, quantities: v.initial_stock ?? [], units: v.units ?? [] },
          at,
          by,
        );
        return row(variant);
      });
      return ok({ equipment_id: equipment.id, variants: created }, `${created.length} varian inventaris berhasil ditambahkan.`);
    },

    'equipment_variant.update': (payload = {}, { user } = {}) => {
      const variant = find(db.variants, payload.id);
      const versionError = checkVersion(variant, payload.updated_at);
      if (versionError) return versionError;
      const errors = validateUpdatePayload(payload);
      checkMasterRefs(errors, payload.equipment ?? {});
      if (payload.variant?.brand_id && !find(db.brands, payload.variant.brand_id)?.is_active) errors.push({ field: 'variant.brand_id', message: 'Merk tidak valid atau nonaktif.' });
      const e = find(db.equipment, variant.equipment_id);
      // D-062: kategori terkunci setelah dibuat karena kode katalog diturunkan dari kode kategori.
      if (payload.equipment && 'category_id' in payload.equipment && payload.equipment.category_id !== e.category_id) {
        errors.push({ field: 'equipment.category_id', message: 'Kategori tidak dapat diubah setelah inventaris dibuat.' });
      }
      if (errors.length) return fail(ERROR_CODES.VALIDATION_ERROR, 'Periksa kembali isian formulir.', errors);

      // Perubahan equipment ikut mengubah versi semua varian equipment → versi baru melewati semuanya.
      const at = versionAfter(e.updated_at, ...db.variants.filter((v) => v.equipment_id === e.id).map((v) => v.updated_at));
      const by = user?.name ?? 'Pengguna';
      const labels = {
        name: 'Nama', category_id: 'Kategori', uom_id: 'Satuan', description: 'Deskripsi', default_unit_price: 'Harga default',
        brand_id: 'Merk', color: 'Warna', length: 'Panjang/Ukuran', size: 'Ukuran', model: 'Model/Tipe', specification: 'Spesifikasi', unit_price: 'Harga varian',
      };
      const norm = (v) => (typeof v === 'string' ? v.trim() || null : v ?? null);
      const changed = [];
      let equipmentChanged = false;
      ['name', 'uom_id', 'description', 'default_unit_price'].forEach((k) => {
        if (k in (payload.equipment ?? {}) && norm(payload.equipment[k]) !== norm(e[k])) {
          e[k] = norm(payload.equipment[k]);
          changed.push(labels[k]);
          equipmentChanged = true;
        }
      });
      ['brand_id', 'color', 'length', 'size', 'model', 'specification', 'unit_price'].forEach((k) => {
        if (k in (payload.variant ?? {}) && norm(payload.variant[k]) !== norm(variant[k])) {
          variant[k] = norm(payload.variant[k]);
          changed.push(labels[k]);
        }
      });
      if (changed.length === 0) return ok(detail(variant), 'Tidak ada perubahan data.');

      variant.updated_at = at;
      variant.updated_by = by;
      if (equipmentChanged) {
        e.updated_at = at;
        e.updated_by = by;
        // Field equipment berlaku untuk seluruh varian (D-040) → versi varian lain ikut berubah.
        db.variants.filter((v) => v.equipment_id === e.id && v.id !== variant.id).forEach((v) => {
          v.updated_at = at;
          log(v.id, 'UPDATE', `Perubahan data inventaris melalui ${variant.variant_code}: ${changed.join(', ')}`, at, by);
        });
      }
      log(variant.id, 'UPDATE', `Perubahan: ${changed.join(', ')}`, at, by);
      return ok(detail(variant), 'Perubahan berhasil disimpan.');
    },

    'equipment_variant.deactivate': (payload, ctx) => setActive(payload, false, ctx),
    'equipment_variant.activate': (payload, ctx) => setActive(payload, true, ctx),

    'equipment_variant.stock_in': (payload = {}, { user } = {}) => {
      const variant = find(db.variants, payload.id);
      const versionError = checkVersion(variant, payload.updated_at);
      if (versionError) return versionError;
      if (!variant.is_active) return fail(ERROR_CODES.CONFLICT, 'Varian nonaktif tidak dapat menerima stok baru. Aktifkan kembali terlebih dahulu.');
      const equipment = find(db.equipment, variant.equipment_id);
      const errors = validateStockInPayload(payload, equipment.tracking_type);
      checkLocationRefs(errors, payload.quantities ?? [], 'quantities');
      checkLocationRefs(errors, payload.units ?? [], 'units');
      checkFundingRef(errors, payload.funding_source_id, '');
      // D-114 #3: lokasi yang sedang di-opname tidak menerima stok baru.
      [...(payload.quantities ?? []).map((q, i) => ['quantities', q, i]), ...(payload.units ?? []).map((u, i) => ['units', u, i])].forEach(([key, r, i]) => {
        const lock = r?.location_id ? opnameLock(variant.id, r.location_id) : null;
        if (lock) errors.push({ field: `${key}[${i}].location_id`, message: `Lokasi ini sedang dalam Stock Opname ${lock.opname_number}.` });
      });
      if (errors.length) return fail(ERROR_CODES.VALIDATION_ERROR, 'Periksa kembali isian formulir.', errors);
      const at = versionAfter(variant.updated_at);
      const by = user?.name ?? 'Pengguna';
      const lines = receiveStock(
        variant,
        { type: 'STOCK_IN', date: payload.date, notes: payload.notes.trim(), procurement_year: payload.procurement_year, funding_source_id: payload.funding_source_id, quantities: payload.quantities, units: payload.units },
        at,
        by,
      );
      const qty = lines.reduce((s, l) => s + l.quantity, 0);
      variant.updated_at = at;
      variant.updated_by = by;
      log(variant.id, 'STOCK_IN', `Tambah stok ${qty} ${find(db.uoms, equipment.uom_id)?.name.toLowerCase() ?? ''}: ${payload.notes.trim()}`, at, by);
      return ok(detail(variant), `Stok ${variant.variant_code} berhasil ditambahkan (${qty}).`);
    },

    /** filters: variant_id ATAU equipment_id (semua varian equipment – riwayat Katalog, D-059). */
    'stock_transaction.list': ({ filters = {} } = {}) => {
      const ids = variantIdsFor(filters);
      const items = db.stockTransactions
        .filter((t) => !ids || ids.has(t.variant_id))
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((t) => ({
          ...t,
          procurement_year: t.procurement_year ? Number(t.procurement_year) : null,
          funding_source: t.funding_source_id ? pickNamed(db.fundingSources, t.funding_source_id) : null,
          variant_code: find(db.variants, t.variant_id)?.variant_code ?? null,
          lines: t.lines.map((l) => ({ ...l, location: pickLocation(l.location_id) })),
        }));
      return ok(items, 'Data berhasil diambil.', paginationMeta({ page: 1, pageSize: Math.max(1, items.length), totalItems: items.length }));
    },

    /** filters: entity_id (varian) ATAU equipment_id (semua varian equipment). */
    'change_log.list': ({ filters = {} } = {}) => {
      const ids = filters.equipment_id ? variantIdsFor(filters) : filters.entity_id ? new Set([filters.entity_id]) : null;
      const items = db.changeLogs
        .filter((c) => !ids || ids.has(c.entity_id))
        .sort((a, b) => b.changed_at.localeCompare(a.changed_at) || b.id.localeCompare(a.id))
        .map((c) => ({ ...c, variant_code: find(db.variants, c.entity_id)?.variant_code ?? null }));
      return ok(items, 'Data berhasil diambil.', paginationMeta({ page: 1, pageSize: Math.max(1, items.length), totalItems: items.length }));
    },

    /* ---------- Katalog – READ-ONLY (module-logistik §7, D-059) ---------- */

    'catalog.list': ({ page = 1, page_size: pageSize = 10, search, sort_by: sortBy = 'name', sort_order: sortOrder = 'asc', filters } = {}) => {
      if (sortBy && !CATALOG_SORTABLE.includes(sortBy)) {
        return fail(ERROR_CODES.VALIDATION_ERROR, 'Parameter tidak valid.', [{ field: 'sort_by', message: 'Kolom tidak dapat diurutkan.' }]);
      }
      const rows = sortCatalog(filterCatalog({ search, filters }), sortBy, sortOrder);
      const size = Number(pageSize) || 10;
      const meta = paginationMeta({ page: 1, pageSize: size, totalItems: rows.length });
      meta.page = Math.min(Math.max(1, Number(page) || 1), meta.total_pages);
      return ok(rows.slice((meta.page - 1) * size, meta.page * size), 'Data berhasil diambil.', meta);
    },

    'catalog.summary': ({ search, filters } = {}) => {
      const rows = filterCatalog({ search, filters });
      const equipmentIds = new Set(rows.map((r) => r.id));
      const variants = db.variants.filter((v) => equipmentIds.has(v.equipment_id));
      // D-060: estimasi nilai = harga referensi (harga varian ?? harga default) × total stok/unit.
      // Bukan harga perolehan (§2.4). Varian tanpa harga dihitung Rp 0 dan dilaporkan jumlahnya.
      const value = { total: 0, active: 0, inactive: 0, unpriced_variant_count: 0 };
      variants.forEach((v) => {
        const e = find(db.equipment, v.equipment_id);
        const price = v.unit_price ?? e.default_unit_price ?? null;
        if (price === null) {
          value.unpriced_variant_count += 1;
          return;
        }
        const amount = price * stockOf(v).summary.total;
        value.total += amount;
        if (v.is_active) value.active += amount;
        else value.inactive += amount;
      });
      return ok({
        catalog_count: rows.length,
        category_count: new Set(rows.map((r) => r.category?.id).filter(Boolean)).size,
        variant_count: variants.length,
        active_variant_count: variants.filter((v) => v.is_active).length,
        inactive_variant_count: variants.filter((v) => !v.is_active).length,
        serialized_count: rows.filter((r) => r.tracking_type === 'SERIALIZED').length,
        non_serialized_count: rows.filter((r) => r.tracking_type === 'NON_SERIALIZED').length,
        value_total: value.total,
        value_active: value.active,
        value_inactive: value.inactive,
        unpriced_variant_count: value.unpriced_variant_count,
      });
    },

    'catalog.export': ({ search, sort_by: sortBy = 'name', sort_order: sortOrder = 'asc', filters } = {}) => {
      if (sortBy && !CATALOG_SORTABLE.includes(sortBy)) {
        return fail(ERROR_CODES.VALIDATION_ERROR, 'Parameter tidak valid.', [{ field: 'sort_by', message: 'Kolom tidak dapat diurutkan.' }]);
      }
      return ok(sortCatalog(filterCatalog({ search, filters }), sortBy, sortOrder), 'Data export berhasil disiapkan.');
    },

    'catalog.get': ({ id } = {}) => {
      const e = typeof id === 'string' ? find(db.equipment, id) : null;
      if (!e) return fail(ERROR_CODES.NOT_FOUND, 'Data katalog tidak ditemukan.');
      return ok({
        ...catalogRow(e),
        variants: db.variants.filter((v) => v.equipment_id === e.id).map(row),
        created_at: e.created_at,
        updated_at: e.updated_at,
        created_by: e.created_by,
        updated_by: e.updated_by,
      });
    },

    /**
     * Daftar master (tab Kategori / Merek / Satuan / Sumber Pendanaan) beserta jumlah pemakaian.
     * type: category | brand | uom | funding (D-063: varian yang pernah menerima stok dari sumber tsb.)
     */
    'catalog.master_summary': ({ type } = {}) => {
      const source = { category: db.categories, brand: db.brands, uom: db.uoms, funding: db.fundingSources }[type];
      if (!source) return fail(ERROR_CODES.VALIDATION_ERROR, 'Parameter tidak valid.', [{ field: 'type', message: 'Jenis master tidak dikenal.' }]);
      const items = source
        .map((m) => {
          const fundedIds = type === 'funding' ? new Set(db.stockTransactions.filter((t) => t.funding_source_id === m.id).map((t) => t.variant_id)) : null;
          const variants =
            type === 'funding'
              ? db.variants.filter((v) => fundedIds.has(v.id))
              : type === 'brand'
              ? db.variants.filter((v) => v.brand_id === m.id)
              : db.variants.filter((v) => find(db.equipment, v.equipment_id)?.[type === 'category' ? 'category_id' : 'uom_id'] === m.id);
          return { id: m.id, code: m.code ?? null, name: m.name, is_active: m.is_active, catalog_count: new Set(variants.map((v) => v.equipment_id)).size, variant_count: variants.length };
        })
        .sort((a, b) => a.name.localeCompare(b.name, 'id'));
      return ok(items, 'Data berhasil diambil.', paginationMeta({ page: 1, pageSize: Math.max(1, items.length), totalItems: items.length }));
    },
  };

  /* ---------- helper Katalog ---------- */

  function variantIdsFor(filters = {}) {
    if (filters.equipment_id) return new Set(db.variants.filter((v) => v.equipment_id === filters.equipment_id).map((v) => v.id));
    if (filters.variant_id) return new Set([filters.variant_id]);
    return null;
  }

  /** Baris katalog = satu equipment (D-028). Status: aktif bila ≥ 1 varian aktif (D-059). */
  function catalogRow(e) {
    const variants = db.variants.filter((v) => v.equipment_id === e.id);
    const stock = emptyBuckets();
    variants.forEach((v) => {
      const s = stockOf(v).summary;
      AVAILABILITY.forEach((k) => (stock[k] += s[k]));
    });
    const brandIds = [...new Set(variants.map((v) => v.brand_id).filter(Boolean))];
    return {
      id: e.id,
      catalog_code: e.catalog_code,
      name: e.name,
      description: e.description,
      category: pickNamed(db.categories, e.category_id),
      uom: pickNamed(db.uoms, e.uom_id),
      tracking_type: e.tracking_type,
      default_unit_price: e.default_unit_price,
      brands: brandIds.map((b) => pickNamed(db.brands, b)).filter(Boolean),
      variant_count: variants.length,
      active_variant_count: variants.filter((v) => v.is_active).length,
      is_active: variants.some((v) => v.is_active),
      stock: { ...stock, total: AVAILABILITY.reduce((s, k) => s + stock[k], 0) },
    };
  }

  function filterCatalog({ search = '', filters = {} } = {}) {
    let rows = db.equipment.map(catalogRow);
    const term = String(search).trim().toLowerCase();
    if (term) {
      rows = rows.filter((r) =>
        [r.catalog_code, r.name, r.description, r.category?.name, ...r.brands.map((b) => b.name)].filter(Boolean).join(' ').toLowerCase().includes(term),
      );
    }
    const cat = toArray(filters.category_id);
    if (cat.length) rows = rows.filter((r) => cat.includes(r.category?.id));
    const tracking = toArray(filters.tracking_type);
    if (tracking.length) rows = rows.filter((r) => tracking.includes(r.tracking_type));
    const active = toBoolArray(filters.is_active);
    if (active.length) rows = rows.filter((r) => active.includes(r.is_active));
    return rows;
  }

  function sortCatalog(rows, sortBy, sortOrder) {
    const dir = sortOrder === 'desc' ? -1 : 1;
    const key = { name: (r) => r.name, catalog_code: (r) => r.catalog_code, category: (r) => `${r.category?.name ?? ''} ${r.name}`, variant_count: (r) => r.variant_count }[sortBy];
    return [...rows].sort((a, b) => {
      const ka = key(a);
      const kb = key(b);
      if (typeof ka === 'number') return (ka - kb) * dir || a.name.localeCompare(b.name, 'id');
      return ka.localeCompare(kb, 'id') * dir;
    });
  }

  /** Nonaktifkan/aktifkan satu atau banyak varian (D-037, D-044). Semua-atau-tidak sama sekali. */
  function setActive({ items = [] } = {}, isActive, { user } = {}) {
    if (!Array.isArray(items) || items.length === 0) {
      return fail(ERROR_CODES.VALIDATION_ERROR, 'Data tidak valid.', [{ field: 'items', message: 'Pilih minimal satu inventaris.' }]);
    }
    for (const item of items) {
      const err = checkVersion(find(db.variants, item.id), item.updated_at);
      if (err) return err;
    }
    const at = versionAfter(...items.map((i) => find(db.variants, i.id).updated_at));
    const by = user?.name ?? 'Pengguna';
    const changed = [];
    items.forEach((item) => {
      const v = find(db.variants, item.id);
      if (v.is_active === isActive) return;
      v.is_active = isActive;
      v.updated_at = at;
      v.updated_by = by;
      log(v.id, isActive ? 'ACTIVATE' : 'DEACTIVATE', isActive ? 'Varian diaktifkan kembali' : 'Varian dinonaktifkan', at, by);
      changed.push(v.id);
    });
    const verb = isActive ? 'diaktifkan' : 'dinonaktifkan';
    return ok(
      { items: items.map((i) => ({ id: i.id, is_active: isActive, updated_at: find(db.variants, i.id).updated_at })) },
      changed.length ? `${changed.length} inventaris berhasil ${verb}.` : `Inventaris sudah ${verb}.`,
    );
  }

  // Fase 4: Transaksi memakai db yang sama (stok berpindah kelompok, D-056).
  const transaksi = createTransaksiHandlers({ db, nextId, find, nowIso, versionAfter, pickLocation, pickNamed, opnameLock });
  Object.assign(handlers, transaksi.handlers);
  // Data contoh transaksi hanya untuk store dari seed (mock lokal & setupYdp/resetDataContohYdp).
  if (!fromStorage) transaksi.seed(sampleTransactions, { name: seed.SEED_USER });

  // Fase 5: Perawatan memakai db yang sama (Tersedia ↔ Perawatan ↔ Karantina, ledger DISPOSAL).
  const perawatan = createPerawatanHandlers({ db, nextId, find, nowIso, versionAfter, pickLocation, pickNamed, opnameLock });
  Object.assign(handlers, perawatan.handlers);
  if (!fromStorage) perawatan.seed(sampleMaintenances, { name: seed.SEED_USER });

  // Fase 6: Stock Opname (snapshot, kunci barang D-100, Penyesuaian Stok, Ditemukan Kembali).
  const opname = createStockOpnameHandlers({ db, nextId, find, nowIso, versionAfter, pickLocation, pickNamed, opnameLock, lostByLocation, variantDetail: detail });
  Object.assign(handlers, opname.handlers);
  if (!fromStorage) opname.seed(sampleStockOpnames, { name: seed.SEED_USER });

  // Fase 7: Laporan & Dashboard (read-only, memakai handler di atas untuk baris tabel).
  Object.assign(handlers, createReportHandlers({ db, find, pickLocation, pickNamed, nowIso, handlers }).handlers);

  return { handlers, db };
}
