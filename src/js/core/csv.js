/**
 * Pembuatan dan unduh file CSV (D-043) tanpa dependency.
 * Pemisah ";" dipakai agar langsung terbaca benar oleh Excel dengan locale Indonesia
 * (koma dipakai sebagai pemisah desimal). BOM UTF-8 ditambahkan agar karakter non-ASCII aman.
 */

const SEPARATOR = ';';

function escapeCell(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  return /[";\n\r]/.test(str) || str.startsWith(' ') || str.endsWith(' ') ? `"${str.replace(/"/g, '""')}"` : str;
}

/**
 * columns: [{ label, value: (row) => any }]
 */
export function toCsv(rows, columns) {
  const header = columns.map((c) => escapeCell(c.label)).join(SEPARATOR);
  const body = rows.map((row) => columns.map((c) => escapeCell(c.value(row))).join(SEPARATOR));
  return [header, ...body].join('\r\n');
}

export function downloadText(filename, text, mime = 'text/csv;charset=utf-8') {
  const blob = new Blob(['﻿', text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Nama file dengan tanggal: inventaris-2026-12-29.csv */
export function datedFilename(prefix, date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${prefix}-${y}-${m}-${d}.csv`;
}
