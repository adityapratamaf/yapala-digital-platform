/**
 * Sidebar (D-002, D-010, D-049):
 * - Tampilan: latar putih, menu aktif = pill orange (referensi desain sidebar terbaru).
 * - ≥ 1024 px : fixed di kiri.  < 1024 px : drawer overlay dari tombol hamburger.
 * - Parent "Logistik" dapat expand/collapse; saat submenu aktif, parent ditandai (teks orange)
 *   dan otomatis expanded.
 * Isi menu tetap mengikuti config/navigation.js.
 */
import { navigation } from '../config/navigation.js';
import { cx, escapeHtml } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { brandBlock } from './brand.js';

const ITEM_BASE = 'flex w-full items-center gap-3 rounded-xl px-3.5 text-[15px] font-semibold transition-colors';

function topLevelItem(item, { activeKey, activeParent, expanded }) {
  if (item.comingSoon) {
    return `<li>
      <span class="${cx(ITEM_BASE, 'h-11 cursor-not-allowed text-slate-400')}" aria-disabled="true" title="${escapeHtml(item.label)} belum tersedia">
        ${icon(item.icon, { size: 'md' })}
        <span class="flex-1">${escapeHtml(item.label)}</span>
        <span class="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-slate-500 uppercase">Segera</span>
      </span>
    </li>`;
  }

  if (item.children) {
    const isActiveParent = activeParent === item.key;
    const isOpen = expanded.has(item.key);
    const submenuId = `submenu-${item.key}`;
    return `<li>
      <button type="button" data-nav-toggle="${escapeHtml(item.key)}" aria-expanded="${isOpen}" aria-controls="${submenuId}" class="${cx(
        ITEM_BASE,
        'h-11',
        isActiveParent ? 'text-primary-600 hover:bg-primary-50' : 'text-slate-900 hover:bg-slate-100',
      )}">
        ${icon(item.icon, { size: 'md' })}
        <span class="flex-1 text-left">${escapeHtml(item.label)}</span>
        <span class="text-slate-700 transition-transform ${isOpen ? 'rotate-180' : ''}">${icon('chevron-down', { size: 'sm' })}</span>
      </button>
      <ul id="${submenuId}" class="${cx('mt-1 space-y-0.5 pl-5', !isOpen && 'hidden')}">
        ${item.children
          .map((child) => {
            const isActive = child.key === activeKey;
            return `<li>
              <a href="#${escapeHtml(child.path)}" data-nav-key="${escapeHtml(child.key)}" ${isActive ? 'aria-current="page"' : ''} class="${cx(
                'flex h-10 items-center gap-3 rounded-lg px-3 text-[15px] transition-colors',
                isActive ? 'bg-primary-500 font-semibold text-white shadow-sm' : 'text-slate-800 hover:bg-slate-100',
              )}">
                ${icon(child.icon, { size: 'sm' })}
                <span>${escapeHtml(child.label)}</span>
              </a>
            </li>`;
          })
          .join('')}
      </ul>
    </li>`;
  }

  const isActive = item.key === activeKey;
  return `<li>
    <a href="#${escapeHtml(item.path)}" data-nav-key="${escapeHtml(item.key)}" ${isActive ? 'aria-current="page"' : ''} class="${cx(
      ITEM_BASE,
      'h-11',
      isActive ? 'bg-primary-500 text-white shadow-sm' : 'text-slate-900 hover:bg-slate-100',
    )}">
      ${icon(item.icon, { size: 'md' })}
      <span>${escapeHtml(item.label)}</span>
    </a>
  </li>`;
}

export function renderSidebarNav(state) {
  return `<ul class="space-y-1.5">${navigation.map((item) => topLevelItem(item, state)).join('')}</ul>`;
}

export function sidebarShell() {
  return `<aside id="app-sidebar" aria-label="Navigasi utama" data-open="false"
    class="fixed inset-y-0 left-0 z-50 flex w-64 -translate-x-full flex-col overflow-hidden border-r border-slate-200 bg-white transition-transform duration-200 data-[open=true]:translate-x-0 lg:z-30 lg:translate-x-0">
    <div class="flex items-center justify-between px-5 pt-6 pb-6">
      ${brandBlock()}
      <button type="button" class="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 lg:hidden" data-sidebar-close aria-label="Tutup menu">${icon('x', { size: 'md' })}</button>
    </div>
    <nav class="flex-1 overflow-y-auto px-3 pb-6" data-sidebar-nav></nav>
  </aside>
  <div class="fixed inset-0 z-40 hidden bg-slate-900/50 data-[open=true]:block lg:hidden" data-sidebar-backdrop data-open="false"></div>`;
}
