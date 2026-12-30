/**
 * Tooltip / ikon info (D-079).
 *
 * Pemakaian:
 *   infoTip({ text: 'Berjalan termasuk yang terlambat.' })   → ikon "i" kecil dengan keterangan
 *   `<button ${tooltipAttrs('Simpan perubahan')}>…</button>` → tooltip pada elemen apa pun
 *
 * Perilaku (dipasang sekali lewat initTooltips di behaviors.js, event delegation):
 * - Desktop: muncul saat hover atau fokus keyboard, hilang saat kursor/fokus keluar.
 * - Layar sentuh: ketuk untuk menampilkan, ketuk di luar / Esc untuk menutup.
 * - Panel tunggal ber-position: fixed di <body> → tidak terpotong container ber-overflow
 *   (tabel, panel filter, modal). Tampil di atas pemicu; di bawah bila ruang atas tidak cukup.
 * - Aksesibilitas: pemicu berupa <button>, teks juga ada di aria-label; saat tampil,
 *   pemicu diberi aria-describedby ke panel role="tooltip".
 * Ikon info di dalam <label> checkbox tidak ikut mencentang checkbox.
 */
import { attrs, cx } from '../core/dom.js';
import { icon } from '../core/icons.js';

const PANEL_ID = 'ydp-tooltip';

/** Atribut yang menjadikan elemen apa pun sebagai pemicu tooltip. */
export function tooltipAttrs(text) {
  return attrs({ 'data-tooltip': text });
}

/**
 * Ikon info "i" dengan keterangan.
 * @param {{ text: string, label?: string, size?: 'xs'|'sm', className?: string }} options
 *   label – nama singkat untuk pembaca layar (default "Informasi").
 */
export function infoTip({ text, label = 'Informasi', size = 'xs', className } = {}) {
  const box = size === 'sm' ? 'h-6 w-6' : 'h-5 w-5';
  return `<button type="button" data-tooltip-only${attrs({ 'data-tooltip': text, 'aria-label': `${label}: ${text}` })} class="${cx(
    'inline-flex shrink-0 items-center justify-center rounded-full align-middle text-slate-400 transition-colors hover:text-primary-600 focus-visible:text-primary-600 focus-visible:outline-2 focus-visible:outline-primary-500',
    box,
    className,
  )}">${icon('info', { size: size === 'sm' ? 'sm' : 14 })}</button>`;
}

/* ---------- behavior ---------- */

let panel = null;
let current = null;

function getPanel() {
  if (!panel || !document.body.contains(panel)) {
    panel = document.createElement('div');
    panel.id = PANEL_ID;
    panel.setAttribute('role', 'tooltip');
    panel.className = 'pointer-events-none fixed z-[80] hidden max-w-64 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs leading-snug text-white';
    document.body.appendChild(panel);
  }
  return panel;
}

function position(trigger) {
  const p = getPanel();
  const r = trigger.getBoundingClientRect();
  const gap = 8;
  p.style.visibility = 'hidden';
  p.classList.remove('hidden');
  const { width, height } = p.getBoundingClientRect();
  let top = r.top - height - gap;
  if (top < gap) top = r.bottom + gap; // tidak muat di atas → tampil di bawah
  const left = Math.min(Math.max(gap, r.left + r.width / 2 - width / 2), window.innerWidth - width - gap);
  p.style.top = `${top}px`;
  p.style.left = `${left}px`;
  p.style.visibility = '';
}

export function showTooltip(trigger) {
  const text = trigger?.getAttribute('data-tooltip');
  if (!text) return;
  if (current && current !== trigger) hideTooltip();
  current = trigger;
  getPanel().textContent = text;
  trigger.setAttribute('aria-describedby', PANEL_ID);
  position(trigger);
}

export function hideTooltip() {
  if (!current) return;
  current.removeAttribute('aria-describedby');
  current = null;
  panel?.classList.add('hidden');
}

const triggerOf = (event) => (event.target instanceof Element ? event.target.closest('[data-tooltip]') : null);

export function initTooltips(root = document) {
  root.addEventListener('pointerover', (event) => {
    if (event.pointerType !== 'mouse') return;
    const t = triggerOf(event);
    if (t) showTooltip(t);
  });
  root.addEventListener('pointerout', (event) => {
    if (event.pointerType !== 'mouse') return;
    const t = triggerOf(event);
    if (t && t === current && !t.contains(event.relatedTarget)) hideTooltip();
  });
  root.addEventListener('focusin', (event) => {
    const t = triggerOf(event);
    if (t) showTooltip(t);
  });
  root.addEventListener('focusout', (event) => {
    if (triggerOf(event) === current) hideTooltip();
  });
  // Sentuh / klik: buka-tutup. Ikon info di dalam <label> tidak boleh mencentang checkbox.
  root.addEventListener('click', (event) => {
    const t = triggerOf(event);
    if (!t) {
      hideTooltip();
      return;
    }
    // Ikon info murni (infoTip) tidak punya aksi lain → cegah efek bawaan (mis. mencentang checkbox di <label>).
    if (t.hasAttribute('data-tooltip-only')) event.preventDefault();
    if (current === t && event.pointerType !== 'mouse') hideTooltip();
    else showTooltip(t);
  });
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') hideTooltip();
  });
  window.addEventListener('scroll', () => hideTooltip(), true);
  window.addEventListener('resize', () => hideTooltip());
}

