/**
 * Utility umum. Format tampilan Indonesia hanya dipakai di UI;
 * payload API memakai ISO 8601 dan number (D-015).
 */

const LOCALE = 'id-ID';

const dateFormatter = new Intl.DateTimeFormat(LOCALE, { day: '2-digit', month: 'short', year: 'numeric' });
const dateTimeFormatter = new Intl.DateTimeFormat(LOCALE, {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});
const numberFormatter = new Intl.NumberFormat(LOCALE);
const currencyFormatter = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Parse nilai ISO 8601 menjadi Date.
 * Tanggal tanpa waktu ("2026-12-29") diparse sebagai tanggal lokal agar tidak bergeser
 * karena zona waktu. Mengembalikan null bila tidak valid.
 */
export function parseIsoDate(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value !== 'string' || value.trim() === '') return null;
  const m = DATE_ONLY.exec(value);
  if (m) {
    const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return date.getMonth() === Number(m[2]) - 1 ? date : null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "2026-12-29" → "29 Des 2026". Nilai kosong/invalid → fallback. */
export function formatDate(value, fallback = '-') {
  const date = parseIsoDate(value);
  return date ? dateFormatter.format(date).replace(/\./g, '') : fallback;
}

/** "2026-12-29T08:30:00+07:00" → "29 Des 2026, 08.30" (zona waktu perangkat). */
export function formatDateTime(value, fallback = '-') {
  const date = parseIsoDate(value);
  if (!date) return fallback;
  const parts = Object.fromEntries(dateTimeFormatter.formatToParts(date).map((p) => [p.type, p.value]));
  return `${parts.day} ${parts.month.replace('.', '')} ${parts.year}, ${parts.hour}.${parts.minute}`;
}

/** Date → "YYYY-MM-DD" (tanggal lokal) untuk payload API. */
export function toIsoDate(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatNumber(value, fallback = '-') {
  return typeof value === 'number' && Number.isFinite(value) ? numberFormatter.format(value) : fallback;
}

/** 150000 → "Rp 150.000" (spasi tidak terputus antara "Rp" dan angka). */
export function formatCurrency(value, fallback = '-') {
  return typeof value === 'number' && Number.isFinite(value) ? currencyFormatter.format(value) : fallback;
}

export function debounce(fn, wait = 300) {
  let timer;
  const debounced = (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
  debounced.cancel = () => clearTimeout(timer);
  return debounced;
}

export function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Deep clone agar data mock tidak bisa dimutasi oleh UI (meniru serialisasi jaringan). */
export function deepClone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

/** Inisial nama untuk avatar placeholder: "Aditya P. F." → "AP". */
export function initials(name = '') {
  return name
    .replace(/[^\p{L}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

/**
 * Daftar nomor halaman untuk pagination, dengan elipsis.
 * pageList(1, 33) → [1, 2, 3, '…', 33]
 */
export function pageList(current, total, siblings = 1) {
  if (total <= 0) return [];
  const pages = new Set([1, total]);
  for (let p = current - siblings; p <= current + siblings; p += 1) {
    if (p >= 1 && p <= total) pages.add(p);
  }
  // Dekat tepi: tampilkan beberapa halaman pertama/terakhir (mockup: "1 2 3 … 33").
  if (current <= 1 + siblings) for (let p = 1; p <= Math.min(total, 2 + siblings); p += 1) pages.add(p);
  if (current >= total - siblings) for (let p = Math.max(1, total - 1 - siblings); p <= total; p += 1) pages.add(p);
  const sorted = [...pages].sort((a, b) => a - b);
  const result = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) result.push('…');
    result.push(p);
  });
  return result;
}
