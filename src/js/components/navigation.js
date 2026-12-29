/**
 * Komponen navigasi dalam halaman: tabs, segmented control, stepper wizard, toggle list/grid,
 * dan breadcrumb.
 * Interaksi: data-action="<action>" data-key="<key>" ditangani halaman.
 */
import { cx, escapeHtml } from '../core/dom.js';
import { icon } from '../core/icons.js';

/** Tabs gaya mockup halaman detail: tab aktif = pill orange. */
export function tabs({ items = [], active, action = 'tab', label = 'Tab' } = {}) {
  return `<div class="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
    <div class="flex min-w-max gap-1 border-b border-slate-200 pb-2" role="tablist" aria-label="${escapeHtml(label)}">
      ${items
        .map((item) => {
          const isActive = item.key === active;
          return `<button type="button" role="tab" aria-selected="${isActive}" data-action="${escapeHtml(action)}" data-key="${escapeHtml(item.key)}" class="${cx(
            'inline-flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors',
            isActive ? 'bg-primary-500 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
          )}">${item.icon ? icon(item.icon, { size: 'sm' }) : ''}${escapeHtml(item.label)}${
            item.count !== undefined
              ? `<span class="rounded-full px-1.5 text-xs ${isActive ? 'bg-white/25' : 'bg-slate-100 text-slate-600'}">${escapeHtml(item.count)}</span>`
              : ''
          }</button>`;
        })
        .join('')}
    </div>
  </div>`;
}

/** Segmented control (mis. "Semua | Serialized | Non-Serialized" pada mockup daftar). */
export function segmented({ items = [], active, action = 'segment', label = 'Pilihan' } = {}) {
  return `<div class="max-w-full overflow-x-auto">
    <div class="inline-flex min-w-max gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm" role="group" aria-label="${escapeHtml(label)}">
      ${items
        .map((item) => {
          const isActive = item.key === active;
          return `<button type="button" aria-pressed="${isActive}" data-action="${escapeHtml(action)}" data-key="${escapeHtml(item.key)}" class="${cx(
            'inline-flex h-9 items-center gap-2 rounded-lg px-4 text-sm font-medium whitespace-nowrap transition-colors',
            isActive ? 'bg-primary-500 text-white shadow-sm' : 'text-slate-700 hover:bg-slate-100',
          )}">${item.icon ? icon(item.icon, { size: 'sm' }) : ''}${escapeHtml(item.label)}</button>`;
        })
        .join('')}
    </div>
  </div>`;
}

/** Toggle tampilan list/grid (D-003). Isi tampilan grid ditentukan per menu. */
export function viewToggle({ value = 'list', action = 'view' } = {}) {
  const opt = (key, iconName, label) =>
    `<button type="button" aria-pressed="${value === key}" aria-label="${label}" data-action="${action}" data-key="${key}" class="${cx(
      'flex h-8 w-10 items-center justify-center rounded-md transition-colors',
      value === key ? 'bg-primary-500 text-white' : 'text-slate-600 hover:bg-slate-100',
    )}">${icon(iconName, { size: 'sm' })}</button>`;
  return `<div class="inline-flex gap-1 rounded-lg border border-slate-200 bg-white p-0.5" role="group" aria-label="Mode tampilan">${opt('list', 'list', 'Tampilan daftar')}${opt('grid', 'layout-grid', 'Tampilan grid')}</div>`;
}

/**
 * Stepper wizard sesuai mockup (1 Data → 2 Pilih → 3 Konfirmasi).
 * steps: [{ title, description }], current: index aktif (0-based).
 * Mobile: hanya langkah aktif + "Langkah x dari n".
 */
export function stepper({ steps = [], current = 0 } = {}) {
  const total = steps.length;
  const circle = (i) => {
    if (i < current) return `<span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">${icon('check', { size: 'sm', strokeWidth: 3 })}</span>`;
    if (i === current) return `<span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-500 text-sm font-semibold text-white">${i + 1}</span>`;
    return `<span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-200 text-sm font-semibold text-slate-500">${i + 1}</span>`;
  };
  const bar = (i) => (i < current ? 'bg-emerald-600' : i === current ? 'bg-primary-500' : 'bg-slate-200');
  const active = steps[current] ?? {};

  return `<nav aria-label="Langkah proses" class="overflow-hidden rounded-(--radius-card) border border-slate-200/70 bg-white shadow-(--shadow-card)">
    <ol class="hidden md:grid" style="grid-template-columns: repeat(${total}, minmax(0, 1fr))">
      ${steps
        .map(
          (step, i) => `<li class="flex flex-col"${i === current ? ' aria-current="step"' : ''}>
            <div class="flex items-center gap-3 px-5 py-4">
              ${circle(i)}
              <div class="min-w-0">
                <p class="truncate text-sm font-semibold ${i > current ? 'text-slate-500' : 'text-slate-900'}">${escapeHtml(step.title)}</p>
                ${step.description ? `<p class="truncate text-xs text-slate-500">${escapeHtml(step.description)}</p>` : ''}
              </div>
            </div>
            <span class="h-1 ${bar(i)}"></span>
          </li>`,
        )
        .join('')}
    </ol>
    <div class="md:hidden">
      <div class="flex items-center gap-3 px-4 py-3">
        ${circle(current)}
        <div class="min-w-0">
          <p class="text-xs text-slate-500">Langkah ${current + 1} dari ${total}</p>
          <p class="truncate text-sm font-semibold text-slate-900">${escapeHtml(active.title ?? '')}</p>
        </div>
      </div>
      <div class="flex gap-1">${steps.map((_, i) => `<span class="h-1 flex-1 ${bar(i)}"></span>`).join('')}</div>
    </div>
  </nav>`;
}

/**
 * Breadcrumb (D-051): ikon rumah (→ Dashboard) › item › … › item aktif (tebal).
 * items [{ label, href? }]. Item terakhir = halaman aktif.
 */
export function breadcrumb(items = [], { homeHref = '#/dashboard' } = {}) {
  const sep = `<span class="shrink-0 text-slate-400" aria-hidden="true">${icon('chevron-right', { size: 14, strokeWidth: 2.5 })}</span>`;
  const home = `<li class="flex shrink-0 items-center" data-crumb-home>
    <a href="${escapeHtml(homeHref)}" class="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 hover:text-primary-600" aria-label="Dashboard" title="Dashboard">${icon('house', { size: 'sm' })}</a>
  </li>`;
  return `<nav aria-label="Breadcrumb" class="min-w-0">
    <ol class="flex min-w-0 items-center gap-1.5 text-sm text-slate-600">
      ${home}
      ${items
        .map((item, i) => {
          const last = i === items.length - 1;
          const label = escapeHtml(item.label);
          const node = last
            ? `<span class="truncate font-semibold text-slate-900" aria-current="page">${label}</span>`
            : item.href
              ? `<a href="${escapeHtml(item.href)}" class="truncate hover:text-primary-600">${label}</a>`
              : `<span class="truncate">${label}</span>`;
          return `<li class="flex min-w-0 items-center gap-1.5">${sep}${node}</li>`;
        })
        .join('')}
    </ol>
  </nav>`;
}
