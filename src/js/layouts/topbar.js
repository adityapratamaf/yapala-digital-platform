/**
 * Topbar: tombol hamburger (< 1024 px), breadcrumb, notifikasi, dan user simulasi (D-008).
 * Notifikasi (D-003): sumber dan isi notifikasi belum diputuskan (module-logistik §16.2),
 * sehingga panel menampilkan keadaan kosong tanpa data karangan.
 */
import { escapeHtml } from '../core/dom.js';
import { icon } from '../core/icons.js';
import { initials } from '../core/utils.js';
import { dropdown } from '../components/dropdown.js';
import { badge } from '../components/badge.js';
import { brandBlock } from './brand.js';

export function topbarShell() {
  // Catatan: jangan pakai backdrop-filter/transform di header – dropdown memakai position: fixed.
  // D-051: topbar putih seperti sidebar, dengan garis bawah.
  return `<header class="sticky top-0 z-20 border-b border-slate-200 bg-white">
    <div class="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
      <!-- D-050: < 1024 px membuka drawer; ≥ 1024 px expand/collapse sidebar. Label diatur app-shell. -->
      <button type="button" class="-ml-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100" data-sidebar-toggle aria-controls="app-sidebar" aria-expanded="false" aria-label="Buka menu">${icon('menu', { size: 'md' })}</button>
      <div class="flex shrink-0 items-center sm:hidden">${brandBlock({ compact: true })}</div>
      <div class="hidden min-w-0 flex-1 sm:block" data-breadcrumb></div>
      <div class="ml-auto flex shrink-0 items-center gap-1 sm:gap-3">
        ${notificationMenu()}
        <div data-user-menu>${userMenu({ loading: true })}</div>
      </div>
    </div>
    <div class="px-4 pb-3 sm:hidden" data-breadcrumb-mobile></div>
  </header>`;
}

function notificationMenu() {
  return dropdown({
    label: 'Notifikasi',
    trigger: `<button type="button" class="relative flex h-10 w-10 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100" aria-label="Notifikasi">${icon('bell', { size: 'md' })}</button>`,
    menuClassName: 'w-72 sm:w-80',
    content: `<div class="px-3 pt-2 pb-1"><p class="text-sm font-semibold text-slate-900">Notifikasi</p></div>
      <div class="flex flex-col items-center px-4 py-6 text-center">
        <span class="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500">${icon('bell-off', { size: 'md' })}</span>
        <p class="mt-3 text-sm font-medium text-slate-800">Belum ada notifikasi</p>
        <p class="mt-1 text-xs text-slate-500">Sumber notifikasi akan diaktifkan setelah ketentuannya diputuskan.</p>
      </div>`,
  });
}

export function userMenu({ user, loading = false, error = false } = {}) {
  if (loading) {
    return `<div class="flex items-center gap-3" role="status" aria-label="Memuat pengguna">
      <span class="h-10 w-10 animate-pulse rounded-full bg-slate-200"></span>
      <span class="hidden space-y-1.5 sm:block"><span class="block h-3 w-24 animate-pulse rounded bg-slate-200"></span><span class="block h-3 w-16 animate-pulse rounded bg-slate-200"></span></span>
    </div>`;
  }
  if (error || !user) {
    return `<span class="flex h-10 w-10 items-center justify-center rounded-full bg-slate-200 text-slate-500" title="Data pengguna tidak dapat dimuat">${icon('user-round', { size: 'md', label: 'Data pengguna tidak dapat dimuat' })}</span>`;
  }
  const avatar = `<span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-700 text-sm font-semibold text-white">${escapeHtml(initials(user.name))}</span>`;
  return dropdown({
    label: 'Menu pengguna',
    trigger: `<button type="button" class="flex items-center gap-3 rounded-full py-1 pr-1 pl-1 text-left hover:bg-slate-100 sm:pr-2" aria-label="Menu pengguna ${escapeHtml(user.name)}">
      ${avatar}
      <span class="hidden leading-tight sm:block">
        <span class="block text-sm font-semibold text-slate-900">${escapeHtml(user.name)}</span>
        <span class="block text-xs text-slate-500">${escapeHtml(user.role_name)}</span>
      </span>
      <span class="hidden text-slate-500 sm:block">${icon('chevron-down', { size: 'sm' })}</span>
    </button>`,
    menuClassName: 'w-64',
    content: `<div class="flex items-center gap-3 px-3 py-3">
        ${avatar}
        <div class="min-w-0">
          <p class="truncate text-sm font-semibold text-slate-900">${escapeHtml(user.name)}</p>
          <p class="truncate text-xs text-slate-500">${escapeHtml(user.role_name)}</p>
        </div>
      </div>
      ${
        user.is_simulated
          ? `<div class="border-t border-slate-100 px-3 py-3">${badge({ label: 'Pengguna simulasi', tone: 'warning', icon: 'info', size: 'sm' })}
             <p class="mt-2 text-xs leading-relaxed text-slate-500">Login dan hak akses belum aktif pada tahap frontend.</p></div>`
          : ''
      }`,
  });
}
