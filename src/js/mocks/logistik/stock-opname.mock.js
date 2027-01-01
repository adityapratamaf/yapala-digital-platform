/**
 * Logika layanan Stock Opname (api-contract.md §5.5; module-logistik.md §5.0, D-098 s.d. D-114).
 * Berbagi db dengan store Inventaris: snapshot stok, kunci barang selama Penghitungan/Review (D-100),
 * Penyesuaian Stok (ledger OPNAME_ADJUSTMENT, unit LOST), dan Ditemukan Kembali (ledger FOUND).
 *
 * Seperti inventaris.mock.js, file ini ikut di-bundle ke backend GAS (Server.js) sehingga harus
 * bebas API browser/Node.
 */
import { ERROR_CODES, fail, ok, paginationMeta } from '../../core/response.js';
import {
  validateCreateOpname,
  validateFinalize,
  validateReason,
  validateRecover,
  validateSaveCount,
  validateUpdateOpname,
} from '../../services/logistik/stock-opname.validation.js';

const SORTABLE = ['period_start', 'opname_number', 'name', 'completed_date'];
/** Stok "di gudang" yang dihitung (D-099, D-108). */
const IN_HOUSE = ['AVAILABLE', 'MAINTENANCE', 'QUARANTINE'];
/** Urutan pengurangan saat Penyesuaian Stok Non-Serialized (D-108). */
const ADJUST_ORDER = ['AVAILABLE', 'QUARANTINE', 'MAINTENANCE'];
const ACTIVE = ['COUNTING', 'REVIEW'];
const STATUS_WORD = { DRAFT: 'masih Draf', COUNTING: 'sedang Penghitungan', REVIEW: 'sedang Review', COMPLETED: 'sudah selesai', CANCELLED: 'sudah dibatalkan' };
const STATE_RANK = { SHORT: 5, PENDING: 4, OVER: 3, ADJUSTED: 2, MATCH: 1 };

function toArray(value) {
  if (value === undefined || value === null || value === '') return [];
  return Array.isArray(value) ? value : [value];
}

const trimOrNull = (v) => (typeof v === 'string' ? v.trim() || null : v ?? null);

/**
 * @param deps helper dari store Inventaris:
 *   { db, nextId, find, nowIso, versionAfter, pickLocation, pickNamed, opnameLock, lostByLocation, variantDetail }
 * @returns {{ handlers, seed }}
 * ctx.at (opsional, hanya dari sisi server/seed) menimpa waktu pencatatan.
 */
export function createStockOpnameHandlers({ db, nextId, find, nowIso, versionAfter, pickLocation, pickNamed, opnameLock, lostByLocation, variantDetail }) {
  const today = () => nowIso().slice(0, 10);
  const equipmentOf = (variant) => find(db.equipment, variant.equipment_id);
  const isSerialized = (variantId) => equipmentOf(find(db.variants, variantId)).tracking_type === 'SERIALIZED';
  const linesOf = (o) => db.stockOpnameLines.filter((l) => l.opname_id === o.id);
  const byName = (by) => by ?? 'Pengguna';

  function variantInfo(variant) {
    const e = equipmentOf(variant);
    return {
      id: variant.id,
      variant_code: variant.variant_code,
      equipment_id: e.id,
      catalog_code: e.catalog_code,
      name: e.name,
      attributes: { color: variant.color, length: variant.length, size: variant.size, model: variant.model, specification: variant.specification },
      brand: pickNamed(db.brands, variant.brand_id),
      uom: pickNamed(db.uoms, e.uom_id),
      category: pickNamed(db.categories, e.category_id),
      is_active: variant.is_active,
    };
  }

  function history(o, action, summary, at, by) {
    db.stockOpnameHistory.push({ id: nextId('soh', 'SOH', 5), opname_id: o.id, action, summary, at, by });
  }

  /* ---------- stok live per varian × lokasi ---------- */

  const balanceOf = (variantId, locationId) => db.balances.find((b) => b.variant_id === variantId && b.location_id === locationId) ?? null;
  const unitsAt = (variantId, locationId, buckets) =>
    db.units.filter((u) => u.variant_id === variantId && u.location_id === locationId && buckets.includes(u.availability)).sort((a, b) => a.inventory_code.localeCompare(b.inventory_code));

  function inProgressMaintenanceLines() {
    const ids = new Set(db.maintenances.filter((m) => m.status === 'IN_PROGRESS').map((m) => m.id));
    return db.maintenanceLines.filter((l) => ids.has(l.maintenance_id));
  }

  /** { system, out, held } – system = stok di gudang (D-108), out = dipinjam/digunakan, held = dipegang perawatan Berjalan. */
  function liveStock(variantId, locationId) {
    if (isSerialized(variantId)) {
      const held = new Set(inProgressMaintenanceLines().flatMap((l) => l.unit_ids ?? []));
      return {
        system: unitsAt(variantId, locationId, IN_HOUSE).length,
        out: unitsAt(variantId, locationId, ['BORROWED', 'IN_USE']).length,
        held: unitsAt(variantId, locationId, IN_HOUSE).filter((u) => held.has(u.id)).length,
      };
    }
    const q = balanceOf(variantId, locationId)?.quantities ?? {};
    const held = inProgressMaintenanceLines()
      .filter((l) => !(l.unit_ids ?? []).length && l.variant_id === variantId && l.location_id === locationId)
      .reduce((s, l) => s + Number(l.quantity), 0);
    return { system: IN_HOUSE.reduce((s, k) => s + (q[k] ?? 0), 0), out: (q.BORROWED ?? 0) + (q.IN_USE ?? 0), held };
  }

  /** Varian yang "ada" di lokasi: punya stok/unit (di gudang, keluar, atau dirawat). */
  const presentAt = (variantId, locationId) => {
    const s = liveStock(variantId, locationId);
    return s.system + s.out > 0;
  };

  /* ---------- read models ---------- */

  function lineCalc(o, l) {
    const serialized = isSerialized(l.variant_id);
    const draft = o.status === 'DRAFT';
    // Belum pernah Mulai Hitung (Draf → live; Batal dari Draf → null).
    const system = draft ? liveStock(l.variant_id, l.location_id).system : l.system_quantity === null || l.system_quantity === undefined ? null : Number(l.system_quantity);
    let physical = null;
    if (!draft && system !== null) physical = serialized ? (Array.isArray(l.found_unit_ids) ? l.found_unit_ids.length : null) : l.physical_quantity ?? null;
    const difference = physical === null ? null : physical - system;
    let state = 'PENDING';
    if (l.adjustment) state = 'ADJUSTED';
    else if (difference !== null) state = difference === 0 ? 'MATCH' : difference < 0 ? 'SHORT' : 'OVER';
    return { serialized, system, physical: physical === null ? null : Number(physical), difference, state };
  }

  function lineOut(o, l) {
    const c = lineCalc(o, l);
    const variant = find(db.variants, l.variant_id);
    const found = new Set(l.found_unit_ids ?? []);
    const unitIds = o.status === 'DRAFT' ? unitsAt(l.variant_id, l.location_id, IN_HOUSE).map((u) => u.id) : l.unit_ids ?? [];
    return {
      id: l.id,
      variant: variantInfo(variant),
      tracking_type: c.serialized ? 'SERIALIZED' : 'NON_SERIALIZED',
      location: pickLocation(l.location_id),
      system_quantity: c.system,
      physical_quantity: c.physical,
      units: c.serialized
        ? unitIds.map((id) => {
            const u = find(db.units, id);
            return { id, inventory_code: u?.inventory_code ?? id, serial_number: u?.serial_number ?? null, availability: u?.availability ?? null, found: Array.isArray(l.found_unit_ids) ? found.has(id) : null };
          })
        : [],
      difference: c.difference,
      state: c.state,
      notes: l.notes ?? null,
      adjustment: l.adjustment ?? null,
    };
  }

  function totals(o, lines) {
    const calcs = lines.map((l) => lineCalc(o, l));
    const counted = calcs.filter((c) => c.physical !== null);
    const n = (s) => calcs.filter((c) => c.state === s).length;
    return {
      calcs,
      system: o.started_date ? calcs.reduce((s, c) => s + (c.system ?? 0), 0) : null,
      physical: o.started_date ? counted.reduce((s, c) => s + c.physical, 0) : null,
      difference: counted.reduce((s, c) => s + c.difference, 0),
      short_units: calcs.filter((c) => c.state === 'SHORT').reduce((s, c) => s - c.difference, 0),
      over_units: calcs.filter((c) => c.state === 'OVER').reduce((s, c) => s + c.difference, 0),
      adjusted_units: lines.reduce((s, l) => s + Number(l.adjustment?.quantity ?? 0), 0),
      match: n('MATCH'),
      short: n('SHORT'),
      over: n('OVER'),
      adjusted: n('ADJUSTED'),
      pending: n('PENDING'),
    };
  }

  function row(o, { variantIds } = {}) {
    const lines = linesOf(o);
    const t = totals(o, lines);
    const out = {
      id: o.id,
      opname_number: o.opname_number,
      name: o.name,
      status: o.status,
      locations: (o.location_ids ?? []).map(pickLocation),
      organizer_name: o.organizer_name,
      period_start: o.period_start,
      period_end: o.period_end,
      started_date: o.started_date ?? null,
      completed_date: o.completed_date ?? null,
      item_count: new Set(lines.map((l) => l.variant_id)).size,
      line_count: lines.length,
      counts: { system: t.system, physical: t.physical, short: t.short_units, over: t.over_units, pending: t.pending, adjusted: t.adjusted_units },
      updated_at: o.updated_at,
    };
    if (variantIds) {
      const mine = lines.map((l, i) => ({ l, c: t.calcs[i] })).filter(({ l }) => variantIds.has(l.variant_id));
      out.variant_line = mine.length
        ? {
            system: mine.some(({ c }) => c.system === null) ? null : mine.reduce((s, { c }) => s + c.system, 0),
            physical: mine.some(({ c }) => c.physical === null) ? null : mine.reduce((s, { c }) => s + c.physical, 0),
            state: mine.map(({ c }) => c.state).sort((a, b) => STATE_RANK[b] - STATE_RANK[a])[0],
          }
        : null;
    }
    return out;
  }

  function detail(o) {
    const base = row(o);
    const lines = linesOf(o);
    const t = totals(o, lines);
    return {
      ...base,
      description: o.description ?? null,
      scope: o.scope,
      lines: lines.map((l) => lineOut(o, l)),
      summary: {
        item_count: base.item_count,
        line_count: base.line_count,
        system: t.system,
        physical: t.physical,
        difference: t.difference,
        match: t.match,
        short: t.short,
        over: t.over,
        adjusted: t.adjusted,
        pending: t.pending,
      },
      completion_info: o.status === 'COMPLETED' ? { completed_date: o.completed_date, summary_notes: o.summary_notes ?? null, completed_at: o.completed_at, completed_by: o.completed_by } : null,
      cancel_info: o.status === 'CANCELLED' ? { reason: o.cancel_reason, cancelled_at: o.cancelled_at, cancelled_by: o.cancelled_by } : null,
      history: db.stockOpnameHistory
        .filter((h) => h.opname_id === o.id)
        .sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id))
        .map(({ action, summary, at, by }) => ({ action, summary, at, by })),
      created_at: o.created_at,
      created_by: o.created_by,
      updated_by: o.updated_by,
    };
  }

  function variantIdsFilter(filters = {}) {
    if (filters.variant_id) return new Set(toArray(filters.variant_id));
    if (filters.equipment_id) return new Set(db.variants.filter((v) => toArray(filters.equipment_id).includes(v.equipment_id)).map((v) => v.id));
    return null;
  }

  /** includeStatus=false untuk kartu statistik. */
  function filterRows({ search = '', filters = {} } = {}, { includeStatus = true } = {}) {
    const variantIds = variantIdsFilter(filters);
    let list = db.stockOpnames;
    if (variantIds) {
      const ids = new Set(db.stockOpnameLines.filter((l) => variantIds.has(l.variant_id)).map((l) => l.opname_id));
      list = list.filter((o) => ids.has(o.id));
    }
    const locs = toArray(filters.location_id);
    if (locs.length) list = list.filter((o) => (o.location_ids ?? []).some((id) => locs.includes(id)));
    if (filters.date_from) list = list.filter((o) => o.period_start >= filters.date_from);
    if (filters.date_to) list = list.filter((o) => o.period_start <= filters.date_to);
    if (includeStatus) {
      const status = toArray(filters.status);
      if (status.length) list = list.filter((o) => status.includes(o.status));
    }
    const term = String(search).trim().toLowerCase();
    if (term) {
      list = list.filter((o) => {
        const items = linesOf(o).flatMap((l) => {
          const v = find(db.variants, l.variant_id);
          return v ? [v.variant_code, equipmentOf(v).name] : [];
        });
        return [o.opname_number, o.name, o.organizer_name, ...items].filter(Boolean).join(' ').toLowerCase().includes(term);
      });
    }
    return list.map((o) => row(o, { variantIds }));
  }

  function sortRows(rows, sortBy = 'period_start', sortOrder = 'desc') {
    const dir = sortOrder === 'asc' ? 1 : -1;
    const key = {
      period_start: (r) => `${r.period_start} ${r.opname_number}`,
      opname_number: (r) => r.opname_number,
      name: (r) => `${r.name.toLowerCase()} ${r.opname_number}`,
      completed_date: (r) => `${r.completed_date ?? '0000-00-00'} ${r.opname_number}`,
    }[sortBy];
    return [...rows].sort((a, b) => key(a).localeCompare(key(b), 'id') * dir);
  }

  function invalidSort(sortBy) {
    return sortBy && !SORTABLE.includes(sortBy) ? fail(ERROR_CODES.VALIDATION_ERROR, 'Parameter tidak valid.', [{ field: 'sort_by', message: 'Kolom tidak dapat diurutkan.' }]) : null;
  }

  function paginate(rows, page, pageSize) {
    const size = Number(pageSize) || 10;
    const meta = paginationMeta({ page: 1, pageSize: size, totalItems: rows.length });
    meta.page = Math.min(Math.max(1, Number(page) || 1), meta.total_pages);
    return ok(rows.slice((meta.page - 1) * size, meta.page * size), 'Data berhasil diambil.', meta);
  }

  /** D-106: SO-<tahun period_start>-<3 digit urut per tahun>. */
  function nextNumber(date) {
    const year = /^\d{4}-/.test(date ?? '') ? date.slice(0, 4) : today().slice(0, 4);
    const prefix = `SO-${year}-`;
    const nums = db.stockOpnames.filter((o) => o.opname_number.startsWith(prefix)).map((o) => Number(o.opname_number.slice(prefix.length)) || 0);
    return `${prefix}${String(Math.max(0, ...nums) + 1).padStart(3, '0')}`;
  }

  function checkVersion(o, updatedAt, allowed) {
    if (!o) return fail(ERROR_CODES.NOT_FOUND, 'Data stock opname tidak ditemukan.');
    if (o.updated_at !== updatedAt) return fail(ERROR_CODES.CONFLICT, `Stock opname ${o.opname_number} sudah diubah oleh pengguna lain. Muat ulang data lalu coba lagi.`);
    if (!allowed.includes(o.status)) return fail(ERROR_CODES.CONFLICT, `Stock opname ${o.opname_number} ${STATUS_WORD[o.status]} sehingga aksi ini tidak dapat dilakukan.`);
    return null;
  }

  /** Referensi master & susunan line dari lokasi + ruang lingkup (D-107, D-114 #8). */
  function buildLines(payload, errors) {
    payload.location_ids.forEach((id, i) => {
      if (!find(db.locations, id)?.is_active) errors.push({ field: 'location_ids', message: `Lokasi #${i + 1} tidak valid atau nonaktif.` });
    });
    if (payload.scope === 'SELECTED') {
      payload.variant_ids.forEach((id) => {
        if (!find(db.variants, id)) errors.push({ field: 'variant_ids', message: 'Peralatan tidak ditemukan.' });
      });
    }
    if (errors.length) return [];
    const variants = payload.scope === 'SELECTED' ? payload.variant_ids.map((id) => find(db.variants, id)) : [...db.variants].sort((a, b) => a.variant_code.localeCompare(b.variant_code));
    const pairs = [];
    variants.forEach((v) => payload.location_ids.forEach((loc) => presentAt(v.id, loc) && pairs.push({ variant_id: v.id, location_id: loc })));
    if (!pairs.length) errors.push({ field: payload.scope === 'SELECTED' ? 'variant_ids' : 'location_ids', message: 'Tidak ada peralatan di lokasi terpilih.' });
    return pairs;
  }

  function writeLines(o, pairs) {
    db.stockOpnameLines = db.stockOpnameLines.filter((l) => l.opname_id !== o.id);
    pairs.forEach((p) =>
      db.stockOpnameLines.push({
        id: nextId('sol', 'SOL', 5),
        opname_id: o.id,
        variant_id: p.variant_id,
        location_id: p.location_id,
        system_quantity: null,
        unit_ids: [],
        physical_quantity: null,
        found_unit_ids: null,
        notes: null,
        adjustment: null,
      }),
    );
  }

  /** Syarat Mulai Hitung (D-099, D-114 #6). */
  function startBlockers(o) {
    const blockers = [];
    const ongoing = db.transactions.filter((t) => t.status === 'ONGOING');
    const running = db.maintenances.filter((m) => m.status === 'IN_PROGRESS');
    linesOf(o).forEach((l) => {
      const v = find(db.variants, l.variant_id);
      const base = { variant_code: v.variant_code, location: pickLocation(l.location_id) };
      const serialized = isSerialized(l.variant_id);
      const touches = (line) =>
        line.variant_id === l.variant_id && (serialized ? (line.unit_ids ?? []).some((id) => find(db.units, id)?.location_id === l.location_id) : !(line.unit_ids ?? []).length && line.location_id === l.location_id);
      ongoing.forEach((t) => {
        if (db.transactionLines.some((x) => x.transaction_id === t.id && touches(x))) blockers.push({ ...base, type: 'TRANSACTION', ref: { id: t.id, number: t.transaction_number } });
      });
      running.forEach((m) => {
        if (db.maintenanceLines.some((x) => x.maintenance_id === m.id && touches(x))) blockers.push({ ...base, type: 'MAINTENANCE', ref: { id: m.id, number: m.maintenance_number } });
      });
      const lock = opnameLock(l.variant_id, l.location_id);
      if (lock && lock.id !== o.id) blockers.push({ ...base, type: 'OPNAME', ref: { id: lock.id, number: lock.opname_number } });
    });
    return blockers;
  }

  const BLOCKER_TEXT = { TRANSACTION: 'masih keluar di transaksi', MAINTENANCE: 'sedang dirawat di', OPNAME: 'sedang dihitung di stock opname' };

  function applyCount(o, entry, line) {
    if ('notes' in entry) line.notes = trimOrNull(entry.notes);
    if (isSerialized(line.variant_id)) {
      if (entry.counted === false) line.found_unit_ids = null;
      else if (Array.isArray(entry.found_unit_ids)) line.found_unit_ids = line.unit_ids.filter((id) => entry.found_unit_ids.includes(id));
    } else if ('physical_quantity' in entry) {
      line.physical_quantity = entry.physical_quantity === '' || entry.physical_quantity === undefined ? null : entry.physical_quantity;
    }
  }

  /** Penyesuaian Stok (D-102, D-108). Mengembalikan baris ledger. */
  function applyAdjustment(line) {
    const v = find(db.variants, line.variant_id);
    if (isSerialized(v.id)) {
      const found = new Set(line.found_unit_ids ?? []);
      return line.unit_ids
        .filter((id) => !found.has(id))
        .map((id) => {
          const u = find(db.units, id);
          u.availability = 'LOST';
          return { unit_id: u.id, inventory_code: u.inventory_code, location_id: u.location_id, quantity: -1 };
        });
    }
    let rest = Number(line.system_quantity) - Number(line.physical_quantity);
    const qty = rest;
    const bal = balanceOf(v.id, line.location_id);
    ADJUST_ORDER.forEach((k) => {
      const take = Math.min(rest, bal?.quantities[k] ?? 0);
      if (take > 0) {
        bal.quantities[k] -= take;
        rest -= take;
      }
    });
    return [{ location_id: line.location_id, quantity: -(qty - rest) }];
  }

  const INFO_FIELDS = { name: 'Nama', period_start: 'Periode mulai', period_end: 'Periode selesai', organizer_name: 'Penyelenggara', description: 'Deskripsi' };

  /* ---------- handlers ---------- */

  const handlers = {
    'stock_opname.list': ({ page = 1, page_size: pageSize = 10, search, sort_by: sortBy = 'period_start', sort_order: sortOrder = 'desc', filters } = {}) =>
      invalidSort(sortBy) ?? paginate(sortRows(filterRows({ search, filters }), sortBy, sortOrder), page, pageSize),

    'stock_opname.summary': ({ search, filters } = {}) => {
      const rows = filterRows({ search, filters }, { includeStatus: false });
      const count = (s) => rows.filter((r) => r.status === s).length;
      return ok({ total: rows.length, draft: count('DRAFT'), counting: count('COUNTING'), review: count('REVIEW'), completed: count('COMPLETED'), cancelled: count('CANCELLED') });
    },

    'stock_opname.export': ({ search, sort_by: sortBy = 'period_start', sort_order: sortOrder = 'desc', filters, ids } = {}) => {
      const invalid = invalidSort(sortBy);
      if (invalid) return invalid;
      let rows = filterRows({ search, filters });
      if (Array.isArray(ids) && ids.length) rows = db.stockOpnames.filter((o) => ids.includes(o.id)).map((o) => row(o));
      return ok(
        sortRows(rows, sortBy, sortOrder).map((r) => ({ ...r, description: find(db.stockOpnames, r.id).description ?? null })),
        'Data export berhasil disiapkan.',
      );
    },

    'stock_opname.get': ({ id } = {}) => {
      const o = typeof id === 'string' ? find(db.stockOpnames, id) : null;
      return o ? ok(detail(o)) : fail(ERROR_CODES.NOT_FOUND, 'Data stock opname tidak ditemukan.');
    },

    'stock_opname.next_number': ({ period_start: date } = {}) => ok({ opname_number: nextNumber(date) }),

    'stock_opname.available_items': ({ page = 1, page_size: pageSize = 10, search = '', filters = {}, all = false } = {}) => {
      const locs = toArray(filters.location_id);
      if (!locs.length) return fail(ERROR_CODES.VALIDATION_ERROR, 'Parameter tidak valid.', [{ field: 'filters.location_id', message: 'Pilih lokasi terlebih dahulu.' }]);
      const cat = toArray(filters.category_id);
      const tracking = toArray(filters.tracking_type);
      const term = String(search).trim().toLowerCase();
      const rows = db.variants
        .map((v) => {
          const e = equipmentOf(v);
          const locations = locs
            .map((loc) => {
              const s = liveStock(v.id, loc);
              const lock = opnameLock(v.id, loc);
              return { location: pickLocation(loc), system_quantity: s.system, out_quantity: s.out, held_quantity: s.held, locked_by: lock ? { id: lock.id, opname_number: lock.opname_number } : null };
            })
            .filter((l) => l.system_quantity + l.out_quantity > 0);
          return { variant: variantInfo(v), tracking_type: e.tracking_type, locations, total_system: locations.reduce((s, l) => s + l.system_quantity, 0) };
        })
        .filter((r) => r.locations.length > 0)
        .filter((r) => !cat.length || cat.includes(r.variant.category?.id))
        .filter((r) => !tracking.length || tracking.includes(r.tracking_type))
        .filter((r) => {
          if (!term) return true;
          const a = r.variant.attributes;
          return [r.variant.variant_code, r.variant.catalog_code, r.variant.name, r.variant.brand?.name, a.color, a.length, a.size, a.model, a.specification].filter(Boolean).join(' ').toLowerCase().includes(term);
        })
        .sort((a, b) => a.variant.variant_code.localeCompare(b.variant.variant_code));
      if (all) return ok(rows, 'Data berhasil diambil.', paginationMeta({ page: 1, pageSize: Math.max(1, rows.length), totalItems: rows.length }));
      return paginate(rows, page, pageSize);
    },

    'stock_opname.create': (payload = {}, { user, at: atOverride } = {}) => {
      const errors = validateCreateOpname(payload);
      const pairs = errors.length ? [] : buildLines(payload, errors);
      if (errors.length) return fail(ERROR_CODES.VALIDATION_ERROR, 'Periksa kembali isian formulir.', errors);
      const at = atOverride ?? nowIso();
      const by = byName(user?.name);
      const o = {
        id: nextId('sop', 'SOP', 5),
        opname_number: nextNumber(payload.period_start),
        name: payload.name.trim(),
        status: 'DRAFT',
        location_ids: [...payload.location_ids],
        organizer_name: payload.organizer_name.trim(),
        description: trimOrNull(payload.description),
        scope: payload.scope,
        variant_ids: payload.scope === 'SELECTED' ? [...payload.variant_ids] : [],
        period_start: payload.period_start,
        period_end: payload.period_end,
        started_date: null,
        completed_date: null,
        summary_notes: null,
        completed_at: null,
        completed_by: null,
        cancel_reason: null,
        cancelled_at: null,
        cancelled_by: null,
        created_at: at,
        created_by: by,
        updated_at: at,
        updated_by: by,
      };
      db.stockOpnames.push(o);
      writeLines(o, pairs);
      history(o, 'CREATE', `Stock opname dibuat (Draf): ${new Set(pairs.map((p) => p.variant_id)).size} jenis di ${o.location_ids.length} lokasi.`, at, by);
      return ok(detail(o), `Stock opname ${o.opname_number} berhasil dibuat.`);
    },

    'stock_opname.update': (payload = {}, { user } = {}) => {
      const o = find(db.stockOpnames, payload.id);
      const versionError = checkVersion(o, payload.updated_at, ['DRAFT', 'COUNTING', 'REVIEW']);
      if (versionError) return versionError;
      const draft = o.status === 'DRAFT';
      const errors = validateUpdateOpname(payload, { status: o.status });
      const pairs = draft && !errors.length ? buildLines(payload, errors) : null;
      if (errors.length) return fail(ERROR_CODES.VALIDATION_ERROR, 'Periksa kembali isian formulir.', errors);
      const changed = [];
      Object.keys(INFO_FIELDS).forEach((k) => {
        if (!(k in payload) || (k === 'period_start' && !draft)) return;
        const next = trimOrNull(payload[k]);
        if (next !== (o[k] ?? null)) {
          o[k] = next;
          changed.push(INFO_FIELDS[k]);
        }
      });
      if (draft) {
        const before = JSON.stringify([o.location_ids, o.scope, o.variant_ids]);
        const variantIds = payload.scope === 'SELECTED' ? [...payload.variant_ids] : [];
        if (before !== JSON.stringify([payload.location_ids, payload.scope, variantIds]) || JSON.stringify(linesOf(o).map((l) => [l.variant_id, l.location_id])) !== JSON.stringify(pairs.map((p) => [p.variant_id, p.location_id]))) {
          Object.assign(o, { location_ids: [...payload.location_ids], scope: payload.scope, variant_ids: variantIds });
          writeLines(o, pairs);
          changed.push('Lokasi/daftar peralatan');
        }
      }
      if (!changed.length) return ok(detail(o), 'Tidak ada perubahan data.');
      o.updated_at = versionAfter(o.updated_at);
      o.updated_by = byName(user?.name);
      history(o, 'UPDATE', `Perubahan: ${changed.join(', ')}`, o.updated_at, o.updated_by);
      return ok(detail(o), 'Perubahan berhasil disimpan.');
    },

    'stock_opname.start': (payload = {}, { user, at: atOverride } = {}) => {
      const o = find(db.stockOpnames, payload.id);
      const versionError = checkVersion(o, payload.updated_at, ['DRAFT']);
      if (versionError) return versionError;
      const blockers = startBlockers(o);
      if (blockers.length) {
        const list = blockers.map((b) => `${b.variant_code} (${b.location.name}) ${BLOCKER_TEXT[b.type]} ${b.ref.number}`);
        return fail(ERROR_CODES.VALIDATION_ERROR, 'Semua barang harus sudah terkumpul sebelum mulai menghitung.', [{ field: 'lines', message: `Belum terkumpul: ${list.join('; ')}.`, blockers }]);
      }
      const at = atOverride ?? versionAfter(o.updated_at);
      const by = byName(user?.name);
      linesOf(o).forEach((l) => {
        l.system_quantity = liveStock(l.variant_id, l.location_id).system;
        l.unit_ids = isSerialized(l.variant_id) ? unitsAt(l.variant_id, l.location_id, IN_HOUSE).map((u) => u.id) : [];
        l.physical_quantity = null;
        l.found_unit_ids = null;
      });
      Object.assign(o, { status: 'COUNTING', started_date: at.slice(0, 10), updated_at: at, updated_by: by });
      history(o, 'START', 'Penghitungan dimulai. Stok sistem dicatat dan barang dikunci.', at, by);
      return ok(detail(o), `Penghitungan ${o.opname_number} dimulai.`);
    },

    'stock_opname.save_count': (payload = {}, { user, at: atOverride } = {}) => {
      const o = find(db.stockOpnames, payload.id);
      const versionError = checkVersion(o, payload.updated_at, ['COUNTING', 'REVIEW']);
      if (versionError) return versionError;
      const lines = linesOf(o);
      const shape = lines.map((l) => ({ id: l.id, tracking_type: isSerialized(l.variant_id) ? 'SERIALIZED' : 'NON_SERIALIZED', unit_ids: l.unit_ids ?? [], adjusted: Boolean(l.adjustment) }));
      const errors = validateSaveCount(payload, shape);
      if (!errors.length && o.status === 'REVIEW') {
        payload.lines.forEach((e, i) => {
          const s = shape.find((x) => x.id === e.line_id);
          const blank = s.tracking_type === 'SERIALIZED' ? e.counted === false : 'physical_quantity' in e && (e.physical_quantity === null || e.physical_quantity === '');
          if (blank) errors.push({ field: `lines[${i}].${s.tracking_type === 'SERIALIZED' ? 'found_unit_ids' : 'physical_quantity'}`, message: 'Hasil hitung wajib diisi pada tahap Review.' });
        });
      }
      if (errors.length) return fail(ERROR_CODES.VALIDATION_ERROR, 'Periksa kembali hasil hitung.', errors);
      const before = JSON.stringify(lines.map((l) => [l.physical_quantity, l.found_unit_ids, l.notes]));
      payload.lines.forEach((entry) => applyCount(o, entry, lines.find((l) => l.id === entry.line_id)));
      if (before === JSON.stringify(lines.map((l) => [l.physical_quantity, l.found_unit_ids, l.notes]))) return ok(detail(o), 'Tidak ada perubahan hasil hitung.');
      const at = atOverride ?? versionAfter(o.updated_at);
      const by = byName(user?.name);
      Object.assign(o, { updated_at: at, updated_by: by });
      const pending = totals(o, lines).pending;
      history(o, 'SAVE_COUNT', `Hasil hitung disimpan${pending ? ` (${pending} barang belum dihitung)` : ''}.`, at, by);
      return ok(detail(o), 'Hasil hitung disimpan.');
    },

    'stock_opname.submit_count': (payload = {}, { user, at: atOverride } = {}) => {
      const o = find(db.stockOpnames, payload.id);
      const versionError = checkVersion(o, payload.updated_at, ['COUNTING']);
      if (versionError) return versionError;
      const t = totals(o, linesOf(o));
      if (t.pending) return fail(ERROR_CODES.VALIDATION_ERROR, 'Masih ada barang yang belum dihitung.', [{ field: 'lines', message: `${t.pending} barang belum dihitung.` }]);
      const at = atOverride ?? versionAfter(o.updated_at);
      const by = byName(user?.name);
      Object.assign(o, { status: 'REVIEW', updated_at: at, updated_by: by });
      history(o, 'SUBMIT_COUNT', `Penghitungan selesai: ${t.match} sesuai, ${t.short} kurang, ${t.over} lebih.`, at, by);
      return ok(detail(o), `Penghitungan ${o.opname_number} selesai. Silakan review selisih.`);
    },

    'stock_opname.adjust': (payload = {}, { user, at: atOverride } = {}) => {
      const o = find(db.stockOpnames, payload.id);
      const versionError = checkVersion(o, payload.updated_at, ['REVIEW']);
      if (versionError) return versionError;
      const line = linesOf(o).find((l) => l.id === payload.line_id);
      if (!line) return fail(ERROR_CODES.VALIDATION_ERROR, 'Periksa kembali data.', [{ field: 'line_id', message: 'Barang tidak ada di stock opname ini.' }]);
      if (lineCalc(o, line).state !== 'SHORT') return fail(ERROR_CODES.VALIDATION_ERROR, 'Periksa kembali data.', [{ field: 'line_id', message: 'Hanya barang yang kurang yang dapat disesuaikan.' }]);
      const errors = validateReason(payload);
      if (errors.length) return fail(ERROR_CODES.VALIDATION_ERROR, 'Periksa kembali isian formulir.', errors);
      const at = atOverride ?? versionAfter(o.updated_at);
      const by = byName(user?.name);
      const reason = payload.reason.trim();
      const ledger = applyAdjustment(line);
      const qty = -ledger.reduce((s, l) => s + l.quantity, 0);
      line.adjustment = { quantity: qty, reason, adjusted_at: at, adjusted_by: by, ...(ledger[0]?.unit_id ? { unit_ids: ledger.map((l) => l.unit_id) } : {}) };
      db.stockTransactions.push({
        id: nextId('stx', 'STX', 5),
        variant_id: line.variant_id,
        type: 'OPNAME_ADJUSTMENT',
        date: at.slice(0, 10),
        procurement_year: null,
        funding_source_id: null,
        notes: `Penyesuaian Stock Opname ${o.opname_number}: ${reason}`,
        lines: ledger,
        created_at: at,
        created_by: by,
      });
      Object.assign(o, { updated_at: at, updated_by: by });
      const v = find(db.variants, line.variant_id);
      history(o, 'ADJUST', `Penyesuaian Stok ${v.variant_code} (${pickLocation(line.location_id).name}): −${qty}. ${reason}`, at, by);
      return ok(detail(o), `Stok ${v.variant_code} disesuaikan (−${qty}).`);
    },

    'stock_opname.finalize': (payload = {}, { user, at: atOverride } = {}) => {
      const o = find(db.stockOpnames, payload.id);
      const versionError = checkVersion(o, payload.updated_at, ['REVIEW']);
      if (versionError) return versionError;
      const errors = validateFinalize(payload);
      if (errors.length) return fail(ERROR_CODES.VALIDATION_ERROR, 'Periksa kembali isian formulir.', errors);
      const t = totals(o, linesOf(o));
      if (t.short || t.pending) {
        return fail(ERROR_CODES.VALIDATION_ERROR, 'Masih ada selisih yang belum diputuskan.', [{ field: 'lines', message: t.short ? `${t.short} barang kurang belum disesuaikan.` : `${t.pending} barang belum dihitung.` }]);
      }
      const at = atOverride ?? versionAfter(o.updated_at);
      const by = byName(user?.name);
      Object.assign(o, { status: 'COMPLETED', completed_date: at.slice(0, 10), summary_notes: trimOrNull(payload.summary_notes), completed_at: at, completed_by: by, updated_at: at, updated_by: by });
      history(o, 'FINALIZE', `Stock opname difinalisasi: ${t.match} sesuai, ${t.adjusted} disesuaikan, ${t.over} lebih. Barang tidak lagi dikunci.`, at, by);
      return ok(detail(o), `Stock opname ${o.opname_number} selesai.`);
    },

    'stock_opname.cancel': (payload = {}, { user, at: atOverride } = {}) => {
      const o = find(db.stockOpnames, payload.id);
      const versionError = checkVersion(o, payload.updated_at, ['DRAFT', 'COUNTING', 'REVIEW']);
      if (versionError) return versionError;
      if (linesOf(o).some((l) => l.adjustment)) return fail(ERROR_CODES.CONFLICT, `Stock opname ${o.opname_number} sudah memiliki Penyesuaian Stok sehingga tidak dapat dibatalkan. Selesaikan lewat Finalisasi.`);
      const errors = validateReason(payload, 'Alasan pembatalan');
      if (errors.length) return fail(ERROR_CODES.VALIDATION_ERROR, 'Periksa kembali isian formulir.', errors);
      const at = atOverride ?? versionAfter(o.updated_at);
      const by = byName(user?.name);
      const wasActive = ACTIVE.includes(o.status);
      Object.assign(o, { status: 'CANCELLED', cancel_reason: payload.reason.trim(), cancelled_at: at, cancelled_by: by, updated_at: at, updated_by: by });
      history(o, 'CANCEL', `Dibatalkan: ${o.cancel_reason}.${wasActive ? ' Barang tidak lagi dikunci.' : ''}`, at, by);
      return ok(detail(o), `Stock opname ${o.opname_number} dibatalkan.`);
    },

    /** Ditemukan Kembali (D-104, D-113). */
    'equipment_variant.recover': (payload = {}, { user } = {}) => {
      const variant = find(db.variants, payload.id);
      if (!variant) return fail(ERROR_CODES.NOT_FOUND, 'Data inventaris tidak ditemukan.');
      if (variant.updated_at !== payload.updated_at) return fail(ERROR_CODES.CONFLICT, `Data ${variant.variant_code} sudah diubah oleh pengguna lain. Muat ulang data lalu coba lagi.`);
      const serialized = isSerialized(variant.id);
      const errors = validateRecover(payload, serialized ? 'SERIALIZED' : 'NON_SERIALIZED', { today: today() });
      if (!errors.length) {
        if (serialized) {
          payload.unit_ids.forEach((id) => {
            const u = find(db.units, id);
            if (!u || u.variant_id !== variant.id) errors.push({ field: 'unit_ids', message: 'Unit tidak ditemukan pada barang ini.' });
            else if (u.availability !== 'LOST') errors.push({ field: 'unit_ids', message: `Unit ${u.inventory_code} tidak berstatus Hilang.` });
            else if (opnameLock(variant.id, u.location_id)) errors.push({ field: 'unit_ids', message: `Unit ${u.inventory_code} sedang dalam Stock Opname ${opnameLock(variant.id, u.location_id).opname_number}.` });
          });
        } else {
          const lost = lostByLocation(variant.id);
          payload.quantities.forEach((r, i) => {
            const lock = opnameLock(variant.id, r.location_id);
            const max = lost.find((x) => x.location_id === r.location_id)?.quantity ?? 0;
            if (lock) errors.push({ field: `quantities[${i}].quantity`, message: `Sedang dalam Stock Opname ${lock.opname_number}.` });
            else if (r.quantity > max) errors.push({ field: `quantities[${i}].quantity`, message: max ? `Sisa hilang di lokasi ini ${max}.` : 'Tidak ada barang hilang di lokasi ini.' });
          });
        }
      }
      if (errors.length) return fail(ERROR_CODES.VALIDATION_ERROR, 'Periksa kembali isian formulir.', errors);
      // Setelah entri ledger terakhir varian ini, agar urutan Riwayat Stok benar.
      const at = versionAfter(variant.updated_at, ...db.stockTransactions.filter((t) => t.variant_id === variant.id).map((t) => t.created_at));
      const by = byName(user?.name);
      let lines;
      if (serialized) {
        lines = payload.unit_ids.map((id) => {
          const u = find(db.units, id);
          u.availability = 'AVAILABLE';
          return { unit_id: u.id, inventory_code: u.inventory_code, location_id: u.location_id, quantity: 1 };
        });
      } else {
        lines = payload.quantities.map((r) => {
          let bal = balanceOf(variant.id, r.location_id);
          if (!bal) {
            bal = { variant_id: variant.id, location_id: r.location_id, quantities: { AVAILABLE: 0, IN_USE: 0, BORROWED: 0, MAINTENANCE: 0, QUARANTINE: 0 } };
            db.balances.push(bal);
          }
          bal.quantities.AVAILABLE += r.quantity;
          return { location_id: r.location_id, quantity: r.quantity };
        });
      }
      db.stockTransactions.push({ id: nextId('stx', 'STX', 5), variant_id: variant.id, type: 'FOUND', date: payload.date, procurement_year: null, funding_source_id: null, notes: payload.notes.trim(), lines, created_at: at, created_by: by });
      variant.updated_at = at;
      variant.updated_by = by;
      const qty = lines.reduce((s, l) => s + l.quantity, 0);
      return ok(variantDetail(variant), `${qty} ${serialized ? 'unit' : 'stok'} ${variant.variant_code} dikembalikan ke Tersedia.`);
    },
  };

  /**
   * Isi data contoh (stock-opname.data.js) lewat handler yang sama → snapshot, nomor, dan riwayat konsisten.
   * Hanya untuk store dari seed. Gagal = error (data contoh salah).
   */
  function seed(list, user) {
    const must = (res, n, step) => {
      if (!res.success) throw new Error(`Data contoh stock opname #${n + 1} gagal (${step}): ${JSON.stringify(res.errors ?? res.message)}`);
      return res.data;
    };
    list.forEach((spec, n) => {
      let o = must(handlers['stock_opname.create'](spec.data, { user, at: spec.at }), n, 'create');
      if (spec.cancel) {
        must(handlers['stock_opname.cancel']({ id: o.id, updated_at: o.updated_at, reason: spec.cancel.reason }, { user, at: spec.cancel.at }), n, 'cancel');
        return;
      }
      if (!spec.start) return;
      o = must(handlers['stock_opname.start']({ id: o.id, updated_at: o.updated_at }, { user, at: spec.start.at }), n, 'start');
      const lines = o.lines.map((l, i) => {
        const c = spec.count?.lines?.[i] ?? {};
        if (l.tracking_type === 'SERIALIZED') return { line_id: l.id, found_unit_ids: l.units.slice(0, l.units.length - (c.missing ?? 0)).map((u) => u.id), notes: c.notes ?? null };
        return { line_id: l.id, physical_quantity: l.system_quantity + (c.diff ?? 0), notes: c.notes ?? null };
      });
      o = must(handlers['stock_opname.save_count']({ id: o.id, updated_at: o.updated_at, lines }, { user, at: spec.count.at }), n, 'save_count');
      o = must(handlers['stock_opname.submit_count']({ id: o.id, updated_at: o.updated_at }, { user, at: spec.count.submit_at }), n, 'submit_count');
      if (spec.finalize) must(handlers['stock_opname.finalize']({ id: o.id, updated_at: o.updated_at, summary_notes: spec.finalize.summary_notes ?? null }, { user, at: spec.finalize.at }), n, 'finalize');
    });
  }

  return { handlers, seed };
}
