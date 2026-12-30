/**
 * Aturan validasi Inventaris (module-logistik.md §3.3, §3.5; D-029 s.d. D-047).
 * Dipakai oleh form (usability) dan mock adapter (simulasi backend).
 * Backend WAJIB memvalidasi ulang; ini bukan kontrol keamanan.
 *
 * Semua fungsi mengembalikan array errors [{ field, message }] dengan path snake_case
 * sesuai api-contract.md §3.3.
 */

export const TRACKING_TYPES = ['SERIALIZED', 'NON_SERIALIZED'];
export const CATALOG_CODE_PATTERN = /^[A-Z]+$/;
export const DESCRIPTION_MAX = 250;
export const NOTES_MAX = 250;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isBlank(value) {
  return value === undefined || value === null || String(value).trim() === '';
}

/** Harga opsional: null/kosong boleh; bila diisi harus number ≥ 0 (§2.4). */
function checkPrice(errors, field, value) {
  if (value === null || value === undefined || value === '') return;
  if (typeof value !== 'number' || !Number.isFinite(value)) errors.push({ field, message: 'Harga harus berupa angka.' });
  else if (value < 0) errors.push({ field, message: 'Harga tidak boleh negatif.' });
}

function checkDate(errors, field, value, { required = false } = {}) {
  if (isBlank(value)) {
    if (required) errors.push({ field, message: 'Tanggal wajib diisi.' });
    return;
  }
  const valid = ISO_DATE.test(value) && !Number.isNaN(new Date(`${value}T00:00:00`).getTime());
  if (!valid) errors.push({ field, message: 'Format tanggal tidak valid.' });
}

function checkQuantity(errors, field, value) {
  if (value === null || value === undefined || value === '') errors.push({ field, message: 'Jumlah wajib diisi.' });
  else if (!Number.isInteger(value)) errors.push({ field, message: 'Jumlah harus bilangan bulat.' });
  else if (value <= 0) errors.push({ field, message: 'Jumlah harus lebih dari 0.' });
}

/**
 * Data pengadaan satu penerimaan stok (D-063): tahun pengadaan & sumber pendanaan.
 * Tahun: bilangan bulat 4 digit, tidak melebihi tahun berjalan.
 */
export function validateProcurement(errors, prefix, { procurement_year: year, funding_source_id: source } = {}, now = new Date()) {
  const p = prefix ? `${prefix}.` : '';
  if (year === null || year === undefined || year === '') errors.push({ field: `${p}procurement_year`, message: 'Tahun pengadaan wajib diisi.' });
  else if (!Number.isInteger(year) || year < 1000 || year > 9999) errors.push({ field: `${p}procurement_year`, message: 'Tahun pengadaan harus 4 digit angka.' });
  else if (year > now.getFullYear()) errors.push({ field: `${p}procurement_year`, message: 'Tahun pengadaan tidak boleh melebihi tahun ini.' });
  if (isBlank(source)) errors.push({ field: `${p}funding_source_id`, message: 'Sumber pendanaan wajib dipilih.' });
}

/** Data equipment baru (step 1). */
export function validateEquipment(eq = {}, prefix = 'equipment') {
  const errors = [];
  if (isBlank(eq.name)) errors.push({ field: `${prefix}.name`, message: 'Nama inventaris wajib diisi dan tidak boleh hanya spasi.' });
  if (isBlank(eq.category_id)) errors.push({ field: `${prefix}.category_id`, message: 'Kategori wajib dipilih.' });
  if (isBlank(eq.uom_id)) errors.push({ field: `${prefix}.uom_id`, message: 'Satuan wajib dipilih.' });
  if (eq.catalog_code !== undefined) {
    if (isBlank(eq.catalog_code)) errors.push({ field: `${prefix}.catalog_code`, message: 'Kode katalog wajib diisi.' });
    else if (!CATALOG_CODE_PATTERN.test(eq.catalog_code)) errors.push({ field: `${prefix}.catalog_code`, message: 'Kode katalog hanya boleh huruf kapital tanpa spasi (contoh: WEB).' });
  }
  if (eq.tracking_type !== undefined && !TRACKING_TYPES.includes(eq.tracking_type)) {
    errors.push({ field: `${prefix}.tracking_type`, message: 'Tipe tracking wajib dipilih.' });
  }
  if (eq.description && String(eq.description).length > DESCRIPTION_MAX) {
    errors.push({ field: `${prefix}.description`, message: `Deskripsi maksimal ${DESCRIPTION_MAX} karakter.` });
  }
  checkPrice(errors, `${prefix}.default_unit_price`, eq.default_unit_price);
  return errors;
}

/** Atribut varian (tanpa stok). */
export function validateVariantAttributes(v = {}, prefix) {
  const errors = [];
  checkPrice(errors, `${prefix}.unit_price`, v.unit_price);
  return errors;
}

/** Baris stok per lokasi (Non-Serialized). Lokasi tidak boleh ganda dalam satu varian. */
export function validateQuantities(rows = [], prefix, { requireAtLeastOne = false } = {}) {
  const errors = [];
  if (requireAtLeastOne && rows.length === 0) errors.push({ field: prefix, message: 'Tambahkan minimal satu baris stok.' });
  const seen = new Set();
  rows.forEach((row, i) => {
    const p = `${prefix}[${i}]`;
    if (isBlank(row.location_id)) errors.push({ field: `${p}.location_id`, message: 'Lokasi wajib dipilih.' });
    else if (seen.has(row.location_id)) errors.push({ field: `${p}.location_id`, message: 'Lokasi sudah dipakai di baris lain.' });
    else seen.add(row.location_id);
    checkQuantity(errors, `${p}.quantity`, row.quantity);
  });
  return errors;
}

/** Daftar unit (Serialized). */
export function validateUnits(rows = [], prefix, { requireAtLeastOne = false } = {}) {
  const errors = [];
  if (requireAtLeastOne && rows.length === 0) errors.push({ field: prefix, message: 'Tambahkan minimal satu unit.' });
  rows.forEach((row, i) => {
    const p = `${prefix}[${i}]`;
    if (isBlank(row.location_id)) errors.push({ field: `${p}.location_id`, message: 'Lokasi wajib dipilih.' });
    checkDate(errors, `${p}.acquisition_date`, row.acquisition_date);
    checkPrice(errors, `${p}.acquisition_price`, row.acquisition_price);
  });
  return errors;
}

/** Varian baru beserta stok/unit awal (step 2). Stok awal boleh kosong (stok 0). */
export function validateNewVariant(v = {}, index, trackingType) {
  const prefix = `variants[${index}]`;
  const errors = validateVariantAttributes(v, prefix);
  if (trackingType === 'SERIALIZED') errors.push(...validateUnits(v.units ?? [], `${prefix}.units`));
  else errors.push(...validateQuantities(v.initial_stock ?? [], `${prefix}.initial_stock`));
  // D-063: data pengadaan wajib bila ada stok/unit awal (stok 0 = tidak ada penerimaan).
  const hasStock = trackingType === 'SERIALIZED' ? (v.units ?? []).length > 0 : (v.initial_stock ?? []).length > 0;
  if (hasStock) validateProcurement(errors, prefix, v);
  return errors;
}

/** Payload equipment.create (D-029). */
export function validateCreatePayload(payload = {}, { trackingType } = {}) {
  const errors = [];
  if (!payload.equipment_id) errors.push(...validateEquipment(payload.equipment ?? {}));
  const variants = payload.variants ?? [];
  if (variants.length === 0) errors.push({ field: 'variants', message: 'Tambahkan minimal satu varian.' });
  const type = trackingType ?? payload.equipment?.tracking_type;
  variants.forEach((v, i) => errors.push(...validateNewVariant(v, i, type)));
  return errors;
}

/** Payload equipment_variant.update (D-040). */
export function validateUpdatePayload(payload = {}) {
  const errors = [];
  if (!payload.id) errors.push({ field: 'id', message: 'Identifier wajib ada.' });
  if (!payload.updated_at) errors.push({ field: 'updated_at', message: 'Versi data (updated_at) wajib dikirim.' });
  errors.push(...validateEquipment(payload.equipment ?? {}));
  errors.push(...validateVariantAttributes(payload.variant ?? {}, 'variant'));
  return errors;
}

/** Payload equipment_variant.stock_in (D-032, D-047). */
export function validateStockInPayload(payload = {}, trackingType) {
  const errors = [];
  checkDate(errors, 'date', payload.date, { required: true });
  validateProcurement(errors, '', payload); // D-063
  if (isBlank(payload.notes)) errors.push({ field: 'notes', message: 'Keterangan wajib diisi.' });
  else if (String(payload.notes).length > NOTES_MAX) errors.push({ field: 'notes', message: `Keterangan maksimal ${NOTES_MAX} karakter.` });
  if (trackingType === 'SERIALIZED') errors.push(...validateUnits(payload.units ?? [], 'units', { requireAtLeastOne: true }));
  else errors.push(...validateQuantities(payload.quantities ?? [], 'quantities', { requireAtLeastOne: true }));
  return errors;
}
