import { attrs, cx, escapeHtml } from '../core/dom.js';
import { icon } from '../core/icons.js';

const VARIANTS = {
  primary: 'bg-primary-500 text-white shadow-sm hover:bg-primary-600 active:bg-primary-700',
  secondary: 'bg-white text-slate-700 border border-slate-200 shadow-sm hover:bg-slate-50 active:bg-slate-100',
  outline: 'bg-white text-primary-600 border border-primary-300 hover:bg-primary-50 active:bg-primary-100',
  ghost: 'text-slate-600 hover:bg-slate-100 active:bg-slate-200',
  danger: 'bg-white text-red-600 border border-red-300 hover:bg-red-50 active:bg-red-100',
  'danger-solid': 'bg-red-600 text-white shadow-sm hover:bg-red-700 active:bg-red-800',
  success: 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100',
};

const SIZES = {
  sm: 'h-9 px-3 text-sm gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-11 px-5 text-base gap-2',
};

const ICON_ONLY_SIZES = { sm: 'h-9 w-9', md: 'h-10 w-10', lg: 'h-11 w-11' };

/**
 * Tombol standar. Gunakan `href` untuk navigasi (dirender sebagai <a>).
 * Tombol tanpa label wajib memiliki `ariaLabel`.
 */
export function button({
  label = '',
  variant = 'secondary',
  size = 'md',
  icon: iconName,
  iconRight,
  type = 'button',
  href,
  disabled = false,
  loading = false,
  block = false,
  className,
  ariaLabel,
  attributes = {},
} = {}) {
  const iconOnly = !label;
  const cls = cx(
    'inline-flex shrink-0 items-center justify-center rounded-lg font-medium whitespace-nowrap transition-colors select-none',
    'disabled:cursor-not-allowed disabled:opacity-55 aria-disabled:pointer-events-none aria-disabled:opacity-55',
    VARIANTS[variant] ?? VARIANTS.secondary,
    iconOnly ? ICON_ONLY_SIZES[size] : SIZES[size],
    block && 'w-full',
    className,
  );
  const iconSize = size === 'lg' ? 'md' : 'sm';
  const inner = `${loading ? icon('loader-circle', { size: iconSize, className: 'animate-spin' }) : iconName ? icon(iconName, { size: iconSize }) : ''}${
    label ? `<span data-button-label>${escapeHtml(label)}</span>` : ''
  }${iconRight ? icon(iconRight, { size: iconSize }) : ''}`;

  const common = { class: cls, 'aria-label': ariaLabel, ...attributes };
  if (iconOnly && !ariaLabel && import.meta.env?.DEV) console.warn('[button] Tombol ikon tanpa ariaLabel.');

  if (href) {
    return `<a${attrs({ ...common, href, 'aria-disabled': disabled || loading ? 'true' : undefined })}>${inner}</a>`;
  }
  return `<button${attrs({ ...common, type, disabled: disabled || loading, 'aria-busy': loading ? 'true' : undefined })}>${inner}</button>`;
}

/**
 * Set/unset status loading pada tombol yang sudah dirender (mencegah submit ganda).
 * Menyimpan isi asli dan menggantinya dengan spinner + label.
 */
export function setButtonLoading(el, isLoading, loadingLabel) {
  if (!el) return;
  if (isLoading) {
    if (el.dataset.loading === 'true') return;
    el.dataset.loading = 'true';
    el.dataset.originalHtml = el.innerHTML;
    el.disabled = true;
    el.setAttribute('aria-busy', 'true');
    const label = loadingLabel ?? el.querySelector('[data-button-label]')?.textContent ?? '';
    el.innerHTML = `${icon('loader-circle', { size: 'sm', className: 'animate-spin' })}${label ? `<span>${escapeHtml(label)}</span>` : ''}`;
  } else {
    if (el.dataset.loading !== 'true') return;
    el.innerHTML = el.dataset.originalHtml ?? el.innerHTML;
    delete el.dataset.loading;
    delete el.dataset.originalHtml;
    el.disabled = false;
    el.removeAttribute('aria-busy');
  }
}
