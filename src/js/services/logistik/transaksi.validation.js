/**
 * Aturan validasi Transaksi – Peminjaman & Penggunaan (module-logistik.md §4.0, D-064 s.d. D-076;
 * api-contract.md §5.3). Dipakai oleh form (usability) dan logika backend/mock.
 * Backend WAJIB memvalidasi ulang (termasuk ketersediaan stok); ini bukan kontrol keamanan.
 *
 * Semua fungsi mengembalikan array errors [{ field, message }] dengan path snake_case.
 */

export const TRANSACTION_TYPES = ['LOAN', 'USAGE'];
export const BORROWER_TYPES = ['MEMBER', 'GROUP', 'ORGANIZATION'];
export const CONDITIONS = ['GOOD', 'DAMAGED', 'LOST'];
export const DAMAGE_DESTINATIONS = ['MAINTENANCE', 'QUARANTINE'];
export const TEXT_MAX = 100; // nama peminjam, kegiatan, lokasi kegiatan, nama penanggung jawab (D-076)
export const NOTES_MAX = 250; // catatan, alasan batal, keterangan kondisi
export const PHONE_MAX = 30;
const PHONE_PATTERN = /^[0-9+\-\s]+$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const isBlank = (v) => v === undefined || v === null || String(v).trim() === '';

function isValidDate(value) {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;
  // Bandingkan komponen tanggal lokal (bukan toISOString yang bergeser zona waktu).
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

function checkDate(errors, field, value, label) {
  if (isBlank(value)) errors.push({ field, message: `${label} wajib diisi.` });
  else if (!isValidDate(value)) errors.push({ field, message: `Format ${label.toLowerCase()} tidak valid.` });
}

function checkText(errors, field, value, { label, required = false, max = TEXT_MAX } = {}) {
  if (isBlank(value)) {
    if (required) errors.push({ field, message: `${label} wajib diisi dan tidak boleh hanya spasi.` });
    return;
  }
  if (String(value).trim().length > max) errors.push({ field, message: `${label} maksimal ${max} karakter.` });
}

/** Penanggung Jawab (opsional, D-075/D-076). */
function checkPic(errors, payload) {
  checkText(errors, 'pic_name', payload.pic_name, { label: 'Nama penanggung jawab' });
  if (!isBlank(payload.pic_phone)) {
    const phone = String(payload.pic_phone).trim();
    if (!PHONE_PATTERN.test(phone)) errors.push({ field: 'pic_phone', message: 'No. kontak hanya boleh berisi angka, spasi, + dan -.' });
    else if (phone.length > PHONE_MAX) errors.push({ field: 'pic_phone', message: `No. kontak maksimal ${PHONE_MAX} karakter.` });
  }
}

/** Jatuh tempo ≥ tanggal transaksi (D-073). */
function checkDueDate(errors, transactionDate, dueDate) {
  checkDate(errors, 'due_date', dueDate, 'Jatuh tempo');
  if (isValidDate(transactionDate) && isValidDate(dueDate) && dueDate < transactionDate) {
    errors.push({ field: 'due_date', message: 'Jatuh tempo tidak boleh lebih awal dari tanggal transaksi.' });
  }
}

/** Langkah 1 – data transaksi. */
export function validateTransactionInfo(payload = {}) {
  const errors = [];
  if (!TRANSACTION_TYPES.includes(payload.type)) errors.push({ field: 'type', message: 'Jenis transaksi wajib dipilih.' });
  checkText(errors, 'borrower_name', payload.borrower_name, { label: 'Nama peminjam', required: true });
  if (!BORROWER_TYPES.includes(payload.borrower_type)) errors.push({ field: 'borrower_type', message: 'Tipe peminjam wajib dipilih.' });
  checkText(errors, 'activity', payload.activity, { label: 'Kegiatan / keperluan', required: true });
  checkText(errors, 'activity_location', payload.activity_location, { label: 'Lokasi kegiatan' });
  checkDate(errors, 'transaction_date', payload.transaction_date, 'Tanggal transaksi');
  checkDueDate(errors, payload.transaction_date, payload.due_date);
  checkText(errors, 'notes', payload.notes, { label: 'Catatan', max: NOTES_MAX });
  checkPic(errors, payload);
  return errors;
}

/**
 * Langkah 2 – struktur item (bukan ketersediaan; itu dicek backend).
 * Non-Serialized: { variant_id, location_id, quantity }  · Serialized: { variant_id, unit_ids[] }
 */
export function validateTransactionItems(items) {
  const errors = [];
  if (!Array.isArray(items) || items.length === 0) {
    errors.push({ field: 'items', message: 'Pilih minimal satu inventaris.' });
    return errors;
  }
  const pairs = new Set();
  const units = new Set();
  items.forEach((item, i) => {
    const p = `items[${i}]`;
    if (isBlank(item?.variant_id)) {
      errors.push({ field: `${p}.variant_id`, message: 'Inventaris wajib dipilih.' });
      return;
    }
    if (Array.isArray(item.unit_ids)) {
      if (item.unit_ids.length === 0) errors.push({ field: `${p}.unit_ids`, message: 'Pilih minimal satu unit.' });
      item.unit_ids.forEach((u) => {
        if (units.has(u)) errors.push({ field: `${p}.unit_ids`, message: 'Unit yang sama dipilih lebih dari sekali.' });
        units.add(u);
      });
      return;
    }
    if (isBlank(item.location_id)) errors.push({ field: `${p}.location_id`, message: 'Lokasi asal wajib dipilih.' });
    else {
      const key = `${item.variant_id}|${item.location_id}`;
      if (pairs.has(key)) errors.push({ field: `${p}.location_id`, message: 'Inventaris dari lokasi ini sudah ada di daftar.' });
      pairs.add(key);
    }
    if (item.quantity === null || item.quantity === undefined || item.quantity === '') errors.push({ field: `${p}.quantity`, message: 'Jumlah wajib diisi.' });
    else if (!Number.isInteger(item.quantity)) errors.push({ field: `${p}.quantity`, message: 'Jumlah harus bilangan bulat.' });
    else if (item.quantity <= 0) errors.push({ field: `${p}.quantity`, message: 'Jumlah harus lebih dari 0.' });
  });
  return errors;
}

/** Payload transaction.create. */
export function validateCreateTransaction(payload = {}) {
  return [...validateTransactionInfo(payload), ...validateTransactionItems(payload.items)];
}

/** Payload transaction.update – hanya data info (D-071, D-076). transactionDate = tanggal transaksi tersimpan. */
export function validateUpdateTransaction(payload = {}, transactionDate) {
  const errors = [];
  if (isBlank(payload.id)) errors.push({ field: 'id', message: 'Identifier wajib ada.' });
  if (isBlank(payload.updated_at)) errors.push({ field: 'updated_at', message: 'Versi data (updated_at) wajib dikirim.' });
  checkText(errors, 'activity', payload.activity, { label: 'Kegiatan / keperluan', required: true });
  checkText(errors, 'activity_location', payload.activity_location, { label: 'Lokasi kegiatan' });
  checkDueDate(errors, transactionDate, payload.due_date);
  checkText(errors, 'notes', payload.notes, { label: 'Catatan', max: NOTES_MAX });
  checkPic(errors, payload);
  return errors;
}

/** Payload transaction.cancel. */
export function validateCancelTransaction(payload = {}) {
  const errors = [];
  checkText(errors, 'reason', payload.reason, { label: 'Alasan pembatalan', required: true, max: NOTES_MAX });
  return errors;
}

function checkOutcome(errors, p, o) {
  if (!CONDITIONS.includes(o.condition)) {
    errors.push({ field: `${p}.condition`, message: 'Kondisi wajib dipilih.' });
    return;
  }
  if (o.condition === 'DAMAGED' && !DAMAGE_DESTINATIONS.includes(o.destination)) {
    errors.push({ field: `${p}.destination`, message: 'Pilih tujuan barang rusak: Perawatan atau Karantina.' });
  }
  if (o.condition !== 'GOOD') {
    if (isBlank(o.notes)) errors.push({ field: `${p}.notes`, message: 'Keterangan wajib diisi untuk barang rusak atau hilang.' });
    else if (String(o.notes).trim().length > NOTES_MAX) errors.push({ field: `${p}.notes`, message: `Keterangan maksimal ${NOTES_MAX} karakter.` });
  }
}

/**
 * Payload transaction.return – tanpa parsial (D-064, D-072).
 * @param lines   baris transaksi tersimpan: [{ id, tracking_type, quantity, unit_ids }]
 * @param context { transactionDate, today } dalam "YYYY-MM-DD"
 */
export function validateReturnTransaction(payload = {}, lines = [], { transactionDate, today } = {}) {
  const errors = [];
  checkDate(errors, 'return_date', payload.return_date, 'Tanggal pengembalian');
  if (isValidDate(payload.return_date)) {
    if (transactionDate && payload.return_date < transactionDate) errors.push({ field: 'return_date', message: 'Tanggal pengembalian tidak boleh sebelum tanggal transaksi.' });
    else if (today && payload.return_date > today) errors.push({ field: 'return_date', message: 'Tanggal pengembalian tidak boleh melewati hari ini.' });
  }
  checkText(errors, 'notes', payload.notes, { label: 'Catatan', max: NOTES_MAX });

  const sent = Array.isArray(payload.lines) ? payload.lines : [];
  const byId = new Map(lines.map((l) => [l.id, l]));
  const seen = new Set();
  sent.forEach((entry, i) => {
    const p = `lines[${i}]`;
    const line = byId.get(entry?.line_id);
    if (!line) {
      errors.push({ field: `${p}.line_id`, message: 'Baris transaksi tidak dikenal.' });
      return;
    }
    if (seen.has(line.id)) {
      errors.push({ field: `${p}.line_id`, message: 'Baris transaksi dikirim lebih dari sekali.' });
      return;
    }
    seen.add(line.id);
    if (line.tracking_type === 'SERIALIZED') {
      const units = Array.isArray(entry.units) ? entry.units : [];
      const ids = units.map((u) => u.unit_id);
      const expected = new Set(line.unit_ids);
      if (ids.length !== expected.size || new Set(ids).size !== ids.length || ids.some((id) => !expected.has(id))) {
        errors.push({ field: `${p}.units`, message: 'Semua unit yang keluar wajib dikembalikan dan dicatat kondisinya (tanpa pengembalian parsial).' });
      }
      units.forEach((u, j) => checkOutcome(errors, `${p}.units[${j}]`, u));
      return;
    }
    const outcomes = Array.isArray(entry.outcomes) ? entry.outcomes : [];
    const conditions = new Set();
    let total = 0;
    outcomes.forEach((o, j) => {
      const op = `${p}.outcomes[${j}]`;
      checkOutcome(errors, op, o);
      if (conditions.has(o.condition)) errors.push({ field: `${op}.condition`, message: 'Kondisi yang sama hanya boleh dicatat sekali.' });
      conditions.add(o.condition);
      if (!Number.isInteger(o.quantity) || o.quantity <= 0) errors.push({ field: `${op}.quantity`, message: 'Jumlah harus bilangan bulat lebih dari 0.' });
      else total += o.quantity;
    });
    if (total !== line.quantity) {
      errors.push({ field: `${p}.outcomes`, message: `Jumlah dikembalikan harus sama dengan jumlah keluar (${line.quantity}).` });
    }
  });
  if (lines.some((l) => !seen.has(l.id))) {
    errors.push({ field: 'lines', message: 'Seluruh inventaris wajib diproses dalam satu pengembalian (tanpa pengembalian parsial).' });
  }
  return errors;
}
