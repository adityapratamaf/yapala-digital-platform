/**
 * Behavior UI global yang dipasang sekali di document (event delegation):
 * - dropdown buka/tutup, klik di luar, Esc
 * - counter karakter textarea/input ("88 / 250")
 * - panel filter mobile/tablet (D-011)
 * - tooltip / ikon info (D-079)
 */
import { lockScroll, on, qsa, unlockScroll } from '../core/dom.js';
import { updateCounter } from './form.js';
import { closePanel, initCustomSelects } from './custom-select.js';
import { initTooltips } from './tooltip.js';

const LG_QUERY = '(min-width: 1024px)';

/** Dropdown yang sedang terbuka: { menu, triggerEl } */
let openMenu = null;

function closeAllDropdowns(except) {
  qsa('[data-dropdown-menu]:not(.hidden)').forEach((menu) => {
    if (menu === except) return;
    menu.classList.add('hidden');
    menu.style.cssText = '';
    menu.closest('[data-dropdown]')?.querySelector('[data-dropdown-trigger] button, [data-dropdown-trigger] a')?.setAttribute('aria-expanded', 'false');
  });
}

/**
 * Posisikan menu dengan position: fixed agar tidak terpotong container ber-overflow
 * (mis. tabel dengan scroll horizontal). Membuka ke atas bila ruang di bawah tidak cukup.
 */
function positionMenu(menu, triggerEl) {
  const rect = triggerEl.getBoundingClientRect();
  const alignRight = menu.classList.contains('right-0');
  menu.style.position = 'fixed';
  menu.style.marginTop = '0';
  menu.style.visibility = 'hidden';
  menu.classList.remove('hidden');
  const { width, height } = menu.getBoundingClientRect();
  const gap = 8;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let left;
  let top;
  if (menu.dataset.placement === 'right') {
    // Flyout di kanan tombol (mis. submenu sidebar saat collapse).
    left = Math.min(rect.right + gap, vw - width - gap);
    top = Math.min(rect.top, vh - height - gap);
  } else {
    left = alignRight ? rect.right - width : rect.left;
    left = Math.min(Math.max(gap, left), vw - width - gap);
    top = rect.bottom + gap;
    if (top + height > vh - gap && rect.top - gap - height > gap) top = rect.top - gap - height;
  }
  menu.style.left = `${left}px`;
  menu.style.right = 'auto';
  menu.style.top = `${Math.max(gap, top)}px`;
  menu.style.maxHeight = `${vh - 2 * gap}px`;
  menu.style.overflowY = 'auto';
  menu.style.visibility = '';
}

function setFilterOpen(id, open) {
  const panel = document.getElementById(id);
  const backdrop = document.querySelector(`[data-filter-backdrop="${CSS.escape(id)}"]`);
  if (!panel) return;
  const wasOpen = panel.dataset.open === 'true';
  if (wasOpen === open) return;
  panel.dataset.open = String(open);
  if (backdrop) backdrop.dataset.open = String(open);
  qsa(`[data-filter-open="${CSS.escape(id)}"]`).forEach((btn) => btn.setAttribute('aria-expanded', String(open)));
  if (open) lockScroll();
  else unlockScroll();
}

export function closeAllFilterPanels() {
  qsa('[data-filter-root] aside[data-open="true"]').forEach((panel) => setFilterOpen(panel.id, false));
}

export function initUiBehaviors(root = document) {
  // Dropdown select custom (D-052)
  initCustomSelects(root);
  // Tooltip / ikon info (D-079)
  initTooltips(root);
  on(root, 'click', '[data-dropdown-trigger]', () => closePanel());

  // Dropdown
  on(root, 'click', '[data-dropdown-trigger]', (_event, trigger) => {
    const menu = trigger.closest('[data-dropdown]')?.querySelector('[data-dropdown-menu]');
    if (!menu) return;
    const willOpen = menu.classList.contains('hidden');
    closeAllDropdowns(willOpen ? null : undefined);
    const triggerEl = trigger.querySelector('button, a') ?? trigger;
    openMenu = willOpen ? { menu, triggerEl } : null;
    if (willOpen) positionMenu(menu, triggerEl);
    triggerEl.setAttribute('aria-expanded', String(willOpen));
  });
  // Menu memakai position: fixed → saat scroll/resize posisinya diperbarui mengikuti tombol pemicu.
  // Menu ditutup hanya bila tombol pemicu sudah keluar dari layar.
  const reposition = (e) => {
    if (!openMenu) return;
    if (e?.target instanceof Element && e.target.closest('[data-dropdown-menu]')) return;
    const { menu, triggerEl } = openMenu;
    if (menu.classList.contains('hidden') || !document.body.contains(triggerEl)) {
      openMenu = null;
      return;
    }
    const r = triggerEl.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) {
      closeAllDropdowns();
      openMenu = null;
      return;
    }
    positionMenu(menu, triggerEl);
  };
  window.addEventListener('resize', reposition);
  window.addEventListener('scroll', reposition, true);
  on(root, 'click', '[data-dropdown-menu] [role="menuitem"]', () => closeAllDropdowns());
  // Klik di luar dropdown menutup semua menu. Klik pada trigger ditangani listener di atas
  // (listener ini berada di elemen yang sama, sehingga stopPropagation tidak berlaku).
  root.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('[data-dropdown-menu], [data-dropdown-trigger]')) return;
    closeAllDropdowns();
  });

  // Counter karakter
  on(root, 'input', '[data-counter-source]', (_event, control) => updateCounter(control));

  // Panel filter
  on(root, 'click', '[data-filter-open]', (_event, btn) => setFilterOpen(btn.dataset.filterOpen, true));
  on(root, 'click', '[data-filter-close]', (_event, btn) => setFilterOpen(btn.dataset.filterClose, false));

  root.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    closeAllDropdowns();
    closeAllFilterPanels();
  });

  // Saat layar melebar ke desktop, panel filter kembali menjadi panel statis.
  window.matchMedia(LG_QUERY).addEventListener('change', (event) => {
    if (event.matches) closeAllFilterPanels();
  });
}
