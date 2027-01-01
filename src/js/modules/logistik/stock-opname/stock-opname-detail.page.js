/**
 * Detail Stock Opname (module-logistik.md §5.0; D-098 s.d. D-114).
 * Route: #/logistik/stock-opname/detail?id=SOP-00001
 * Satu halaman untuk seluruh alur: Mulai Hitung → isi hasil (Simpan Sementara) → Selesai Hitung →
 * Review selisih + Penyesuaian Stok per barang → Finalisasi.
 * Referensi UI: ui/module-logistik/stock-opname/Inventory Stock Opname Dashboard.png
 * Perbedaan dari mockup (keputusan): tab Lampiran ditunda (OQ-002); input hasil hitung langsung di tabel.
 */
import { escapeHtml, on, qs, qsa } from '../../../core/dom.js';
import { datedFilename, downloadText, toCsv } from '../../../core/csv.js';
import { icon } from '../../../core/icons.js';
import { formatDate, formatDateTime, formatNumber } from '../../../core/utils.js';
import { button, setButtonLoading } from '../../../components/button.js';
import { card, CARD_CLASS } from '../../../components/card.js';
import { dropdown } from '../../../components/dropdown.js';
import { searchInput } from '../../../components/form.js';
import { confirmDialog } from '../../../components/overlay.js';
import { pageHeader } from '../../../components/page-header.js';
import { errorState, loadingState, notFoundState } from '../../../components/states.js';
import { toast } from '../../../components/toast.js';
import { stockOpnameService } from '../../../services/logistik/stock-opname.service.js';
import { validateSaveCount } from '../../../services/logistik/stock-opname.validation.js';
import { trackingBadge, variantSpecText } from '../inventaris/inventaris-ui.js';
import { summaryRows, uomOf } from '../transaksi/transaksi-ui.js';
import { openAdjustDialog, openCancelDialog, openFinalizeDialog, openUnitCheck, printBeritaAcara } from './stock-opname-actions.js';
import { BASE, diffText, editHref, HISTORY_LABEL, locationsText, SCOPE_LABEL, STATE_LABEL, stateBadge, statusBadge } from './stock-opname-ui.js';

const inventarisHref = (id) => `#/logistik/inventaris/detail?id=${encodeURIComponent(id)}`;
const BLOCKER_HREF = {
  TRANSACTION: (id) => `#/logistik/transaksi/detail?id=${encodeURIComponent(id)}`,
  MAINTENANCE: (id) => `#/logistik/perawatan/detail?id=${encodeURIComponent(id)}`,
  OPNAME: (id) => `#${BASE}/detail?id=${encodeURIComponent(id)}`,
};
const BLOCKER_TEXT = { TRANSACTION: 'masih keluar di transaksi', MAINTENANCE: 'sedang dirawat di', OPNAME: 'sedang dihitung di' };

const EXPORT_COLUMNS = [
  { label: 'Kode Varian', value: (l) => l.variant.variant_code },
  { label: 'Nama', value: (l) => l.variant.name },
  { label: 'Spesifikasi', value: (l) => variantSpecText(l.variant) },
  { label: 'Lokasi', value: (l) => l.location.name },
  { label: 'Tipe', value: (l) => (l.tracking_type === 'SERIALIZED' ? 'Serialized' : 'Non-Serialized') },
  { label: 'Stok Sistem', value: (l) => l.system_quantity },
  { label: 'Hasil Hitung', value: (l) => l.physical_quantity },
  { label: 'Selisih', value: (l) => l.difference },
  { label: 'Status', value: (l) => STATE_LABEL[l.state] },
  { label: 'Unit Tidak Ditemukan', value: (l) => l.units.filter((u) => u.found === false).map((u) => u.inventory_code).join(', ') },
  { label: 'Catatan', value: (l) => l.notes },
  { label: 'Penyesuaian', value: (l) => (l.adjustment ? `-${l.adjustment.quantity}: ${l.adjustment.reason}` : '') },
];

/* ---------- state lokal hasil hitung (belum disimpan) ---------- */

/** Gabungkan line tersimpan dengan perubahan lokal → nilai efektif + state turunan. */
function effective(line, edit) {
  if (!edit) return line;
  const l = { ...line };
  if (line.tracking_type === 'SERIALIZED' && edit.found_unit_ids) {
    const found = new Set(edit.found_unit_ids);
    l.units = line.units.map((u) => ({ ...u, found: found.has(u.id) }));
    l.physical_quantity = edit.found_unit_ids.length;
  } else if ('physical_quantity' in edit) {
    l.physical_quantity = edit.physical_quantity;
  }
  if ('notes' in edit) l.notes = edit.notes;
  if (!l.adjustment) {
    l.difference = l.physical_quantity === null ? null : l.physical_quantity - l.system_quantity;
    l.state = l.difference === null ? 'PENDING' : l.difference === 0 ? 'MATCH' : l.difference < 0 ? 'SHORT' : 'OVER';
  }
  return l;
}

function totalsOf(lines) {
  const counted = lines.filter((l) => l.physical_quantity !== null);
  const n = (s) => lines.filter((l) => l.state === s).length;
  return {
    system: lines.reduce((s, l) => s + l.system_quantity, 0),
    physical: counted.reduce((s, l) => s + l.physical_quantity, 0),
    difference: counted.reduce((s, l) => s + l.difference, 0),
    match: n('MATCH'),
    short: n('SHORT'),
    over: n('OVER'),
    adjusted: n('ADJUSTED'),
    pending: n('PENDING'),
  };
}

/* ---------- render ---------- */

function headerActions(d, dirty) {
  const menu = [];
  if (['DRAFT', 'COUNTING', 'REVIEW'].includes(d.status)) menu.push({ label: d.status === 'DRAFT' ? 'Edit Stock Opname' : 'Edit Data Info', icon: 'pencil', href: editHref(d.id) });
  const hasAdjustment = d.lines.some((l) => l.adjustment);
  if (['DRAFT', 'COUNTING', 'REVIEW'].includes(d.status) && !hasAdjustment) menu.push({ label: 'Batalkan Stock Opname', icon: 'circle-slash', action: 'cancel', danger: true });
  const counting = d.status === 'COUNTING' || d.status === 'REVIEW';
  let primary = '';
  if (d.status === 'DRAFT') primary = button({ label: 'Mulai Hitung', icon: 'play', variant: 'primary', attributes: { 'data-action': 'start' } });
  if (d.status === 'COUNTING') primary = button({ label: 'Selesai Hitung', icon: 'check', variant: 'primary', attributes: { 'data-action': 'submit' } });
  if (d.status === 'REVIEW') primary = button({ label: 'Finalisasi', icon: 'circle-check', variant: 'primary', attributes: { 'data-action': 'finalize' } });
  return `${button({ label: 'Export', icon: 'download', variant: 'secondary', attributes: { 'data-action': 'export' } })}
    ${button({ label: 'Cetak Berita Acara', icon: 'printer', variant: 'secondary', attributes: { 'data-action': 'print' } })}
    ${counting ? button({ label: dirty ? 'Simpan Sementara •' : 'Simpan Sementara', icon: 'save', variant: dirty ? 'outline' : 'secondary', attributes: { 'data-action': 'save' } }) : ''}
    ${primary}
    ${menu.length ? dropdown({ label: 'Aksi lain', trigger: button({ variant: 'secondary', icon: 'ellipsis', ariaLabel: 'Aksi lain' }), items: menu }) : ''}`;
}

/** Progress: Draf → Penghitungan → Review → Selesai | Batal (D-098). */
function progress(d) {
  const at = (action) => d.history.find((h) => h.action === action)?.at;
  const order = ['DRAFT', 'COUNTING', 'REVIEW', 'COMPLETED'];
  const reached = d.status === 'CANCELLED' ? (d.started_date ? (at('SUBMIT_COUNT') ? 2 : 1) : 0) : order.indexOf(d.status);
  const steps = [
    { label: 'Draf', at: formatDateTime(d.created_at), done: true },
    { label: 'Penghitungan', at: d.started_date ? formatDate(d.started_date) : '-', done: reached >= 1 },
    { label: 'Review', at: at('SUBMIT_COUNT') ? formatDateTime(at('SUBMIT_COUNT')) : '-', done: reached >= 2 },
    d.status === 'CANCELLED'
      ? { label: 'Batal', at: formatDateTime(d.cancel_info?.cancelled_at), done: true, cancel: true }
      : { label: 'Selesai', at: d.completed_date ? formatDate(d.completed_date) : '-', done: d.status === 'COMPLETED' },
  ];
  return `<ol class="relative flex items-start" aria-label="Progress stock opname"><span class="absolute top-4 right-[12%] left-[12%] h-0.5 bg-slate-200" aria-hidden="true"></span>${steps
    .map(
      (st) => `<li class="relative flex flex-1 flex-col items-center text-center">
        <span class="relative z-10 flex h-9 w-9 items-center justify-center rounded-full ${st.done ? `${st.cancel ? 'bg-slate-500' : 'bg-emerald-600'} text-white` : 'border-2 border-slate-300 bg-white text-slate-300'}">${icon(st.done ? (st.cancel ? 'x' : 'check') : 'clock', { size: 'sm' })}</span>
        <p class="mt-2 text-sm font-semibold ${st.done ? 'text-slate-900' : 'text-slate-500'}">${escapeHtml(st.label)}</p>
        <p class="text-xs text-slate-500">${escapeHtml(st.at)}</p>
      </li>`,
    )
    .join('')}</ol>`;
}

function tiles(d, lines) {
  const t = totalsOf(lines);
  const draft = d.status === 'DRAFT' || (d.status === 'CANCELLED' && !d.started_date);
  const tile = (iconName, label, value, cls) => `<div class="flex items-center gap-3 rounded-xl ${cls} p-3"><span class="text-slate-700">${icon(iconName, { size: 'md' })}</span><div><p class="text-lg font-bold text-slate-900">${value}</p><p class="text-xs text-slate-600">${label}</p></div></div>`;
  return `<div class="grid grid-cols-2 gap-3 xl:grid-cols-4" data-result-summary>
    ${tile('package', 'Jenis', formatNumber(d.item_count), 'bg-sky-50')}
    ${tile('boxes', draft ? 'Stok Sistem (live)' : 'Stok Sistem', formatNumber(t.system), 'bg-emerald-50')}
    ${tile('clipboard-list', 'Hasil Hitung', draft ? '-' : formatNumber(t.physical), 'bg-amber-50')}
    ${tile('triangle-alert', 'Selisih', draft ? '-' : diffText(t.difference), 'bg-violet-50')}
  </div>
  ${draft ? '' : `<p class="mt-3 text-xs text-slate-500">${formatNumber(t.match)} sesuai · ${formatNumber(t.short)} kurang · ${formatNumber(t.adjusted)} disesuaikan · ${formatNumber(t.over)} lebih · ${formatNumber(t.pending)} belum dihitung</p>`}`;
}

function countCell(d, l, i) {
  const editable = (d.status === 'COUNTING' || d.status === 'REVIEW') && !l.adjustment;
  const uom = escapeHtml(uomOf(l.variant));
  if (d.status === 'DRAFT' || (d.status === 'CANCELLED' && !d.started_date)) return '<span class="text-slate-400">-</span>';
  if (l.tracking_type === 'SERIALIZED') {
    const missing = l.units.filter((u) => u.found === false);
    const text = l.physical_quantity === null ? '<span class="text-slate-500">Belum dicek</span>' : `<span class="font-medium text-slate-900">${formatNumber(l.physical_quantity)} / ${formatNumber(l.units.length)} unit</span>`;
    return `<div class="flex flex-col items-start gap-1">${text}${missing.length ? `<span class="text-xs text-red-600">Tidak ada: ${escapeHtml(missing.map((u) => u.inventory_code).join(', '))}</span>` : ''}${editable ? button({ label: l.physical_quantity === null ? 'Cek Unit' : 'Ubah', size: 'sm', variant: 'outline', icon: 'barcode', attributes: { 'data-action': 'check-units', 'data-line': l.id } }) : ''}</div>`;
  }
  if (!editable) return `<span class="font-medium whitespace-nowrap text-slate-900">${l.physical_quantity === null ? '-' : `${formatNumber(l.physical_quantity)} ${uom}`}</span>`;
  return `<input id="soc-${i}" type="number" inputmode="numeric" min="0" step="1" value="${l.physical_quantity ?? ''}" class="h-9 w-24 rounded-lg border border-slate-200 px-2 text-right text-sm focus:border-primary-400 focus:outline-none" data-count-input="${escapeHtml(l.id)}" aria-label="Hasil hitung ${escapeHtml(l.variant.variant_code)} di ${escapeHtml(l.location.name)}">`;
}

function noteCell(d, l, i) {
  const editable = (d.status === 'COUNTING' || d.status === 'REVIEW') && !l.adjustment;
  const adj = l.adjustment ? `<p class="mt-1 text-xs text-amber-700">Disesuaikan −${formatNumber(l.adjustment.quantity)} · ${escapeHtml(l.adjustment.reason)} <span class="text-slate-500">(${escapeHtml(l.adjustment.adjusted_by)}, ${escapeHtml(formatDateTime(l.adjustment.adjusted_at))})</span></p>` : '';
  if (!editable) return `<span class="text-xs text-slate-600">${escapeHtml(l.notes ?? '')}</span>${adj}`;
  return `<input id="son-${i}" type="text" maxlength="250" value="${escapeHtml(l.notes ?? '')}" placeholder="Catatan (opsional)" class="h-9 w-full min-w-40 rounded-lg border border-slate-200 px-2 text-sm focus:border-primary-400 focus:outline-none" data-note-input="${escapeHtml(l.id)}" aria-label="Catatan ${escapeHtml(l.variant.variant_code)}">${adj}`;
}

function linesTable(d, lines) {
  const showActions = d.status === 'REVIEW';
  const rows = lines
    .map((l, i) => {
      const action = showActions && l.state === 'SHORT' ? button({ label: 'Sesuaikan Stok', size: 'sm', variant: 'danger', icon: 'check', attributes: { 'data-action': 'adjust', 'data-line': l.id } }) : '';
      const search = [l.variant.variant_code, l.variant.name, variantSpecText(l.variant), l.location.name].join(' ').toLowerCase();
      return `<tr data-line-id="${escapeHtml(l.id)}" data-search="${escapeHtml(search)}" class="align-top">
        <td class="px-3 py-3 text-slate-500">${i + 1}</td>
        <td class="px-3 py-3"><a href="${inventarisHref(l.variant.id)}" class="font-semibold text-slate-900 hover:text-primary-600">${escapeHtml(l.variant.name)}</a><p class="text-xs text-slate-500">${escapeHtml(l.variant.variant_code)} · ${escapeHtml(variantSpecText(l.variant))}</p><div class="mt-1 flex flex-wrap items-center gap-1">${trackingBadge(l.tracking_type, 'sm')}<span class="text-xs text-slate-500">${icon('map-pin', { size: 'xs', className: 'inline' })} ${escapeHtml(l.location.name)}</span></div></td>
        <td class="px-3 py-3 text-right font-medium whitespace-nowrap text-slate-900">${formatNumber(l.system_quantity)} ${escapeHtml(uomOf(l.variant))}</td>
        <td class="px-3 py-3">${countCell(d, l, i)}</td>
        <td class="px-3 py-3 text-right font-semibold whitespace-nowrap ${l.difference < 0 ? 'text-red-600' : l.difference > 0 ? 'text-sky-700' : 'text-slate-700'}" data-diff>${diffText(l.difference)}</td>
        <td class="px-3 py-3" data-state>${d.status === 'DRAFT' ? '' : stateBadge(l.state)}</td>
        <td class="px-3 py-3">${noteCell(d, l, i)}${action ? `<div class="mt-2">${action}</div>` : ''}</td>
      </tr>`;
    })
    .join('');
  return `<div class="overflow-x-auto"><table class="w-full min-w-[900px] text-sm">
    <thead class="bg-slate-50 text-left text-xs font-semibold text-slate-600"><tr><th class="px-3 py-3">No.</th><th class="px-3 py-3">Peralatan</th><th class="px-3 py-3 text-right">Stok Sistem</th><th class="px-3 py-3">Hasil Hitung</th><th class="px-3 py-3 text-right">Selisih</th><th class="px-3 py-3">Status</th><th class="px-3 py-3">Catatan / Penyesuaian</th></tr></thead>
    <tbody class="divide-y divide-slate-100">${rows}</tbody>
  </table></div>`;
}

function guide(d, lines) {
  const t = totalsOf(lines);
  const box = (tone, iconName, html) => `<div class="flex items-start gap-2 rounded-lg ${tone} px-3 py-2 text-sm">${icon(iconName, { size: 'sm', className: 'mt-0.5 shrink-0' })}<div>${html}</div></div>`;
  if (d.status === 'DRAFT') return box('bg-sky-50 text-sky-800', 'info', 'Stok sistem masih berubah mengikuti transaksi. Klik <strong>Mulai Hitung</strong> setelah semua barang terkumpul (tidak dipinjam/digunakan/dirawat); stok sistem lalu dicatat dan barang dikunci.');
  if (d.status === 'COUNTING') return box('bg-amber-50 text-amber-800', 'clock', `Isi hasil hitung fisik lalu <strong>Simpan Sementara</strong>. ${t.pending ? `${formatNumber(t.pending)} barang belum dihitung.` : 'Semua barang sudah dihitung — klik <strong>Selesai Hitung</strong>.'}`);
  if (d.status === 'REVIEW') {
    return t.short
      ? box('bg-red-50 text-red-700', 'triangle-alert', `${formatNumber(t.short)} barang kurang. Bila barang ketemu, ubah hasil hitung lalu Simpan Sementara. Bila tidak ketemu, klik <strong>Sesuaikan Stok</strong> dengan keterangan. Finalisasi bisa dilakukan setelah semua diputuskan.`)
      : box('bg-emerald-50 text-emerald-800', 'circle-check', 'Semua selisih sudah diputuskan. Klik <strong>Finalisasi</strong> untuk mengunci hasil.');
  }
  return '';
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

function blockersCard(blockers) {
  if (!blockers?.length) return '';
  return `<section class="rounded-(--radius-card) border border-red-200 bg-red-50 p-4 text-sm text-red-800" data-blockers>
    <p class="mb-2 flex items-center gap-2 font-semibold">${icon('triangle-alert', { size: 'sm' })}Belum bisa mulai menghitung – barang belum terkumpul</p>
    <ul class="list-disc space-y-1 pl-5">${blockers
      .map((b) => `<li>${escapeHtml(b.variant_code)} (${escapeHtml(b.location.name)}) ${BLOCKER_TEXT[b.type]} <a class="font-semibold underline" href="${BLOCKER_HREF[b.type](b.ref.id)}">${escapeHtml(b.ref.number)}</a></li>`)
      .join('')}</ul>
  </section>`;
}

function pageHtml(d, lines, dirty, blockers) {
  const info = summaryRows([
    ['file-text', 'Nama Opname', escapeHtml(d.name)],
    ['calendar', 'Periode', escapeHtml(`${formatDate(d.period_start)} – ${formatDate(d.period_end)}`)],
    ['map-pin', 'Lokasi', escapeHtml(locationsText(d.locations))],
    ['user-round', 'Penyelenggara', escapeHtml(d.organizer_name)],
    ['list', 'Cara Memilih', escapeHtml(SCOPE_LABEL[d.scope])],
    ['file-text', 'Deskripsi', escapeHtml(d.description ?? '')],
  ]);
  const extra = d.completion_info
    ? card({ title: 'Hasil Akhir', icon: 'circle-check', body: summaryRows([['calendar', 'Tanggal Finalisasi', escapeHtml(formatDate(d.completion_info.completed_date))], ['user-round', 'Oleh', escapeHtml(d.completion_info.completed_by)], ['file-text', 'Catatan', escapeHtml(d.completion_info.summary_notes ?? '')]]) })
    : d.cancel_info
      ? card({ title: 'Pembatalan', icon: 'circle-slash', body: summaryRows([['clock', 'Waktu', escapeHtml(formatDateTime(d.cancel_info.cancelled_at))], ['user-round', 'Oleh', escapeHtml(d.cancel_info.cancelled_by)], ['file-text', 'Alasan', escapeHtml(d.cancel_info.reason)]]) })
      : '';
  return `${pageHeader({ title: 'Detail Stock Opname', subtitle: 'Informasi lengkap, hasil perhitungan, dan selisih stok peralatan.', backHref: `#${BASE}`, actions: `<div class="flex flex-wrap justify-end gap-2" data-header-actions>${headerActions(d, dirty)}</div>` })}
    <div class="grid gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div class="min-w-0 space-y-4">
        <section class="${CARD_CLASS} flex flex-wrap items-center gap-4 p-4 sm:p-5">
          <span class="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-500">${icon('clipboard-check', { size: 'xl' })}</span>
          <div class="min-w-0 flex-1">
            <p class="text-sm text-slate-500">No. Opname</p>
            <p class="text-2xl font-bold tracking-tight text-slate-900" data-opname-number>${escapeHtml(d.opname_number)}</p>
          </div>
          <div class="flex flex-wrap gap-2" data-status>${statusBadge(d.status)}</div>
        </section>
        ${blockersCard(blockers)}
        ${card({ title: 'Informasi Stock Opname', icon: 'info', body: info })}
        ${card({ title: 'Ringkasan Hasil', icon: 'layers', body: `<div data-tiles>${tiles(d, lines)}</div>` })}
        <section class="${CARD_CLASS} min-w-0">
          <div class="flex flex-col gap-3 px-4 pt-4 sm:px-5 sm:pt-5">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <h2 class="flex items-center gap-2.5 text-base font-semibold text-slate-900">${icon('layers', { size: 'md' })}Daftar Peralatan</h2>
              <div class="w-full sm:w-72">${searchInput({ id: 'so-line-search', placeholder: 'Cari peralatan (nama, kode, lokasi)…' })}</div>
            </div>
            <div data-guide>${guide(d, lines)}</div>
          </div>
          <div class="mt-3" data-lines>${linesTable(d, lines)}</div>
          <p class="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">${formatNumber(lines.length)} baris (${formatNumber(d.item_count)} jenis)</p>
        </section>
      </div>
      <div class="space-y-4">
        ${card({ title: 'Progress Stock Opname', icon: 'circle-check', body: progress(d) })}
        ${extra}
        ${card({ title: 'Riwayat Aktivitas', icon: 'history', body: historyList(d) })}
      </div>
    </div>`;
}

/* ---------- controller ---------- */

function createController(root, initialCtx) {
  let ctx = initialCtx;
  let detail = null;
  let blockers = null;
  let busy = false;
  const edits = new Map();
  const el = (s) => qs(s, root);

  const lines = () => (detail ? detail.lines.map((l) => effective(l, edits.get(l.id))) : []);
  const dirty = () => edits.size > 0;

  function renderNotFound(message) {
    root.innerHTML = `${pageHeader({ title: 'Detail Stock Opname', backHref: `#${BASE}` })}
      <div class="${CARD_CLASS}">${notFoundState({
        title: 'Stock opname tidak ditemukan',
        message: message || 'Data stock opname dengan ID tersebut tidak ada. Periksa kembali tautan atau kembali ke daftar.',
        action: button({ label: 'Kembali ke Daftar Stock Opname', icon: 'arrow-left', variant: 'primary', href: `#${BASE}` }),
      })}</div>`;
  }

  function render() {
    root.innerHTML = pageHtml(detail, lines(), dirty(), blockers);
  }

  /** Render ulang bagian yang bergantung pada hasil hitung lokal (tanpa merusak fokus input lain). */
  function refreshLive() {
    const ls = lines();
    el('[data-tiles]').innerHTML = tiles(detail, ls);
    el('[data-guide]').innerHTML = guide(detail, ls);
    el('[data-header-actions]').innerHTML = headerActions(detail, dirty());
    ls.forEach((l) => {
      const row = root.querySelector(`tr[data-line-id="${CSS.escape(l.id)}"]`);
      if (!row) return;
      const diff = qs('[data-diff]', row);
      diff.textContent = diffText(l.difference);
      diff.className = `px-3 py-3 text-right font-semibold whitespace-nowrap ${l.difference < 0 ? 'text-red-600' : l.difference > 0 ? 'text-sky-700' : 'text-slate-700'}`;
      qs('[data-state]', row).innerHTML = stateBadge(l.state);
    });
  }

  async function load() {
    const id = ctx.query.id;
    if (typeof id !== 'string' || !id.trim()) {
      renderNotFound('ID stock opname tidak ada pada alamat halaman.');
      return;
    }
    root.innerHTML = loadingState({ label: 'Memuat detail stock opname…' });
    const res = await stockOpnameService.get(id);
    if (!res.success) {
      if (res.code === 'NOT_FOUND') renderNotFound();
      else root.innerHTML = `${pageHeader({ title: 'Detail Stock Opname', backHref: `#${BASE}` })}<div class="${CARD_CLASS}">${errorState({ message: res.message, retryAction: 'retry' })}</div>`;
      return;
    }
    apply(res.data);
  }

  function apply(d) {
    detail = d;
    edits.clear();
    render();
  }

  function savePayload() {
    return {
      id: detail.id,
      updated_at: detail.updated_at,
      lines: [...edits.entries()].map(([lineId, e]) => {
        const out = { line_id: lineId };
        if ('physical_quantity' in e) out.physical_quantity = e.physical_quantity;
        if (e.found_unit_ids) out.found_unit_ids = e.found_unit_ids;
        if ('notes' in e) out.notes = e.notes;
        return out;
      }),
    };
  }

  /** Simpan Sementara. Mengembalikan true bila tersimpan (atau tidak ada perubahan). */
  async function save({ quiet = false } = {}) {
    if (!dirty()) return true;
    const payload = savePayload();
    const shape = detail.lines.map((l) => ({ id: l.id, tracking_type: l.tracking_type, unit_ids: l.units.map((u) => u.id), adjusted: Boolean(l.adjustment) }));
    const errors = validateSaveCount(payload, shape);
    if (errors.length) {
      toast.error(errors.map((e) => e.message).join(' '), 'Hasil hitung belum valid');
      return false;
    }
    const res = await stockOpnameService.saveCount(payload);
    if (res.success) {
      if (!quiet) toast.success(res.message);
      apply(res.data);
      return true;
    }
    toast.error(`${res.message} ${(res.errors ?? []).map((e) => e.message).join(' ')}`.trim(), res.code === 'CONFLICT' ? 'Data berubah' : 'Gagal menyimpan');
    if (res.code === 'CONFLICT') load();
    return false;
  }

  async function runDialog(promise) {
    const result = await promise;
    if (result === 'reload') load();
    else if (result) {
      blockers = null;
      apply(result);
    }
  }

  async function handle(action, target) {
    switch (action) {
      case 'retry':
        load();
        break;
      case 'print':
        printBeritaAcara({ ...detail, lines: lines() });
        break;
      case 'export':
        downloadText(datedFilename(`stock-opname-${detail.opname_number}`), toCsv(lines(), EXPORT_COLUMNS));
        toast.success(`${lines().length} baris diekspor ke CSV.`);
        break;
      case 'start': {
        const okStart = await confirmDialog({
          title: 'Mulai menghitung?',
          message: `Stok sistem ${detail.opname_number} akan dicatat sekarang dan ${formatNumber(detail.line_count)} baris barang dikunci (tidak bisa dipinjam/digunakan/dirawat) sampai stock opname selesai atau dibatalkan.`,
          confirmLabel: 'Ya, Mulai Hitung',
        });
        if (!okStart) break;
        setButtonLoading(target, true, 'Memulai…');
        const res = await stockOpnameService.start({ id: detail.id, updated_at: detail.updated_at });
        setButtonLoading(target, false);
        if (res.success) {
          blockers = null;
          toast.success(res.message, 'Penghitungan dimulai');
          apply(res.data);
        } else if (res.code === 'VALIDATION_ERROR' && res.errors?.[0]?.blockers) {
          blockers = res.errors[0].blockers;
          render();
          toast.error(res.message, 'Belum bisa mulai');
          el('[data-blockers]')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        } else {
          toast.error(res.message, res.code === 'CONFLICT' ? 'Data berubah' : 'Gagal memulai');
          if (res.code === 'CONFLICT') load();
        }
        break;
      }
      case 'save':
        setButtonLoading(target, true, 'Menyimpan…');
        if (!dirty()) toast.info('Tidak ada perubahan hasil hitung.');
        await save();
        setButtonLoading(target, false);
        break;
      case 'submit': {
        if (!(await save({ quiet: true }))) break;
        const pending = totalsOf(lines()).pending;
        if (pending) {
          toast.error(`${pending} barang belum dihitung.`, 'Belum bisa selesai hitung');
          break;
        }
        const okSubmit = await confirmDialog({ title: 'Selesai menghitung?', message: 'Status pindah ke Review. Selisih ditampilkan; hasil hitung masih bisa diubah bila barang ditemukan.', confirmLabel: 'Ya, Selesai Hitung' });
        if (!okSubmit) break;
        const res = await stockOpnameService.submitCount({ id: detail.id, updated_at: detail.updated_at });
        if (res.success) {
          toast.success(res.message, 'Masuk tahap Review');
          apply(res.data);
        } else {
          toast.error(`${res.message} ${(res.errors ?? []).map((e) => e.message).join(' ')}`.trim(), 'Gagal');
          if (res.code === 'CONFLICT') load();
        }
        break;
      }
      case 'finalize': {
        if (!(await save({ quiet: true }))) break;
        const t = totalsOf(lines());
        if (t.short) {
          toast.error(`${t.short} barang kurang belum disesuaikan. Ubah hasil hitung bila ketemu, atau Sesuaikan Stok.`, 'Belum bisa finalisasi');
          break;
        }
        await runDialog(openFinalizeDialog(detail));
        break;
      }
      case 'adjust': {
        if (dirty()) {
          toast.warning('Simpan dulu perubahan hasil hitung sebelum menyesuaikan stok.');
          break;
        }
        const line = detail.lines.find((l) => l.id === target.dataset.line);
        if (line) await runDialog(openAdjustDialog(detail, line));
        break;
      }
      case 'cancel':
        await runDialog(openCancelDialog(detail));
        break;
      case 'check-units': {
        const line = lines().find((l) => l.id === target.dataset.line);
        if (!line) break;
        // Belum dicek → semua unit tercentang sebagai titik awal; sudah dicek → unit yang ditemukan.
        const preset = line.physical_quantity === null ? line.units.map((u) => u.id) : line.units.filter((u) => u.found).map((u) => u.id);
        const ids = await openUnitCheck(line, preset);
        if (ids === null) break;
        edits.set(line.id, { ...(edits.get(line.id) ?? {}), found_unit_ids: ids });
        const scroll = window.scrollY;
        render();
        window.scrollTo({ top: scroll });
        break;
      }
      default:
        break;
    }
  }

  const offs = [
    on(root, 'input', '[data-count-input]', (_e, input) => {
      const raw = input.value.trim();
      const value = raw === '' ? null : Number(raw);
      edits.set(input.dataset.countInput, { ...(edits.get(input.dataset.countInput) ?? {}), physical_quantity: Number.isFinite(value) ? value : raw });
      refreshLive();
    }),
    on(root, 'input', '[data-note-input]', (_e, input) => {
      edits.set(input.dataset.noteInput, { ...(edits.get(input.dataset.noteInput) ?? {}), notes: input.value.trim() || null });
      el('[data-header-actions]').innerHTML = headerActions(detail, dirty());
    }),
    on(root, 'input', '#so-line-search', (e) => {
      const term = e.target.value.trim().toLowerCase();
      qsa('tr[data-line-id]', root).forEach((tr) => tr.classList.toggle('hidden', Boolean(term) && !tr.dataset.search.includes(term)));
    }),
    on(root, 'click', '[data-action]', async (_e, target) => {
      if (busy || target.matches('input, select')) return;
      busy = true;
      try {
        await handle(target.dataset.action, target);
      } finally {
        busy = false;
      }
    }),
  ];

  load();

  return {
    update(nextCtx) {
      const changed = nextCtx.query.id !== ctx.query.id;
      ctx = nextCtx;
      if (changed) {
        blockers = null;
        load();
      }
    },
    destroy() {
      offs.forEach((off) => off());
    },
  };
}

let controller = null;

export default {
  render() {
    return loadingState({ label: 'Memuat detail stock opname…' });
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
