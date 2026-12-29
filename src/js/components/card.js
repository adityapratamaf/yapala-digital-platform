import { cx, escapeHtml } from '../core/dom.js';
import { icon } from '../core/icons.js';

// D-054: tanpa shadow – kartu dibedakan dengan garis tepi.
export const CARD_CLASS = 'rounded-(--radius-card) border border-slate-200 bg-surface-card';

/** Kartu konten dengan judul opsional (ikon + judul + aksi). */
export function card({ title, subtitle, icon: iconName, actions = '', body = '', padded = true, className, bodyClassName } = {}) {
  const header = title
    ? `<div class="flex flex-wrap items-start justify-between gap-3 ${padded ? 'px-4 pt-4 sm:px-5 sm:pt-5' : 'px-4 pt-4'}">
        <div class="flex min-w-0 items-start gap-2.5">
          ${iconName ? `<span class="mt-0.5 text-slate-700">${icon(iconName, { size: 'md' })}</span>` : ''}
          <div class="min-w-0">
            <h2 class="text-base font-semibold text-slate-900">${escapeHtml(title)}</h2>
            ${subtitle ? `<p class="mt-0.5 text-sm text-slate-500">${escapeHtml(subtitle)}</p>` : ''}
          </div>
        </div>
        ${actions ? `<div class="flex shrink-0 items-center gap-2">${actions}</div>` : ''}
      </div>`
    : '';
  return `<section class="${cx(CARD_CLASS, 'min-w-0', className)}">
    ${header}
    <div class="${cx(padded && 'p-4 sm:p-5', title && padded && 'pt-4 sm:pt-4', bodyClassName)}">${body}</div>
  </section>`;
}

const STAT_TONES = {
  primary: 'bg-primary-50 text-primary-500',
  success: 'bg-emerald-50 text-emerald-600',
  warning: 'bg-amber-50 text-amber-600',
  danger: 'bg-red-50 text-red-500',
  info: 'bg-sky-50 text-sky-600',
  brand: 'bg-brand-50 text-brand-600',
};

const DELTA_TONES = {
  success: 'bg-emerald-50 text-emerald-700',
  warning: 'bg-amber-50 text-amber-700',
  danger: 'bg-red-50 text-red-700',
  neutral: 'bg-slate-100 text-slate-600',
};

/**
 * Kartu statistik. Nilai WAJIB berasal dari service, bukan angka hardcoded (PRD §7.1).
 * `delta` opsional; formula perhitungannya ditentukan per menu.
 */
export function statCard({ label, value, icon: iconName = 'package', tone = 'primary', delta, deltaTone = 'neutral', note } = {}) {
  return `<div class="${cx(CARD_CLASS, 'flex min-w-0 flex-col gap-2 p-3 sm:flex-row sm:items-center sm:gap-4 sm:p-5')}">
    <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg sm:h-12 sm:w-12 sm:rounded-xl ${STAT_TONES[tone] ?? STAT_TONES.primary}">${icon(iconName, { size: 'lg' })}</span>
    <div class="min-w-0 flex-1">
      <p class="text-sm leading-snug text-slate-600">${escapeHtml(label)}</p>
      <div class="mt-0.5 flex flex-wrap items-end justify-between gap-2">
        <p class="text-2xl font-bold tracking-tight text-slate-900 sm:text-[1.75rem]">${escapeHtml(value)}</p>
        ${delta ? `<span class="rounded-md px-2 py-0.5 text-xs font-semibold ${DELTA_TONES[deltaTone] ?? DELTA_TONES.neutral}">${escapeHtml(delta)}</span>` : ''}
      </div>
      ${note ? `<p class="mt-1 text-xs text-slate-500">${escapeHtml(note)}</p>` : ''}
    </div>
  </div>`;
}

/** Placeholder gambar (D-007) sampai foto asli tersedia dari Google Drive. */
export function imagePlaceholder({ icon: iconName = 'image', size = 'md', label = 'Belum ada foto', className } = {}) {
  const sizes = { sm: 'h-10 w-10', md: 'h-14 w-14', lg: 'h-40 w-full' };
  return `<div class="${cx('flex shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400', sizes[size] ?? sizes.md, className)}" role="img" aria-label="${escapeHtml(label)}">${icon(iconName, { size: size === 'lg' ? 'xl' : 'md' })}</div>`;
}
