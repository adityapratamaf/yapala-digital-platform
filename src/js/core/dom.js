/**
 * Helper DOM dan templating aman.
 * Semua teks dinamis (terutama data dari service/backend) WAJIB melewati escapeHtml
 * sebelum disisipkan ke template string untuk mencegah XSS.
 */

const ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"']/g, (ch) => ESCAPE_MAP[ch]);
}

/** Gabungkan class name, abaikan nilai falsy. */
export function cx(...parts) {
  return parts.flat().filter(Boolean).join(' ');
}

/** Ubah object menjadi atribut HTML yang sudah di-escape. true → atribut boolean. */
export function attrs(map = {}) {
  return Object.entries(map)
    .filter(([, v]) => v !== false && v !== null && v !== undefined)
    .map(([k, v]) => (v === true ? ` ${k}` : ` ${k}="${escapeHtml(v)}"`))
    .join('');
}

export function qs(selector, root = document) {
  return root.querySelector(selector);
}

export function qsa(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

/**
 * Event delegation. Mengembalikan fungsi untuk melepas listener.
 * handler(event, matchedElement)
 */
export function on(root, type, selector, handler, options) {
  const listener = (event) => {
    const target = event.target instanceof Element ? event.target.closest(selector) : null;
    if (target && root.contains(target)) handler(event, target);
  };
  root.addEventListener(type, listener, options);
  return () => root.removeEventListener(type, listener, options);
}

/** Buat elemen dari string HTML (satu root). */
export function createFromHtml(html) {
  const template = document.createElement('template');
  template.innerHTML = html.trim();
  return template.content.firstElementChild;
}

let scrollLockCount = 0;
export function lockScroll() {
  scrollLockCount += 1;
  document.body.classList.add('scroll-locked');
}
export function unlockScroll() {
  scrollLockCount = Math.max(0, scrollLockCount - 1);
  if (scrollLockCount === 0) document.body.classList.remove('scroll-locked');
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Jebak fokus keyboard di dalam container (modal/drawer). */
export function trapFocus(container) {
  const handler = (event) => {
    if (event.key !== 'Tab') return;
    const items = qsa(FOCUSABLE, container).filter((el) => el.offsetParent !== null);
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };
  container.addEventListener('keydown', handler);
  return () => container.removeEventListener('keydown', handler);
}

export function focusFirst(container) {
  const el = qs('[data-autofocus]', container) || qs(FOCUSABLE, container);
  el?.focus();
}
