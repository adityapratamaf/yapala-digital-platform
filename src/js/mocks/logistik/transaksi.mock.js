/**
 * Logika layanan Transaksi – Peminjaman & Penggunaan (api-contract.md §5.3; module-logistik.md §4.0,
 * D-056, D-064 s.d. D-076). Berbagi db dengan store Inventaris karena setiap transaksi memindahkan
 * stok/unit antar kelompok ketersediaan.
 *
 * Seperti inventaris.mock.js, file ini ikut di-bundle ke backend GAS (Server.js) sehingga harus
 * bebas API browser/Node.
 */
import { ERROR_CODES, fail, ok, paginationMeta } from '../../core/response.js';
import {
  validateCancelTransaction,
  validateCreateTransaction,
  validateReturnTransaction,
  validateUpdateTransaction,
} from '../../services/logistik/transaksi.validation.js';

/** Kelompok stok tujuan per jenis transaksi (D-056). */
const BUCKET = { LOAN: 'BORROWED', USAGE: 'IN_USE' };
const PREFIX = { LOAN: 'LN', USAGE: 'US' };
const SORTABLE = ['transaction_date', 'transaction_number', 'due_date', 'borrower_name'];
const TYPE_LABEL = { LOAN: 'Peminjaman', USAGE: 'Penggunaan' };
const CONDITION_LABEL = { GOOD: 'baik', DAMAGED: 'rusak', LOST: 'hilang' };

function toArray(value) {
  if (value === undefined || value === null || value === '') return [];
  return Array.isArray(value) ? value : [value];
}

const trimOrNull = (v) => (typeof v === 'string' ? v.trim() || null : v ?? null);

/**
 * @param deps helper dari store Inventaris:
 *   { db, nextId, find, nowIso, versionAfter, pickLocation, pickNamed, opnameLock? }
 *   opnameLock(variantId, locationId) → opname COUNTING/REVIEW yang mengunci barang tsb. atau null (D-100)
 * @returns {{ handlers, seed }}
 * ctx.at (opsional, hanya dari sisi server/seed) menimpa waktu pencatatan.
 */
export function createTransaksiHandlers({ db, nextId, find, nowIso, versionAfter, pickLocation, pickNamed, opnameLock = () => null }) {
  const today = () => nowIso().slice(0, 10);
  const equipmentOf = (variant) => find(db.equipment, variant.equipment_id);
  const linesOf = (t) => db.transactionLines.filter((l) => l.transaction_id === t.id);

  function variantInfo(variant) {
    const e = equipmentOf(variant);
    return {
      id: variant.id,
      variant_code: variant.variant_code,
      equipment_id: e.id,
      name: e.name,
      attributes: { color: variant.color, length: variant.length, size: variant.size, model: variant.model, specification: variant.specification },
      brand: pickNamed(db.brands, variant.brand_id),
      uom: pickNamed(db.uoms, e.uom_id),
      category: pickNamed(db.categories, e.category_id),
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

  function history(t, action, summary, at, by) {
    db.transactionHistory.push({ id: nextId('txh', 'TXH', 5), transaction_id: t.id, action, summary, at, by });
  }

  /* ---------- read models ---------- */

  function row(t, { variantIds } = {}) {
    const lines = linesOf(t);
    const out = {
      id: t.id,
      transaction_number: t.transaction_number,
      type: t.type,
      status: t.status,
      is_overdue: t.status === 'ONGOING' && today() > t.due_date,
      borrower_name: t.borrower_name,
      borrower_type: t.borrower_type,
      activity: t.activity,
      transaction_date: t.transaction_date,
      due_date: t.due_date,
      item_count: new Set(lines.map((l) => l.variant_id)).size,
      unit_count: lines.reduce((s, l) => s + Number(l.quantity), 0),
      updated_at: t.updated_at,
    };
    // Riwayat Transaksi di Detail Inventaris/Katalog: jumlah milik varian yang difilter.
    if (variantIds) out.variant_unit_count = lines.filter((l) => variantIds.has(l.variant_id)).reduce((s, l) => s + Number(l.quantity), 0);
    return out;
  }

  function lineOut(l) {
    const variant = find(db.variants, l.variant_id);
    const serialized = equipmentOf(variant).tracking_type === 'SERIALIZED';
    return {
      id: l.id,
      variant: variantInfo(variant),
      tracking_type: serialized ? 'SERIALIZED' : 'NON_SERIALIZED',
      location: serialized ? null : pickLocation(l.location_id),
      quantity: Number(l.quantity),
      units: serialized
        ? (l.unit_ids ?? []).map((id) => {
            const u = find(db.units, id);
            return { id, inventory_code: u?.inventory_code ?? id, location: u ? pickLocation(u.location_id) : null };
          })
        : [],
      return: l.return ?? null,
    };
  }

  function detail(t) {
    const lines = linesOf(t).map(lineOut);
    const count = { GOOD: 0, DAMAGED: 0, LOST: 0 };
    lines.forEach((l) => {
      if (!l.return) return;
      (l.return.outcomes ?? []).forEach((o) => (count[o.condition] += o.quantity));
      (l.return.units ?? []).forEach((u) => (count[u.condition] += 1));
    });
    const base = row(t);
    return {
      ...base,
      activity_location: t.activity_location,
      notes: t.notes,
      pic_name: t.pic_name,
      pic_phone: t.pic_phone,
      lines,
      summary: {
        item_count: base.item_count,
        unit_count: base.unit_count,
        returned_count: count.GOOD + count.DAMAGED,
        outstanding_count: t.status === 'ONGOING' ? base.unit_count : 0,
        lost_count: count.LOST,
        damaged_count: count.DAMAGED,
      },
      return_info: t.status === 'COMPLETED' ? { return_date: t.return_date, notes: t.return_notes, returned_at: t.returned_at, returned_by: t.returned_by } : null,
      cancel_info: t.status === 'CANCELLED' ? { reason: t.cancel_reason, cancelled_at: t.cancelled_at, cancelled_by: t.cancelled_by } : null,
      history: db.transactionHistory
        .filter((h) => h.transaction_id === t.id)
        .sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id))
        .map(({ action, summary, at, by }) => ({ action, summary, at, by })),
      created_at: t.created_at,
      created_by: t.created_by,
      updated_by: t.updated_by,
    };
  }

  function variantIdsFilter(filters = {}) {
    if (filters.variant_id) return new Set(toArray(filters.variant_id));
    if (filters.equipment_id) return new Set(db.variants.filter((v) => toArray(filters.equipment_id).includes(v.equipment_id)).map((v) => v.id));
    return null;
  }

  /** includeStatus=false untuk kartu statistik (D-076 poin 5). */
  function filterRows({ search = '', filters = {} } = {}, { includeStatus = true } = {}) {
    const variantIds = variantIdsFilter(filters);
    let list = db.transactions;
    if (variantIds) {
      const ids = new Set(db.transactionLines.filter((l) => variantIds.has(l.variant_id)).map((l) => l.transaction_id));
      list = list.filter((t) => ids.has(t.id));
    }
    let rows = list.map((t) => row(t, { variantIds }));
    const term = String(search).trim().toLowerCase();
    if (term) {
      rows = rows.filter((r) => {
        const t = find(db.transactions, r.id);
        return [t.transaction_number, t.borrower_name, t.activity, t.activity_location].filter(Boolean).join(' ').toLowerCase().includes(term);
      });
    }
    const type = toArray(filters.type);
    if (type.length) rows = rows.filter((r) => type.includes(r.type));
    const borrower = toArray(filters.borrower_type);
    if (borrower.length) rows = rows.filter((r) => borrower.includes(r.borrower_type));
    if (filters.date_from) rows = rows.filter((r) => r.transaction_date >= filters.date_from);
    if (filters.date_to) rows = rows.filter((r) => r.transaction_date <= filters.date_to);
    if (includeStatus) {
      // D-077: OVERDUE = berjalan & lewat jatuh tempo; ONGOING mencakup yang terlambat. Nilai digabung OR.
      const status = toArray(filters.status);
      if (status.length) rows = rows.filter((r) => status.some((s) => (s === 'OVERDUE' ? r.is_overdue : r.status === s)));
      if (filters.is_overdue === true || filters.is_overdue === 'true') rows = rows.filter((r) => r.is_overdue);
    }
    return rows;
  }

  function sortRows(rows, sortBy = 'transaction_date', sortOrder = 'desc') {
    const dir = sortOrder === 'asc' ? 1 : -1;
    const key = {
      transaction_date: (r) => `${r.transaction_date} ${r.transaction_number}`,
      transaction_number: (r) => r.transaction_number,
      due_date: (r) => `${r.due_date} ${r.transaction_number}`,
      borrower_name: (r) => `${r.borrower_name.toLowerCase()} ${r.transaction_number}`,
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

  /** D-070: <PREFIX>-<tahun transaksi>-<3 digit urut per jenis per tahun>. */
  function nextNumber(type, date) {
    const year = /^\d{4}-/.test(date ?? '') ? date.slice(0, 4) : today().slice(0, 4);
    const prefix = `${PREFIX[type] ?? PREFIX.LOAN}-${year}-`;
    const nums = db.transactions.filter((t) => t.transaction_number.startsWith(prefix)).map((t) => Number(t.transaction_number.slice(prefix.length)) || 0);
    return `${prefix}${String(Math.max(0, ...nums) + 1).padStart(3, '0')}`;
  }

  function checkVersion(t, updatedAt) {
    if (!t) return fail(ERROR_CODES.NOT_FOUND, 'Data transaksi tidak ditemukan.');
    if (t.updated_at !== updatedAt) return fail(ERROR_CODES.CONFLICT, `Transaksi ${t.transaction_number} sudah diubah oleh pengguna lain. Muat ulang data lalu coba lagi.`);
    if (t.status !== 'ONGOING') return fail(ERROR_CODES.CONFLICT, `Transaksi ${t.transaction_number} sudah ${t.status === 'COMPLETED' ? 'selesai' : 'dibatalkan'} dan tidak dapat diproses lagi.`);
    return null;
  }

  /** Cek ketersediaan item saat simpan (D-068, D-069; dicek ulang di backend). */
  function checkItems(items) {
    const errors = [];
    items.forEach((item, i) => {
      const p = `items[${i}]`;
      const variant = find(db.variants, item.variant_id);
      if (!variant) {
        errors.push({ field: `${p}.variant_id`, message: 'Inventaris tidak ditemukan.' });
        return;
      }
      if (!variant.is_active) {
        errors.push({ field: `${p}.variant_id`, message: `${variant.variant_code} nonaktif dan tidak dapat dipakai pada transaksi baru.` });
        return;
      }
      const serialized = equipmentOf(variant).tracking_type === 'SERIALIZED';
      if (serialized !== Array.isArray(item.unit_ids)) {
        errors.push({ field: `${p}.${serialized ? 'unit_ids' : 'location_id'}`, message: serialized ? 'Pilih unit untuk inventaris Serialized.' : 'Pilih lokasi asal untuk inventaris Non-Serialized.' });
        return;
      }
      if (serialized) {
        item.unit_ids.forEach((unitId) => {
          const u = find(db.units, unitId);
          if (!u || u.variant_id !== variant.id) errors.push({ field: `${p}.unit_ids`, message: 'Unit tidak ditemukan pada inventaris ini.' });
          else if (u.availability !== 'AVAILABLE') errors.push({ field: `${p}.unit_ids`, message: `Unit ${u.inventory_code} sudah tidak tersedia.` });
          else if (opnameLock(variant.id, u.location_id)) errors.push({ field: `${p}.unit_ids`, message: `Unit ${u.inventory_code} sedang dalam Stock Opname ${opnameLock(variant.id, u.location_id).opname_number}.` });
        });
        return;
      }
      const lock = opnameLock(variant.id, item.location_id);
      if (lock) {
        errors.push({ field: `${p}.quantity`, message: `Sedang dalam Stock Opname ${lock.opname_number}.` });
        return;
      }
      const available = balanceOf(variant.id, item.location_id)?.quantities.AVAILABLE ?? 0;
      if (item.quantity > available) errors.push({ field: `${p}.quantity`, message: available ? `Stok tersedia di lokasi ini tinggal ${available}.` : 'Tidak ada stok tersedia di lokasi ini.' });
    });
    return errors;
  }

  /** Kembalikan seluruh stok/unit transaksi berjalan ke Tersedia (pembatalan). */
  function releaseStock(t) {
    const bucket = BUCKET[t.type];
    linesOf(t).forEach((l) => {
      if (Array.isArray(l.unit_ids) && l.unit_ids.length) {
        l.unit_ids.forEach((id) => {
          const u = find(db.units, id);
          if (u) u.availability = 'AVAILABLE';
        });
      } else {
        moveBalance(l.variant_id, l.location_id, bucket, 'AVAILABLE', Number(l.quantity));
      }
    });
  }

  function recordLoss(t, variantId, lines, date, notes, at, by) {
    if (!lines.length) return;
    db.stockTransactions.push({
      id: nextId('stx', 'STX', 5),
      variant_id: variantId,
      type: 'LOSS',
      date,
      procurement_year: null,
      funding_source_id: null,
      notes: `Hilang saat pengembalian ${t.transaction_number}${notes ? `: ${notes}` : ''}`,
      lines,
      created_at: at,
      created_by: by,
    });
  }

  const fieldLabels = { activity: 'Kegiatan', activity_location: 'Lokasi kegiatan', due_date: 'Jatuh tempo', notes: 'Catatan', pic_name: 'Nama penanggung jawab', pic_phone: 'No. kontak penanggung jawab' };

  /* ---------- handlers ---------- */

  const handlers = {
    'transaction.list': ({ page = 1, page_size: pageSize = 10, search, sort_by: sortBy = 'transaction_date', sort_order: sortOrder = 'desc', filters } = {}) =>
      invalidSort(sortBy) ?? paginate(sortRows(filterRows({ search, filters }), sortBy, sortOrder), page, pageSize),

    'transaction.summary': ({ search, filters } = {}) => {
      const rows = filterRows({ search, filters }, { includeStatus: false });
      return ok({
        total: rows.length,
        ongoing: rows.filter((r) => r.status === 'ONGOING').length,
        completed: rows.filter((r) => r.status === 'COMPLETED').length,
        overdue: rows.filter((r) => r.is_overdue).length,
        cancelled: rows.filter((r) => r.status === 'CANCELLED').length,
      });
    },

    'transaction.export': ({ search, sort_by: sortBy = 'transaction_date', sort_order: sortOrder = 'desc', filters, ids } = {}) => {
      const invalid = invalidSort(sortBy);
      if (invalid) return invalid;
      let rows = filterRows({ search, filters });
      if (Array.isArray(ids) && ids.length) rows = db.transactions.filter((t) => ids.includes(t.id)).map((t) => row(t));
      return ok(
        sortRows(rows, sortBy, sortOrder).map((r) => {
          const t = find(db.transactions, r.id);
          return { ...r, activity_location: t.activity_location, pic_name: t.pic_name, pic_phone: t.pic_phone, notes: t.notes };
        }),
        'Data export berhasil disiapkan.',
      );
    },

    'transaction.get': ({ id } = {}) => {
      const t = typeof id === 'string' ? find(db.transactions, id) : null;
      return t ? ok(detail(t)) : fail(ERROR_CODES.NOT_FOUND, 'Data transaksi tidak ditemukan.');
    },

    'transaction.next_number': ({ type, transaction_date: date } = {}) => ok({ transaction_number: nextNumber(type, date) }),

    'transaction.available_items': ({ page = 1, page_size: pageSize = 10, search = '', filters = {} } = {}) => {
      const cat = toArray(filters.category_id);
      const tracking = toArray(filters.tracking_type);
      const term = String(search).trim().toLowerCase();
      const rows = db.variants
        .filter((v) => v.is_active)
        .map((v) => {
          const e = equipmentOf(v);
          const info = variantInfo(v);
          if (e.tracking_type === 'SERIALIZED') {
            const units = db.units
              .filter((u) => u.variant_id === v.id && u.availability === 'AVAILABLE' && !opnameLock(v.id, u.location_id))
              .sort((a, b) => a.inventory_code.localeCompare(b.inventory_code))
              .map((u) => ({ id: u.id, inventory_code: u.inventory_code, serial_number: u.serial_number, location: pickLocation(u.location_id) }));
            return { variant: info, catalog_code: e.catalog_code, tracking_type: e.tracking_type, available: units.length, locations: [], units };
          }
          const locations = db.balances
            .filter((b) => b.variant_id === v.id && b.quantities.AVAILABLE > 0 && !opnameLock(v.id, b.location_id))
            .map((b) => ({ location: pickLocation(b.location_id), available: b.quantities.AVAILABLE }))
            .sort((a, b) => a.location.name.localeCompare(b.location.name));
          return { variant: info, catalog_code: e.catalog_code, tracking_type: e.tracking_type, available: locations.reduce((s, l) => s + l.available, 0), locations, units: [] };
        })
        .filter((r) => r.available > 0)
        .filter((r) => !cat.length || cat.includes(r.variant.category?.id))
        .filter((r) => !tracking.length || tracking.includes(r.tracking_type))
        .filter((r) => {
          if (!term) return true;
          const a = r.variant.attributes;
          return [r.variant.variant_code, r.catalog_code, r.variant.name, r.variant.brand?.name, a.color, a.length, a.size, a.model, a.specification].filter(Boolean).join(' ').toLowerCase().includes(term);
        })
        .sort((a, b) => a.variant.variant_code.localeCompare(b.variant.variant_code));
      return paginate(rows, page, pageSize);
    },

    'transaction.create': (payload = {}, { user, at: atOverride } = {}) => {
      const errors = validateCreateTransaction(payload);
      if (!errors.length) errors.push(...checkItems(payload.items));
      if (errors.length) return fail(ERROR_CODES.VALIDATION_ERROR, 'Periksa kembali isian formulir.', errors);

      const at = atOverride ?? nowIso();
      const by = user?.name ?? 'Pengguna';
      const t = {
        id: nextId('trx', 'TRX', 5),
        transaction_number: nextNumber(payload.type, payload.transaction_date),
        type: payload.type,
        status: 'ONGOING',
        borrower_name: payload.borrower_name.trim(),
        borrower_type: payload.borrower_type,
        activity: payload.activity.trim(),
        activity_location: trimOrNull(payload.activity_location),
        transaction_date: payload.transaction_date,
        due_date: payload.due_date,
        notes: trimOrNull(payload.notes),
        pic_name: trimOrNull(payload.pic_name),
        pic_phone: trimOrNull(payload.pic_phone),
        return_date: null,
        return_notes: null,
        returned_at: null,
        returned_by: null,
        cancel_reason: null,
        cancelled_at: null,
        cancelled_by: null,
        created_at: at,
        created_by: by,
        updated_at: at,
        updated_by: by,
      };
      db.transactions.push(t);
      const bucket = BUCKET[t.type];
      payload.items.forEach((item) => {
        const serialized = Array.isArray(item.unit_ids);
        db.transactionLines.push({
          id: nextId('txl', 'TXL', 5),
          transaction_id: t.id,
          variant_id: item.variant_id,
          location_id: serialized ? null : item.location_id,
          quantity: serialized ? item.unit_ids.length : item.quantity,
          unit_ids: serialized ? [...item.unit_ids] : [],
          return: null,
        });
        if (serialized) item.unit_ids.forEach((id) => (find(db.units, id).availability = bucket));
        else moveBalance(item.variant_id, item.location_id, 'AVAILABLE', bucket, item.quantity);
      });
      const units = payload.items.reduce((s, i) => s + (Array.isArray(i.unit_ids) ? i.unit_ids.length : i.quantity), 0);
      history(t, 'CREATE', `${TYPE_LABEL[t.type]} dibuat: ${payload.items.length} baris, ${units} unit/stok keluar.`, at, by);
      return ok(detail(t), `Transaksi ${t.transaction_number} berhasil disimpan.`);
    },

    'transaction.update': (payload = {}, { user } = {}) => {
      const t = find(db.transactions, payload.id);
      const versionError = checkVersion(t, payload.updated_at);
      if (versionError) return versionError;
      const errors = validateUpdateTransaction(payload, t.transaction_date);
      if (errors.length) return fail(ERROR_CODES.VALIDATION_ERROR, 'Periksa kembali isian formulir.', errors);
      const changed = [];
      Object.keys(fieldLabels).forEach((k) => {
        if (!(k in payload)) return;
        const next = trimOrNull(payload[k]);
        if (next !== (t[k] ?? null)) {
          t[k] = next;
          changed.push(fieldLabels[k]);
        }
      });
      if (!changed.length) return ok(detail(t), 'Tidak ada perubahan data.');
      t.updated_at = versionAfter(t.updated_at);
      t.updated_by = user?.name ?? 'Pengguna';
      history(t, 'UPDATE', `Perubahan: ${changed.join(', ')}`, t.updated_at, t.updated_by);
      return ok(detail(t), 'Perubahan berhasil disimpan.');
    },

    'transaction.cancel': (payload = {}, { user, at: atOverride } = {}) => {
      const t = find(db.transactions, payload.id);
      const versionError = checkVersion(t, payload.updated_at);
      if (versionError) return versionError;
      const errors = validateCancelTransaction(payload);
      if (errors.length) return fail(ERROR_CODES.VALIDATION_ERROR, 'Periksa kembali isian formulir.', errors);
      const at = atOverride ?? versionAfter(t.updated_at);
      const by = user?.name ?? 'Pengguna';
      releaseStock(t);
      Object.assign(t, { status: 'CANCELLED', cancel_reason: payload.reason.trim(), cancelled_at: at, cancelled_by: by, updated_at: at, updated_by: by });
      history(t, 'CANCEL', `Dibatalkan: ${t.cancel_reason}. Stok/unit kembali Tersedia.`, at, by);
      return ok(detail(t), `Transaksi ${t.transaction_number} dibatalkan.`);
    },

    'transaction.return': (payload = {}, { user, at: atOverride } = {}) => {
      const t = find(db.transactions, payload.id);
      const versionError = checkVersion(t, payload.updated_at);
      if (versionError) return versionError;
      const lines = linesOf(t);
      const shape = lines.map((l) => {
        const serialized = equipmentOf(find(db.variants, l.variant_id)).tracking_type === 'SERIALIZED';
        return { id: l.id, tracking_type: serialized ? 'SERIALIZED' : 'NON_SERIALIZED', quantity: Number(l.quantity), unit_ids: l.unit_ids ?? [] };
      });
      const errors = validateReturnTransaction(payload, shape, { transactionDate: t.transaction_date, today: today() });
      if (errors.length) return fail(ERROR_CODES.VALIDATION_ERROR, 'Periksa kembali isian pengembalian.', errors);

      const at = atOverride ?? versionAfter(t.updated_at);
      const by = user?.name ?? 'Pengguna';
      const bucket = BUCKET[t.type];
      const count = { GOOD: 0, DAMAGED: 0, LOST: 0 };
      payload.lines.forEach((entry) => {
        const l = lines.find((x) => x.id === entry.line_id);
        const lossLines = [];
        const lossNotes = [];
        if (Array.isArray(l.unit_ids) && l.unit_ids.length) {
          l.return = {
            units: entry.units.map((r) => {
              const u = find(db.units, r.unit_id);
              u.availability = r.condition === 'GOOD' ? 'AVAILABLE' : r.condition === 'DAMAGED' ? r.destination : 'LOST';
              count[r.condition] += 1;
              if (r.condition === 'LOST') {
                lossLines.push({ unit_id: u.id, inventory_code: u.inventory_code, location_id: u.location_id, quantity: -1 });
                lossNotes.push(r.notes.trim());
              }
              return { unit_id: u.id, inventory_code: u.inventory_code, condition: r.condition, destination: r.condition === 'DAMAGED' ? r.destination : null, notes: trimOrNull(r.notes) };
            }),
          };
        } else {
          l.return = {
            outcomes: entry.outcomes.map((o) => {
              const to = o.condition === 'GOOD' ? 'AVAILABLE' : o.condition === 'DAMAGED' ? o.destination : null;
              moveBalance(l.variant_id, l.location_id, bucket, to, o.quantity);
              count[o.condition] += o.quantity;
              if (o.condition === 'LOST') {
                lossLines.push({ location_id: l.location_id, quantity: -o.quantity });
                lossNotes.push(o.notes.trim());
              }
              return { condition: o.condition, quantity: o.quantity, destination: o.condition === 'DAMAGED' ? o.destination : null, notes: trimOrNull(o.notes) };
            }),
          };
        }
        recordLoss(t, l.variant_id, lossLines, payload.return_date, lossNotes.join('; '), at, by);
      });
      Object.assign(t, {
        status: 'COMPLETED',
        return_date: payload.return_date,
        return_notes: trimOrNull(payload.notes),
        returned_at: at,
        returned_by: by,
        updated_at: at,
        updated_by: by,
      });
      const parts = Object.entries(count).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${CONDITION_LABEL[k]}`);
      history(t, 'RETURN', `Pengembalian selesai: ${parts.join(', ')}.`, at, by);
      return ok(detail(t), `Pengembalian ${t.transaction_number} berhasil dicatat.`);
    },
  };

  /**
   * Isi data contoh (transaksi.data.js) lewat handler yang sama → stok, nomor, dan riwayat konsisten.
   * Hanya dipakai saat store dibangun dari seed (bukan dari Google Sheets). Gagal = error (data contoh salah).
   */
  function seed(list, user) {
    list.forEach((spec, n) => {
      const items = spec.data.items.map((item) => {
        if (!item.units) return item;
        const ids = db.units
          .filter((u) => u.variant_id === item.variant_id && u.availability === 'AVAILABLE')
          .sort((a, b) => a.inventory_code.localeCompare(b.inventory_code))
          .slice(0, item.units)
          .map((u) => u.id);
        return { variant_id: item.variant_id, unit_ids: ids };
      });
      const created = handlers['transaction.create']({ ...spec.data, items }, { user, at: spec.at });
      if (!created.success) throw new Error(`Data contoh transaksi #${n + 1} tidak valid: ${JSON.stringify(created.errors ?? created.message)}`);
      const t = created.data;
      let res = created;
      if (spec.return) {
        const lines = t.lines.map((l, i) => {
          const custom = spec.return.lines?.[i];
          if (l.tracking_type === 'SERIALIZED') {
            return { line_id: l.id, units: l.units.map((u, j) => ({ unit_id: u.id, condition: 'GOOD', ...(custom?.[j] ?? {}) })) };
          }
          return { line_id: l.id, outcomes: custom ?? [{ condition: 'GOOD', quantity: l.quantity }] };
        });
        res = handlers['transaction.return']({ id: t.id, updated_at: t.updated_at, return_date: spec.return.return_date, notes: spec.return.notes ?? null, lines }, { user, at: spec.return.at });
      } else if (spec.cancel) {
        res = handlers['transaction.cancel']({ id: t.id, updated_at: t.updated_at, reason: spec.cancel.reason }, { user, at: spec.cancel.at });
      }
      if (!res.success) throw new Error(`Data contoh transaksi #${n + 1} gagal diproses: ${JSON.stringify(res.errors ?? res.message)}`);
    });
  }

  return { handlers, seed };
}
