/**
 * App shell: sidebar + topbar + area konten.
 * Mengelola: drawer sidebar mobile/tablet, collapse sidebar desktop (D-050), state expand parent
 * menu, menu aktif, breadcrumb.
 */
import { findParentKey } from '../config/navigation.js';
import { lockScroll, on, qs, unlockScroll } from '../core/dom.js';
import { breadcrumb } from '../components/navigation.js';
import { renderSidebarBrand, renderSidebarFooter, renderSidebarNav, sidebarShell } from './sidebar.js';
import { topbarShell, userMenu } from './topbar.js';

const LG = '(min-width: 1024px)';
const COLLAPSE_KEY = 'ydp.sidebar.collapsed';

/** Preferensi tampilan per browser (D-050). Penyimpanan bisa diblokir (mis. iframe GAS) → abaikan. */
function readCollapsed() {
  try {
    return window.localStorage.getItem(COLLAPSE_KEY) === '1';
  } catch {
    return false;
  }
}
function saveCollapsed(value) {
  try {
    window.localStorage.setItem(COLLAPSE_KEY, value ? '1' : '0');
  } catch {
    /* penyimpanan tidak tersedia – preferensi hanya berlaku di sesi ini */
  }
}

export function createAppShell(container) {
  container.innerHTML = `<a href="#main-content" class="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[80] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 ">Lewati ke konten</a>
    ${sidebarShell()}
    <div class="min-h-dvh transition-[padding] duration-200 lg:pl-64" data-content>
      ${topbarShell()}
      <main id="main-content" tabindex="-1" class="min-w-0 px-4 pt-5 pb-10 outline-none sm:px-6 lg:px-8 lg:pt-6" data-page-root></main>
    </div>`;

  const media = window.matchMedia(LG);
  const sidebar = qs('#app-sidebar', container);
  const backdrop = qs('[data-sidebar-backdrop]', container);
  const nav = qs('[data-sidebar-nav]', container);
  const brand = qs('[data-sidebar-brand]', container);
  const footer = qs('[data-sidebar-footer]', container);
  const content = qs('[data-content]', container);
  const toggleBtn = qs('[data-sidebar-toggle]', container);
  const state = { activeKey: null, activeParent: null, expanded: new Set(), collapsed: readCollapsed(), lastUpdated: undefined };
  let drawerOpen = false;

  const isCompact = () => state.collapsed && media.matches;

  function renderNav() {
    const compact = isCompact();
    nav.innerHTML = renderSidebarNav({ ...state, compact });
    brand.innerHTML = renderSidebarBrand({ compact });
    brand.classList.toggle('px-5', !compact);
    brand.classList.toggle('justify-center', compact);
    footer.innerHTML = renderSidebarFooter({ compact, lastUpdated: state.lastUpdated });
  }

  function applyLayout() {
    const compact = isCompact();
    sidebar.classList.toggle('lg:w-20', compact);
    content.classList.toggle('lg:pl-64', !compact);
    content.classList.toggle('lg:pl-20', compact);
    sidebar.dataset.collapsed = String(compact);
    if (media.matches) {
      toggleBtn.setAttribute('aria-label', compact ? 'Lebarkan menu' : 'Ciutkan menu');
      toggleBtn.setAttribute('aria-expanded', String(!compact));
      toggleBtn.setAttribute('aria-controls', 'app-sidebar');
    } else {
      toggleBtn.setAttribute('aria-label', 'Buka menu');
      toggleBtn.setAttribute('aria-expanded', String(drawerOpen));
    }
    renderNav();
  }

  function setDrawer(open) {
    if (drawerOpen === open) return;
    drawerOpen = open;
    sidebar.dataset.open = String(open);
    backdrop.dataset.open = String(open);
    toggleBtn.setAttribute('aria-expanded', String(open));
    if (open) {
      lockScroll();
      qs('a, button', nav)?.focus();
    } else {
      unlockScroll();
    }
  }

  on(container, 'click', '[data-sidebar-toggle]', () => {
    if (media.matches) {
      state.collapsed = !state.collapsed;
      saveCollapsed(state.collapsed);
      applyLayout();
    } else {
      setDrawer(true);
    }
  });
  on(container, 'click', '[data-sidebar-close], [data-sidebar-backdrop]', () => setDrawer(false));
  on(container, 'click', '[data-nav-toggle]', (_e, btn) => {
    const key = btn.dataset.navToggle;
    if (state.expanded.has(key)) state.expanded.delete(key);
    else state.expanded.add(key);
    renderNav();
    qs(`[data-nav-toggle="${CSS.escape(key)}"]`, nav)?.focus();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawerOpen) setDrawer(false);
  });
  media.addEventListener('change', (e) => {
    if (e.matches) setDrawer(false);
    applyLayout();
  });

  applyLayout();

  return {
    pageRoot: qs('[data-page-root]', container),

    /** Dipanggil setiap route berubah. */
    setRoute({ navKey, breadcrumbItems = [] }) {
      state.activeKey = navKey ?? null;
      state.activeParent = navKey ? findParentKey(navKey) : null;
      // Parent submenu aktif selalu expanded (README §5).
      if (state.activeParent) state.expanded.add(state.activeParent);
      renderNav();
      const crumb = breadcrumb(breadcrumbItems);
      qs('[data-breadcrumb]', container).innerHTML = crumb;
      qs('[data-breadcrumb-mobile]', container).innerHTML = crumb;
      setDrawer(false);
    },

    /** D-130: iso string | null. */
    setLastUpdated(value) {
      state.lastUpdated = value;
      footer.innerHTML = renderSidebarFooter({ compact: isCompact(), lastUpdated: value });
    },

    setUser(result) {
      qs('[data-user-menu]', container).innerHTML = userMenu(result);
    },
  };
}
