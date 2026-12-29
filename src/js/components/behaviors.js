/**
 * Behavior UI global yang dipasang sekali di document (event delegation):
 * - dropdown buka/tutup, klik di luar, Esc
 * - counter karakter textarea/input ("88 / 250")
 * - panel filter mobile/tablet (D-011)
 */
import { lockScroll, on, qsa, unlockScroll } from '../core/dom.js';
import { updateCounter } from './form.js';

const LG_QUERY = '(min-width: 1024px)';

function closeAllDropdowns(except) {
  qsa('[data-dropdown-menu]:not(.hidden)').forEach((menu) => {
    if (menu === except) return;
    menu.classList.add('hidden');
    menu.closest('[data-dropdown]')?.querySelector('[data-dropdown-trigger] button, [data-dropdown-trigger] a')?.setAttribute('aria-expanded', 'false');
  });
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
  // Dropdown
  on(root, 'click', '[data-dropdown-trigger]', (_event, trigger) => {
    const menu = trigger.closest('[data-dropdown]')?.querySelector('[data-dropdown-menu]');
    if (!menu) return;
    const willOpen = menu.classList.contains('hidden');
    closeAllDropdowns(menu);
    menu.classList.toggle('hidden', !willOpen);
    trigger.querySelector('button, a')?.setAttribute('aria-expanded', String(willOpen));
  });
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
