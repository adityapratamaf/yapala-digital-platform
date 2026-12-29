/**
 * Modal, confirmation dialog, dan drawer.
 * - Esc / klik backdrop menutup (kecuali dismissible: false).
 * - Fokus dijebak di dalam panel dan dikembalikan ke elemen pemicu saat ditutup.
 * - Ukuran menyesuaikan viewport (PRD §6.3): modal menjadi full-width di mobile.
 */
import { createFromHtml, escapeHtml, focusFirst, lockScroll, trapFocus, unlockScroll } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { button } from './button.js';

let overlayRoot = null;
function getOverlayRoot() {
  if (!overlayRoot || !document.body.contains(overlayRoot)) {
    overlayRoot = document.createElement('div');
    overlayRoot.id = 'overlay-root';
    document.body.appendChild(overlayRoot);
  }
  return overlayRoot;
}

let idCounter = 0;

function openOverlay({ panelHtml, wrapperClass, dismissible = true, onClose, labelledBy }) {
  const previousFocus = document.activeElement;
  const el = createFromHtml(`<div class="fixed inset-0 z-[60] flex ${wrapperClass}" role="dialog" aria-modal="true" aria-labelledby="${labelledBy}">
    <div class="absolute inset-0 animate-fade-in bg-slate-900/45" data-overlay-backdrop></div>
    ${panelHtml}
  </div>`);
  getOverlayRoot().appendChild(el);
  lockScroll();
  const releaseTrap = trapFocus(el);
  let closed = false;

  function close(result) {
    if (closed) return;
    closed = true;
    releaseTrap();
    document.removeEventListener('keydown', onKey);
    el.remove();
    unlockScroll();
    if (previousFocus instanceof HTMLElement) previousFocus.focus();
    onClose?.(result);
  }

  function onKey(event) {
    if (event.key === 'Escape' && dismissible) {
      event.stopPropagation();
      close(undefined);
    }
  }

  document.addEventListener('keydown', onKey);
  el.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (target.closest('[data-overlay-close]') || (dismissible && target.hasAttribute('data-overlay-backdrop'))) close(undefined);
  });
  requestAnimationFrame(() => focusFirst(el.querySelector('[data-overlay-panel]')));
  return { el, close };
}

const MODAL_SIZES = { sm: 'sm:max-w-md', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl' };

/**
 * @returns {{ el: HTMLElement, close: (result?) => void }}
 */
export function openModal({ title, body = '', footer = '', size = 'md', dismissible = true, onClose } = {}) {
  idCounter += 1;
  const titleId = `modal-title-${idCounter}`;
  const panelHtml = `<div data-overlay-panel class="relative mt-auto flex max-h-[92dvh] w-full animate-slide-in-up flex-col rounded-t-2xl bg-white shadow-(--shadow-overlay) sm:m-auto sm:max-h-[85dvh] sm:animate-fade-in sm:rounded-2xl ${MODAL_SIZES[size] ?? MODAL_SIZES.md}">
    <div class="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
      <h2 id="${titleId}" class="text-lg font-semibold text-slate-900">${escapeHtml(title)}</h2>
      ${dismissible ? `<button type="button" class="-mr-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100" data-overlay-close aria-label="Tutup">${icon('x', { size: 'md' })}</button>` : ''}
    </div>
    <div class="flex-1 overflow-y-auto px-5 py-4 text-sm text-slate-700" data-overlay-body>${body}</div>
    ${footer ? `<div class="flex flex-col-reverse gap-2 border-t border-slate-100 px-5 py-4 sm:flex-row sm:justify-end" data-overlay-footer>${footer}</div>` : ''}
  </div>`;
  return openOverlay({ panelHtml, wrapperClass: 'items-end sm:items-center sm:p-4', dismissible, onClose, labelledBy: titleId });
}

/**
 * Dialog konfirmasi untuk tindakan destruktif / perubahan status penting (module-logistik §10.1).
 * @returns {Promise<boolean>}
 */
export function confirmDialog({ title = 'Konfirmasi', message = '', confirmLabel = 'Ya, Lanjutkan', cancelLabel = 'Batal', tone = 'primary' } = {}) {
  return new Promise((resolve) => {
    const footer = [
      button({ label: cancelLabel, variant: 'secondary', attributes: { 'data-overlay-close': '' } }),
      button({ label: confirmLabel, variant: tone === 'danger' ? 'danger-solid' : 'primary', attributes: { 'data-confirm': '', 'data-autofocus': '' } }),
    ].join('');
    const iconHtml =
      tone === 'danger'
        ? `<span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">${icon('triangle-alert', { size: 'md' })}</span>`
        : `<span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-50 text-primary-600">${icon('circle-alert', { size: 'md' })}</span>`;
    let confirmed = false;
    const modal = openModal({
      title,
      size: 'sm',
      body: `<div class="flex gap-4">${iconHtml}<p class="pt-2 leading-relaxed">${escapeHtml(message)}</p></div>`,
      footer,
      onClose: () => resolve(confirmed),
    });
    modal.el.querySelector('[data-confirm]').addEventListener('click', () => {
      confirmed = true;
      modal.close(true);
    });
  });
}

const DRAWER_SIDES = {
  right: { wrapper: 'justify-end', panel: 'h-full w-full max-w-md animate-slide-in-right' },
  left: { wrapper: 'justify-start', panel: 'h-full w-full max-w-md animate-slide-in-left' },
  bottom: { wrapper: 'items-end', panel: 'max-h-[85dvh] w-full animate-slide-in-up rounded-t-2xl' },
};

export function openDrawer({ title, body = '', footer = '', side = 'right', onClose } = {}) {
  idCounter += 1;
  const titleId = `drawer-title-${idCounter}`;
  const conf = DRAWER_SIDES[side] ?? DRAWER_SIDES.right;
  const panelHtml = `<div data-overlay-panel class="relative flex flex-col bg-white shadow-(--shadow-overlay) ${conf.panel}">
    <div class="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-4">
      <h2 id="${titleId}" class="text-lg font-semibold text-slate-900">${escapeHtml(title)}</h2>
      <button type="button" class="-mr-2 flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100" data-overlay-close aria-label="Tutup">${icon('x', { size: 'md' })}</button>
    </div>
    <div class="flex-1 overflow-y-auto px-5 py-4 text-sm text-slate-700" data-overlay-body>${body}</div>
    ${footer ? `<div class="flex gap-2 border-t border-slate-100 px-5 py-4">${footer}</div>` : ''}
  </div>`;
  return openOverlay({ panelHtml, wrapperClass: conf.wrapper, onClose, labelledBy: titleId });
}
