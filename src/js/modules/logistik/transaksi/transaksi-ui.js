/**
 * Helper tampilan menu Transaksi (module-logistik.md §4.0).
 */
import { escapeHtml } from '../../../core/dom.js';
import { icon } from '../../../core/icons.js';
import { formatDate as formatDateShort, formatNumber, parseIsoDate } from '../../../core/utils.js';
import { badge } from '../../../components/badge.js';
import { variantSpecText } from '../inventaris/inventaris-ui.js';

export const BASE = '/logistik/transaksi';
export const detailHref = (id) => `#${BASE}/detail?id=${encodeURIComponent(id)}`;
export const returnHref = (id) => `#${BASE}/kembali?id=${encodeURIComponent(id)}`;

export const TYPE_LABEL = { LOAN: 'Peminjaman', USAGE: 'Penggunaan' };
export const TYPE_DESC = {
  LOAN: 'Barang dipinjam dan wajib dikembalikan. Stok masuk kelompok "Peminjaman".',
  USAGE: 'Barang dipakai internal organisasi dan dikembalikan setelah selesai. Stok masuk kelompok "Penggunaan".',
};
export const BORROWER_TYPE_LABEL = { MEMBER: 'Anggota', GROUP: 'Kelompok', ORGANIZATION: 'Organisasi' };
export const BORROWER_TYPE_OPTIONS = Object.entries(BORROWER_TYPE_LABEL).map(([value, label]) => ({ value, label }));
export const CONDITION_LABEL = { GOOD: 'Baik', DAMAGED: 'Rusak', LOST: 'Hilang' };
export const DESTINATION_LABEL = { MAINTENANCE: 'Perawatan', QUARANTINE: 'Karantina' };
export const DESTINATION_OPTIONS = Object.entries(DESTINATION_LABEL).map(([value, label]) => ({ value, label }));
export const HISTORY_LABEL = { CREATE: 'Transaksi dibuat', UPDATE: 'Data diubah', CANCEL: 'Transaksi dibatalkan', RETURN: 'Pengembalian dicatat' };

/** Label status berjalan mengikuti jenis (D-076): "Dipinjam" / "Digunakan". */
export function statusLabel(t) {
  if (t.status === 'COMPLETED') return 'Selesai';
  if (t.status === 'CANCELLED') return 'Dibatalkan';
  return t.type === 'USAGE' ? 'Digunakan' : 'Dipinjam';
}

export function statusBadge(t, size) {
  if (t.status === 'COMPLETED') return badge({ label: 'Selesai', tone: 'success', icon: 'circle-check', size });
  if (t.status === 'CANCELLED') return badge({ label: 'Dibatalkan', tone: 'neutral', icon: 'circle-slash', size });
  if (t.is_overdue) return badge({ label: 'Terlambat', tone: 'danger', icon: 'calendar-clock', size });
  return badge({ label: statusLabel(t), tone: t.type === 'USAGE' ? 'info' : 'warning', icon: 'clock', size });
}

export function typeBadge(type, size) {
  return type === 'USAGE' ? badge({ label: 'Penggunaan', tone: 'info', icon: 'users', size }) : badge({ label: 'Peminjaman', tone: 'primary', icon: 'arrow-left-right', size });
}

export function conditionBadge(condition, destination, size = 'sm') {
  if (condition === 'GOOD') return badge({ label: 'Baik', tone: 'success', size });
  if (condition === 'LOST') return badge({ label: 'Hilang', tone: 'danger', size });
  return badge({ label: `Rusak → ${DESTINATION_LABEL[destination] ?? '-'}`, tone: 'warning', size });
}

/** Selisih hari kalender (b - a) untuk tanggal "YYYY-MM-DD". */
export function dayDiff(a, b) {
  const da = parseIsoDate(a);
  const db = parseIsoDate(b);
  if (!da || !db) return null;
  return Math.round((db - da) / 86400000);
}

/** "5 hari" – selisih tanggal seperti mockup (29 Des → 3 Jan = 5 hari). */
export function durationText(from, to) {
  const d = dayDiff(from, to);
  if (d === null || d < 0) return '';
  return d === 0 ? 'hari yang sama' : `${d} hari`;
}

export function variantLabel(v) {
  const spec = variantSpecText(v);
  return `${v.name}${spec === '-' ? '' : ` · ${spec}`}`;
}

export function uomOf(v) {
  return (v.uom?.name ?? 'unit').toLowerCase();
}

/** Baris "Webbing / CLB-001-0001 / Orange • 1 m". */
export function itemCell(v) {
  const spec = variantSpecText(v);
  return `<div class="min-w-0"><p class="font-semibold text-slate-900">${escapeHtml(v.name)}</p><p class="text-xs text-slate-500">${escapeHtml(v.variant_code)}</p>${spec === '-' ? '' : `<p class="text-xs text-slate-600">${escapeHtml(spec)}</p>`}</div>`;
}

export function qtyText(n, uom) {
  return `${formatNumber(n)} ${escapeHtml(uom)}`;
}

/** Baris ringkasan "ikon Label : Nilai" (kartu Ringkasan form & detail). */
export function summaryRows(items) {
  return `<dl class="divide-y divide-slate-100 text-sm">${items
    .map(
      ([iconName, label, value]) => `<div class="flex items-start gap-3 py-2.5">
        <dt class="flex w-36 shrink-0 items-center gap-2 text-slate-600">${icon(iconName, { size: 'sm', className: 'text-slate-400' })}${escapeHtml(label)}</dt>
        <dd class="min-w-0 flex-1 break-words text-slate-900">${value || '-'}</dd>
      </div>`,
    )
    .join('')}</dl>`;
}

/** Riwayat Transaksi di Detail Inventaris / Detail Katalog (D-041 → terisi di Fase 4). */
export function transactionHistoryList(items) {
  if (!items.length) return '';
  return `<ul class="divide-y divide-slate-100">${items
    .map(
      (t) => `<li class="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between" data-trx-row="${escapeHtml(t.id)}">
        <div class="min-w-0">
          <p class="flex flex-wrap items-center gap-2"><a href="${detailHref(t.id)}" class="font-semibold text-slate-900 hover:text-primary-600">${escapeHtml(t.transaction_number)}</a>${typeBadge(t.type, 'sm')}${statusBadge(t, 'sm')}</p>
          <p class="mt-0.5 text-sm text-slate-600">${escapeHtml(t.borrower_name)} · ${escapeHtml(t.activity)}</p>
        </div>
        <div class="shrink-0 text-xs text-slate-500 sm:text-right">
          <p class="font-medium text-slate-800">${formatNumber(t.variant_unit_count ?? t.unit_count)} unit</p>
          <p>${formatDateShort(t.transaction_date)} → ${formatDateShort(t.due_date)}</p>
        </div>
      </li>`,
    )
    .join('')}</ul>`;
}
