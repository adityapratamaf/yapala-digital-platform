/**
 * Dropdown menu (mis. menu "…" per baris, menu user).
 * Buka/tutup ditangani behavior global:
 *   [data-dropdown] → wrapper, [data-dropdown-trigger] → tombol, [data-dropdown-menu] → panel.
 * Item: { label, icon?, action?, href?, danger?, disabled?, active? }
 *   action → dirender sebagai data-action="<action>" untuk ditangani halaman.
 * placement: 'bottom' (default, di bawah tombol) | 'right' (di kanan tombol, mis. flyout sidebar).
 */
import { attrs, cx, escapeHtml } from '../core/dom.js';
import { icon } from '../core/icons.js';

export function dropdown({ trigger, items = [], content = '', align = 'right', placement = 'bottom', menuClassName, label = 'Menu' } = {}) {
  const itemsHtml = items
    .map((item) => {
      const cls = cx(
        'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors',
        item.active ? 'bg-primary-500 font-semibold text-white' : item.danger ? 'text-red-600 hover:bg-red-50' : 'text-slate-700 hover:bg-slate-100',
        item.disabled && 'pointer-events-none opacity-50',
      );
      const inner = `${item.icon ? icon(item.icon, { size: 'sm' }) : ''}<span>${escapeHtml(item.label)}</span>`;
      return item.href
        ? `<a role="menuitem"${attrs({ href: item.href, class: cls, 'aria-disabled': item.disabled ? 'true' : undefined, 'aria-current': item.active ? 'page' : undefined, ...(item.attributes ?? {}) })}>${inner}</a>`
        : `<button type="button" role="menuitem"${attrs({ class: cls, 'data-action': item.action, disabled: item.disabled, ...(item.attributes ?? {}) })}>${inner}</button>`;
    })
    .join('');

  return `<div class="relative inline-block" data-dropdown>
    <span data-dropdown-trigger aria-haspopup="true" aria-expanded="false" class="contents">${trigger}</span>
    <div data-dropdown-menu data-placement="${escapeHtml(placement)}" role="menu" aria-label="${escapeHtml(label)}" class="${cx(
      'absolute top-full z-30 mt-2 hidden min-w-48 animate-fade-in rounded-xl border border-slate-200 bg-white p-1.5 shadow-(--shadow-overlay)',
      align === 'left' ? 'left-0' : 'right-0',
      menuClassName,
    )}">${content}${itemsHtml}</div>
  </div>`;
}
