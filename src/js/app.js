/**
 * Bootstrap aplikasi YAPALA Digital Platform.
 */
import '../styles/main.css';
// D-005: Inter di-bundle lokal; hanya subset latin dan weight yang dipakai (ukuran file GAS).
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';

import { appConfig } from './config/app.config.js';
import { createHashLocationAdapter } from './core/location.js';
import { initUiBehaviors } from './components/behaviors.js';
import { errorState, loadingState } from './components/states.js';
import { createAppShell } from './layouts/app-shell.js';
import { createRouter } from './router.js';
import { notFoundRoute, redirects, routes } from './routes.js';
import { currentUserService } from './services/platform/current-user.service.js';
import { lastUpdatedService } from './services/platform/last-updated.service.js';

function routeHref(path) {
  return path ? `#${path}` : undefined;
}

function start() {
  const shell = createAppShell(document.getElementById('app'));
  initUiBehaviors(document);

  const router = createRouter({
    location: createHashLocationAdapter(window),
    routes,
    notFound: notFoundRoute,
    redirects,
  });

  let active = { path: null, page: null, cleanup: null };

  // D-130: "Terakhir Pembaharuan" di sidebar – dimuat saat aplikasi dibuka dan setiap pindah halaman
  // (di latar belakang; tidak menahan render halaman).
  let lastUpdatedReq = 0;
  function refreshLastUpdated() {
    const id = ++lastUpdatedReq;
    lastUpdatedService.get().then((res) => {
      if (id === lastUpdatedReq) shell.setLastUpdated(res.success ? res.data.last_updated_at : null);
    });
  }
  let renderToken = 0;

  async function resolvePage(route) {
    if (route.page) return route.page;
    const mod = await route.load();
    route.page = mod.default;
    return route.page;
  }

  router.onChange(async ({ route, path, query }) => {
    const token = ++renderToken;
    const ctx = { route, path, query, router };

    // Perubahan query pada halaman yang sama (filter, pagination) → update tanpa render ulang
    // bila halaman mendukungnya, agar posisi scroll dan state lokal tetap terjaga.
    if (active.path === path && active.page?.update) {
      active.page.update(shell.pageRoot, ctx);
      return;
    }

    active.cleanup?.();
    active = { path, page: null, cleanup: null };

    shell.setRoute({
      navKey: route.navKey,
      breadcrumbItems: route.breadcrumb.map((item, i, arr) => ({
        label: item.label,
        href: i < arr.length - 1 ? routeHref(item.path) : undefined,
      })),
    });
    document.title = `${route.title} – ${appConfig.appName}`;
    refreshLastUpdated();

    let page;
    try {
      if (!route.page) shell.pageRoot.innerHTML = loadingState({ label: 'Memuat halaman…' });
      page = await resolvePage(route);
    } catch (error) {
      console.error('[app] Gagal memuat halaman:', error);
      shell.pageRoot.innerHTML = errorState({ title: 'Halaman gagal dimuat', retryAction: null });
      return;
    }
    if (token !== renderToken) return; // sudah pindah halaman lagi

    shell.pageRoot.innerHTML = page.render(ctx);
    active.page = page;
    active.cleanup = page.mount?.(shell.pageRoot, ctx) ?? null;
    window.scrollTo({ top: 0 });
    shell.pageRoot.focus({ preventScroll: true });
  });

  router.start();

  currentUserService.get().then((res) => {
    shell.setUser(res.success ? { user: res.data } : { error: true });
  });
}

start();
