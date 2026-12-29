/**
 * State standar: loading, empty, error, not-found, dan placeholder "sedang dikembangkan".
 */
import { cx, escapeHtml } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { button } from './button.js';

function stateBlock({ iconName, iconTone, title, message, action, compact, role }) {
  return `<div class="${cx('flex flex-col items-center justify-center text-center', compact ? 'px-4 py-8' : 'px-4 py-14')}"${role ? ` role="${role}"` : ''}>
    <span class="flex h-14 w-14 items-center justify-center rounded-2xl ${iconTone}">${icon(iconName, { size: 'lg' })}</span>
    <h3 class="mt-4 text-base font-semibold text-slate-900">${escapeHtml(title)}</h3>
    ${message ? `<p class="mt-1 max-w-md text-sm text-slate-500">${escapeHtml(message)}</p>` : ''}
    ${action ? `<div class="mt-5 flex flex-wrap justify-center gap-2">${action}</div>` : ''}
  </div>`;
}

export function loadingState({ label = 'Memuat data…', compact = false } = {}) {
  return `<div class="${cx('flex flex-col items-center justify-center gap-3 text-slate-500', compact ? 'py-8' : 'py-14')}" role="status" aria-live="polite">
    ${icon('loader-circle', { size: 'xl', className: 'animate-spin text-primary-500' })}
    <span class="text-sm">${escapeHtml(label)}</span>
  </div>`;
}

/** Skeleton baris untuk tabel/daftar. */
export function skeletonRows({ rows = 5 } = {}) {
  return `<div class="space-y-3 p-4" role="status" aria-label="Memuat data">
    ${Array.from({ length: rows })
      .map(() => '<div class="h-10 animate-pulse rounded-lg bg-slate-100"></div>')
      .join('')}
  </div>`;
}

export function emptyState({ icon: iconName = 'inbox', title = 'Belum ada data', message, action, compact } = {}) {
  return stateBlock({ iconName, iconTone: 'bg-slate-100 text-slate-500', title, message, action, compact });
}

export function errorState({
  title = 'Gagal memuat data',
  message = 'Terjadi kesalahan saat mengambil data. Silakan coba lagi.',
  retryAction = 'retry',
  compact,
} = {}) {
  const action = retryAction
    ? button({ label: 'Coba Lagi', icon: 'rotate-cw', variant: 'secondary', attributes: { 'data-action': retryAction } })
    : '';
  return stateBlock({ iconName: 'server-crash', iconTone: 'bg-red-50 text-red-500', title, message, action, compact, role: 'alert' });
}

export function notFoundState({
  title = 'Data tidak ditemukan',
  message = 'Data yang Anda cari tidak ada atau sudah tidak tersedia.',
  action,
} = {}) {
  return stateBlock({ iconName: 'search-x', iconTone: 'bg-amber-50 text-amber-600', title, message, action });
}

export function underConstructionState({ title = 'Halaman sedang dikembangkan', message, action } = {}) {
  return stateBlock({ iconName: 'construction', iconTone: 'bg-primary-50 text-primary-500', title, message, action });
}
