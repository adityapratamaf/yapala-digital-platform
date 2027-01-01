/**
 * Aturan validasi Stock Opname (module-logistik.md §5.0, D-098 s.d. D-114; api-contract.md §5.5).
 * Dipakai oleh form (usability) dan logika backend/mock.
 * Backend WAJIB memvalidasi ulang (termasuk syarat Mulai Hitung & kunci barang); ini bukan kontrol keamanan.
 *
 * Semua fungsi mengembalikan array errors [{ field, message }] dengan path snake_case.
 */
import { isValidDate } from './perawatan.validation.js';

export const OPNAME_STATUSES = ['DRAFT', 'COUNTING', 'REVIEW', 'COMPLETED', 'CANCELLED']; // D-098
export const SCOPES = ['SELECTED', 'ALL_IN_LOCATIONS']; // D-107
export const TEXT_MAX = 100;
export const NOTES_MAX = 250;
export const QTY_MAX = 1_000_000;

const isBlank = (v) => v === undefined || v === null || String(v).trim() === '';

function checkText(errors, field, value, { label, required = false, max = TEXT_MAX } = {}) {
  if (isBlank(value)) {
    if (required) errors.push({ field, message: `${label} wajib diisi dan tidak boleh hanya spasi.` });
    return;
  }
  if (typeof value !== 'string') errors.push({ field, message: `${label} tidak valid.` });
  else if (value.trim().length > max) errors.push({ field, message: `${label} maksimal ${max} karakter.` });
}

function checkDate(errors, field, value, label) {
  if (isBlank(value)) {
    errors.push({ field, message: `${label} wajib diisi.` });
    return false;
  }
  if (!isValidDate(value)) {
    errors.push({ field, message: `Format ${label.toLowerCase()} tidak valid.` });
    return false;
  }
  return true;
}

/**
 * Langkah 1 – informasi opname (create & update).
 * @param context { mode: 'create'|'update', status (status tersimpan saat update) }
 */
export function validateOpnameInfo(payload = {}, { mode = 'create', status = 'DRAFT' } = {}) {
  const errors = [];
  const draft = mode === 'create' || status === 'DRAFT';
  checkText(errors, 'name', payload.name, { label: 'Nama stock opname', required: true });
  checkText(errors, 'organizer_name', payload.organizer_name, { label: 'Penyelenggara', required: true });
  checkText(errors, 'description', payload.description, { label: 'Deskripsi', max: NOTES_MAX });
  const startOk = draft ? checkDate(errors, 'period_start', payload.period_start, 'Tanggal mulai periode') : true;
  if (checkDate(errors, 'period_end', payload.period_end, 'Tanggal selesai periode') && startOk && draft && payload.period_end < payload.period_start) {
    errors.push({ field: 'period_end', message: 'Tanggal selesai tidak boleh sebelum tanggal mulai.' });
  }
  if (draft) {
    const locs = payload.location_ids;
    if (!Array.isArray(locs) || locs.length === 0) errors.push({ field: 'location_ids', message: 'Pilih minimal satu lokasi.' });
    else if (new Set(locs).size !== locs.length) errors.push({ field: 'location_ids', message: 'Lokasi tidak boleh dobel.' });
  }
  return errors;
}

/** Langkah 2 – ruang lingkup barang (D-107). */
export function validateOpnameScope(payload = {}) {
  const errors = [];
  if (!SCOPES.includes(payload.scope)) {
    errors.push({ field: 'scope', message: 'Pilih cara memilih peralatan.' });
    return errors;
  }
  if (payload.scope === 'SELECTED') {
    const ids = payload.variant_ids;
    if (!Array.isArray(ids) || ids.length === 0) errors.push({ field: 'variant_ids', message: 'Pilih minimal satu peralatan.' });
    else if (new Set(ids).size !== ids.length) errors.push({ field: 'variant_ids', message: 'Peralatan tidak boleh dobel.' });
  }
  return errors;
}

export function validateCreateOpname(payload = {}) {
  return [...validateOpnameInfo(payload, { mode: 'create' }), ...validateOpnameScope(payload)];
}

/** Edit: DRAFT boleh ubah info + lokasi + barang; COUNTING/REVIEW hanya info (D-106). */
export function validateUpdateOpname(payload = {}, { status } = {}) {
  const errors = validateOpnameInfo(payload, { mode: 'update', status });
  if (status === 'DRAFT') errors.push(...validateOpnameScope(payload));
  else {
    ['period_start', 'location_ids', 'scope', 'variant_ids'].forEach((k) => {
      if (payload[k] !== undefined) errors.push({ field: k, message: 'Hanya dapat diubah selama Draf.' });
    });
  }
  return errors;
}

/**
 * Simpan Sementara (D-101). lines: shape line tersimpan [{ id, tracking_type, unit_ids, adjusted }].
 * Boleh sebagian line; nilai null = belum dihitung.
 */
export function validateSaveCount(payload = {}, lines = []) {
  const errors = [];
  if (!Array.isArray(payload.lines)) {
    errors.push({ field: 'lines', message: 'Data hasil hitung tidak valid.' });
    return errors;
  }
  const seen = new Set();
  payload.lines.forEach((entry, i) => {
    const p = `lines[${i}]`;
    const line = lines.find((l) => l.id === entry?.line_id);
    if (!line) {
      errors.push({ field: `${p}.line_id`, message: 'Barang tidak ada di stock opname ini.' });
      return;
    }
    if (seen.has(line.id)) {
      errors.push({ field: `${p}.line_id`, message: 'Barang dikirim lebih dari sekali.' });
      return;
    }
    seen.add(line.id);
    if (line.adjusted) {
      errors.push({ field: `${p}.line_id`, message: 'Barang yang sudah disesuaikan tidak dapat diubah.' });
      return;
    }
    checkText(errors, `${p}.notes`, entry.notes, { label: 'Catatan', max: NOTES_MAX });
    if (line.tracking_type === 'SERIALIZED') {
      if (entry.counted === false) return;
      const found = entry.found_unit_ids;
      if (!Array.isArray(found)) errors.push({ field: `${p}.found_unit_ids`, message: 'Data unit tidak valid.' });
      else if (found.some((id) => !line.unit_ids.includes(id))) errors.push({ field: `${p}.found_unit_ids`, message: 'Unit tidak ada di daftar barang ini.' });
      else if (new Set(found).size !== found.length) errors.push({ field: `${p}.found_unit_ids`, message: 'Unit tidak boleh dobel.' });
      return;
    }
    const q = entry.physical_quantity;
    if (q === null || q === undefined || q === '') return;
    if (!Number.isInteger(q) || q < 0) errors.push({ field: `${p}.physical_quantity`, message: 'Hasil hitung harus bilangan bulat ≥ 0.' });
    else if (q > QTY_MAX) errors.push({ field: `${p}.physical_quantity`, message: 'Hasil hitung terlalu besar.' });
  });
  return errors;
}

/** Penyesuaian Stok & Batal: keterangan wajib (D-102, D-114). */
export function validateReason(payload = {}, label = 'Keterangan') {
  const errors = [];
  checkText(errors, 'reason', payload.reason, { label, required: true, max: NOTES_MAX });
  return errors;
}

export function validateFinalize(payload = {}) {
  const errors = [];
  checkText(errors, 'summary_notes', payload.summary_notes, { label: 'Catatan', max: NOTES_MAX });
  return errors;
}

/** Ditemukan Kembali (D-104, D-113). trackingType menentukan bentuk payload. */
export function validateRecover(payload = {}, trackingType, { today } = {}) {
  const errors = [];
  if (checkDate(errors, 'date', payload.date, 'Tanggal') && today && payload.date > today) {
    errors.push({ field: 'date', message: 'Tanggal tidak boleh di masa depan.' });
  }
  checkText(errors, 'notes', payload.notes, { label: 'Keterangan', required: true, max: NOTES_MAX });
  if (trackingType === 'SERIALIZED') {
    const ids = payload.unit_ids;
    if (!Array.isArray(ids) || ids.length === 0) errors.push({ field: 'unit_ids', message: 'Pilih minimal satu unit.' });
    else if (new Set(ids).size !== ids.length) errors.push({ field: 'unit_ids', message: 'Unit tidak boleh dobel.' });
    return errors;
  }
  const rows = payload.quantities;
  if (!Array.isArray(rows) || rows.length === 0) {
    errors.push({ field: 'quantities', message: 'Isi jumlah yang ditemukan.' });
    return errors;
  }
  const seen = new Set();
  rows.forEach((r, i) => {
    if (!r?.location_id) errors.push({ field: `quantities[${i}].location_id`, message: 'Lokasi wajib dipilih.' });
    else if (seen.has(r.location_id)) errors.push({ field: `quantities[${i}].location_id`, message: 'Lokasi tidak boleh dobel.' });
    else seen.add(r.location_id);
    if (!Number.isInteger(r?.quantity) || r.quantity <= 0) errors.push({ field: `quantities[${i}].quantity`, message: 'Jumlah harus bilangan bulat > 0.' });
  });
  return errors;
}
