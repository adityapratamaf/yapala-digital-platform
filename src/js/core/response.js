/**
 * Response envelope sesuai docs/modules/module-logistik/api-contract.md §3 (D-014).
 *   { success, code?, message, data, meta, errors? }
 */

export const ERROR_CODES = Object.freeze({
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  SERVER_ERROR: 'SERVER_ERROR',
});

const DEFAULT_MESSAGES = {
  VALIDATION_ERROR: 'Data tidak valid.',
  NOT_FOUND: 'Data tidak ditemukan.',
  CONFLICT: 'Data sudah berubah atau bertentangan dengan kondisi terbaru. Muat ulang data lalu coba lagi.',
  UNAUTHORIZED: 'Sesi Anda tidak valid. Silakan masuk kembali.',
  FORBIDDEN: 'Anda tidak memiliki akses untuk tindakan ini.',
  SERVER_ERROR: 'Terjadi kesalahan pada server. Silakan coba lagi.',
};

export function ok(data = null, message = 'Data berhasil diambil.', meta = null) {
  return { success: true, message, data, meta };
}

export function fail(code, message, errors) {
  if (!ERROR_CODES[code]) throw new Error(`Kode error tidak dikenal: ${code}`);
  const response = { success: false, code, message: message || DEFAULT_MESSAGES[code], data: null, meta: null };
  if (code === ERROR_CODES.VALIDATION_ERROR) response.errors = errors ?? [];
  return response;
}

/** Meta pagination standar (D-014). */
export function paginationMeta({ page, pageSize, totalItems }) {
  return {
    page,
    page_size: pageSize,
    total_items: totalItems,
    total_pages: Math.max(1, Math.ceil(totalItems / pageSize)),
  };
}

/** Periksa bentuk envelope; dipakai api-client untuk menolak response yang tidak sesuai kontrak. */
export function isEnvelope(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    typeof value.success === 'boolean' &&
    typeof value.message === 'string' &&
    'data' in value &&
    'meta' in value &&
    (value.success || typeof value.code === 'string')
  );
}

/** Ubah errors [{field, message}] menjadi map { field: message } untuk form. */
export function fieldErrorMap(response) {
  return Object.fromEntries((response?.errors ?? []).map((e) => [e.field, e.message]));
}

export function defaultMessage(code) {
  return DEFAULT_MESSAGES[code];
}
