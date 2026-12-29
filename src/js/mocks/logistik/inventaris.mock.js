/**
 * Mock service Inventaris + master data (api-contract.md §5.1, §5.7).
 * Mensimulasikan perilaku backend: validasi ulang, keunikan kode, optimistic locking
 * (updated_at, D-026), ledger stok (D-032), dan riwayat perubahan (D-041).
 * Data disimpan di memory; BUKAN persistence.
 */
import { ERROR_CODES, fail, ok, paginationMeta } from '../../core/response.js';
import {
  validateCreatePayload,
  validateStockInPayload,
  validateUpdatePayload,
} from '../../services/logistik/inventaris.validation.js';
import * as seed from './inventaris.data.js';
import { transactions as seedTransactions } from './transaksi.data.js';

/** D-056: jenis transaksi → kelompok ketersediaan saat barang keluar. */
const OUT_BUCKET = { LOAN: 'BORROWED', USAGE: 'IN_USE' };

export const AVAILABILITY = ['AVAILABLE', 'IN_USE', 'BORROWED', 'MAINTENANCE', 'QUARANTINE'];
const SORTABLE = ['variant_code', 'name', 'category', 'stock_available', 'stock_total'];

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

/* ---------- store ---------- */

export function createInventarisStore() {
  const db = {
    categories: structuredClone(seed.categories),
    brands: structuredClone(seed.brands),
    uoms: structuredClone(seed.uoms),
    locations: structuredClone(seed.locations),
    equipment: [],
    variants: [],
    balances: [], // { variant_id, location_id, quantities: {AVAILABLE,...} }
    units: [], // { id, variant_id, inventory_code, serial_number, location_id, acquisition_date, acquisition_price, availability, created_at }
    stockTransactions: [], // { id, variant_id, type, date, notes, lines: [...], created_at, created_by }
    loans: [], // transaksi Peminjaman/Penggunaan – simulasi (D-057)
    changeLogs: [], // { id, entity_id, action, summary, changed_at, changed_by }
    seq: { variant: 0, unit: 0, stx: 0, chg: 0, equipment: 0 },
  };

  const nextId = (key, prefix, len) => {
    db.seq[key] += 1;
    return `${prefix}-${pad(db.seq[key], len)}`;
  };

  const find = (list, id) => list.find((x) => x.id === id) ?? null;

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

  /** Tambah stok/unit ke varian dan catat ke ledger. type: INITIAL_STOCK | STOCK_IN */
  function receiveStock(variant, { type, date, notes, quantities = [], units = [] }, at, by) {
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
      db.stockTransactions.push({ id: nextId('stx', 'STX', 5), variant_id: variant.id, type, date, notes, lines, created_at: at, created_by: by });
    }
    return lines;
  }

  /* --- seed --- */
  seed.equipment.forEach((e) => {
    db.equipment.push({ ...structuredClone(e), updated_at: e.created_at, created_by: seed.SEED_USER, updated_by: seed.SEED_USER });
    db.seq.equipment = Math.max(db.seq.equipment, Number(e.id.split('-').pop()));
  });
  seed.variants.forEach((sv) => {
    const { stock = [], units = [], ...rest } = structuredClone(sv);
    const variant = { ...rest, photos: [], updated_at: sv.created_at, created_by: seed.SEED_USER, updated_by: seed.SEED_USER };
    db.variants.push(variant);
    db.seq.variant = Math.max(db.seq.variant, Number(sv.id.split('-').pop()));
    log(variant.id, 'CREATE', 'Data inventaris dibuat pertama kali', sv.created_at, seed.SEED_USER);
    receiveStock(variant, { type: 'INITIAL_STOCK', date: sv.created_at.slice(0, 10), notes: 'Stok awal', quantities: stock, units }, sv.created_at, seed.SEED_USER);
  });
  seed.extraChangeLogs.forEach((c) => {
    log(c.entity_id, c.action, c.summary, c.changed_at, seed.SEED_USER);
    const v = find(db.variants, c.entity_id);
    if (v && c.changed_at > v.updated_at) v.updated_at = c.changed_at;
  });

  /* --- transaksi simulasi (D-056, D-057) ---
   * Barang keluar   : AVAILABLE → BORROWED (Peminjaman) / IN_USE (Penggunaan).
   * Pengembalian    : kembali ke AVAILABLE; barang rusak → MAINTENANCE/QUARANTINE sesuai exception.
   */
  function moveQty(variantId, locationId, from, to, qty) {
    const bal = db.balances.find((b) => b.variant_id === variantId && b.location_id === locationId);
    if (!bal || bal.quantities[from] < qty) throw new Error(`Seed transaksi tidak valid: stok ${variantId}/${locationId} kurang.`);
    bal.quantities[from] -= qty;
    bal.quantities[to] += qty;
  }
  function unitByCode(code) {
    const unit = db.units.find((u) => u.inventory_code === code);
    if (!unit) throw new Error(`Seed transaksi tidak valid: unit ${code} tidak ada.`);
    return unit;
  }
  seedTransactions.forEach((trx) => {
    const out = OUT_BUCKET[trx.transaction_type];
    const returned = Boolean(trx.returned_at);
    const exceptions = trx.return_exceptions ?? [];
    trx.items.forEach((item) => {
      if (item.inventory_codes) {
        item.inventory_codes.forEach((code) => {
          const unit = unitByCode(code);
          if (unit.availability !== 'AVAILABLE') throw new Error(`Seed transaksi tidak valid: unit ${code} sudah dipakai.`);
          const ex = exceptions.find((x) => x.inventory_code === code);
          unit.availability = returned ? ex?.to ?? 'AVAILABLE' : out;
        });
      } else if (!returned) {
        moveQty(item.variant_id, item.location_id, 'AVAILABLE', out, item.quantity);
      } else {
        const ex = exceptions.find((x) => x.variant_id === item.variant_id && x.location_id === item.location_id);
        if (ex) moveQty(item.variant_id, item.location_id, 'AVAILABLE', ex.to, ex.quantity);
      }
    });
    db.loans.push(structuredClone(trx));
  });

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
      db.units.filter((u) => u.variant_id === variant.id).forEach((u) => bump(u.location_id, u.availability, 1));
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
      const existing = payload.equipment_id ? find(db.equipment, payload.equipment_id) : null;
      if (payload.equipment_id && !existing) return fail(ERROR_CODES.VALIDATION_ERROR, 'Data tidak valid.', [{ field: 'equipment_id', message: 'Inventaris tidak ditemukan.' }]);
      const trackingType = existing?.tracking_type ?? payload.equipment?.tracking_type;
      const errors = validateCreatePayload(payload, { trackingType });
      if (!existing && payload.equipment) {
        checkMasterRefs(errors, payload.equipment);
        if (payload.equipment.catalog_code && db.equipment.some((e) => e.catalog_code === payload.equipment.catalog_code)) {
          errors.push({ field: 'equipment.catalog_code', message: 'Kode katalog sudah dipakai. Pilih "Tambah varian ke inventaris yang ada" atau gunakan kode lain.' });
        }
      }
      (payload.variants ?? []).forEach((v, i) => {
        if (v.brand_id && !find(db.brands, v.brand_id)?.is_active) errors.push({ field: `variants[${i}].brand_id`, message: 'Merk tidak valid atau nonaktif.' });
        checkLocationRefs(errors, v.initial_stock ?? [], `variants[${i}].initial_stock`);
        checkLocationRefs(errors, v.units ?? [], `variants[${i}].units`);
      });
      if (errors.length) return fail(ERROR_CODES.VALIDATION_ERROR, 'Periksa kembali isian formulir.', errors);

      const at = nowIso();
      const by = user?.name ?? 'Pengguna';
      let equipment = existing;
      if (!equipment) {
        const e = payload.equipment;
        equipment = {
          id: nextId('equipment', 'EQP', 3),
          catalog_code: e.catalog_code,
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
        receiveStock(variant, { type: 'INITIAL_STOCK', date: at.slice(0, 10), notes: 'Stok awal', quantities: v.initial_stock ?? [], units: v.units ?? [] }, at, by);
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
      if (errors.length) return fail(ERROR_CODES.VALIDATION_ERROR, 'Periksa kembali isian formulir.', errors);

      const e = find(db.equipment, variant.equipment_id);
      const at = nowIso();
      const by = user?.name ?? 'Pengguna';
      const labels = {
        name: 'Nama', category_id: 'Kategori', uom_id: 'Satuan', description: 'Deskripsi', default_unit_price: 'Harga default',
        brand_id: 'Merk', color: 'Warna', length: 'Panjang/Ukuran', size: 'Ukuran', model: 'Model/Tipe', specification: 'Spesifikasi', unit_price: 'Harga varian',
      };
      const norm = (v) => (typeof v === 'string' ? v.trim() || null : v ?? null);
      const changed = [];
      let equipmentChanged = false;
      ['name', 'category_id', 'uom_id', 'description', 'default_unit_price'].forEach((k) => {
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
      if (errors.length) return fail(ERROR_CODES.VALIDATION_ERROR, 'Periksa kembali isian formulir.', errors);
      const at = nowIso();
      const by = user?.name ?? 'Pengguna';
      const lines = receiveStock(variant, { type: 'STOCK_IN', date: payload.date, notes: payload.notes.trim(), quantities: payload.quantities, units: payload.units }, at, by);
      const qty = lines.reduce((s, l) => s + l.quantity, 0);
      variant.updated_at = at;
      variant.updated_by = by;
      log(variant.id, 'STOCK_IN', `Tambah stok ${qty} ${find(db.uoms, equipment.uom_id)?.name.toLowerCase() ?? ''}: ${payload.notes.trim()}`, at, by);
      return ok(detail(variant), `Stok ${variant.variant_code} berhasil ditambahkan (${qty}).`);
    },

    'stock_transaction.list': ({ filters = {} } = {}) => {
      const items = db.stockTransactions
        .filter((t) => !filters.variant_id || t.variant_id === filters.variant_id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((t) => ({ ...t, lines: t.lines.map((l) => ({ ...l, location: pickLocation(l.location_id) })) }));
      return ok(items, 'Data berhasil diambil.', paginationMeta({ page: 1, pageSize: Math.max(1, items.length), totalItems: items.length }));
    },

    /**
     * Riwayat transaksi Peminjaman/Penggunaan per varian (SIMULASI, D-057).
     * Struktur final ditetapkan di Fase 4 (OQ-LOG-004).
     */
    'loan.list': ({ filters = {} } = {}) => {
      const variantId = filters.variant_id;
      const items = db.loans
        .filter((t) => !variantId || t.items.some((i) => i.variant_id === variantId))
        .sort((a, b) => b.loan_date.localeCompare(a.loan_date))
        .map((t) => {
          const lines = t.items.filter((i) => !variantId || i.variant_id === variantId);
          const exceptions = (t.return_exceptions ?? []).filter((x) => lines.some((l) => l.inventory_codes?.includes(x.inventory_code) || l.variant_id === x.variant_id));
          return {
            id: t.id,
            number: t.number,
            transaction_type: t.transaction_type,
            borrower_name: t.borrower_name,
            notes: t.notes,
            loan_date: t.loan_date,
            expected_return_date: t.expected_return_date,
            returned_at: t.returned_at,
            is_returned: Boolean(t.returned_at),
            quantity: lines.reduce((s, l) => s + (l.inventory_codes ? l.inventory_codes.length : l.quantity), 0),
            inventory_codes: lines.flatMap((l) => l.inventory_codes ?? []),
            return_exceptions: exceptions.map((x) => ({ inventory_code: x.inventory_code ?? null, quantity: x.quantity ?? 1, to: x.to, note: x.note })),
          };
        });
      return ok(items, 'Data berhasil diambil.', paginationMeta({ page: 1, pageSize: Math.max(1, items.length), totalItems: items.length }));
    },

    'change_log.list': ({ filters = {} } = {}) => {
      const items = db.changeLogs
        .filter((c) => !filters.entity_id || c.entity_id === filters.entity_id)
        .sort((a, b) => b.changed_at.localeCompare(a.changed_at) || b.id.localeCompare(a.id));
      return ok(items, 'Data berhasil diambil.', paginationMeta({ page: 1, pageSize: Math.max(1, items.length), totalItems: items.length }));
    },
  };

  /** Nonaktifkan/aktifkan satu atau banyak varian (D-037, D-044). Semua-atau-tidak sama sekali. */
  function setActive({ items = [] } = {}, isActive, { user } = {}) {
    if (!Array.isArray(items) || items.length === 0) {
      return fail(ERROR_CODES.VALIDATION_ERROR, 'Data tidak valid.', [{ field: 'items', message: 'Pilih minimal satu inventaris.' }]);
    }
    for (const item of items) {
      const err = checkVersion(find(db.variants, item.id), item.updated_at);
      if (err) return err;
    }
    const at = nowIso();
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

  return { handlers, db };
}
