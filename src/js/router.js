/**
 * Hash router (D-004) di atas location adapter (D-022).
 *
 * Definisi route:
 *   {
 *     path: '/logistik/inventaris',     // path tanpa query
 *     title: 'Inventaris',              // judul halaman
 *     breadcrumb: [{ label, path? }],  // hierarki, mis. Logistik / Inventaris
 *     navKey: 'logistik.inventaris',    // menu yang ditandai aktif di sidebar
 *     page: { render(ctx), mount?(root, ctx) → cleanup? }
 *   }
 * Identifier halaman detail dibawa lewat query, mis. ?id=EQP-001.
 */

export function createRouter({ location, routes, notFound, redirects = {} }) {
  const table = new Map(routes.map((route) => [route.path, route]));
  const listeners = new Set();
  let current = null;
  let unsubscribe = null;

  function resolve({ path, query }) {
    if (redirects[path]) return { redirect: redirects[path], query };
    const route = table.get(path);
    return { route: route || notFound, path, query, matched: Boolean(route) };
  }

  function handle(loc) {
    const result = resolve(loc);
    if (result.redirect) {
      location.replace(result.redirect, result.query);
      return;
    }
    current = result;
    listeners.forEach((fn) => fn(result));
  }

  return {
    start() {
      unsubscribe = location.subscribe(handle);
      handle(location.current());
    },
    stop() {
      unsubscribe?.();
    },
    navigate(path, query = {}) {
      location.push(path, query);
    },
    replace(path, query = {}) {
      location.replace(path, query);
    },
    /** Perbarui query halaman yang sama (mis. filter/pagination) tanpa menambah banyak riwayat. */
    updateQuery(patch, { replace = true } = {}) {
      const base = current ?? resolve(location.current());
      const next = { ...base.query, ...patch };
      Object.keys(next).forEach((k) => (next[k] === undefined || next[k] === null || next[k] === '') && delete next[k]);
      if (replace) location.replace(base.path, next);
      else location.push(base.path, next);
    },
    href(path, query) {
      return location.href(path, query);
    },
    current() {
      return current;
    },
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    hasRoute(path) {
      return table.has(path);
    },
  };
}
