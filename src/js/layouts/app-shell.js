/**
 * App shell: sidebar + topbar + area konten.
 * Mengelola: drawer sidebar mobile/tablet, state expand parent menu, menu aktif, breadcrumb.
 */
import { findParentKey } from '../config/navigation.js';
import { lockScroll, on, qs, unlockScroll } from '../core/dom.js';
import { breadcrumb } from '../components/navigation.js';
import { renderSidebarNav, sidebarShell } from './sidebar.js';
import { topbarShell, userMenu } from './topbar.js';

export function createAppShell(container) {
  container.innerHTML = `<a href="#main-content" class="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[80] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow">Lewati ke konten</a>
    ${sidebarShell()}
    <div class="min-h-dvh lg:pl-64">
      ${topbarShell()}
      <main id="main-content" tabindex="-1" class="min-w-0 px-4 pt-4 pb-10 outline-none sm:px-6 lg:px-8 lg:pt-2" data-page-root></main>
    </div>`;

  const sidebar = qs('#app-sidebar', container);
  const backdrop = qs('[data-sidebar-backdrop]', container);
  const nav = qs('[data-sidebar-nav]', container);
  const openBtn = qs('[data-sidebar-open]', container);
  const state = { activeKey: null, activeParent: null, expanded: new Set() };
  let drawerOpen = false;

  function renderNav() {
    nav.innerHTML = renderSidebarNav(state);
  }

  function setDrawer(open) {
    if (drawerOpen === open) return;
    drawerOpen = open;
    sidebar.dataset.open = String(open);
    backdrop.dataset.open = String(open);
    openBtn.setAttribute('aria-expanded', String(open));
    if (open) {
      lockScroll();
      qs('a, button', nav)?.focus();
    } else {
      unlockScroll();
    }
  }

  on(container, 'click', '[data-sidebar-open]', () => setDrawer(true));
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
  window.matchMedia('(min-width: 1024px)').addEventListener('change', (e) => e.matches && setDrawer(false));

  renderNav();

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

    setUser(result) {
      qs('[data-user-menu]', container).innerHTML = userMenu(result);
    },
  };
}
