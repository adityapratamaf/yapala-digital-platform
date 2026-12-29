/**
 * Sidebar (D-002, D-010):
 * - ≥ 1024 px : fixed di kiri.
 * - < 1024 px : drawer overlay, dibuka dari tombol hamburger di topbar.
 * Parent "Logistik" dapat expand/collapse; saat submenu aktif, parent ditandai aktif
 * dan otomatis expanded.
 */
import { navigation } from '../config/navigation.js';
import { cx, escapeHtml } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { brandBlock, sidebarIllustration } from './brand.js';

const ITEM_BASE = 'flex w-full items-center gap-3 rounded-xl px-3.5 text-[15px] font-medium transition-colors';

function topLevelItem(item, { activeKey, activeParent, expanded }) {
  if (item.comingSoon) {
    return `<li>
      <span class="${cx(ITEM_BASE, 'h-11 cursor-not-allowed text-white/45')}" aria-disabled="true" title="${escapeHtml(item.label)} belum tersedia">
        ${icon(item.icon, { size: 'md' })}
        <span class="flex-1">${escapeHtml(item.label)}</span>
        <span class="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-white/70 uppercase">Segera</span>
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
        isActiveParent ? 'bg-primary-500 text-white shadow-md shadow-black/15' : 'text-white/90 hover:bg-white/10 hover:text-white',
      )}">
        ${icon(item.icon, { size: 'md' })}
        <span class="flex-1 text-left">${escapeHtml(item.label)}</span>
        <span class="transition-transform ${isOpen ? 'rotate-180' : ''}">${icon('chevron-down', { size: 'sm' })}</span>
      </button>
      <ul id="${submenuId}" class="${cx('mt-1.5 space-y-1 pl-4', !isOpen && 'hidden')}">
        ${item.children
          .map((child) => {
            const isActive = child.key === activeKey;
            return `<li>
              <a href="#${escapeHtml(child.path)}" data-nav-key="${escapeHtml(child.key)}" ${isActive ? 'aria-current="page"' : ''} class="${cx(
                'flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
                isActive ? 'bg-primary-600/85 text-white' : 'text-white/80 hover:bg-white/10 hover:text-white',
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
      isActive ? 'bg-primary-500 text-white shadow-md shadow-black/15' : 'text-white/90 hover:bg-white/10 hover:text-white',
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
    class="fixed inset-y-0 left-0 z-50 flex w-64 -translate-x-full flex-col overflow-hidden bg-brand-900 transition-transform duration-200 data-[open=true]:translate-x-0 lg:z-30 lg:translate-x-0">
    <div class="relative z-10 flex items-center justify-between px-5 pt-6 pb-6">
      ${brandBlock()}
      <button type="button" class="flex h-9 w-9 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 lg:hidden" data-sidebar-close aria-label="Tutup menu">${icon('x', { size: 'md' })}</button>
    </div>
    <nav class="relative z-10 flex-1 overflow-y-auto px-3 pb-40" data-sidebar-nav></nav>
    ${sidebarIllustration()}
  </aside>
  <div class="fixed inset-0 z-40 hidden bg-slate-900/50 data-[open=true]:block lg:hidden" data-sidebar-backdrop data-open="false"></div>`;
}
