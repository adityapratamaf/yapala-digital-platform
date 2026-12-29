/**
 * Pagination berbasis nomor halaman (D-013) sesuai mockup:
 * "[10 ▾] per halaman"   "Sebelumnya 1 2 3 … 33 Selanjutnya"
 * Interaksi: data-action="page" data-page="<n>", select [data-action="page-size"].
 * Nilai dari meta response: { page, page_size, total_items, total_pages }.
 */
import { escapeHtml } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { formatNumber, pageList } from '../core/utils.js';

export const DEFAULT_PAGE_SIZES = [10, 25, 50];

export function resultSummary({ meta, itemLabel = 'data' } = {}) {
  if (!meta || meta.total_items === 0) return `<p class="text-sm text-slate-600">Tidak ada ${escapeHtml(itemLabel)}</p>`;
  const start = (meta.page - 1) * meta.page_size + 1;
  const end = Math.min(meta.page * meta.page_size, meta.total_items);
  return `<p class="text-sm text-slate-600" aria-live="polite">Menampilkan ${formatNumber(start)} – ${formatNumber(end)} dari ${formatNumber(meta.total_items)} ${escapeHtml(itemLabel)}</p>`;
}

const PAGE_BTN =
  'inline-flex h-9 min-w-9 items-center justify-center rounded-lg border px-2.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50';

export function pagination({ meta, pageSizes = DEFAULT_PAGE_SIZES } = {}) {
  if (!meta) return '';
  const { page, total_pages: totalPages, page_size: pageSize } = meta;
  const prevDisabled = page <= 1;
  const nextDisabled = page >= totalPages;

  const numbers = pageList(page, totalPages)
    .map((p) =>
      p === '…'
        ? '<span class="px-1 text-slate-400" aria-hidden="true">…</span>'
        : `<button type="button" data-action="page" data-page="${p}" class="${PAGE_BTN} ${
            p === page
              ? 'border-primary-500 bg-primary-500 text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }"${p === page ? ' aria-current="page"' : ''} aria-label="Halaman ${p}">${p}</button>`,
    )
    .join('');

  return `<nav class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between" aria-label="Pagination">
    <label class="flex items-center gap-2 text-sm text-slate-600">
      <span class="sr-only">Jumlah data per halaman</span>
      <span class="relative">
        <select data-action="page-size" class="h-9 appearance-none rounded-lg border border-slate-200 bg-white pr-8 pl-3 text-sm text-slate-700">
          ${pageSizes.map((s) => `<option value="${s}"${s === pageSize ? ' selected' : ''}>${s}</option>`).join('')}
        </select>
        <span class="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-slate-500">${icon('chevron-down', { size: 14 })}</span>
      </span>
      per halaman
    </label>
    <div class="flex items-center gap-1.5">
      <button type="button" data-action="page" data-page="${page - 1}" class="${PAGE_BTN} border-slate-200 bg-white px-3 text-slate-700 hover:bg-slate-50"${prevDisabled ? ' disabled' : ''}>Sebelumnya</button>
      <div class="hidden items-center gap-1.5 sm:flex">${numbers}</div>
      <span class="px-2 text-sm text-slate-600 sm:hidden" aria-live="polite">${page} / ${totalPages}</span>
      <button type="button" data-action="page" data-page="${page + 1}" class="${PAGE_BTN} border-slate-200 bg-white px-3 text-slate-700 hover:bg-slate-50"${nextDisabled ? ' disabled' : ''}>Selanjutnya</button>
    </div>
  </nav>`;
}
