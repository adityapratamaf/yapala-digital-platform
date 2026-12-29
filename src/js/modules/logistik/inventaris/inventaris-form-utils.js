/**
 * Helper parsing input form Inventaris → nilai payload (D-015: angka berupa number).
 */

/** "150.000" / "150000" / "Rp 150.000" → 150000; kosong → null; tidak valid → NaN (ditolak validasi). */
export function parseMoney(value) {
  if (value === null || value === undefined) return null;
  const str = String(value).trim();
  if (str === '') return null;
  const cleaned = str.replace(/^rp\s*/i, '').replace(/\./g, '').replace(/\s/g, '');
  if (cleaned.startsWith('-')) return /^-\d+$/.test(cleaned) ? Number(cleaned) : Number.NaN;
  return /^\d+$/.test(cleaned) ? Number(cleaned) : Number.NaN;
}

/** "5" → 5; "1.5" → 1.5 (ditolak validasi bilangan bulat); kosong → null. */
export function parseInteger(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const n = Number(String(value).trim());
  return Number.isNaN(n) ? Number.NaN : n;
}

/** null / "" → null, selain itu string ter-trim. */
export function textOrNull(value) {
  const str = value === null || value === undefined ? '' : String(value).trim();
  return str === '' ? null : str;
}
