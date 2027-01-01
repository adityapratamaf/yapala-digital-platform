/**
 * Logika layanan Perawatan (api-contract.md §5.4; module-logistik.md §6.0, D-080 s.d. D-096).
 * Berbagi db dengan store Inventaris karena perawatan memindahkan stok/unit antar kelompok
 * (Tersedia ↔ Perawatan ↔ Karantina) dan dapat menghapuskan barang (ledger DISPOSAL).
 *
 * Seperti inventaris.mock.js, file ini ikut di-bundle ke backend GAS (Server.js) sehingga harus
 * bebas API browser/Node.
 */
import { ERROR_CODES, fail, ok, paginationMeta } from '../../core/response.js';
import {
  validateCancelMaintenance,
  validateCompleteMaintenance,
  validateCreateMaintenance,
  validateUpdateMaintenance,
} from '../../services/logistik/perawatan.validation.js';

const SORTABLE = ['scheduled_date', 'maintenance_number', 'target_date', 'name', 'priority'];
const PRIORITY_RANK = { HIGH: 3, NORMAL: 2, LOW: 1 };
/** Kelompok tujuan per hasil (D-083); DISPOSED → keluar dari stok. */
const RESULT_BUCKET = { FIT: 'AVAILABLE', NEEDS_REPAIR: 'MAINTENANCE', UNFIT: 'QUARANTINE', DISPOSED: null };
const RESULT_TEXT = { FIT: 'layak', NEEDS_REPAIR: 'perlu perbaikan', UNFIT: 'tidak layak', DISPOSED: 'dihapuskan' };
const SOURCE_LABEL = { AVAILABLE: 'Tersedia', MAINTENANCE: 'Perawatan', QUARANTINE: 'Karantina' };
const MAINTAINABLE = ['AVAILABLE', 'MAINTENANCE', 'QUARANTINE'];

function toArray(value) {
  if (value === undefined || value === null || value === '') return [];
  return Array.isArray(value) ? value : [value];
}

const trimOrNull = (v) => (typeof v === 'string' ? v.trim() || null : v ?? null);
const numOrNull = (v) => (v === '' || v === undefined || v === null ? null : Number(v));
/** Kelompok tempat stok Non-Serialized berada selama perawatan Berjalan (D-080). */
const heldBucket = (source) => (source === 'QUARANTINE' ? 'QUARANTINE' : 'MAINTENANCE');

/**
 * @param deps helper dari store Inventaris: { db, nextId, find, nowIso, versionAfter, pickLocation, pickNamed, opnameLock? }
 *   opnameLock(variantId, locationId) → opname COUNTING/REVIEW yang mengunci barang tsb. atau null (D-100)
 * @returns {{ handlers, seed }}
 * ctx.at (opsional, hanya dari sisi server/seed) menimpa waktu pencatatan.
 */
export function createPerawatanHandlers({ db, nextId, find, nowIso, versionAfter, pickLocation, pickNamed, opnameLock = () => null }) {
  const today = () => nowIso().slice(0, 10);
  const equipmentOf = (variant) => find(db.equipment, variant.equipment_id);
  const linesOf = (m) => db.maintenanceLines.filter((l) => l.maintenance_id === m.id);
  const isSerializedLine = (l) => Array.isArray(l.unit_ids) && l.unit_ids.length > 0;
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

  function balanceOf(variantId, locationId) {
    return db.balances.find((b) => b.variant_id === variantId && b.location_id === locationId) ?? null;
  }

  function moveBalance(variantId, locationId, from, to, qty) {
    const bal = balanceOf(variantId, locationId);
    bal.quantities[from] -= qty;
    if (to) bal.quantities[to] += qty;
  }

  function history(m, action, summary, at, by) {
    db.maintenanceHistory.push({ id: nextId('mnh', 'MNH', 5), maintenance_id: m.id, action, summary, at, by });
  }

  /* ---------- barang yang sedang dipegang perawatan Berjalan (D-080) ---------- */

  function inProgressLines(excludeId) {
    const ids = new Set(db.maintenances.filter((m) => m.status === 'IN_PROGRESS' && m.id !== excludeId).map((m) => m.id));
    return db.maintenanceLines.filter((l) => ids.has(l.maintenance_id));
  }

  /** Jumlah Non-Serialized yang dipegang perawatan Berjalan lain di kelompok `bucket`. */
  function heldQty(variantId, locationId, bucket, excludeId) {
    return inProgressLines(excludeId)
      .filter((l) => !isSerializedLine(l) && l.variant_id === variantId && l.location_id === locationId && heldBucket(l.source) === bucket)
      .reduce((s, l) => s + Number(l.quantity), 0);
  }

  function heldUnitIds(excludeId) {
    return new Set(inProgressLines(excludeId).flatMap((l) => l.unit_ids ?? []));
  }

  /** Jumlah yang masih bisa dipilih dari kelompok `source` (AVAILABLE tidak pernah dipegang). */
  function selectable(variantId, locationId, source, excludeId) {
    const qty = balanceOf(variantId, locationId)?.quantities[source] ?? 0;
    return Math.max(0, qty - (source === 'AVAILABLE' ? 0 : heldQty(variantId, locationId, source, excludeId)));
  }

  /* ---------- Perlu Tindakan (D-081, D-091) ---------- */

  function needsRepairOutcomes(m) {
    const out = [];
    linesOf(m).forEach((l) => {
      if (!l.result) return;
      (l.result.units ?? []).filter((u) => u.result === 'NEEDS_REPAIR').forEach((u) => out.push({ unit_id: u.unit_id }));
      if ((l.result.outcomes ?? []).some((o) => o.result === 'NEEDS_REPAIR')) out.push({ variant_id: l.variant_id, location_id: l.location_id });
    });
    return out;
  }

  /** Sudah ditindaklanjuti bila masuk perawatan lain (dibuat setelah selesai, tidak Batal). */
  function followedUp(m, target) {
    const later = new Set(db.maintenances.filter((x) => x.id !== m.id && x.status !== 'CANCELLED' && x.created_at > m.completed_at).map((x) => x.id));
    return db.maintenanceLines.some(
      (l) => later.has(l.maintenance_id) && (target.unit_id ? (l.unit_ids ?? []).includes(target.unit_id) : !isSerializedLine(l) && l.variant_id === target.variant_id && l.location_id === target.location_id),
    );
  }

  function needsActionReasons(m) {
    const reasons = [];
    if (m.status === 'SCHEDULED' && today() > m.scheduled_date) reasons.push('LATE_START');
    if (m.status === 'COMPLETED' && needsRepairOutcomes(m).some((t) => !followedUp(m, t))) reasons.push('NEEDS_REPAIR');
    return reasons;
  }

  /* ---------- read models ---------- */

  function resultCounts(lines) {
    const c = { fit: 0, needs_repair: 0, unfit: 0, disposed: 0 };
    const key = { FIT: 'fit', NEEDS_REPAIR: 'needs_repair', UNFIT: 'unfit', DISPOSED: 'disposed' };
    lines.forEach((l) => {
      if (!l.result) return;
      (l.result.outcomes ?? []).forEach((o) => (c[key[o.result]] += o.quantity));
      (l.result.units ?? []).forEach((u) => (c[key[u.result]] += 1));
    });
    return c;
  }

  function row(m, { variantIds } = {}) {
    const lines = linesOf(m);
    const reasons = needsActionReasons(m);
    const out = {
      id: m.id,
      maintenance_number: m.maintenance_number,
      maintenance_type: m.maintenance_type,
      name: m.name,
      priority: m.priority,
      status: m.status,
      needs_action: reasons.length > 0,
      needs_action_reasons: reasons,
      scheduled_date: m.scheduled_date,
      target_date: m.target_date ?? null,
      started_date: m.started_date ?? null,
      completed_date: m.completed_date ?? null,
      executor_name: m.executor_name,
      pic_name: m.pic_name,
      item_count: new Set(lines.map((l) => l.variant_id)).size,
      unit_count: lines.reduce((s, l) => s + Number(l.quantity), 0),
      result_counts: m.status === 'COMPLETED' ? resultCounts(lines) : null,
      cost: numOrNull(m.cost),
      updated_at: m.updated_at,
    };
    if (variantIds) out.variant_unit_count = lines.filter((l) => variantIds.has(l.variant_id)).reduce((s, l) => s + Number(l.quantity), 0);
    return out;
  }

  function lineOut(l) {
    const variant = find(db.variants, l.variant_id);
    const serialized = equipmentOf(variant).tracking_type === 'SERIALIZED';
    const sources = l.unit_sources ?? {};
    return {
      id: l.id,
      variant: variantInfo(variant),
      tracking_type: serialized ? 'SERIALIZED' : 'NON_SERIALIZED',
      location: serialized ? null : pickLocation(l.location_id),
      source: serialized ? null : l.source,
      quantity: Number(l.quantity),
      units: serialized
        ? (l.unit_ids ?? []).map((id) => {
            const u = find(db.units, id);
            return { id, inventory_code: u?.inventory_code ?? id, location: u ? pickLocation(u.location_id) : null, source: sources[id] ?? (MAINTAINABLE.includes(u?.availability) ? u.availability : null) };
          })
        : [],
      planned_action: l.planned_action ?? null,
      result: l.result ?? null,
    };
  }

  function detail(m) {
    const base = row(m);
    const lines = linesOf(m);
    const trx = m.source_transaction_id ? find(db.transactions, m.source_transaction_id) : null;
    return {
      ...base,
      description: m.description ?? null,
      work_location: m.work_location ?? null,
      pic_phone: m.pic_phone ?? null,
      plan_notes: m.plan_notes ?? null,
      next_maintenance_date: m.next_maintenance_date ?? null,
      source_transaction: trx ? { id: trx.id, transaction_number: trx.transaction_number } : null,
      lines: lines.map(lineOut),
      summary: { item_count: base.item_count, unit_count: base.unit_count, ...resultCounts(lines) },
      completion_info:
        m.status === 'COMPLETED' ? { completed_date: m.completed_date, result_summary: m.result_summary ?? null, follow_up: m.follow_up ?? null, completed_at: m.completed_at, completed_by: m.completed_by } : null,
      cancel_info: m.status === 'CANCELLED' ? { reason: m.cancel_reason, cancelled_at: m.cancelled_at, cancelled_by: m.cancelled_by } : null,
      history: db.maintenanceHistory
        .filter((h) => h.maintenance_id === m.id)
        .sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id))
        .map(({ action, summary, at, by }) => ({ action, summary, at, by })),
      created_at: m.created_at,
      created_by: m.created_by,
      updated_by: m.updated_by,
    };
  }

  function variantIdsFilter(filters = {}) {
    if (filters.variant_id) return new Set(toArray(filters.variant_id));
    if (filters.equipment_id) return new Set(db.variants.filter((v) => toArray(filters.equipment_id).includes(v.equipment_id)).map((v) => v.id));
    return null;
  }

  function lineLocations(l) {
    if (!isSerializedLine(l)) return [l.location_id];
    return l.unit_ids.map((id) => find(db.units, id)?.location_id).filter(Boolean);
  }

  /** includeStatus=false untuk kartu statistik (D-093). */
  function filterRows({ search = '', filters = {} } = {}, { includeStatus = true } = {}) {
    const variantIds = variantIdsFilter(filters);
    const cats = toArray(filters.category_id);
    const locs = toArray(filters.location_id);
    let list = db.maintenances;
    if (variantIds || cats.length || locs.length) {
      const ids = new Set(
        db.maintenanceLines
          .filter((l) => {
            if (variantIds && !variantIds.has(l.variant_id)) return false;
            if (cats.length) {
              const v = find(db.variants, l.variant_id);
              if (!v || !cats.includes(equipmentOf(v).category_id)) return false;
            }
            if (locs.length && !lineLocations(l).some((id) => locs.includes(id))) return false;
            return true;
          })
          .map((l) => l.maintenance_id),
      );
      list = list.filter((m) => ids.has(m.id));
    }
    let rows = list.map((m) => row(m, { variantIds }));
    const term = String(search).trim().toLowerCase();
    if (term) {
      rows = rows.filter((r) => {
        const m = find(db.maintenances, r.id);
        const items = linesOf(m).flatMap((l) => {
          const v = find(db.variants, l.variant_id);
          return v ? [v.variant_code, equipmentOf(v).name] : [];
        });
        return [m.maintenance_number, m.name, m.executor_name, m.pic_name, ...items].filter(Boolean).join(' ').toLowerCase().includes(term);
      });
    }
    const type = toArray(filters.maintenance_type);
    if (type.length) rows = rows.filter((r) => type.includes(r.maintenance_type));
    const priority = toArray(filters.priority);
    if (priority.length) rows = rows.filter((r) => priority.includes(r.priority));
    if (filters.date_from) rows = rows.filter((r) => r.scheduled_date >= filters.date_from);
    if (filters.date_to) rows = rows.filter((r) => r.scheduled_date <= filters.date_to);
    if (includeStatus) {
      // D-093 (pola D-077): NEEDS_ACTION = indikator turunan; nilai digabung OR.
      const status = toArray(filters.status);
      if (status.length) rows = rows.filter((r) => status.some((s) => (s === 'NEEDS_ACTION' ? r.needs_action : r.status === s)));
    }
    return rows;
  }

  function sortRows(rows, sortBy = 'scheduled_date', sortOrder = 'desc') {
    const dir = sortOrder === 'asc' ? 1 : -1;
    const key = {
      scheduled_date: (r) => `${r.scheduled_date} ${r.maintenance_number}`,
      maintenance_number: (r) => r.maintenance_number,
      target_date: (r) => `${r.target_date ?? '9999-99-99'} ${r.maintenance_number}`,
      name: (r) => `${r.name.toLowerCase()} ${r.maintenance_number}`,
      priority: (r) => `${PRIORITY_RANK[r.priority] ?? 0} ${r.scheduled_date} ${r.maintenance_number}`,
    }[sortBy];
    return [...rows].sort((a, b) => key(a).localeCompare(key(b), 'id') * dir);
  }

  function invalidSort(sortBy) {
    return sortBy && !SORTABLE.includes(sortBy)
      ? fail(ERROR_CODES.VALIDATION_ERROR, 'Parameter tidak valid.', [{ field: 'sort_by', message: 'Kolom tidak dapat diurutkan.' }])
      : null;
  }

  function paginate(rows, page, pageSize) {
    const size = Number(pageSize) || 10;
    const meta = paginationMeta({ page: 1, pageSize: size, totalItems: rows.length });
    meta.page = Math.min(Math.max(1, Number(page) || 1), meta.total_pages);
    return ok(rows.slice((meta.page - 1) * size, meta.page * size), 'Data berhasil diambil.', meta);
  }

  /** D-087: PR-<tahun scheduled_date>-<3 digit urut per tahun>. */
  function nextNumber(date) {
    const year = /^\d{4}-/.test(date ?? '') ? date.slice(0, 4) : today().slice(0, 4);
    const prefix = `PR-${year}-`;
    const nums = db.maintenances.filter((m) => m.maintenance_number.startsWith(prefix)).map((m) => Number(m.maintenance_number.slice(prefix.length)) || 0);
    return `${prefix}${String(Math.max(0, ...nums) + 1).padStart(3, '0')}`;
  }

  function checkVersion(m, updatedAt, allowed) {
    if (!m) return fail(ERROR_CODES.NOT_FOUND, 'Data perawatan tidak ditemukan.');
    if (m.updated_at !== updatedAt) return fail(ERROR_CODES.CONFLICT, `Perawatan ${m.maintenance_number} sudah diubah oleh pengguna lain. Muat ulang data lalu coba lagi.`);
    if (!allowed.includes(m.status)) {
      const word = { SCHEDULED: 'masih terjadwal', IN_PROGRESS: 'sedang berjalan', COMPLETED: 'sudah selesai', CANCELLED: 'sudah dibatalkan' }[m.status];
      return fail(ERROR_CODES.CONFLICT, `Perawatan ${m.maintenance_number} ${word} sehingga aksi ini tidak dapat dilakukan.`);
    }
    return null;
  }

  /**
   * Cek barang saat simpan/mulai (D-080; dicek ulang di backend dalam lock).
   * Varian nonaktif tetap boleh dirawat (kontrak §5.4).
   */
  function checkItems(items, excludeId) {
    const errors = [];
    const held = heldUnitIds(excludeId);
    items.forEach((item, i) => {
      const p = `items[${i}]`;
      const variant = find(db.variants, item.variant_id);
      if (!variant) {
        errors.push({ field: `${p}.variant_id`, message: 'Barang tidak ditemukan.' });
        return;
      }
      const serialized = equipmentOf(variant).tracking_type === 'SERIALIZED';
      if (serialized !== Array.isArray(item.unit_ids)) {
        errors.push({ field: `${p}.${serialized ? 'unit_ids' : 'location_id'}`, message: serialized ? 'Pilih unit untuk barang Serialized.' : 'Pilih lokasi dan jumlah untuk barang Non-Serialized.' });
        return;
      }
      if (serialized) {
        item.unit_ids.forEach((unitId) => {
          const u = find(db.units, unitId);
          if (!u || u.variant_id !== variant.id) errors.push({ field: `${p}.unit_ids`, message: 'Unit tidak ditemukan pada barang ini.' });
          else if (!MAINTAINABLE.includes(u.availability)) {
            const why = { BORROWED: 'sedang dipinjam', IN_USE: 'sedang digunakan', LOST: 'hilang', DISPOSED: 'sudah dihapuskan' }[u.availability] ?? 'tidak dapat dirawat';
            errors.push({ field: `${p}.unit_ids`, message: `Unit ${u.inventory_code} ${why}.` });
          } else if (held.has(u.id)) errors.push({ field: `${p}.unit_ids`, message: `Unit ${u.inventory_code} sedang dirawat di perawatan lain.` });
          else if (opnameLock(variant.id, u.location_id)) errors.push({ field: `${p}.unit_ids`, message: `Unit ${u.inventory_code} sedang dalam Stock Opname ${opnameLock(variant.id, u.location_id).opname_number}.` });
        });
        return;
      }
      const lock = opnameLock(variant.id, item.location_id);
      if (lock) {
        errors.push({ field: `${p}.quantity`, message: `Sedang dalam Stock Opname ${lock.opname_number}.` });
        return;
      }
      const max = selectable(variant.id, item.location_id, item.source, excludeId);
      if (item.quantity > max) errors.push({ field: `${p}.quantity`, message: max ? `Stok ${SOURCE_LABEL[item.source]} di lokasi ini tinggal ${max}.` : `Tidak ada stok ${SOURCE_LABEL[item.source]} di lokasi ini yang dapat dirawat.` });
    });
    return errors;
  }

  function lineToItem(l) {
    return isSerializedLine(l) ? { variant_id: l.variant_id, unit_ids: [...l.unit_ids] } : { variant_id: l.variant_id, location_id: l.location_id, source: l.source, quantity: Number(l.quantity) };
  }

  function writeLines(m, items) {
    db.maintenanceLines = db.maintenanceLines.filter((l) => l.maintenance_id !== m.id);
    items.forEach((item) => {
      const serialized = Array.isArray(item.unit_ids);
      db.maintenanceLines.push({
        id: nextId('mnl', 'MNL', 5),
        maintenance_id: m.id,
        variant_id: item.variant_id,
        location_id: serialized ? null : item.location_id,
        source: serialized ? null : item.source,
        quantity: serialized ? item.unit_ids.length : item.quantity,
        unit_ids: serialized ? [...item.unit_ids] : [],
        unit_sources: null,
        planned_action: item.planned_action || null,
        result: null,
      });
    });
  }

  /** Mulai: stok/unit Tersedia → Perawatan; asal unit dicatat untuk pembatalan (D-080). */
  function applyStart(m) {
    linesOf(m).forEach((l) => {
      if (isSerializedLine(l)) {
        l.unit_sources = {};
        l.unit_ids.forEach((id) => {
          const u = find(db.units, id);
          l.unit_sources[id] = u.availability;
          if (u.availability === 'AVAILABLE') u.availability = 'MAINTENANCE';
        });
      } else if (l.source === 'AVAILABLE') {
        moveBalance(l.variant_id, l.location_id, 'AVAILABLE', 'MAINTENANCE', Number(l.quantity));
      }
    });
  }

  /** Batal dari Berjalan: yang tadinya Tersedia dikembalikan ke Tersedia. */
  function releaseStart(m) {
    linesOf(m).forEach((l) => {
      if (isSerializedLine(l)) {
        l.unit_ids.forEach((id) => {
          const u = find(db.units, id);
          if (u && l.unit_sources?.[id] === 'AVAILABLE' && u.availability === 'MAINTENANCE') u.availability = 'AVAILABLE';
        });
      } else if (l.source === 'AVAILABLE') {
        moveBalance(l.variant_id, l.location_id, 'MAINTENANCE', 'AVAILABLE', Number(l.quantity));
      }
    });
  }

  function recordDisposal(m, variantId, lines, date, notes, at, by) {
    if (!lines.length) return;
    db.stockTransactions.push({
      id: nextId('stx', 'STX', 5),
      variant_id: variantId,
      type: 'DISPOSAL',
      date,
      procurement_year: null,
      funding_source_id: null,
      notes: `Dihapuskan saat perawatan ${m.maintenance_number}${notes ? `: ${notes}` : ''}`,
      lines,
      created_at: at,
      created_by: by,
    });
  }

  const INFO_FIELDS = {
    maintenance_type: 'Jenis',
    name: 'Nama perawatan',
    priority: 'Prioritas',
    scheduled_date: 'Tanggal perawatan',
    target_date: 'Target selesai',
    description: 'Deskripsi',
    executor_name: 'Pelaksana',
    pic_name: 'Penanggung jawab',
    pic_phone: 'No. kontak',
    work_location: 'Lokasi pelaksanaan',
    plan_notes: 'Rencana tindakan',
    next_maintenance_date: 'Perawatan berikutnya',
    cost: 'Biaya',
  };

  const unitTotal = (items) => items.reduce((s, i) => s + (Array.isArray(i.unit_ids) ? i.unit_ids.length : i.quantity), 0);

  /* ---------- handlers ---------- */

  const handlers = {
    'maintenance.list': ({ page = 1, page_size: pageSize = 10, search, sort_by: sortBy = 'scheduled_date', sort_order: sortOrder = 'desc', filters } = {}) =>
      invalidSort(sortBy) ?? paginate(sortRows(filterRows({ search, filters }), sortBy, sortOrder), page, pageSize),

    'maintenance.summary': ({ search, filters } = {}) => {
      const rows = filterRows({ search, filters }, { includeStatus: false });
      const count = (s) => rows.filter((r) => r.status === s).length;
      return ok({
        total: rows.length,
        scheduled: count('SCHEDULED'),
        in_progress: count('IN_PROGRESS'),
        completed: count('COMPLETED'),
        cancelled: count('CANCELLED'),
        needs_action: rows.filter((r) => r.needs_action).length,
      });
    },

    'maintenance.export': ({ search, sort_by: sortBy = 'scheduled_date', sort_order: sortOrder = 'desc', filters, ids } = {}) => {
      const invalid = invalidSort(sortBy);
      if (invalid) return invalid;
      let rows = filterRows({ search, filters });
      if (Array.isArray(ids) && ids.length) rows = db.maintenances.filter((m) => ids.includes(m.id)).map((m) => row(m));
      return ok(
        sortRows(rows, sortBy, sortOrder).map((r) => {
          const m = find(db.maintenances, r.id);
          return { ...r, description: m.description ?? null, work_location: m.work_location ?? null, pic_phone: m.pic_phone ?? null, next_maintenance_date: m.next_maintenance_date ?? null };
        }),
        'Data export berhasil disiapkan.',
      );
    },

    'maintenance.get': ({ id } = {}) => {
      const m = typeof id === 'string' ? find(db.maintenances, id) : null;
      return m ? ok(detail(m)) : fail(ERROR_CODES.NOT_FOUND, 'Data perawatan tidak ditemukan.');
    },

    'maintenance.next_number': ({ scheduled_date: date } = {}) => ok({ maintenance_number: nextNumber(date) }),

    'maintenance.available_items': ({ page = 1, page_size: pageSize = 10, search = '', filters = {}, all = false } = {}) => {
      const cat = toArray(filters.category_id);
      const tracking = toArray(filters.tracking_type);
      const locs = toArray(filters.location_id);
      const onlyVariants = toArray(filters.variant_id);
      const term = String(search).trim().toLowerCase();
      const held = heldUnitIds();
      const completed = db.maintenances.filter((m) => m.status === 'COMPLETED').sort((a, b) => `${b.completed_date} ${b.completed_at}`.localeCompare(`${a.completed_date} ${a.completed_at}`));
      const lastFor = (pred) => {
        for (const m of completed) {
          const hit = linesOf(m).find(pred);
          if (hit) return { m, line: hit };
        }
        return null;
      };
      const rows = db.variants
        .filter((v) => !all || v.is_active)
        .filter((v) => !onlyVariants.length || onlyVariants.includes(v.id))
        .map((v) => {
          const e = equipmentOf(v);
          const info = variantInfo(v);
          const lastVariant = lastFor((l) => l.variant_id === v.id);
          const last_maintenance = lastVariant ? { maintenance_number: lastVariant.m.maintenance_number, completed_date: lastVariant.m.completed_date } : null;
          const base = { variant: info, tracking_type: e.tracking_type, last_maintenance };
          if (e.tracking_type === 'SERIALIZED') {
            const units = db.units
              .filter((u) => u.variant_id === v.id && MAINTAINABLE.includes(u.availability) && !held.has(u.id) && !opnameLock(v.id, u.location_id))
              .filter((u) => !locs.length || locs.includes(u.location_id))
              .sort((a, b) => a.inventory_code.localeCompare(b.inventory_code))
              .map((u) => {
                const hit = lastFor((l) => (l.unit_ids ?? []).includes(u.id));
                const res = hit?.line.result?.units?.find((x) => x.unit_id === u.id);
                return {
                  id: u.id,
                  inventory_code: u.inventory_code,
                  serial_number: u.serial_number,
                  location: pickLocation(u.location_id),
                  availability: u.availability,
                  last_maintenance: hit ? { maintenance_number: hit.m.maintenance_number, completed_date: hit.m.completed_date, result: res?.result ?? null } : null,
                };
              });
            return { ...base, maintainable: units.length, locations: [], units };
          }
          const locations = db.balances
            .filter((b) => b.variant_id === v.id && (!locs.length || locs.includes(b.location_id)) && !opnameLock(v.id, b.location_id))
            .map((b) => ({
              location: pickLocation(b.location_id),
              AVAILABLE: selectable(v.id, b.location_id, 'AVAILABLE'),
              MAINTENANCE: selectable(v.id, b.location_id, 'MAINTENANCE'),
              QUARANTINE: selectable(v.id, b.location_id, 'QUARANTINE'),
            }))
            .filter((l) => l.AVAILABLE + l.MAINTENANCE + l.QUARANTINE > 0)
            .sort((a, b) => a.location.name.localeCompare(b.location.name));
          return { ...base, maintainable: locations.reduce((s, l) => s + l.AVAILABLE + l.MAINTENANCE + l.QUARANTINE, 0), locations, units: [] };
        })
        .filter((r) => r.maintainable > 0)
        .filter((r) => !cat.length || cat.includes(r.variant.category?.id))
        .filter((r) => !tracking.length || tracking.includes(r.tracking_type))
        .filter((r) => {
          if (!term) return true;
          const a = r.variant.attributes;
          return [r.variant.variant_code, r.variant.catalog_code, r.variant.name, r.variant.brand?.name, a.color, a.length, a.size, a.model, a.specification, ...r.units.map((u) => u.inventory_code)]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(term);
        })
        .sort((a, b) => a.variant.variant_code.localeCompare(b.variant.variant_code));
      if (all) return ok(rows, 'Data berhasil diambil.', paginationMeta({ page: 1, pageSize: Math.max(1, rows.length), totalItems: rows.length }));
      return paginate(rows, page, pageSize);
    },

    'maintenance.create': (payload = {}, { user, at: atOverride } = {}) => {
      const at = atOverride ?? nowIso();
      const errors = validateCreateMaintenance(payload, { today: atOverride ? at.slice(0, 10) : today() });
      if (payload.source_transaction_id && !find(db.transactions, payload.source_transaction_id)) errors.push({ field: 'source_transaction_id', message: 'Transaksi asal tidak ditemukan.' });
      if (!errors.length) errors.push(...checkItems(payload.items));
      if (errors.length) return fail(ERROR_CODES.VALIDATION_ERROR, 'Periksa kembali isian formulir.', errors);

      const by = byName(user?.name);
      const started = payload.status === 'IN_PROGRESS';
      const m = {
        id: nextId('mnt', 'MNT', 5),
        maintenance_number: nextNumber(payload.scheduled_date),
        maintenance_type: payload.maintenance_type,
        name: payload.name.trim(),
        priority: payload.priority,
        status: payload.status,
        scheduled_date: payload.scheduled_date,
        target_date: payload.target_date || null,
        started_date: started ? at.slice(0, 10) : null,
        completed_date: null,
        description: trimOrNull(payload.description),
        executor_name: payload.executor_name.trim(),
        pic_name: payload.pic_name.trim(),
        pic_phone: trimOrNull(payload.pic_phone),
        work_location: trimOrNull(payload.work_location),
        plan_notes: trimOrNull(payload.plan_notes),
        next_maintenance_date: payload.next_maintenance_date || null,
        cost: numOrNull(payload.cost),
        source_transaction_id: payload.source_transaction_id || null,
        result_summary: null,
        follow_up: null,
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
      db.maintenances.push(m);
      writeLines(m, payload.items);
      history(m, 'CREATE', `Perawatan dibuat (${started ? 'langsung Berjalan' : 'Terjadwal'}): ${payload.items.length} baris, ${unitTotal(payload.items)} unit/stok.`, at, by);
      if (started) applyStart(m);
      return ok(detail(m), `Perawatan ${m.maintenance_number} berhasil disimpan.`);
    },

    'maintenance.update': (payload = {}, { user } = {}) => {
      const m = find(db.maintenances, payload.id);
      const versionError = checkVersion(m, payload.updated_at, ['SCHEDULED', 'IN_PROGRESS']);
      if (versionError) return versionError;
      const errors = validateUpdateMaintenance(payload, { status: m.status, scheduledDate: m.scheduled_date, today: today() });
      if (!errors.length && m.status === 'SCHEDULED' && payload.items !== undefined) errors.push(...checkItems(payload.items, m.id));
      if (errors.length) return fail(ERROR_CODES.VALIDATION_ERROR, 'Periksa kembali isian formulir.', errors);
      const changed = [];
      Object.keys(INFO_FIELDS).forEach((k) => {
        if (!(k in payload)) return;
        if (k === 'scheduled_date' && m.status !== 'SCHEDULED') return;
        const next = k === 'cost' ? numOrNull(payload[k]) : trimOrNull(payload[k]);
        if (next !== (m[k] ?? null)) {
          m[k] = next;
          changed.push(INFO_FIELDS[k]);
        }
      });
      if (m.status === 'SCHEDULED' && payload.items !== undefined) {
        const before = JSON.stringify(linesOf(m).map((l) => ({ ...lineToItem(l), planned_action: l.planned_action ?? null })));
        const after = JSON.stringify(payload.items.map((i) => ({ ...(Array.isArray(i.unit_ids) ? { variant_id: i.variant_id, unit_ids: i.unit_ids } : { variant_id: i.variant_id, location_id: i.location_id, source: i.source, quantity: i.quantity }), planned_action: i.planned_action || null })));
        if (before !== after) {
          writeLines(m, payload.items);
          changed.push('Daftar barang');
        }
      }
      if (!changed.length) return ok(detail(m), 'Tidak ada perubahan data.');
      m.updated_at = versionAfter(m.updated_at);
      m.updated_by = byName(user?.name);
      history(m, 'UPDATE', `Perubahan: ${changed.join(', ')}`, m.updated_at, m.updated_by);
      return ok(detail(m), 'Perubahan berhasil disimpan.');
    },

    'maintenance.start': (payload = {}, { user, at: atOverride } = {}) => {
      const m = find(db.maintenances, payload.id);
      const versionError = checkVersion(m, payload.updated_at, ['SCHEDULED']);
      if (versionError) return versionError;
      const errors = checkItems(linesOf(m).map(lineToItem), m.id);
      if (errors.length) return fail(ERROR_CODES.VALIDATION_ERROR, 'Sebagian barang sudah tidak dapat dirawat. Edit daftar barang terlebih dahulu.', errors);
      const at = atOverride ?? versionAfter(m.updated_at);
      const by = byName(user?.name);
      applyStart(m);
      Object.assign(m, { status: 'IN_PROGRESS', started_date: at.slice(0, 10), updated_at: at, updated_by: by });
      history(m, 'START', 'Perawatan dimulai. Stok/unit Tersedia dipindahkan ke Perawatan.', at, by);
      return ok(detail(m), `Perawatan ${m.maintenance_number} dimulai.`);
    },

    'maintenance.complete': (payload = {}, { user, at: atOverride } = {}) => {
      const m = find(db.maintenances, payload.id);
      const versionError = checkVersion(m, payload.updated_at, ['IN_PROGRESS']);
      if (versionError) return versionError;
      const lines = linesOf(m);
      const shape = lines.map((l) => ({ id: l.id, tracking_type: isSerializedLine(l) ? 'SERIALIZED' : 'NON_SERIALIZED', quantity: Number(l.quantity), unit_ids: l.unit_ids ?? [] }));
      const at = atOverride ?? versionAfter(m.updated_at);
      const errors = validateCompleteMaintenance(payload, shape, { startedDate: m.started_date, today: atOverride ? at.slice(0, 10) : today() });
      if (errors.length) return fail(ERROR_CODES.VALIDATION_ERROR, 'Periksa kembali hasil perawatan.', errors);

      const by = byName(user?.name);
      const count = { FIT: 0, NEEDS_REPAIR: 0, UNFIT: 0, DISPOSED: 0 };
      payload.lines.forEach((entry) => {
        const l = lines.find((x) => x.id === entry.line_id);
        const disposal = [];
        const disposalNotes = [];
        if (isSerializedLine(l)) {
          l.result = {
            units: entry.units.map((r) => {
              const u = find(db.units, r.unit_id);
              u.availability = RESULT_BUCKET[r.result] ?? 'DISPOSED';
              count[r.result] += 1;
              if (r.result === 'DISPOSED') {
                disposal.push({ unit_id: u.id, inventory_code: u.inventory_code, location_id: u.location_id, quantity: -1 });
                disposalNotes.push(r.notes.trim());
              }
              return { unit_id: u.id, inventory_code: u.inventory_code, result: r.result, action: r.action, action_notes: trimOrNull(r.action_notes), notes: trimOrNull(r.notes) };
            }),
          };
        } else {
          const from = heldBucket(l.source);
          l.result = {
            outcomes: entry.outcomes.map((o) => {
              moveBalance(l.variant_id, l.location_id, from, RESULT_BUCKET[o.result], o.quantity);
              count[o.result] += o.quantity;
              if (o.result === 'DISPOSED') {
                disposal.push({ location_id: l.location_id, quantity: -o.quantity });
                disposalNotes.push(o.notes.trim());
              }
              return { result: o.result, quantity: o.quantity, action: o.action, action_notes: trimOrNull(o.action_notes), notes: trimOrNull(o.notes) };
            }),
          };
        }
        recordDisposal(m, l.variant_id, disposal, payload.completed_date, disposalNotes.join('; '), at, by);
      });
      Object.assign(m, {
        status: 'COMPLETED',
        completed_date: payload.completed_date,
        result_summary: trimOrNull(payload.result_summary),
        follow_up: trimOrNull(payload.follow_up),
        completed_at: at,
        completed_by: by,
        updated_at: at,
        updated_by: by,
      });
      if ('next_maintenance_date' in payload) m.next_maintenance_date = payload.next_maintenance_date || null;
      if ('cost' in payload) m.cost = numOrNull(payload.cost);
      const parts = Object.entries(count).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${RESULT_TEXT[k]}`);
      history(m, 'COMPLETE', `Perawatan selesai: ${parts.join(', ')}.`, at, by);
      return ok(detail(m), `Perawatan ${m.maintenance_number} selesai dicatat.`);
    },

    'maintenance.cancel': (payload = {}, { user, at: atOverride } = {}) => {
      const m = find(db.maintenances, payload.id);
      const versionError = checkVersion(m, payload.updated_at, ['SCHEDULED', 'IN_PROGRESS']);
      if (versionError) return versionError;
      const errors = validateCancelMaintenance(payload);
      if (errors.length) return fail(ERROR_CODES.VALIDATION_ERROR, 'Periksa kembali isian formulir.', errors);
      const at = atOverride ?? versionAfter(m.updated_at);
      const by = byName(user?.name);
      const wasRunning = m.status === 'IN_PROGRESS';
      if (wasRunning) releaseStart(m);
      Object.assign(m, { status: 'CANCELLED', cancel_reason: payload.reason.trim(), cancelled_at: at, cancelled_by: by, updated_at: at, updated_by: by });
      history(m, 'CANCEL', `Dibatalkan: ${m.cancel_reason}.${wasRunning ? ' Stok/unit yang tadinya Tersedia dikembalikan.' : ''}`, at, by);
      return ok(detail(m), `Perawatan ${m.maintenance_number} dibatalkan.`);
    },
  };

  /**
   * Isi data contoh (perawatan.data.js) lewat handler yang sama → stok, nomor, dan riwayat konsisten.
   * Hanya untuk store dari seed. Gagal = error (data contoh salah).
   */
  function seed(list, user) {
    list.forEach((spec, n) => {
      const items = spec.data.items.map((item) => {
        if (!item.units) return item;
        const held = heldUnitIds();
        const ids = db.units
          .filter((u) => u.variant_id === item.variant_id && u.availability === 'AVAILABLE' && !held.has(u.id))
          .sort((a, b) => a.inventory_code.localeCompare(b.inventory_code))
          .slice(0, item.units)
          .map((u) => u.id);
        return { variant_id: item.variant_id, unit_ids: ids, planned_action: item.planned_action };
      });
      const created = handlers['maintenance.create']({ ...spec.data, items }, { user, at: spec.at });
      if (!created.success) throw new Error(`Data contoh perawatan #${n + 1} tidak valid: ${JSON.stringify(created.errors ?? created.message)}`);
      let res = created;
      const m = created.data;
      if (spec.complete) {
        const lines = m.lines.map((l, i) => {
          const custom = spec.complete.lines?.[i];
          if (l.tracking_type === 'SERIALIZED') return { line_id: l.id, units: l.units.map((u, j) => ({ unit_id: u.id, result: 'FIT', action: 'NONE', ...(custom?.[j] ?? {}) })) };
          return { line_id: l.id, outcomes: custom ?? [{ result: 'FIT', action: 'NONE', quantity: l.quantity }] };
        });
        res = handlers['maintenance.complete'](
          { id: m.id, updated_at: m.updated_at, completed_date: spec.complete.completed_date, result_summary: spec.complete.result_summary ?? null, follow_up: spec.complete.follow_up ?? null, lines },
          { user, at: spec.complete.at },
        );
      } else if (spec.cancel) {
        res = handlers['maintenance.cancel']({ id: m.id, updated_at: m.updated_at, reason: spec.cancel.reason }, { user, at: spec.cancel.at });
      }
      if (!res.success) throw new Error(`Data contoh perawatan #${n + 1} gagal diproses: ${JSON.stringify(res.errors ?? res.message)}`);
    });
  }

  return { handlers, seed };
}
