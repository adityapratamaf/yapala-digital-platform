/**
 * Bagian tampilan yang dipakai bersama oleh Detail dan Edit Inventaris
 * (mockup: YAPALA Webbing Equipment Dashboard.png, YAPALA Equipment Edit Dashboard.png).
 */
import { escapeHtml } from '../../../core/dom.js';
import { icon } from '../../../core/icons.js';
import { formatCurrency, formatDate, formatDateTime, formatNumber } from '../../../core/utils.js';
import { badge } from '../../../components/badge.js';
import { CARD_CLASS } from '../../../components/card.js';
import { emptyState } from '../../../components/states.js';
import {
  activeBadge,
  availabilityBadge,
  AVAILABILITY,
  AVAILABILITY_LABEL,
  CHANGE_ACTION_LABEL,
  categoryBadge,
  STOCK_TX_LABEL,
  stockStatusList,
  thumb,
  trackingBadge,
  uomLabel,
} from './inventaris-ui.js';

function attrTile(iconName, label, value) {
  return `<div class="flex items-center gap-3 rounded-lg bg-slate-50 px-3 py-2.5">
    <span class="text-slate-500">${icon(iconName, { size: 'md' })}</span>
    <span class="min-w-0"><span class="block text-xs text-slate-500">${escapeHtml(label)}</span><span class="block truncate text-sm font-semibold text-slate-900">${escapeHtml(value || '-')}</span></span>
  </div>`;
}

/** Kartu utama: foto + kategori/tipe + nama + kode varian + deskripsi + atribut. */
export function headerCard(d, { showAttributes = true } = {}) {
  const a = d.attributes;
  return `<section class="${CARD_CLASS} min-w-0 p-4 sm:p-5">
    <div class="grid gap-5 md:grid-cols-[minmax(0,12rem)_minmax(0,1fr)] 2xl:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
      <div>${thumb('lg')}<p class="mt-2 text-center text-xs text-slate-500">Foto belum tersedia</p></div>
      <div class="min-w-0">
        <div class="flex flex-wrap items-start justify-between gap-2">${categoryBadge(d.category)}${trackingBadge(d.tracking_type)}</div>
        <h2 class="mt-3 text-2xl font-bold tracking-tight text-slate-900">${escapeHtml(d.name)}</h2>
        <div class="mt-2 inline-flex items-center overflow-hidden rounded-lg border border-slate-200 text-sm">
          <span class="bg-white px-3 py-1.5 text-slate-600">Kode Varian</span>
          <span class="bg-primary-50 px-3 py-1.5 font-bold text-primary-600" data-variant-code>${escapeHtml(d.variant_code)}</span>
        </div>
        ${d.equipment.description ? `<p class="mt-3 text-sm leading-relaxed text-slate-700">${escapeHtml(d.equipment.description)}</p>` : ''}
        ${
          showAttributes
            ? `<div class="mt-4 grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 2xl:grid-cols-3">
                ${attrTile('palette', 'Warna', a.color)}
                ${attrTile('ruler', 'Panjang / Ukuran', [a.length, a.size].filter(Boolean).join(' · '))}
                ${attrTile('layers', 'Satuan', d.uom?.name)}
                ${attrTile('tag', 'Merk', d.brand?.name)}
                ${attrTile('package', 'Model / Tipe', a.model)}
              </div>`
            : ''
        }
      </div>
    </div>
  </section>`;
}

/** Kartu "Status & Stok" (read-only, D-032). */
export function statusCard(d) {
  return `<section class="${CARD_CLASS} p-4 sm:p-5">
    <div class="mb-2 flex items-center justify-between gap-2">
      <h2 class="text-lg font-semibold text-slate-900">Status & Stok</h2>
      ${activeBadge(d.is_active)}
    </div>
    ${stockStatusList(d.stock, uomLabel(d))}
  </section>`;
}

/** Tabel stok per lokasi (Non-Serialized, D-033) atau daftar unit (Serialized). */
export function stockTable(d) {
  const uom = uomLabel(d);
  if (d.tracking_type === 'SERIALIZED') {
    if (d.units.length === 0) return emptyState({ compact: true, icon: 'package', title: 'Belum ada unit', message: 'Tambahkan unit melalui aksi Tambah Unit.' });
    return `<div class="overflow-x-auto"><table class="w-full min-w-[640px] text-sm">
      <thead class="bg-slate-50 text-left text-xs font-semibold text-slate-600"><tr>
        <th class="px-4 py-3">Kode Unit</th><th class="px-4 py-3">No. Seri</th><th class="px-4 py-3">Lokasi</th><th class="px-4 py-3">Status</th><th class="px-4 py-3">Tgl Perolehan</th><th class="px-4 py-3 text-right">Harga Perolehan</th>
      </tr></thead>
      <tbody class="divide-y divide-slate-100">
        ${d.units
          .map(
            (u) => `<tr data-unit-code="${escapeHtml(u.inventory_code)}">
              <td class="px-4 py-3 font-semibold text-slate-900">${escapeHtml(u.inventory_code)}</td>
              <td class="px-4 py-3 text-slate-700">${escapeHtml(u.serial_number || '-')}</td>
              <td class="px-4 py-3 text-slate-700">${escapeHtml(u.location.name)}</td>
              <td class="px-4 py-3">${availabilityBadge(u.availability, 'sm')}</td>
              <td class="px-4 py-3 text-slate-700">${formatDate(u.acquisition_date)}</td>
              <td class="px-4 py-3 text-right text-slate-700">${formatCurrency(u.acquisition_price)}</td>
            </tr>`,
          )
          .join('')}
      </tbody>
    </table></div>`;
  }
  if (d.locations.length === 0) return emptyState({ compact: true, icon: 'package', title: 'Belum ada stok', message: 'Tambahkan stok melalui aksi Tambah Stok.' });
  return `<div class="overflow-x-auto"><table class="w-full min-w-[640px] text-sm">
    <thead class="bg-slate-50 text-xs font-semibold text-slate-600"><tr>
      <th class="px-4 py-3 text-left">Lokasi</th>${AVAILABILITY.map((a) => `<th class="px-3 py-3 text-right">${a.label}</th>`).join('')}<th class="px-4 py-3 text-right">Total</th>
    </tr></thead>
    <tbody class="divide-y divide-slate-100">
      ${d.locations
        .map(
          (l) => `<tr data-location-id="${escapeHtml(l.location.id)}">
            <td class="px-4 py-3"><p class="font-medium text-slate-900">${escapeHtml(l.location.name)}</p>${l.location.description ? `<p class="text-xs text-slate-500">${escapeHtml(l.location.description)}</p>` : ''}</td>
            ${AVAILABILITY.map((a) => `<td class="px-3 py-3 text-right text-slate-700">${formatNumber(l.stock[a.key])}</td>`).join('')}
            <td class="px-4 py-3 text-right font-semibold text-slate-900">${formatNumber(l.stock.total)} ${escapeHtml(uom)}</td>
          </tr>`,
        )
        .join('')}
    </tbody>
  </table></div>`;
}

/** Riwayat stok (ledger, D-032). */
export function stockLedger(items, d) {
  if (!items.length) return emptyState({ compact: true, icon: 'history', title: 'Belum ada riwayat stok' });
  const uom = uomLabel(d);
  return `<ul class="divide-y divide-slate-100">
    ${items
      .map((t) => {
        const qty = t.lines.reduce((s, l) => s + l.quantity, 0);
        const locs = [...new Set(t.lines.map((l) => l.location?.name))].join(', ');
        return `<li class="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:justify-between">
          <div class="min-w-0">
            <p class="font-medium text-slate-900">${escapeHtml(STOCK_TX_LABEL[t.type] ?? t.type)} <span class="font-semibold text-emerald-700">+${formatNumber(qty)} ${escapeHtml(uom)}</span></p>
            <p class="text-sm text-slate-600">${escapeHtml(t.notes)} · ${escapeHtml(locs)}</p>
            ${t.lines.some((l) => l.inventory_code) ? `<p class="mt-0.5 text-xs text-slate-500">Unit: ${escapeHtml(t.lines.map((l) => l.inventory_code).join(', '))}</p>` : ''}
          </div>
          <div class="shrink-0 text-xs text-slate-500 sm:text-right"><p>${formatDate(t.date)}</p><p>Oleh ${escapeHtml(t.created_by)}</p></div>
        </li>`;
      })
      .join('')}
  </ul>`;
}

/** Timeline riwayat perubahan (D-041). */
export function changeTimeline(items, { limit } = {}) {
  const list = limit ? items.slice(0, limit) : items;
  if (!list.length) return emptyState({ compact: true, icon: 'history', title: 'Belum ada riwayat perubahan' });
  return `<ol class="relative space-y-5 border-l-2 border-slate-200 pl-5">
    ${list
      .map(
        (c, i) => `<li class="relative">
          <span class="absolute top-1 -left-[27px] h-3 w-3 rounded-full ring-4 ring-white ${i === 0 ? 'bg-primary-500' : 'bg-slate-300'}"></span>
          <div class="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
            <div class="min-w-0">
              <p class="font-semibold text-slate-900">${escapeHtml(CHANGE_ACTION_LABEL[c.action] ?? c.action)}</p>
              <p class="text-sm text-slate-600">${escapeHtml(c.summary)}</p>
            </div>
            <p class="shrink-0 text-xs text-slate-500">${formatDateTime(c.changed_at)} · ${escapeHtml(c.changed_by)}</p>
          </div>
        </li>`,
      )
      .join('')}
  </ol>`;
}

/** Riwayat transaksi Peminjaman/Penggunaan (D-056, simulasi D-057). */
export function loanHistory(items, d) {
  if (!items.length) return emptyState({ compact: true, icon: 'arrow-left-right', title: 'Belum ada riwayat transaksi' });
  const uom = uomLabel(d);
  const typeBadge = (t) => (t === 'USAGE' ? badge({ label: 'Penggunaan', tone: 'info', size: 'sm' }) : badge({ label: 'Peminjaman', tone: 'primary', size: 'sm' }));
  const statusBadge = (t) =>
    t.is_returned ? badge({ label: 'Dikembalikan', tone: 'success', icon: 'circle-check', size: 'sm' }) : badge({ label: 'Sedang berjalan', tone: 'warning', icon: 'clock', size: 'sm' });
  return `<ul class="divide-y divide-slate-100" data-loans>
    ${items
      .map(
        (t) => `<li class="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between" data-loan-number="${escapeHtml(t.number)}">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2"><span class="font-semibold text-slate-900">${escapeHtml(t.number)}</span>${typeBadge(t.transaction_type)}${statusBadge(t)}</div>
            <p class="mt-1 text-sm text-slate-700">${escapeHtml(t.borrower_name)}${t.notes ? ` · ${escapeHtml(t.notes)}` : ''}</p>
            <p class="text-xs text-slate-500">Keluar ${formatDate(t.loan_date)} · Rencana kembali ${formatDate(t.expected_return_date)}${t.returned_at ? ` · Kembali ${formatDateTime(t.returned_at)}` : ''}</p>
            ${t.return_exceptions.length ? `<p class="mt-1 text-xs text-red-600">${t.return_exceptions.map((x) => `${escapeHtml(x.inventory_code ?? `${x.quantity} ${uom}`)} → ${escapeHtml(AVAILABILITY_LABEL[x.to] ?? x.to)}: ${escapeHtml(x.note)}`).join('; ')}</p>` : ''}
          </div>
          <div class="shrink-0 text-sm sm:text-right">
            <p class="font-semibold text-slate-900">${formatNumber(t.quantity)} ${escapeHtml(uom)}</p>
            ${t.inventory_codes.length ? `<p class="text-xs text-slate-500">${escapeHtml(t.inventory_codes.join(', '))}</p>` : ''}
          </div>
        </li>`,
      )
      .join('')}
  </ul>`;
}

export function priceText(value, fallback = 'Mengikuti harga default') {
  return value === null || value === undefined ? `<span class="text-slate-500">${escapeHtml(fallback)}</span>` : formatCurrency(value);
}
