/**
 * Helper tampilan menu Stock Opname (module-logistik.md §5.0, D-098 s.d. D-114).
 */
import { escapeHtml } from '../../../core/dom.js';
import { formatDate, formatNumber } from '../../../core/utils.js';
import { badge } from '../../../components/badge.js';

export const BASE = '/logistik/stock-opname';
export const detailHref = (id) => `#${BASE}/detail?id=${encodeURIComponent(id)}`;
export const editHref = (id) => `#${BASE}/edit?id=${encodeURIComponent(id)}`;
export const createHref = () => `#${BASE}/tambah`;

/** D-098. */
export const STATUS_LABEL = { DRAFT: 'Draf', COUNTING: 'Penghitungan', REVIEW: 'Review', COMPLETED: 'Selesai', CANCELLED: 'Batal' };
export const STATE_LABEL = { PENDING: 'Belum dihitung', MATCH: 'Sesuai', SHORT: 'Kurang', ADJUSTED: 'Disesuaikan', OVER: 'Lebih' };
export const SCOPE_LABEL = { SELECTED: 'Pilih Peralatan Tertentu', ALL_IN_LOCATIONS: 'Semua Peralatan di Lokasi' };
export const HISTORY_LABEL = {
  CREATE: 'Stock opname dibuat',
  UPDATE: 'Data diubah',
  START: 'Penghitungan dimulai',
  SAVE_COUNT: 'Hasil hitung disimpan',
  SUBMIT_COUNT: 'Penghitungan selesai',
  ADJUST: 'Penyesuaian stok',
  FINALIZE: 'Stock opname selesai',
  CANCEL: 'Stock opname dibatalkan',
};

const STATUS_BADGE = {
  DRAFT: { tone: 'neutral', icon: 'file-text' },
  COUNTING: { tone: 'warning', icon: 'clock' },
  REVIEW: { tone: 'info', icon: 'clipboard-list' },
  COMPLETED: { tone: 'success', icon: 'circle-check' },
  CANCELLED: { tone: 'neutral', icon: 'circle-slash' },
};

export function statusBadge(status, size) {
  const b = STATUS_BADGE[status] ?? { tone: 'neutral' };
  return badge({ label: STATUS_LABEL[status] ?? status, tone: b.tone, icon: b.icon, size });
}

const STATE_BADGE = {
  PENDING: { tone: 'neutral', icon: 'clock' },
  MATCH: { tone: 'success', icon: 'circle-check' },
  SHORT: { tone: 'danger', icon: 'triangle-alert' },
  ADJUSTED: { tone: 'warning', icon: 'check' },
  OVER: { tone: 'info', icon: 'plus' },
};

export function stateBadge(state, size = 'sm') {
  const b = STATE_BADGE[state] ?? { tone: 'neutral' };
  return badge({ label: STATE_LABEL[state] ?? state, tone: b.tone, icon: b.icon, size });
}

export const locationsText = (locations = []) => locations.map((l) => l.name).join(', ') || '-';

/** Selisih bertanda: +1, −2, 0. */
export function diffText(n) {
  if (n === null || n === undefined) return '-';
  if (n > 0) return `+${formatNumber(n)}`;
  if (n < 0) return `−${formatNumber(Math.abs(n))}`;
  return '0';
}

/** Riwayat Stock Opname di Detail Inventaris / Detail Katalog. */
export function opnameHistoryList(items) {
  if (!items.length) return '';
  return `<ul class="divide-y divide-slate-100">${items
    .map((o) => {
      const v = o.variant_line;
      const counted = v && v.physical !== null && v.system !== null;
      return `<li class="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between" data-so-row="${escapeHtml(o.id)}">
        <div class="min-w-0">
          <p class="flex flex-wrap items-center gap-2"><a href="${detailHref(o.id)}" class="font-semibold text-slate-900 hover:text-primary-600">${escapeHtml(o.opname_number)}</a>${statusBadge(o.status, 'sm')}${v && v.state !== 'PENDING' ? stateBadge(v.state) : ''}</p>
          <p class="mt-0.5 text-sm text-slate-600">${escapeHtml(o.name)} · ${escapeHtml(locationsText(o.locations))}</p>
        </div>
        <div class="shrink-0 text-xs text-slate-500 sm:text-right">
          <p class="font-medium text-slate-800">${counted ? `Sistem ${formatNumber(v.system)} · Fisik ${formatNumber(v.physical)}` : v?.system !== null && v?.system !== undefined ? `Sistem ${formatNumber(v.system)}` : '-'}</p>
          <p>${formatDate(o.completed_date ?? o.period_start)}</p>
        </div>
      </li>`;
    })
    .join('')}</ul>`;
}
