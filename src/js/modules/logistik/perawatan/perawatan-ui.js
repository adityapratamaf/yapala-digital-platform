/**
 * Helper tampilan menu Perawatan (module-logistik.md §6.0, D-080 s.d. D-096).
 */
import { escapeHtml } from '../../../core/dom.js';
import { formatCurrency, formatDate, formatNumber } from '../../../core/utils.js';
import { badge } from '../../../components/badge.js';

export const BASE = '/logistik/perawatan';
export const detailHref = (id) => `#${BASE}/detail?id=${encodeURIComponent(id)}`;
export const completeHref = (id) => `#${BASE}/selesai?id=${encodeURIComponent(id)}`;
export const createHref = (params = {}) => {
  const qs = Object.entries(params)
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');
  return `#${BASE}/tambah${qs ? `?${qs}` : ''}`;
};

/** Daftar tetap (D-087). */
export const TYPE_LABEL = { INSPECTION: 'Pemeriksaan Rutin', CLEANING: 'Pembersihan', REPAIR: 'Perbaikan', PART_REPLACEMENT: 'Penggantian Komponen', PERIODIC: 'Perawatan Berkala' };
export const TYPE_OPTIONS = Object.entries(TYPE_LABEL).map(([value, label]) => ({ value, label }));
export const PRIORITY_LABEL = { LOW: 'Rendah', NORMAL: 'Normal', HIGH: 'Tinggi' };
export const PRIORITY_OPTIONS = Object.entries(PRIORITY_LABEL).map(([value, label]) => ({ value, label }));
export const ACTION_LABEL = { NONE: 'Tidak Ada Tindakan', CLEANING: 'Pembersihan', REPAIR: 'Perbaikan', PART_REPLACEMENT: 'Penggantian Komponen', LUBRICATION: 'Pelumasan' };
export const ACTION_OPTIONS = Object.entries(ACTION_LABEL).map(([value, label]) => ({ value, label }));
export const RESULT_LABEL = { FIT: 'Layak Digunakan', NEEDS_REPAIR: 'Perlu Perbaikan', UNFIT: 'Tidak Layak', DISPOSED: 'Dihapuskan' };
export const RESULT_OPTIONS = Object.entries(RESULT_LABEL).map(([value, label]) => ({ value, label }));
export const RESULT_DEST = { FIT: 'Tersedia', NEEDS_REPAIR: 'tetap Perawatan', UNFIT: 'Karantina', DISPOSED: 'keluar dari stok' };
export const SOURCE_LABEL = { AVAILABLE: 'Tersedia', MAINTENANCE: 'Perawatan', QUARANTINE: 'Karantina' };
export const STATUS_LABEL = { SCHEDULED: 'Terjadwal', IN_PROGRESS: 'Berjalan', COMPLETED: 'Selesai', CANCELLED: 'Batal' };
export const REASON_LABEL = { LATE_START: 'Jadwal sudah lewat, belum dimulai', NEEDS_REPAIR: 'Ada hasil Perlu Perbaikan yang belum ditindaklanjuti' };
export const HISTORY_LABEL = { CREATE: 'Perawatan dibuat', UPDATE: 'Data diubah', START: 'Perawatan dimulai', COMPLETE: 'Perawatan selesai', CANCEL: 'Perawatan dibatalkan' };

const STATUS_BADGE = {
  SCHEDULED: { tone: 'info', icon: 'calendar' },
  IN_PROGRESS: { tone: 'warning', icon: 'clock' },
  COMPLETED: { tone: 'success', icon: 'circle-check' },
  CANCELLED: { tone: 'neutral', icon: 'circle-slash' },
};

export function statusBadge(status, size) {
  const b = STATUS_BADGE[status] ?? { tone: 'neutral' };
  return badge({ label: STATUS_LABEL[status] ?? status, tone: b.tone, icon: b.icon, size });
}

export function needsActionBadge(size) {
  return badge({ label: 'Perlu Tindakan', tone: 'danger', icon: 'triangle-alert', size });
}

/** Status + penanda Perlu Tindakan (D-081). */
export function statusBadges(r, size) {
  return `${statusBadge(r.status, size)}${r.needs_action ? needsActionBadge(size) : ''}`;
}

export function priorityBadge(priority, size = 'sm') {
  const tone = { HIGH: 'danger', NORMAL: 'primary', LOW: 'neutral' }[priority] ?? 'neutral';
  return badge({ label: PRIORITY_LABEL[priority] ?? priority, tone, icon: 'flag', size });
}

export function resultBadge(result, size = 'sm') {
  const tone = { FIT: 'success', NEEDS_REPAIR: 'warning', UNFIT: 'neutral', DISPOSED: 'danger' }[result] ?? 'neutral';
  return badge({ label: RESULT_LABEL[result] ?? result, tone, size });
}

export function sourceBadge(source, size = 'sm') {
  const tone = { AVAILABLE: 'success', MAINTENANCE: 'danger', QUARANTINE: 'neutral' }[source] ?? 'neutral';
  return badge({ label: SOURCE_LABEL[source] ?? source ?? '-', tone, size });
}

export const costText = (cost) => (cost === null || cost === undefined ? '-' : formatCurrency(cost));

/** Riwayat Perawatan di Detail Inventaris / Detail Katalog. */
export function maintenanceHistoryList(items) {
  if (!items.length) return '';
  return `<ul class="divide-y divide-slate-100">${items
    .map(
      (m) => `<li class="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between" data-mnt-row="${escapeHtml(m.id)}">
        <div class="min-w-0">
          <p class="flex flex-wrap items-center gap-2"><a href="${detailHref(m.id)}" class="font-semibold text-slate-900 hover:text-primary-600">${escapeHtml(m.maintenance_number)}</a>${statusBadges(m, 'sm')}</p>
          <p class="mt-0.5 text-sm text-slate-600">${escapeHtml(TYPE_LABEL[m.maintenance_type] ?? '')} · ${escapeHtml(m.name)}</p>
        </div>
        <div class="shrink-0 text-xs text-slate-500 sm:text-right">
          <p class="font-medium text-slate-800">${formatNumber(m.variant_unit_count ?? m.unit_count)} unit</p>
          <p>${formatDate(m.completed_date ?? m.scheduled_date)}</p>
        </div>
      </li>`,
    )
    .join('')}</ul>`;
}
