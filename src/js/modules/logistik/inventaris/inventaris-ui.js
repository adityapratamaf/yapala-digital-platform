/**
 * Helper tampilan khusus menu Inventaris.
 */
import { escapeHtml } from '../../../core/dom.js';
import { icon } from '../../../core/icons.js';
import { formatNumber } from '../../../core/utils.js';
import { badge } from '../../../components/badge.js';

/** Kelompok ketersediaan (D-034). Urutan = urutan tampil. */
export const AVAILABILITY = [
  { key: 'AVAILABLE', label: 'Tersedia', icon: 'package', dot: 'bg-emerald-500', color: 'var(--color-emerald-500)' },
  { key: 'IN_USE', label: 'Penggunaan', icon: 'users', dot: 'bg-sky-500', color: 'var(--color-sky-500)' },
  { key: 'BORROWED', label: 'Peminjaman', icon: 'arrow-left-right', dot: 'bg-primary-500', color: 'var(--color-primary-500)' }, // D-055
  { key: 'MAINTENANCE', label: 'Perawatan', icon: 'wrench', dot: 'bg-red-500', color: 'var(--color-red-500)' },
  { key: 'QUARANTINE', label: 'Karantina', icon: 'ban', dot: 'bg-slate-400', color: 'var(--color-slate-400)' },
];

export const AVAILABILITY_LABEL = Object.fromEntries(AVAILABILITY.map((a) => [a.key, a.label]));

export const TRACKING_LABEL = { SERIALIZED: 'Serialized', NON_SERIALIZED: 'Non-Serialized' };
export const TRACKING_DESC = {
  SERIALIZED: 'Setiap barang dicatat per unit, memiliki nomor seri atau kode inventaris.',
  NON_SERIALIZED: 'Barang dikelola berdasarkan jumlah stok per varian (misal: warna, ukuran, panjang).',
};

export function trackingBadge(type, size) {
  return type === 'SERIALIZED'
    ? badge({ label: 'Serialized', tone: 'neutral', icon: 'barcode', size })
    : badge({ label: 'Non-Serialized', tone: 'primary', icon: 'layers', size });
}

export function categoryBadge(category, size) {
  return category ? badge({ label: category.name, tone: 'primary', icon: 'tag', size }) : '';
}

export function activeBadge(isActive, size) {
  return isActive
    ? badge({ label: 'Aktif', tone: 'success', icon: 'circle-check', size })
    : badge({ label: 'Nonaktif', tone: 'neutral', icon: 'ban', size });
}

export function availabilityBadge(key, size) {
  // LOST: unit hilang saat pengembalian (D-072, D-076); DISPOSED: dihapuskan saat perawatan (D-094) – tidak dihitung di stok.
  const tone = { AVAILABLE: 'success', IN_USE: 'info', BORROWED: 'primary', MAINTENANCE: 'danger', QUARANTINE: 'neutral', LOST: 'danger', DISPOSED: 'danger' }[key] ?? 'neutral';
  const label = { LOST: 'Hilang', DISPOSED: 'Dihapuskan' }[key] ?? AVAILABILITY_LABEL[key] ?? key;
  return badge({ label, tone, size });
}

/** "Petzl • Silver • Screw Lock" – brand + atribut varian yang terisi. */
export function variantSpecText(row) {
  const a = row.attributes ?? {};
  return [row.brand?.name, a.color, a.length, a.size, a.model, a.specification].filter(Boolean).join(' • ') || '-';
}

export function uomLabel(row) {
  return (row.uom?.name ?? 'unit').toLowerCase();
}

/** "5 / 7 unit" (D-035) */
export function stockText(row) {
  return `${formatNumber(row.stock.AVAILABLE)} / ${formatNumber(row.stock.total)} ${uomLabel(row)}`;
}

export function stockCell(row) {
  const ratio = row.stock.total ? row.stock.AVAILABLE / row.stock.total : 0;
  return `<div class="min-w-24">
    <p class="font-medium whitespace-nowrap text-slate-800"><span class="text-slate-900">${formatNumber(row.stock.AVAILABLE)}</span> <span class="text-slate-400">/</span> ${formatNumber(row.stock.total)} ${escapeHtml(uomLabel(row))}</p>
    <div class="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden="true"><div class="h-full rounded-full bg-emerald-500" style="width:${Math.round(ratio * 100)}%"></div></div>
  </div>`;
}

/** Placeholder foto dengan ikon kategori (D-007). */
export function thumb(size = 'md') {
  const cls = size === 'sm' ? 'h-10 w-10' : size === 'lg' ? 'aspect-[4/3] w-full' : 'h-12 w-12';
  return `<span class="flex ${cls} shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400" role="img" aria-label="Belum ada foto">${icon('package', { size: size === 'lg' ? 'xl' : 'md' })}</span>`;
}

/** Donut ringkasan status (detail). Mengembalikan HTML; persentase dihitung dari data. */
export function stockDonut(stock, uom) {
  const total = stock.total || 0;
  let acc = 0;
  const segments = AVAILABILITY.filter((a) => stock[a.key] > 0).map((a) => {
    const start = (acc / total) * 360;
    acc += stock[a.key];
    return `${a.color} ${start}deg ${(acc / total) * 360}deg`;
  });
  const bg = total > 0 ? `conic-gradient(${segments.join(', ')})` : 'var(--color-slate-200)';
  return `<div class="flex flex-col items-center gap-5 sm:flex-row">
    <div class="relative h-32 w-32 shrink-0 rounded-full" style="background:${bg}" role="img" aria-label="Total ${total} ${escapeHtml(uom)}">
      <div class="absolute inset-4 flex flex-col items-center justify-center rounded-full bg-white">
        <span class="text-2xl font-bold text-slate-900">${formatNumber(total)}</span>
        <span class="text-xs text-slate-500 capitalize">${escapeHtml(uom)}</span>
      </div>
    </div>
    <ul class="w-full space-y-2 text-sm">
      ${AVAILABILITY.map((a) => {
        const pct = total ? Math.round((stock[a.key] / total) * 100) : 0;
        return `<li class="flex items-center justify-between gap-3"><span class="flex items-center gap-2 text-slate-700"><span class="h-2.5 w-2.5 rounded-full ${a.dot}"></span>${a.label}</span><span class="font-medium text-slate-900">${formatNumber(stock[a.key])} ${escapeHtml(uom)} <span class="font-normal text-slate-500">(${pct}%)</span></span></li>`;
      }).join('')}
    </ul>
  </div>`;
}

/** Daftar baris ringkasan stok per kelompok (kartu Status & Stok). */
export function stockStatusList(stock, uom) {
  return `<ul class="divide-y divide-slate-100 text-sm">
    ${AVAILABILITY.map(
      (a) => `<li class="flex items-center justify-between py-2.5"><span class="flex items-center gap-2.5 text-slate-700">${icon(a.icon, { size: 'sm', className: 'text-slate-500' })}${a.label}</span><span class="font-semibold text-slate-900">${formatNumber(stock[a.key])} ${escapeHtml(uom)}</span></li>`,
    ).join('')}
  </ul>
  <div class="mt-2 flex items-center justify-between rounded-lg bg-primary-50 px-3 py-3 text-sm font-semibold text-slate-900">
    <span class="flex items-center gap-2.5">${icon('layers', { size: 'sm' })}Total Stok</span><span>${formatNumber(stock.total)} ${escapeHtml(uom)}</span>
  </div>`;
}

/** Definition list "Label : Nilai" sesuai mockup Informasi Detail. */
export function infoList(items) {
  return `<dl class="divide-y divide-slate-100 text-sm">
    ${items
      .map(
        ([label, value]) => `<div class="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] gap-3 py-2.5 sm:grid-cols-[12rem_minmax(0,1fr)]">
          <dt class="text-slate-600">${escapeHtml(label)}</dt><dd class="min-w-0 break-words text-slate-900">${value || '-'}</dd>
        </div>`,
      )
      .join('')}
  </dl>`;
}

export const STOCK_TX_LABEL = { INITIAL_STOCK: 'Stok Awal', STOCK_IN: 'Tambah Stok', LOSS: 'Hilang', DISPOSAL: 'Dihapuskan', OPNAME_ADJUSTMENT: 'Penyesuaian Opname', FOUND: 'Ditemukan Kembali' }; // LOSS: Fase 4 (D-076); DISPOSAL: Fase 5 (D-094); OPNAME_ADJUSTMENT/FOUND: Fase 6 (D-102, D-104)
export const CHANGE_ACTION_LABEL = {
  CREATE: 'Penambahan data',
  UPDATE: 'Update informasi',
  STOCK_IN: 'Tambah stok',
  ACTIVATE: 'Diaktifkan',
  DEACTIVATE: 'Dinonaktifkan',
};
