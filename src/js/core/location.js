/**
 * Location adapter (D-022).
 *
 * Router tidak membaca window.location secara langsung, melainkan melalui adapter ini.
 * - Lokal / static hosting: hashLocationAdapter (window.location.hash).
 * - Google Apps Script: web app berjalan di iframe, sehingga address bar tidak mengikuti
 *   hash. Pada tahap deploy/backend, adapter ini dapat diganti dengan implementasi yang
 *   menyinkronkan state ke google.script.history / google.script.url tanpa mengubah router.
 *
 * Kontrak adapter:
 *   current()          → { path, query }
 *   push(path, query)  → navigasi dan tambah riwayat
 *   replace(path, query)
 *   subscribe(fn)      → fn({ path, query }) setiap lokasi berubah; mengembalikan unsubscribe
 *   href(path, query)  → string untuk atribut href
 */
import { buildHash, parseHash } from './query.js';

export function createHashLocationAdapter(win = window) {
  return {
    current() {
      return parseHash(win.location.hash);
    },
    push(path, query) {
      const next = buildHash(path, query);
      if (win.location.hash === next) {
        // hashchange tidak terpicu bila hash sama; paksa render ulang.
        win.dispatchEvent(new HashChangeEvent('hashchange'));
      } else {
        win.location.hash = next;
      }
    },
    replace(path, query) {
      const url = new URL(win.location.href);
      url.hash = buildHash(path, query);
      win.history.replaceState(win.history.state, '', url);
      win.dispatchEvent(new HashChangeEvent('hashchange'));
    },
    subscribe(fn) {
      const handler = () => fn(parseHash(win.location.hash));
      win.addEventListener('hashchange', handler);
      return () => win.removeEventListener('hashchange', handler);
    },
    href(path, query) {
      return buildHash(path, query);
    },
  };
}

/** Adapter in-memory untuk unit test (tanpa window). */
export function createMemoryLocationAdapter(initialHash = '#/') {
  let state = parseHash(initialHash);
  const subscribers = new Set();
  const notify = () => subscribers.forEach((fn) => fn(state));
  return {
    current: () => state,
    push(path, query = {}) {
      state = parseHash(buildHash(path, query));
      notify();
    },
    replace(path, query = {}) {
      state = parseHash(buildHash(path, query));
      notify();
    },
    subscribe(fn) {
      subscribers.add(fn);
      return () => subscribers.delete(fn);
    },
    href: (path, query) => buildHash(path, query),
  };
}
