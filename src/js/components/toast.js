/**
 * Toast notifikasi singkat (success / error / warning / info).
 * Dipakai untuk umpan balik hasil aksi; bukan fitur notifikasi (bell) di navbar.
 */
import { createFromHtml, escapeHtml } from '../core/dom.js';
import { icon } from '../core/icons.js';

const TYPES = {
  success: { icon: 'circle-check', tone: 'text-emerald-600', bar: 'bg-emerald-500' },
  error: { icon: 'circle-x', tone: 'text-red-600', bar: 'bg-red-500' },
  warning: { icon: 'triangle-alert', tone: 'text-amber-600', bar: 'bg-amber-500' },
  info: { icon: 'info', tone: 'text-sky-600', bar: 'bg-sky-500' },
};

let container = null;
function getContainer() {
  if (!container || !document.body.contains(container)) {
    container = createFromHtml(
      '<div id="toast-root" class="pointer-events-none fixed inset-x-0 top-0 z-[70] flex flex-col items-center gap-2 p-4 sm:items-end" aria-live="polite" aria-atomic="false"></div>',
    );
    document.body.appendChild(container);
  }
  return container;
}

export function showToast({ type = 'info', title, message = '', duration = 4000 } = {}) {
  const conf = TYPES[type] ?? TYPES.info;
  const el = createFromHtml(`<div class="pointer-events-auto relative flex w-full max-w-sm animate-toast-in items-start gap-3 overflow-hidden rounded-xl border border-slate-200 bg-white py-3 pr-3 pl-4 shadow-(--shadow-overlay)" role="${type === 'error' ? 'alert' : 'status'}" data-toast="${type}">
    <span class="absolute inset-y-0 left-0 w-1 ${conf.bar}"></span>
    <span class="mt-0.5 ${conf.tone}">${icon(conf.icon, { size: 'md' })}</span>
    <div class="min-w-0 flex-1">
      ${title ? `<p class="text-sm font-semibold text-slate-900">${escapeHtml(title)}</p>` : ''}
      <p class="text-sm text-slate-600">${escapeHtml(message)}</p>
    </div>
    <button type="button" class="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Tutup notifikasi">${icon('x', { size: 'sm' })}</button>
  </div>`);
  const remove = () => el.remove();
  el.querySelector('button').addEventListener('click', remove);
  getContainer().appendChild(el);
  if (duration > 0) setTimeout(remove, duration);
  return remove;
}

export const toast = {
  success: (message, title) => showToast({ type: 'success', message, title }),
  error: (message, title) => showToast({ type: 'error', message, title }),
  warning: (message, title) => showToast({ type: 'warning', message, title }),
  info: (message, title) => showToast({ type: 'info', message, title }),
};
