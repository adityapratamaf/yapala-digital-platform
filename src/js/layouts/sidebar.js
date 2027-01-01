/**
 * Sidebar (D-002, D-010, D-049, D-050):
 * - Tampilan: latar putih, menu aktif = pill orange.
 * - ≥ 1024 px : fixed di kiri; dapat di-collapse menjadi ikon saja (tombol ☰ di topbar, D-050).
 *               Saat collapse, ikon parent (Logistik) membuka flyout submenu; ikon lain diberi tooltip.
 * - < 1024 px : drawer overlay penuh dari tombol ☰ (tidak ada mode collapse).
 * - Parent "Logistik" dapat expand/collapse; saat submenu aktif, parent ditandai dan otomatis expanded.
 * Isi menu tetap mengikuti config/navigation.js.
 */
import { navigation } from '../config/navigation.js';
import { cx, escapeHtml } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { formatDateTime } from '../core/utils.js';
import { dropdown } from '../components/dropdown.js';
import { brandBlock, logoMark } from './brand.js';

const ITEM_BASE = 'flex w-full items-center gap-3 rounded-xl px-3.5 text-[15px] font-semibold transition-colors';
const ICON_ITEM = 'mx-auto flex h-11 w-11 items-center justify-center rounded-xl transition-colors';

/* ---------- mode penuh ---------- */

function fullItem(item, { activeKey, activeParent, expanded }) {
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
                isActive ? 'bg-primary-500 font-semibold text-white ' : 'text-slate-800 hover:bg-slate-100',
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
      isActive ? 'bg-primary-500 text-white ' : 'text-slate-900 hover:bg-slate-100',
    )}">
      ${icon(item.icon, { size: 'md' })}
      <span>${escapeHtml(item.label)}</span>
    </a>
  </li>`;
}

/* ---------- mode ikon saja (collapse) ---------- */

function iconItem(item, { activeKey, activeParent }) {
  if (item.comingSoon) {
    return `<li><span class="${cx(ICON_ITEM, 'cursor-not-allowed text-slate-300')}" aria-disabled="true" aria-label="${escapeHtml(item.label)} (segera)" title="${escapeHtml(item.label)} – segera">${icon(item.icon, { size: 'md' })}</span></li>`;
  }

  if (item.children) {
    const isActiveParent = activeParent === item.key;
    return `<li class="flex justify-center">${dropdown({
      label: item.label,
      placement: 'right',
      menuClassName: 'w-56',
      trigger: `<button type="button" data-nav-flyout="${escapeHtml(item.key)}" aria-label="${escapeHtml(item.label)}" title="${escapeHtml(item.label)}" class="${cx(
 ICON_ITEM,
        isActiveParent ? 'bg-primary-500 text-white ' : 'text-slate-900 hover:bg-slate-100',
      )}">${icon(item.icon, { size: 'md' })}</button>`,
      content: `<p class="px-3 pt-1.5 pb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">${escapeHtml(item.label)}</p>`,
      items: item.children.map((child) => ({
        label: child.label,
        icon: child.icon,
        href: `#${child.path}`,
        active: child.key === activeKey,
        attributes: { 'data-nav-key': child.key },
      })),
    })}</li>`;
  }

  const isActive = item.key === activeKey;
  return `<li><a href="#${escapeHtml(item.path)}" data-nav-key="${escapeHtml(item.key)}" ${isActive ? 'aria-current="page"' : ''} aria-label="${escapeHtml(item.label)}" title="${escapeHtml(item.label)}" class="${cx(
 ICON_ITEM,
    isActive ? 'bg-primary-500 text-white ' : 'text-slate-900 hover:bg-slate-100',
  )}">${icon(item.icon, { size: 'md' })}</a></li>`;
}

/** state: { activeKey, activeParent, expanded:Set, compact:boolean } */
export function renderSidebarNav(state) {
  const render = state.compact ? iconItem : fullItem;
  return `<ul class="space-y-1.5">${navigation.map((item) => render(item, state)).join('')}</ul>`;
}

export function renderSidebarBrand({ compact }) {
  if (compact) {
    return `<a href="#/dashboard" class="mx-auto" aria-label="YAPALA Digital Platform – ke Dashboard" title="YAPALA Digital Platform">${logoMark({ size: 36 })}</a>`;
  }
  return `${brandBlock()}
    <button type="button" class="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 lg:hidden" data-sidebar-close aria-label="Tutup menu">${icon('x', { size: 'md' })}</button>`;
}

/**
 * Kaki sidebar (D-130): kartu "Terakhir Pembaharuan" + hak cipta & partner.
 * Disembunyikan saat sidebar diciutkan (ikon saja); tampil di drawer HP.
 * lastUpdated: undefined (memuat) | null (belum ada data / gagal) | ISO string.
 */
export function renderSidebarFooter({ compact, lastUpdated }) {
  if (compact) return '';
  const value = lastUpdated === undefined ? '<span class="inline-block h-3 w-28 animate-pulse rounded bg-slate-200"></span>' : escapeHtml(lastUpdated ? formatDateTime(lastUpdated) : '-');
  return `<div class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5" data-last-updated>
      <p class="flex items-center gap-1.5 text-xs font-semibold text-slate-700">${icon('rotate-cw', { size: 'xs' })}Terakhir Pembaharuan</p>
      <p class="mt-1 text-xs text-slate-600" data-last-updated-value>${value}</p>
    </div>
    <p class="mt-3 px-1 text-left text-[11px] leading-snug font-medium text-slate-500">YAPERA PECINTA ALAM © 2026</p>
    <p class="px-1 text-left text-[10px] leading-snug text-slate-400">Digital Experience in Partnership with Mediaine</p>`;
}

/*
 * Catatan: di ≥ 1024 px sidebar memakai `lg:translate-none` (bukan translate-x-0) karena properti
 * translate membuat elemen position: fixed di dalamnya (flyout) diposisikan relatif ke sidebar.
 */
export function sidebarShell() {
  return `<aside id="app-sidebar" aria-label="Navigasi utama" data-open="false"
    class="fixed inset-y-0 left-0 z-50 flex w-64 -translate-x-full flex-col overflow-hidden border-r border-slate-200 bg-white transition-[translate,width] duration-200 data-[open=true]:translate-x-0 lg:z-30 lg:translate-none">
    <div class="flex h-[88px] shrink-0 items-center justify-between px-5" data-sidebar-brand></div>
    <nav class="flex-1 overflow-x-hidden overflow-y-auto px-3 pb-6" data-sidebar-nav></nav>
    <div class="shrink-0 px-3 pb-4" data-sidebar-footer></div>
  </aside>
  <div class="fixed inset-0 z-40 hidden bg-slate-900/50 data-[open=true]:block lg:hidden" data-sidebar-backdrop data-open="false"></div>`;
}
