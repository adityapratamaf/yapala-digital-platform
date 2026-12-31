/**
 * Detail Transaksi (module-logistik.md §4.0; D-064, D-071, D-072, D-075).
 * Route: #/logistik/transaksi/detail?id=TRX-00001
 * Referensi UI: ui/module-logistik/peminjaman/YAPALA Loan Detail Dashboard.png
 * Perbedaan dari mockup (keputusan): tanpa tahap "Sebagian Kembali" (D-064), Lampiran ditunda (OQ-002).
 */
import { escapeHtml, on } from '../../../core/dom.js';
import { icon } from '../../../core/icons.js';
import { formatDate, formatDateTime, formatNumber } from '../../../core/utils.js';
import { button } from '../../../components/button.js';
import { card, CARD_CLASS } from '../../../components/card.js';
import { dropdown } from '../../../components/dropdown.js';
import { pageHeader } from '../../../components/page-header.js';
import { errorState, loadingState, notFoundState } from '../../../components/states.js';
import { transaksiService } from '../../../services/logistik/transaksi.service.js';
import { trackingBadge, variantSpecText } from '../inventaris/inventaris-ui.js';
import { openCancelDialog, openEditDialog, printLetter } from './transaksi-actions.js';
import { createHref as maintenanceCreateHref } from '../perawatan/perawatan-ui.js';
import {
  BASE,
  BORROWER_TYPE_LABEL,
  conditionBadge,
  durationText,
  HISTORY_LABEL,
  returnHref,
  statusBadge,
  statusLabel,
  summaryRows,
  typeBadge,
  uomOf,
} from './transaksi-ui.js';

const inventarisHref = (id) => `#/logistik/inventaris/detail?id=${encodeURIComponent(id)}`;

function headerActions(d) {
  const ongoing = d.status === 'ONGOING';
  const menu = ongoing
    ? dropdown({
        label: 'Aksi lain',
        trigger: button({ variant: 'secondary', icon: 'ellipsis', ariaLabel: 'Aksi lain' }),
        items: [
          { label: 'Edit Data', icon: 'pencil', action: 'edit' },
          { label: 'Batalkan Transaksi', icon: 'circle-slash', action: 'cancel', danger: true },
        ],
      })
    : '';
  // D-090: barang kembali Rusak → pintasan "Buat Perawatan" (barang terisi dari hasil pengembalian).
  const maintenance = d.status === 'COMPLETED' && d.summary.damaged_count > 0 ? button({ label: 'Buat Perawatan', icon: 'wrench', variant: 'secondary', href: maintenanceCreateHref({ from_transaction: d.id }) }) : '';
  return `${button({ label: 'Cetak Surat', icon: 'printer', variant: 'secondary', attributes: { 'data-action': 'print' } })}
    ${maintenance}
    ${ongoing ? button({ label: 'Kembalikan', icon: 'undo-2', variant: 'primary', href: returnHref(d.id) }) : ''}
    ${menu}`;
}

/** Timeline status: Dibuat → Selesai | Batal (tanpa "Sebagian Kembali", D-064; label D-078). */
function statusTimeline(d) {
  const end =
    d.status === 'CANCELLED'
      ? { label: 'Batal', at: d.cancel_info?.cancelled_at, done: true, tone: 'bg-slate-500' }
      : { label: 'Selesai', at: d.return_info?.returned_at, done: d.status === 'COMPLETED', tone: 'bg-emerald-600' };
  const step = (label, at, done, tone) => `<li class="flex flex-1 flex-col items-center text-center">
    <span class="flex h-9 w-9 items-center justify-center rounded-full ${done ? `${tone} text-white` : 'border-2 border-slate-300 bg-white text-slate-300'}">${icon(done ? 'check' : 'clock', { size: 'sm' })}</span>
    <p class="mt-2 text-sm font-semibold ${done ? 'text-slate-900' : 'text-slate-500'}">${escapeHtml(label)}</p>
    <p class="text-xs text-slate-500">${at ? formatDateTime(at) : '-'}</p>
  </li>`;
  return `<ol class="relative flex items-start" aria-label="Status transaksi">
    <span class="absolute top-4 right-1/4 left-1/4 h-0.5 ${end.done ? end.tone : 'bg-slate-200'}" aria-hidden="true"></span>
    <span class="relative flex flex-1">${step(statusLabel({ ...d, status: 'ONGOING' }), d.created_at, true, 'bg-primary-500')}</span>
    <span class="relative flex flex-1">${step(end.label, end.at, end.done, end.tone)}</span>
  </ol>
  ${d.is_overdue ? `<p class="mt-4 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">${icon('calendar-clock', { size: 'sm' })}Terlambat – melewati jatuh tempo ${formatDate(d.due_date)}.</p>` : ''}`;
}

function lineStatus(d, l) {
  if (d.status === 'CANCELLED') return '<span class="text-sm text-slate-500">Batal</span>';
  if (!l.return) return statusBadge({ ...d, is_overdue: false }, 'sm');
  if (l.return.units) {
    return `<div class="flex flex-col items-start gap-1">${l.return.units.map((u) => `<span class="flex items-center gap-1.5 text-xs text-slate-600">${escapeHtml(u.inventory_code)} ${conditionBadge(u.condition, u.destination)}</span>`).join('')}</div>`;
  }
  return `<div class="flex flex-col items-start gap-1">${l.return.outcomes.map((o) => `<span class="flex items-center gap-1.5 text-xs text-slate-600">${formatNumber(o.quantity)} ${conditionBadge(o.condition, o.destination)}</span>`).join('')}</div>`;
}

function itemsTable(d) {
  const rows = d.lines
    .map((l, i) => {
      const unitInfo =
        l.tracking_type === 'SERIALIZED'
          ? `<p class="text-xs text-slate-500">${escapeHtml(l.units.map((u) => u.inventory_code).join(', '))}</p>`
          : `<p class="text-xs text-slate-500">Dari ${escapeHtml(l.location?.name ?? '-')}</p>`;
      return `<tr data-line-id="${escapeHtml(l.id)}">
        <td class="px-4 py-3 text-slate-500">${i + 1}</td>
        <td class="px-4 py-3"><a href="${inventarisHref(l.variant.id)}" class="font-semibold text-slate-900 hover:text-primary-600">${escapeHtml(l.variant.name)}</a><p class="text-xs text-slate-500">${escapeHtml(l.variant.variant_code)}</p></td>
        <td class="px-4 py-3 text-slate-700">${escapeHtml(variantSpecText(l.variant))}</td>
        <td class="px-4 py-3">${trackingBadge(l.tracking_type, 'sm')}</td>
        <td class="px-4 py-3"><p class="font-medium whitespace-nowrap text-slate-900">${formatNumber(l.quantity)} ${escapeHtml(uomOf(l.variant))}</p>${unitInfo}</td>
        <td class="px-4 py-3">${lineStatus(d, l)}</td>
      </tr>`;
    })
    .join('');
  return `<div class="overflow-x-auto"><table class="w-full min-w-[720px] text-sm">
    <thead class="bg-slate-50 text-left text-xs font-semibold text-slate-600"><tr><th class="px-4 py-3">No.</th><th class="px-4 py-3">Inventaris</th><th class="px-4 py-3">Varian / Spesifikasi</th><th class="px-4 py-3">Tipe</th><th class="px-4 py-3">Jumlah</th><th class="px-4 py-3">Status Pengembalian</th></tr></thead>
    <tbody class="divide-y divide-slate-100">${rows}</tbody>
  </table></div>`;
}

function summaryTiles(d) {
  const s = d.summary;
  const tile = (iconName, label, value, cls) => `<div class="flex items-center gap-3 rounded-xl ${cls} p-3"><span class="text-slate-700">${icon(iconName, { size: 'md' })}</span><div><p class="text-xs text-slate-600">${label}</p><p class="text-lg font-bold text-slate-900">${value}</p></div></div>`;
  return `<div class="grid grid-cols-2 gap-3 xl:grid-cols-4">
    ${tile('layers', 'Total Jenis', `${formatNumber(s.item_count)} jenis`, 'bg-primary-50')}
    ${tile('package', 'Total Unit', `${formatNumber(s.unit_count)} unit`, 'bg-sky-50')}
    ${tile('circle-check', 'Sudah Kembali', `${formatNumber(s.returned_count)} unit`, 'bg-emerald-50')}
    ${d.status === 'COMPLETED' && s.lost_count ? tile('triangle-alert', 'Hilang', `${formatNumber(s.lost_count)} unit`, 'bg-red-50') : tile('clock', 'Masih Keluar', `${formatNumber(s.outstanding_count)} unit`, 'bg-amber-50')}
  </div>`;
}

function historyList(d) {
  return `<ol class="space-y-3">${[...d.history]
    .reverse()
    .map(
      (h, i) => `<li class="flex gap-3">
        <span class="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${i === 0 ? 'bg-emerald-500' : 'bg-slate-300'}"></span>
        <div class="min-w-0 flex-1 rounded-lg ${i === 0 ? 'bg-emerald-50' : 'bg-slate-50'} px-3 py-2">
          <div class="flex flex-wrap items-baseline justify-between gap-2"><p class="font-semibold text-slate-900">${escapeHtml(HISTORY_LABEL[h.action] ?? h.action)}</p><p class="text-xs text-slate-500">${formatDateTime(h.at)}</p></div>
          <p class="text-xs text-slate-500">Oleh ${escapeHtml(h.by)}</p>
          <p class="mt-0.5 text-sm text-slate-700">${escapeHtml(h.summary)}</p>
        </div>
      </li>`,
    )
    .join('')}</ol>`;
}

function pageHtml(d) {
  const duration = durationText(d.transaction_date, d.due_date);
  const info = `<div class="grid gap-x-8 md:grid-cols-2">
    ${summaryRows([
      ['user-round', 'Peminjam', escapeHtml(d.borrower_name)],
      ['users', 'Tipe Peminjam', escapeHtml(BORROWER_TYPE_LABEL[d.borrower_type])],
      ['mountain', 'Kegiatan', escapeHtml(d.activity)],
      ['map-pin', 'Lokasi Kegiatan', escapeHtml(d.activity_location ?? '')],
    ])}
    ${summaryRows([
      ['calendar', 'Tanggal', escapeHtml(formatDate(d.transaction_date))],
      ['calendar-clock', 'Jatuh Tempo', `<span class="${d.is_overdue ? 'font-semibold text-red-600' : ''}">${escapeHtml(formatDate(d.due_date))}</span>${duration ? ` <span class="ml-1 rounded-md bg-primary-50 px-1.5 py-0.5 text-xs font-medium text-primary-700">${escapeHtml(duration)}</span>` : ''}`],
      ['file-text', 'Catatan', escapeHtml(d.notes ?? '')],
    ])}
  </div>`;
  const closing = d.return_info
    ? card({ title: 'Pengembalian', icon: 'package-check', body: summaryRows([['calendar', 'Tanggal Kembali', escapeHtml(formatDate(d.return_info.return_date))], ['user-round', 'Dicatat oleh', escapeHtml(d.return_info.returned_by)], ['file-text', 'Catatan', escapeHtml(d.return_info.notes ?? '')]]) })
    : d.cancel_info
      ? card({ title: 'Pembatalan', icon: 'circle-slash', body: summaryRows([['clock', 'Waktu', escapeHtml(formatDateTime(d.cancel_info.cancelled_at))], ['user-round', 'Oleh', escapeHtml(d.cancel_info.cancelled_by)], ['file-text', 'Alasan', escapeHtml(d.cancel_info.reason)]]) })
      : '';
  return `${pageHeader({ title: 'Detail Transaksi', subtitle: 'Informasi lengkap transaksi peminjaman/penggunaan inventaris.', backHref: `#${BASE}`, actions: headerActions(d) })}
    <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div class="min-w-0 space-y-4">
        <section class="${CARD_CLASS} flex flex-wrap items-center gap-4 p-4 sm:p-5">
          <span class="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-500">${icon('clipboard-list', { size: 'xl' })}</span>
          <div class="min-w-0">
            <p class="text-sm text-slate-500">No. Transaksi</p>
            <p class="text-2xl font-bold tracking-tight text-slate-900" data-transaction-number>${escapeHtml(d.transaction_number)}</p>
          </div>
          <div class="flex flex-wrap gap-2" data-status>${typeBadge(d.type)}${statusBadge(d)}</div>
        </section>
        ${card({ title: 'Informasi Transaksi', icon: 'info', body: info })}
        ${card({ title: 'Daftar Inventaris', icon: 'layers', padded: false, body: `<div class="mt-3">${itemsTable(d)}</div>` })}
        ${card({ title: 'Ringkasan', icon: 'package', body: summaryTiles(d) })}
      </div>
      <div class="space-y-4">
        ${card({ title: 'Status Transaksi', icon: 'circle-check', body: statusTimeline(d) })}
        ${closing}
        ${card({
          title: 'Penanggung Jawab',
          icon: 'clipboard-check',
          body:
            d.pic_name || d.pic_phone
              ? `<div class="grid gap-2"><p class="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-900">${icon('user-round', { size: 'sm' })}${escapeHtml(d.pic_name ?? '-')}</p><p class="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900">${icon('phone', { size: 'sm' })}${escapeHtml(d.pic_phone ?? '-')}</p></div>`
              : '<p class="text-sm text-slate-500">Tidak diisi.</p>',
        })}
        ${card({ title: 'Riwayat Transaksi', icon: 'history', body: historyList(d) })}
      </div>
    </div>`;
}

function createController(root, initialCtx) {
  let ctx = initialCtx;
  let detail = null;

  function renderNotFound(message) {
    root.innerHTML = `${pageHeader({ title: 'Detail Transaksi', backHref: `#${BASE}` })}
      <div class="${CARD_CLASS}">${notFoundState({
        title: 'Transaksi tidak ditemukan',
        message: message || 'Data transaksi dengan ID tersebut tidak ada. Periksa kembali tautan atau kembali ke daftar.',
        action: button({ label: 'Kembali ke Daftar Transaksi', icon: 'arrow-left', variant: 'primary', href: `#${BASE}` }),
      })}</div>`;
  }

  async function load() {
    const id = ctx.query.id;
    if (typeof id !== 'string' || !id.trim()) {
      renderNotFound('ID transaksi tidak ada pada alamat halaman.');
      return;
    }
    root.innerHTML = loadingState({ label: 'Memuat detail transaksi…' });
    const res = await transaksiService.get(id);
    if (!res.success) {
      if (res.code === 'NOT_FOUND') renderNotFound();
      else root.innerHTML = `${pageHeader({ title: 'Detail Transaksi', backHref: `#${BASE}` })}<div class="${CARD_CLASS}">${errorState({ message: res.message, retryAction: 'retry' })}</div>`;
      return;
    }
    detail = res.data;
    root.innerHTML = pageHtml(detail);
  }

  const offs = [
    on(root, 'click', '[data-action]', async (_e, target) => {
      switch (target.dataset.action) {
        case 'retry':
          load();
          break;
        case 'print':
          if (detail) printLetter(detail);
          break;
        case 'edit': {
          const result = detail && (await openEditDialog(detail));
          if (result) load();
          break;
        }
        case 'cancel': {
          const result = detail && (await openCancelDialog(detail));
          if (result) load();
          break;
        }
        default:
          break;
      }
    }),
  ];

  load();

  return {
    update(nextCtx) {
      const changed = nextCtx.query.id !== ctx.query.id;
      ctx = nextCtx;
      if (changed) load();
    },
    destroy() {
      offs.forEach((off) => off());
    },
  };
}

let controller = null;

export default {
  render() {
    return loadingState({ label: 'Memuat detail transaksi…' });
  },
  mount(root, ctx) {
    controller = createController(root, ctx);
    return () => {
      controller?.destroy();
      controller = null;
    };
  },
  update(root, ctx) {
    controller?.update(ctx);
  },
};

