/**
 * Logo placeholder (D-007). Ganti dengan aset asli saat tersedia.
 * D-049: Orange = warna brand; sidebar putih (mengikuti referensi desain sidebar terbaru).
 * Catatan GAS (D-021): aset dibuat sebagai SVG inline agar ikut di dalam file single-file;
 * file di src/public/ TIDAK ikut ter-inline dan tidak dapat disajikan oleh HtmlService.
 */
import { appConfig } from '../config/app.config.js';
import { escapeHtml } from '../core/dom.js';

/** Logo gunung orange. */
export function logoMark({ size = 40 } = {}) {
  return `<svg width="${size}" height="${Math.round(size * 0.82)}" viewBox="0 0 44 36" aria-hidden="true" focusable="false">
    <path d="M22 2 L42 34 L2 34 Z" fill="var(--color-primary-500)"/>
    <path d="M22 13 L33 31 L11 31 Z" fill="#ffffff"/>
    <path d="M22 19 L28.5 30 L15.5 30 Z" fill="var(--color-primary-500)"/>
  </svg>`;
}

export function brandBlock({ compact = false } = {}) {
  return `<a href="#/dashboard" class="flex items-center gap-2.5" aria-label="${escapeHtml(appConfig.appName)} – ke Dashboard">
    ${logoMark({ size: compact ? 30 : 40 })}
    <span class="leading-tight">
      <span class="block font-extrabold tracking-wide text-slate-900 ${compact ? 'text-base' : 'text-xl'}">${escapeHtml(appConfig.orgName)}</span>
      <span class="block text-xs font-medium text-slate-500 ${compact ? 'hidden' : ''}">${escapeHtml(appConfig.brandSubtitle)}</span>
    </span>
  </a>`;
}
