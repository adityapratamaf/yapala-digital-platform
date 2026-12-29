/**
 * Panel filter (D-011):
 * - ≥ 1024 px : panel di kiri tabel seperti mockup.
 * - < 1024 px : disembunyikan; tombol "Filter (n)" membuka panel yang sama sebagai
 *               bottom sheet (< 768 px) atau drawer kanan (768–1023 px).
 * DOM panel hanya satu, sehingga state filter tidak perlu disinkronkan.
 *
 * Buka/tutup ditangani behavior global (components/behaviors.js):
 *   [data-filter-open="<id>"] , [data-filter-close="<id>"]
 */
import { escapeHtml } from '../core/dom.js';
import { icon } from '../core/icons.js';

export function filterToggleButton({ id, activeCount = 0 } = {}) {
  return `<button type="button" data-filter-open="${escapeHtml(id)}" class="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 lg:hidden" aria-controls="${escapeHtml(id)}" aria-expanded="false">
    ${icon('funnel', { size: 'sm' })}
    <span>Filter</span>
    ${activeCount > 0 ? `<span class="rounded-full bg-primary-500 px-1.5 py-0.5 text-[11px] leading-none font-semibold text-white" data-filter-count>${activeCount}</span>` : ''}
  </button>`;
}

export function filterPanel({ id, title = 'Filter', body = '', footer = '' } = {}) {
  return `<div class="contents" data-filter-root="${escapeHtml(id)}">
    <div class="fixed inset-0 z-40 hidden animate-fade-in bg-slate-900/40 data-[open=true]:block" data-filter-backdrop="${escapeHtml(id)}" data-filter-close="${escapeHtml(id)}"></div>
    <aside id="${escapeHtml(id)}" aria-label="${escapeHtml(title)}"
      class="fixed right-0 bottom-0 left-0 z-50 hidden max-h-[85dvh] flex-col rounded-t-2xl bg-white shadow-(--shadow-overlay) animate-slide-in-up
             md:top-0 md:left-auto md:max-h-none md:w-96 md:rounded-none md:animate-slide-in-right
             lg:static lg:z-auto lg:flex lg:max-h-none lg:w-auto lg:animate-none lg:self-start lg:rounded-(--radius-card) lg:border lg:border-slate-200/70 lg:shadow-(--shadow-card)
             data-[open=true]:flex">
      <div class="flex items-center justify-between border-b border-slate-100 px-5 py-4 lg:border-none lg:pb-2">
        <h2 class="flex items-center gap-2 text-lg font-semibold text-slate-900">${icon('funnel', { size: 'md' })}${escapeHtml(title)}</h2>
        <button type="button" class="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 lg:hidden" data-filter-close="${escapeHtml(id)}" aria-label="Tutup filter">${icon('x', { size: 'md' })}</button>
      </div>
      <div class="flex-1 space-y-5 overflow-y-auto px-5 py-4">${body}</div>
      ${footer ? `<div class="border-t border-slate-100 px-5 py-4 lg:border-none lg:pt-0">${footer}</div>` : ''}
    </aside>
  </div>`;
}

/** Grup filter berlabel di dalam panel. */
export function filterGroup({ label, body }) {
  return `<fieldset class="min-w-0"><legend class="mb-2 text-sm font-semibold text-slate-800">${escapeHtml(label)}</legend>${body}</fieldset>`;
}
