/**
 * Aturan validasi Perawatan (module-logistik.md §6.0, D-080 s.d. D-096; api-contract.md §5.4).
 * Dipakai oleh form (usability) dan logika backend/mock.
 * Backend WAJIB memvalidasi ulang (termasuk ketersediaan barang); ini bukan kontrol keamanan.
 *
 * Semua fungsi mengembalikan array errors [{ field, message }] dengan path snake_case.
 */

export const MAINTENANCE_TYPES = ['INSPECTION', 'CLEANING', 'REPAIR', 'PART_REPLACEMENT', 'PERIODIC'];
export const PRIORITIES = ['LOW', 'NORMAL', 'HIGH'];
export const CREATE_STATUSES = ['SCHEDULED', 'IN_PROGRESS']; // D-092
export const SOURCES = ['AVAILABLE', 'MAINTENANCE', 'QUARANTINE']; // D-080
export const RESULTS = ['FIT', 'NEEDS_REPAIR', 'UNFIT', 'DISPOSED']; // D-083
export const ACTIONS = ['NONE', 'CLEANING', 'REPAIR', 'PART_REPLACEMENT', 'LUBRICATION']; // D-087
export const TEXT_MAX = 100;
export const NOTES_MAX = 250;
export const PHONE_MAX = 30;
export const COST_MAX = 1_000_000_000;
const PHONE_PATTERN = /^[0-9+\-\s]+$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const isBlank = (v) => v === undefined || v === null || String(v).trim() === '';

export function isValidDate(value) {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;
  // Komponen tanggal lokal (bukan toISOString yang bergeser zona waktu).
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

function checkDate(errors, field, value, label, { required = true } = {}) {
  if (isBlank(value)) {
    if (required) errors.push({ field, message: `${label} wajib diisi.` });
    return false;
  }
  if (!isValidDate(value)) {
    errors.push({ field, message: `Format ${label.toLowerCase()} tidak valid.` });
    return false;
  }
  return true;
}

function checkText(errors, field, value, { label, required = false, max = TEXT_MAX } = {}) {
  if (isBlank(value)) {
    if (required) errors.push({ field, message: `${label} wajib diisi dan tidak boleh hanya spasi.` });
    return;
  }
  if (String(value).trim().length > max) errors.push({ field, message: `${label} maksimal ${max} karakter.` });
}

/** Biaya (D-095): opsional, bilangan bulat Rp ≥ 0. */
function checkCost(errors, cost) {
  if (cost === null || cost === undefined || cost === '') return;
  if (!Number.isInteger(cost) || cost < 0) errors.push({ field: 'cost', message: 'Biaya harus bilangan bulat ≥ 0.' });
  else if (cost > COST_MAX) errors.push({ field: 'cost', message: 'Biaya terlalu besar.' });
}

function checkPhone(errors, phone) {
  if (isBlank(phone)) return;
  const v = String(phone).trim();
  if (!PHONE_PATTERN.test(v)) errors.push({ field: 'pic_phone', message: 'No. kontak hanya boleh berisi angka, spasi, + dan -.' });
  else if (v.length > PHONE_MAX) errors.push({ field: 'pic_phone', message: `No. kontak maksimal ${PHONE_MAX} karakter.` });
}

/**
 * Langkah 1 – informasi perawatan (create & update).
 * @param context { today, mode: 'create'|'update', status (status tersimpan saat update) }
 */
export function validateMaintenanceInfo(payload = {}, { today, mode = 'create', status } = {}) {
  const errors = [];
  if (mode === 'create' && !CREATE_STATUSES.includes(payload.status)) errors.push({ field: 'status', message: 'Status awal wajib dipilih.' });
  if (!MAINTENANCE_TYPES.includes(payload.maintenance_type)) errors.push({ field: 'maintenance_type', message: 'Jenis perawatan wajib dipilih.' });
  checkText(errors, 'name', payload.name, { label: 'Nama perawatan', required: true });
  if (!PRIORITIES.includes(payload.priority)) errors.push({ field: 'priority', message: 'Prioritas wajib dipilih.' });

  const editableDate = mode === 'create' || status === 'SCHEDULED';
  const scheduledOk = editableDate ? checkDate(errors, 'scheduled_date', payload.scheduled_date, 'Tanggal perawatan') : isValidDate(payload.scheduled_date);
  if (scheduledOk && mode === 'create' && payload.status === 'IN_PROGRESS' && today && payload.scheduled_date > today) {
    errors.push({ field: 'scheduled_date', message: 'Perawatan yang langsung Berjalan tidak boleh bertanggal di masa depan.' });
  }
  if (checkDate(errors, 'target_date', payload.target_date, 'Target selesai', { required: false }) && scheduledOk && payload.target_date < payload.scheduled_date) {
    errors.push({ field: 'target_date', message: 'Target selesai tidak boleh sebelum tanggal perawatan.' });
  }
  if (checkDate(errors, 'next_maintenance_date', payload.next_maintenance_date, 'Perawatan berikutnya', { required: false }) && scheduledOk && payload.next_maintenance_date <= payload.scheduled_date) {
    errors.push({ field: 'next_maintenance_date', message: 'Perawatan berikutnya harus setelah tanggal perawatan.' });
  }
  checkText(errors, 'description', payload.description, { label: 'Deskripsi', max: NOTES_MAX });
  checkText(errors, 'executor_name', payload.executor_name, { label: 'Pelaksana', required: true });
  checkText(errors, 'pic_name', payload.pic_name, { label: 'Penanggung jawab', required: true });
  checkPhone(errors, payload.pic_phone);
  checkText(errors, 'work_location', payload.work_location, { label: 'Lokasi pelaksanaan' });
  checkText(errors, 'plan_notes', payload.plan_notes, { label: 'Rencana tindakan', max: NOTES_MAX });
  checkCost(errors, payload.cost);
  return errors;
}

/**
 * Langkah 2 – struktur barang (ketersediaan dicek backend).
 * Non-Serialized: { variant_id, location_id, source, quantity, planned_action? } · Serialized: { variant_id, unit_ids[], planned_action? }
 */
export function validateMaintenanceItems(items) {
  const errors = [];
  if (!Array.isArray(items) || items.length === 0) {
    errors.push({ field: 'items', message: 'Pilih minimal satu barang.' });
    return errors;
  }
  const keys = new Set();
  const units = new Set();
  const variantsSerialized = new Set();
  items.forEach((item, i) => {
    const p = `items[${i}]`;
    if (isBlank(item?.variant_id)) {
      errors.push({ field: `${p}.variant_id`, message: 'Barang wajib dipilih.' });
      return;
    }
    if (item.planned_action !== undefined && item.planned_action !== null && item.planned_action !== '' && !ACTIONS.includes(item.planned_action)) {
      errors.push({ field: `${p}.planned_action`, message: 'Rencana tindakan tidak dikenal.' });
    }
    if (Array.isArray(item.unit_ids)) {
      if (variantsSerialized.has(item.variant_id)) errors.push({ field: `${p}.variant_id`, message: 'Barang yang sama sudah ada di daftar.' });
      variantsSerialized.add(item.variant_id);
      if (item.unit_ids.length === 0) errors.push({ field: `${p}.unit_ids`, message: 'Pilih minimal satu unit.' });
      item.unit_ids.forEach((u) => {
        if (units.has(u)) errors.push({ field: `${p}.unit_ids`, message: 'Unit yang sama dipilih lebih dari sekali.' });
        units.add(u);
      });
      return;
    }
    if (isBlank(item.location_id)) errors.push({ field: `${p}.location_id`, message: 'Lokasi wajib dipilih.' });
    if (!SOURCES.includes(item.source)) errors.push({ field: `${p}.source`, message: 'Kelompok stok asal wajib dipilih.' });
    if (!isBlank(item.location_id) && SOURCES.includes(item.source)) {
      const key = `${item.variant_id}|${item.location_id}|${item.source}`;
      if (keys.has(key)) errors.push({ field: `${p}.source`, message: 'Barang dari lokasi dan kelompok ini sudah ada di daftar.' });
      keys.add(key);
    }
    if (item.quantity === null || item.quantity === undefined || item.quantity === '') errors.push({ field: `${p}.quantity`, message: 'Jumlah wajib diisi.' });
    else if (!Number.isInteger(item.quantity)) errors.push({ field: `${p}.quantity`, message: 'Jumlah harus bilangan bulat.' });
    else if (item.quantity <= 0) errors.push({ field: `${p}.quantity`, message: 'Jumlah harus lebih dari 0.' });
  });
  return errors;
}

export function validateCreateMaintenance(payload = {}, context = {}) {
  return [...validateMaintenanceInfo(payload, { ...context, mode: 'create' }), ...validateMaintenanceItems(payload.items)];
}

/** maintenance.update – status = status tersimpan (SCHEDULED: info + barang; IN_PROGRESS: info saja). */
export function validateUpdateMaintenance(payload = {}, { status, scheduledDate, today } = {}) {
  const errors = [];
  if (isBlank(payload.id)) errors.push({ field: 'id', message: 'Identifier wajib ada.' });
  if (isBlank(payload.updated_at)) errors.push({ field: 'updated_at', message: 'Versi data (updated_at) wajib dikirim.' });
  if (status !== 'SCHEDULED') {
    if (payload.items !== undefined) errors.push({ field: 'items', message: 'Barang hanya dapat diubah saat perawatan masih Terjadwal.' });
    if (payload.scheduled_date !== undefined && payload.scheduled_date !== scheduledDate) errors.push({ field: 'scheduled_date', message: 'Tanggal perawatan hanya dapat diubah saat masih Terjadwal.' });
  }
  const info = { ...payload, scheduled_date: status === 'SCHEDULED' ? payload.scheduled_date : scheduledDate };
  errors.push(...validateMaintenanceInfo(info, { mode: 'update', status, today }));
  if (status === 'SCHEDULED' && payload.items !== undefined) errors.push(...validateMaintenanceItems(payload.items));
  return errors;
}

export function validateCancelMaintenance(payload = {}) {
  const errors = [];
  checkText(errors, 'reason', payload.reason, { label: 'Alasan pembatalan', required: true, max: NOTES_MAX });
  return errors;
}

function checkOutcome(errors, p, o) {
  if (!RESULTS.includes(o?.result)) errors.push({ field: `${p}.result`, message: 'Hasil wajib dipilih.' });
  if (!ACTIONS.includes(o?.action)) errors.push({ field: `${p}.action`, message: 'Tindakan wajib dipilih.' });
  checkText(errors, `${p}.action_notes`, o?.action_notes, { label: 'Keterangan tindakan', max: NOTES_MAX });
  if (o?.result === 'DISPOSED' && isBlank(o.notes)) errors.push({ field: `${p}.notes`, message: 'Keterangan wajib diisi untuk barang yang dihapuskan.' });
  else checkText(errors, `${p}.notes`, o?.notes, { label: 'Keterangan', max: NOTES_MAX });
}

/**
 * maintenance.complete – hasil seluruh barang dalam satu sesi (D-082).
 * @param lines   line tersimpan: [{ id, tracking_type, quantity, unit_ids }]
 * @param context { startedDate, today } dalam "YYYY-MM-DD"
 */
export function validateCompleteMaintenance(payload = {}, lines = [], { startedDate, today } = {}) {
  const errors = [];
  if (checkDate(errors, 'completed_date', payload.completed_date, 'Tanggal selesai')) {
    if (startedDate && payload.completed_date < startedDate) errors.push({ field: 'completed_date', message: 'Tanggal selesai tidak boleh sebelum tanggal mulai.' });
    else if (today && payload.completed_date > today) errors.push({ field: 'completed_date', message: 'Tanggal selesai tidak boleh melewati hari ini.' });
  }
  if (checkDate(errors, 'next_maintenance_date', payload.next_maintenance_date, 'Perawatan berikutnya', { required: false }) && isValidDate(payload.completed_date) && payload.next_maintenance_date <= payload.completed_date) {
    errors.push({ field: 'next_maintenance_date', message: 'Perawatan berikutnya harus setelah tanggal selesai.' });
  }
  checkText(errors, 'result_summary', payload.result_summary, { label: 'Ringkasan hasil', max: NOTES_MAX });
  checkText(errors, 'follow_up', payload.follow_up, { label: 'Rencana tindak lanjut', max: NOTES_MAX });
  checkCost(errors, payload.cost);

  const sent = Array.isArray(payload.lines) ? payload.lines : [];
  const byId = new Map(lines.map((l) => [l.id, l]));
  const seen = new Set();
  sent.forEach((entry, i) => {
    const p = `lines[${i}]`;
    const line = byId.get(entry?.line_id);
    if (!line) {
      errors.push({ field: `${p}.line_id`, message: 'Baris perawatan tidak dikenal.' });
      return;
    }
    if (seen.has(line.id)) {
      errors.push({ field: `${p}.line_id`, message: 'Baris perawatan dikirim lebih dari sekali.' });
      return;
    }
    seen.add(line.id);
    if (line.tracking_type === 'SERIALIZED') {
      const units = Array.isArray(entry.units) ? entry.units : [];
      const ids = units.map((u) => u?.unit_id);
      const expected = new Set(line.unit_ids);
      if (ids.length !== expected.size || new Set(ids).size !== ids.length || ids.some((id) => !expected.has(id))) {
        errors.push({ field: `${p}.units`, message: 'Hasil seluruh unit wajib dicatat, masing-masing sekali.' });
      }
      units.forEach((u, j) => checkOutcome(errors, `${p}.units[${j}]`, u));
      return;
    }
    const outcomes = Array.isArray(entry.outcomes) ? entry.outcomes : [];
    const results = new Set();
    let total = 0;
    outcomes.forEach((o, j) => {
      const op = `${p}.outcomes[${j}]`;
      checkOutcome(errors, op, o);
      if (results.has(o?.result)) errors.push({ field: `${op}.result`, message: 'Hasil yang sama hanya boleh dicatat sekali per barang.' });
      results.add(o?.result);
      if (!Number.isInteger(o?.quantity) || o.quantity <= 0) errors.push({ field: `${op}.quantity`, message: 'Jumlah harus bilangan bulat lebih dari 0.' });
      else total += o.quantity;
    });
    if (total !== line.quantity) errors.push({ field: `${p}.outcomes`, message: `Jumlah hasil harus sama dengan jumlah dirawat (${line.quantity}).` });
  });
  if (lines.some((l) => !seen.has(l.id))) errors.push({ field: 'lines', message: 'Hasil seluruh barang wajib dicatat dalam satu sesi.' });
  return errors;
}
