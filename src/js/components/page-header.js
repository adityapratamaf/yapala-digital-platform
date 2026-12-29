import { escapeHtml } from '../core/dom.js';
import { icon } from '../core/icons.js';

/**
 * Header halaman sesuai mockup:
 * - halaman daftar : tile ikon (orange) + judul + subjudul
 * - halaman detail/form : tombol kembali + judul + subjudul
 * `actions` = HTML tombol aksi di kanan.
 */
export function pageHeader({ title, subtitle, icon: iconName, backHref, backLabel = 'Kembali', actions = '' } = {}) {
  const lead = backHref
    ? `<a href="${escapeHtml(backHref)}" class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition-colors hover:bg-slate-50" aria-label="${escapeHtml(backLabel)}">${icon('arrow-left', { size: 'md' })}</a>`
    : iconName
      ? `<span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary-100 text-primary-500 sm:h-14 sm:w-14">${icon(iconName, { size: 'lg' })}</span>`
      : '';
  return `<div class="mb-5 flex flex-col gap-4 sm:mb-6 lg:flex-row lg:items-center lg:justify-between">
    <div class="flex min-w-0 items-center gap-3 sm:gap-4">
      ${lead}
      <div class="min-w-0">
        <h1 class="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">${escapeHtml(title)}</h1>
        ${subtitle ? `<p class="mt-0.5 text-sm text-slate-600">${escapeHtml(subtitle)}</p>` : ''}
      </div>
    </div>
    ${actions ? `<div class="flex flex-wrap items-center gap-2">${actions}</div>` : ''}
  </div>`;
}
