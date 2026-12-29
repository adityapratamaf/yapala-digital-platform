/**
 * Tabel data hybrid (D-009):
 * - < 768 px  : setiap baris dirender sebagai kartu (mobileCard).
 * - ≥ 768 px  : tabel; scroll horizontal di dalam container bila kolom tidak muat.
 *
 * Interaksi dikirim lewat atribut data-action (ditangani halaman):
 *   data-action="sort"        data-sort-key="<key>"
 *   data-action="select-row"  data-row-id="<id>"
 *   data-action="select-all"
 *
 * columns: [{ key, label, render?(row) → html, sortable?, align?: 'left'|'center'|'right', className? }]
 * rowKey : nama field identifier stabil (default 'id') – bukan index array.
 */
import { attrs, cx, escapeHtml } from '../core/dom.js';
import { icon } from '../core/icons.js';

const ALIGN = { left: 'text-left', center: 'text-center', right: 'text-right' };

function cellValue(column, row) {
  return column.render ? column.render(row) : escapeHtml(row[column.key] ?? '-');
}

function sortIcon(column, sort) {
  if (sort?.by !== column.key) return icon('arrow-up-down', { size: 14, className: 'text-slate-400' });
  return icon(sort.order === 'desc' ? 'arrow-down' : 'arrow-up', { size: 14, className: 'text-primary-600' });
}

function headerCell(column, sort) {
  const align = ALIGN[column.align] ?? ALIGN.left;
  const ariaSort = sort?.by === column.key ? (sort.order === 'desc' ? 'descending' : 'ascending') : undefined;
  const content = column.sortable
    ? `<button type="button" class="inline-flex items-center gap-1 font-semibold hover:text-slate-900" data-action="sort" data-sort-key="${escapeHtml(column.key)}">${escapeHtml(column.label)}${sortIcon(column, sort)}</button>`
    : escapeHtml(column.label);
  return `<th scope="col"${attrs({ 'aria-sort': ariaSort })} class="${cx('px-4 py-3 text-xs font-semibold whitespace-nowrap text-slate-600', align, column.headerClassName)}">${content}</th>`;
}

function defaultMobileCard(columns, row) {
  return `<dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
    ${columns
      .map((c) => `<dt class="text-slate-500">${escapeHtml(c.label)}</dt><dd class="min-w-0 text-right text-slate-800">${cellValue(c, row)}</dd>`)
      .join('')}
  </dl>`;
}

export function dataTable({
  columns = [],
  rows = [],
  rowKey = 'id',
  sort,
  selectable = false,
  selected = new Set(),
  mobileCard,
  caption,
  minWidth = 720,
} = {}) {
  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r[rowKey]));
  const someSelected = !allSelected && rows.some((r) => selected.has(r[rowKey]));

  const checkbox = (row) =>
    `<input type="checkbox" class="h-4.5 w-4.5 cursor-pointer rounded border-slate-300 accent-primary-500" data-action="select-row" data-row-id="${escapeHtml(row[rowKey])}" aria-label="Pilih baris"${selected.has(row[rowKey]) ? ' checked' : ''}>`;

  const table = `<div class="hidden overflow-x-auto md:block">
    <table class="w-full border-collapse text-sm" style="min-width:${Number(minWidth)}px">
      ${caption ? `<caption class="sr-only">${escapeHtml(caption)}</caption>` : ''}
      <thead class="bg-slate-50">
        <tr class="border-b border-slate-200">
          ${
            selectable
              ? `<th scope="col" class="w-12 px-4 py-3"><input type="checkbox" class="h-4.5 w-4.5 cursor-pointer rounded border-slate-300 accent-primary-500" data-action="select-all" aria-label="Pilih semua baris di halaman ini"${allSelected ? ' checked' : ''}${someSelected ? ' data-indeterminate="true"' : ''}></th>`
              : ''
          }
          ${columns.map((c) => headerCell(c, sort)).join('')}
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-100">
        ${rows
          .map(
            (row) => `<tr class="transition-colors hover:bg-slate-50/70" data-row-id="${escapeHtml(row[rowKey])}">
              ${selectable ? `<td class="px-4 py-3">${checkbox(row)}</td>` : ''}
              ${columns
                .map((c) => `<td class="${cx('px-4 py-3 align-middle text-slate-700', ALIGN[c.align] ?? ALIGN.left, c.className)}">${cellValue(c, row)}</td>`)
                .join('')}
            </tr>`,
          )
          .join('')}
      </tbody>
    </table>
  </div>`;

  const cards = `<ul class="divide-y divide-slate-100 md:hidden">
    ${rows
      .map(
        (row) => `<li class="flex gap-3 p-4" data-row-id="${escapeHtml(row[rowKey])}">
          ${selectable ? `<div class="pt-0.5">${checkbox(row)}</div>` : ''}
          <div class="min-w-0 flex-1">${mobileCard ? mobileCard(row) : defaultMobileCard(columns, row)}</div>
        </li>`,
      )
      .join('')}
  </ul>`;

  return `${table}${cards}`;
}

/** Set state indeterminate checkbox "pilih semua" setelah render (tidak bisa via atribut HTML). */
export function syncIndeterminate(root) {
  root.querySelectorAll('[data-indeterminate="true"]').forEach((el) => {
    el.indeterminate = true;
  });
}

/** Hitung state sort berikutnya: asc → desc → asc pada kolom yang sama. */
export function nextSort(current, key) {
  if (current?.by === key) return { by: key, order: current.order === 'asc' ? 'desc' : 'asc' };
  return { by: key, order: 'asc' };
}
