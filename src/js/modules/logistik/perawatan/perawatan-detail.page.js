/**
 * Detail Perawatan (module-logistik.md §6.0; D-081 s.d. D-095).
 * Route: #/logistik/perawatan/detail?id=MNT-00001
 * Referensi UI: ui/module-logistik/perawatan/Inventory Maintenance Dashboard.png
 * Perbedaan dari mockup (keputusan): "Pemeriksaan" bukan tahap status (D-081); Lampiran ditunda (OQ-002).
 */
import { escapeHtml, on } from '../../../core/dom.js';
import { icon } from '../../../core/icons.js';
import { formatDate, formatDateTime, formatNumber } from '../../../core/utils.js';
import { button } from '../../../components/button.js';
import { card, CARD_CLASS } from '../../../components/card.js';
import { dropdown } from '../../../components/dropdown.js';
import { pageHeader } from '../../../components/page-header.js';
import { errorState, loadingState, notFoundState } from '../../../components/states.js';
import { perawatanService } from '../../../services/logistik/perawatan.service.js';
import { trackingBadge, variantSpecText } from '../inventaris/inventaris-ui.js';
import { summaryRows, uomOf } from '../transaksi/transaksi-ui.js';
import { openCancelDialog, printReport, startMaintenance } from './perawatan-actions.js';
import {
  ACTION_LABEL,
  BASE,
  completeHref,
  costText,
  createHref,
  HISTORY_LABEL,
  priorityBadge,
  REASON_LABEL,
  resultBadge,
  SOURCE_LABEL,
  sourceBadge,
  statusBadges,
  TYPE_LABEL,
} from './perawatan-ui.js';

const inventarisHref = (id) => `#/logistik/inventaris/detail?id=${encodeURIComponent(id)}`;
const transaksiHref = (id) => `#/logistik/transaksi/detail?id=${encodeURIComponent(id)}`;
const editHref = (id) => `#${BASE}/edit?id=${encodeURIComponent(id)}`;

function headerActions(d) {
  const open = d.status === 'SCHEDULED' || d.status === 'IN_PROGRESS';
  const items = [];
  if (open) items.push({ label: d.status === 'SCHEDULED' ? 'Edit Perawatan' : 'Edit Data Info', icon: 'pencil', href: editHref(d.id) });
  if (d.status === 'COMPLETED') items.push({ label: 'Jadwalkan Perawatan Berikutnya', icon: 'calendar-plus', href: createHref({ from_maintenance: d.id }) });
  if (open) items.push({ label: 'Batalkan Perawatan', icon: 'circle-slash', action: 'cancel', danger: true });
  const primary =
    d.status === 'SCHEDULED'
      ? button({ label: 'Mulai', icon: 'play', variant: 'primary', attributes: { 'data-action': 'start' } })
      : d.status === 'IN_PROGRESS'
        ? button({ label: 'Selesaikan', icon: 'circle-check', variant: 'primary', href: completeHref(d.id) })
        : '';
  return `${button({ label: 'Cetak Laporan', icon: 'printer', variant: 'secondary', attributes: { 'data-action': 'print' } })}
    ${primary}
    ${items.length ? dropdown({ label: 'Aksi lain', trigger: button({ variant: 'secondary', icon: 'ellipsis', ariaLabel: 'Aksi lain' }), items }) : ''}`;
}

/** Timeline: Terjadwal → Berjalan → Selesai | Batal (D-081). */
function statusTimeline(d) {
  const cancelled = d.status === 'CANCELLED';
  const started = Boolean(d.started_date);
  const steps = [
    { label: 'Terjadwal', at: formatDateTime(d.created_at), done: true, tone: 'bg-sky-500' },
    { label: 'Berjalan', at: started ? formatDate(d.started_date) : '-', done: started, tone: 'bg-amber-500' },
    cancelled
      ? { label: 'Batal', at: formatDateTime(d.cancel_info?.cancelled_at), done: true, tone: 'bg-slate-500' }
      : { label: 'Selesai', at: d.completed_date ? formatDate(d.completed_date) : '-', done: d.status === 'COMPLETED', tone: 'bg-emerald-600' },
  ];
  const html = steps
    .map(
      (st) => `<li class="relative flex flex-1 flex-col items-center text-center">
        <span class="relative z-10 flex h-9 w-9 items-center justify-center rounded-full ${st.done ? `${st.tone} text-white` : 'border-2 border-slate-300 bg-white text-slate-300'}">${icon(st.done ? 'check' : 'clock', { size: 'sm' })}</span>
        <p class="mt-2 text-sm font-semibold ${st.done ? 'text-slate-900' : 'text-slate-500'}">${escapeHtml(st.label)}</p>
        <p class="text-xs text-slate-500">${escapeHtml(st.at)}</p>
      </li>`,
    )
    .join('');
  const alert = d.needs_action
    ? `<p class="mt-4 flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">${icon('triangle-alert', { size: 'sm', className: 'mt-0.5 shrink-0' })}<span>Perlu Tindakan – ${escapeHtml(d.needs_action_reasons.map((k) => REASON_LABEL[k]).join('; '))}.</span></p>`
    : '';
  return `<ol class="relative flex items-start" aria-label="Status perawatan"><span class="absolute top-4 right-[16%] left-[16%] h-0.5 bg-slate-200" aria-hidden="true"></span>${html}</ol>${alert}`;
}

function resultCell(d, l) {
  if (d.status === 'CANCELLED') return '<span class="text-sm text-slate-500">Batal</span>';
  if (!l.result) return `<span class="text-sm text-slate-500">${d.status === 'IN_PROGRESS' ? 'Sedang dirawat' : 'Belum dimulai'}</span>`;
  const one = (label, r) => `<span class="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">${label} ${resultBadge(r.result)}<span>${escapeHtml(ACTION_LABEL[r.action] ?? '')}${r.action_notes ? ` – ${escapeHtml(r.action_notes)}` : ''}</span></span>${r.notes ? `<span class="block text-xs text-slate-500">${escapeHtml(r.notes)}</span>` : ''}`;
  const parts = l.result.units ? l.result.units.map((u) => one(escapeHtml(u.inventory_code), u)) : l.result.outcomes.map((o) => one(formatNumber(o.quantity), o));
  return `<div class="flex flex-col items-start gap-1">${parts.join('')}</div>`;
}

function itemsTable(d) {
  const rows = d.lines
    .map((l, i) => {
      const where =
        l.tracking_type === 'SERIALIZED'
          ? `<div class="mt-1 flex flex-wrap gap-1">${l.units.map((u) => `<span class="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700">${escapeHtml(u.inventory_code)}${u.source ? ` · ${escapeHtml(SOURCE_LABEL[u.source] ?? '')}` : ''}</span>`).join('')}</div>`
          : `<p class="mt-1 flex flex-wrap items-center gap-1 text-xs text-slate-500">${escapeHtml(l.location?.name ?? '-')} ${sourceBadge(l.source)}</p>`;
      return `<tr data-line-id="${escapeHtml(l.id)}">
        <td class="px-4 py-3 text-slate-500">${i + 1}</td>
        <td class="px-4 py-3"><a href="${inventarisHref(l.variant.id)}" class="font-semibold text-slate-900 hover:text-primary-600">${escapeHtml(l.variant.name)}</a><p class="text-xs text-slate-500">${escapeHtml(l.variant.variant_code)} · ${escapeHtml(variantSpecText(l.variant))}</p><div class="mt-1">${trackingBadge(l.tracking_type, 'sm')}</div></td>
        <td class="px-4 py-3"><p class="font-medium whitespace-nowrap text-slate-900">${formatNumber(l.quantity)} ${escapeHtml(uomOf(l.variant))}</p>${where}</td>
        <td class="px-4 py-3 text-slate-700">${escapeHtml(ACTION_LABEL[l.planned_action] ?? '-')}</td>
        <td class="px-4 py-3">${resultCell(d, l)}</td>
      </tr>`;
    })
    .join('');
  return `<div class="overflow-x-auto"><table class="w-full min-w-[760px] text-sm">
    <thead class="bg-slate-50 text-left text-xs font-semibold text-slate-600"><tr><th class="px-4 py-3">No.</th><th class="px-4 py-3">Barang</th><th class="px-4 py-3">Jumlah / Unit</th><th class="px-4 py-3">Rencana</th><th class="px-4 py-3">Hasil & Tindakan</th></tr></thead>
    <tbody class="divide-y divide-slate-100">${rows}</tbody>
  </table></div>`;
}

function resultTiles(d) {
  const s = d.summary;
  const tile = (iconName, label, value, cls) => `<div class="flex items-center gap-3 rounded-xl ${cls} p-3"><span class="text-slate-700">${icon(iconName, { size: 'md' })}</span><div><p class="text-xs text-slate-600">${label}</p><p class="text-lg font-bold text-slate-900">${value}</p></div></div>`;
  return `<div class="grid grid-cols-2 gap-3 xl:grid-cols-4" data-result-summary>
    ${tile('circle-check', 'Layak Digunakan', formatNumber(s.fit), 'bg-emerald-50')}
    ${tile('wrench', 'Perlu Perbaikan', formatNumber(s.needs_repair), 'bg-amber-50')}
    ${tile('ban', 'Tidak Layak', formatNumber(s.unfit), 'bg-slate-100')}
    ${tile('trash-2', 'Dihapuskan', formatNumber(s.disposed), 'bg-red-50')}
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
  const info = `<div class="grid gap-x-8 md:grid-cols-2">
    ${summaryRows([
      ['wrench', 'Jenis', escapeHtml(TYPE_LABEL[d.maintenance_type])],
      ['flag', 'Prioritas', priorityBadge(d.priority)],
      ['calendar', 'Tanggal', escapeHtml(formatDate(d.scheduled_date))],
      ['calendar-clock', 'Target Selesai', escapeHtml(d.target_date ? formatDate(d.target_date) : '')],
      ['file-text', 'Deskripsi', escapeHtml(d.description ?? '')],
    ])}
    ${summaryRows([
      ['hammer', 'Pelaksana', escapeHtml(d.executor_name)],
      ['map-pin', 'Lokasi Pelaksanaan', escapeHtml(d.work_location ?? '')],
      ['wallet', 'Biaya', d.cost === null ? '' : escapeHtml(costText(d.cost))],
      ['clipboard-check', 'Rencana Tindakan', escapeHtml(d.plan_notes ?? '')],
      ['arrow-left-right', 'Transaksi Asal', d.source_transaction ? `<a class="font-medium text-primary-600 hover:underline" href="${transaksiHref(d.source_transaction.id)}">${escapeHtml(d.source_transaction.transaction_number)}</a>` : ''],
    ])}
  </div>`;
  const followUp = card({
    title: 'Hasil & Tindak Lanjut',
    icon: 'clipboard-list',
    body: d.completion_info
      ? `${resultTiles(d)}<div class="mt-4">${summaryRows([
          ['file-text', 'Ringkasan Hasil', escapeHtml(d.completion_info.result_summary ?? '')],
          ['list', 'Tindak Lanjut', escapeHtml(d.completion_info.follow_up ?? '')],
          ['calendar-plus', 'Perawatan Berikutnya', escapeHtml(d.next_maintenance_date ? formatDate(d.next_maintenance_date) : '')],
          ['user-round', 'Dicatat oleh', `${escapeHtml(d.completion_info.completed_by)} · ${escapeHtml(formatDateTime(d.completion_info.completed_at))}`],
        ])}</div>${d.next_maintenance_date ? `<div class="mt-3">${button({ label: 'Jadwalkan perawatan berikutnya', icon: 'calendar-plus', variant: 'outline', size: 'sm', href: createHref({ from_maintenance: d.id }) })}</div>` : ''}`
      : `<p class="text-sm text-slate-500">${d.status === 'CANCELLED' ? 'Perawatan dibatalkan; tidak ada hasil.' : 'Hasil pemeriksaan dicatat saat perawatan diselesaikan.'}</p>${d.next_maintenance_date ? `<p class="mt-2 text-sm text-slate-700">Rekomendasi perawatan berikutnya: <strong>${escapeHtml(formatDate(d.next_maintenance_date))}</strong></p>` : ''}`,
  });
  const cancel = d.cancel_info
    ? card({ title: 'Pembatalan', icon: 'circle-slash', body: summaryRows([['clock', 'Waktu', escapeHtml(formatDateTime(d.cancel_info.cancelled_at))], ['user-round', 'Oleh', escapeHtml(d.cancel_info.cancelled_by)], ['file-text', 'Alasan', escapeHtml(d.cancel_info.reason)]]) })
    : '';
  return `${pageHeader({ title: 'Detail Perawatan', subtitle: 'Informasi lengkap jadwal, barang, dan hasil perawatan.', backHref: `#${BASE}`, actions: headerActions(d) })}
    <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div class="min-w-0 space-y-4">
        <section class="${CARD_CLASS} flex flex-wrap items-center gap-4 p-4 sm:p-5">
          <span class="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-500">${icon('wrench', { size: 'xl' })}</span>
          <div class="min-w-0 flex-1">
            <p class="text-sm text-slate-500">No. Perawatan</p>
            <p class="text-2xl font-bold tracking-tight text-slate-900" data-maintenance-number>${escapeHtml(d.maintenance_number)}</p>
            <p class="truncate text-sm text-slate-700">${escapeHtml(d.name)}</p>
          </div>
          <div class="flex flex-wrap gap-2" data-status>${statusBadges(d)}</div>
        </section>
        ${card({ title: 'Informasi Perawatan', icon: 'info', body: info })}
        ${card({ title: 'Barang yang Dirawat', icon: 'layers', padded: false, actions: `<span class="text-xs text-slate-500">${formatNumber(d.item_count)} jenis / ${formatNumber(d.unit_count)} unit</span>`, body: `<div class="mt-3">${itemsTable(d)}</div>` })}
        ${followUp}
      </div>
      <div class="space-y-4">
        ${card({ title: 'Status Perawatan', icon: 'circle-check', body: statusTimeline(d) })}
        ${cancel}
        ${card({
          title: 'Penanggung Jawab',
          icon: 'clipboard-check',
          body: `<div class="grid gap-2"><p class="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-900">${icon('user-round', { size: 'sm' })}${escapeHtml(d.pic_name)}</p><p class="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900">${icon('phone', { size: 'sm' })}${escapeHtml(d.pic_phone ?? '-')}</p></div>`,
        })}
        ${card({ title: 'Riwayat Perawatan', icon: 'history', body: historyList(d) })}
      </div>
    </div>`;
}

function createController(root, initialCtx) {
  let ctx = initialCtx;
  let detail = null;

  function renderNotFound(message) {
    root.innerHTML = `${pageHeader({ title: 'Detail Perawatan', backHref: `#${BASE}` })}
      <div class="${CARD_CLASS}">${notFoundState({
        title: 'Perawatan tidak ditemukan',
        message: message || 'Data perawatan dengan ID tersebut tidak ada. Periksa kembali tautan atau kembali ke daftar.',
        action: button({ label: 'Kembali ke Daftar Perawatan', icon: 'arrow-left', variant: 'primary', href: `#${BASE}` }),
      })}</div>`;
  }

  async function load() {
    const id = ctx.query.id;
    if (typeof id !== 'string' || !id.trim()) {
      renderNotFound('ID perawatan tidak ada pada alamat halaman.');
      return;
    }
    root.innerHTML = loadingState({ label: 'Memuat detail perawatan…' });
    const res = await perawatanService.get(id);
    if (!res.success) {
      if (res.code === 'NOT_FOUND') renderNotFound();
      else root.innerHTML = `${pageHeader({ title: 'Detail Perawatan', backHref: `#${BASE}` })}<div class="${CARD_CLASS}">${errorState({ message: res.message, retryAction: 'retry' })}</div>`;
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
          if (detail) printReport(detail);
          break;
        case 'start': {
          const result = detail && (await startMaintenance(detail));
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
    return loadingState({ label: 'Memuat detail perawatan…' });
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
