import { cx, escapeHtml } from '../core/dom.js';
import { icon } from '../core/icons.js';

/**
 * Badge status. Tone bersifat visual; pemetaan status bisnis → tone
 * ditentukan per menu saat status final disepakati.
 */
const TONES = {
  neutral: 'bg-slate-100 text-slate-700 ring-slate-200',
  primary: 'bg-primary-50 text-primary-700 ring-primary-200',
  brand: 'bg-brand-50 text-brand-700 ring-brand-200',
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  warning: 'bg-amber-50 text-amber-700 ring-amber-200',
  danger: 'bg-red-50 text-red-700 ring-red-200',
  info: 'bg-sky-50 text-sky-700 ring-sky-200',
};

export function badge({ label, tone = 'neutral', icon: iconName, size = 'md', className } = {}) {
  return `<span class="${cx(
    'inline-flex items-center gap-1 rounded-md font-medium whitespace-nowrap ring-1 ring-inset',
    size === 'sm' ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-1 text-xs',
    TONES[tone] ?? TONES.neutral,
    className,
  )}">${iconName ? icon(iconName, { size: size === 'sm' ? 'xs' : 14 }) : ''}${escapeHtml(label)}</span>`;
}

export const BADGE_TONES = Object.keys(TONES);
