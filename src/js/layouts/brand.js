/**
 * Logo dan ilustrasi placeholder (D-007). Ganti dengan aset asli saat tersedia.
 * Catatan GAS (D-021): aset dibuat sebagai SVG inline agar ikut di dalam file single-file;
 * file di src/public/ TIDAK ikut ter-inline dan tidak dapat disajikan oleh HtmlService.
 */
import { appConfig } from '../config/app.config.js';
import { escapeHtml } from '../core/dom.js';

export function logoMark({ size = 40 } = {}) {
  return `<svg width="${size}" height="${Math.round(size * 0.75)}" viewBox="0 0 48 36" aria-hidden="true" focusable="false">
    <path d="M2 34 L18 8 L26 20 L31 13 L46 34 Z" fill="#ffffff"/>
    <path d="M18 8 L23 16 L20.5 15 L18 19 L15.5 15 L13 16 Z" fill="var(--color-primary-500)"/>
    <path d="M31 13 L34.5 18.5 L31 17.5 L28.6 18.8 Z" fill="var(--color-primary-500)"/>
  </svg>`;
}

export function brandBlock({ compact = false } = {}) {
  return `<a href="#/dashboard" class="flex items-center gap-2.5 text-white" aria-label="${escapeHtml(appConfig.appName)} – ke Dashboard">
    ${logoMark({ size: compact ? 32 : 44 })}
    <span class="leading-tight">
      <span class="block font-extrabold tracking-wide ${compact ? 'text-base' : 'text-xl'}">${escapeHtml(appConfig.orgName)}</span>
      <span class="block text-xs font-medium text-white/85 ${compact ? 'hidden' : ''}">${escapeHtml(appConfig.orgTagline)}</span>
    </span>
  </a>`;
}

/** Ilustrasi gunung dan pohon pinus di dasar sidebar (placeholder). */
export function sidebarIllustration() {
  return `<svg class="pointer-events-none absolute inset-x-0 bottom-0 w-full text-brand-700/70" viewBox="0 0 256 150" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
    <path d="M0 150 L0 95 L40 60 L70 85 L120 30 L165 80 L195 55 L256 100 L256 150 Z" fill="currentColor" opacity="0.55"/>
    <path d="M120 30 L132 44 L124 42 L120 48 L116 42 L108 44 Z" fill="#ffffff" opacity="0.18"/>
    <g fill="currentColor">
      <path d="M18 150 L30 112 L42 150 Z"/><path d="M22 128 L30 100 L38 128 Z"/>
      <path d="M44 150 L54 120 L64 150 Z"/>
      <path d="M196 150 L210 108 L224 150 Z"/><path d="M200 128 L210 96 L220 128 Z"/>
      <path d="M224 150 L236 116 L248 150 Z"/>
    </g>
    <path d="M0 150 L0 132 Q64 118 128 134 T256 128 L256 150 Z" fill="currentColor"/>
  </svg>`;
}
