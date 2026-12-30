/**
 * Daftar Transaksi – Peminjaman & Penggunaan (module-logistik.md §4.0, D-067, D-071, D-075).
 * Referensi UI: ui/module-logistik/peminjaman/YAPALA Equipment Borrowing Dashboard.png
 */
import { escapeHtml, on, qs, qsa } from '../../../core/dom.js';
import { icon } from '../../../core/icons.js';
import { datedFilename, downloadText, toCsv } from '../../../core/csv.js';
import { debounce, formatDate, formatNumber } from '../../../core/utils.js';
import { button } from '../../../components/button.js';
import { CARD_CLASS, statCard } from '../../../components/card.js';
import { dropdown } from '../../../components/dropdown.js';
import { filterGroup, filterPanel, filterToggleButton } from '../../../components/filter-panel.js';
import { checkbox, dateInput, searchInput } from '../../../components/form.js';
import { infoTip } from '../../../components/tooltip.js';
import { segmented } from '../../../components/navigation.js';
import { pageHeader } from '../../../components/page-header.js';
import { pagination, resultSummary } from '../../../components/pagination.js';
import { emptyState, errorState, skeletonRows } from '../../../components/states.js';
import { dataTable, nextSort, syncIndeterminate } from '../../../components/table.js';
import { toast } from '../../../components/toast.js';
import { transaksiService } from '../../../services/logistik/transaksi.service.js';
import { activeFilterCount, baseFilters, readListQuery, STATUSES, toServiceParams } from './transaksi-query.js';
import { BASE, BORROWER_TYPE_LABEL, detailHref, returnHref, statusBadge, statusLabel, TYPE_LABEL, typeBadge } from './transaksi-ui.js';

const FILTER_ID = 'transaksi-filter';

/** D-077: tab & filter Status memakai daftar yang sama. */
const STATUS_ITEMS = {
  ONGOING: { label: 'Berjalan', icon: 'clock', info: 'Termasuk transaksi yang terlambat (belum dikembalikan dan sudah lewat jatuh tempo).' },
  OVERDUE: { label: 'Terlambat', icon: 'calendar-clock' },
  COMPLETED: { label: 'Selesai', icon: 'circle-check' },
  CANCELLED: { label: 'Batal', icon: 'circle-slash' }, // D-078
};

const EXPORT_COLUMNS = [
  { label: 'No. Transaksi', value: (r) => r.transaction_number },
  { label: 'Jenis', value: (r) => TYPE_LABEL[r.type] },
  { label: 'Peminjam', value: (r) => r.borrower_name },
  { label: 'Tipe Peminjam', value: (r) => BORROWER_TYPE_LABEL[r.borrower_type] },
  { label: 'Kegiatan / Keperluan', value: (r) => r.activity },
  { label: 'Lokasi Kegiatan', value: (r) => r.activity_location },
  { label: 'Tanggal Transaksi', value: (r) => r.transaction_date },
  { label: 'Jatuh Tempo', value: (r) => r.due_date },
  { label: 'Jumlah Jenis', value: (r) => r.item_count },
  { label: 'Jumlah Unit', value: (r) => r.unit_count },
  { label: 'Status', value: (r) => (r.is_overdue ? `${statusLabel(r)} (Terlambat)` : statusLabel(r)) },
  { label: 'Penanggung Jawab', value: (r) => r.pic_name },
  { label: 'No. Kontak', value: (r) => r.pic_phone },
  { label: 'Catatan', value: (r) => r.notes },
];

/* ---------- render bagian ---------- */

function rowMenu(r) {
  const items = [{ label: 'Lihat Detail', icon: 'eye', href: detailHref(r.id) }];
  if (r.status === 'ONGOING') items.push({ label: 'Kembalikan', icon: 'undo-2', href: returnHref(r.id) });
  return dropdown({
    label: `Aksi ${r.transaction_number}`,
    trigger: button({ variant: 'ghost', size: 'sm', icon: 'ellipsis', ariaLabel: `Aksi lain untuk ${r.transaction_number}` }),
    items,
  });
}

function borrowerCell(r) {
  return `<div class="flex min-w-0 items-center gap-2.5">
    <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500">${icon(r.borrower_type === 'MEMBER' ? 'user-round' : 'users', { size: 'sm' })}</span>
    <div class="min-w-0"><p class="truncate font-medium text-slate-900">${escapeHtml(r.borrower_name)}</p><p class="text-xs text-slate-500">${escapeHtml(BORROWER_TYPE_LABEL[r.borrower_type])}</p></div>
  </div>`;
}

const WIDE_ONLY = 'hidden @7xl:table-cell';

const COLUMNS = [
  {
    key: 'transaction_number',
    label: 'No. Transaksi',
    sortable: true,
    render: (r) => `<a href="${detailHref(r.id)}" class="font-semibold whitespace-nowrap text-slate-900 hover:text-primary-600">${escapeHtml(r.transaction_number)}</a><div class="mt-1 @7xl:hidden">${typeBadge(r.type, 'sm')}</div>`,
  },
  { key: 'type', label: 'Jenis', render: (r) => typeBadge(r.type, 'sm'), className: WIDE_ONLY, headerClassName: WIDE_ONLY },
  { key: 'borrower_name', label: 'Peminjam', sortable: true, render: borrowerCell, className: 'min-w-44' },
  { key: 'activity', label: 'Kegiatan / Keperluan', render: (r) => `<span class="line-clamp-2 max-w-56 text-slate-700">${escapeHtml(r.activity)}</span>`, className: WIDE_ONLY, headerClassName: WIDE_ONLY },
  { key: 'transaction_date', label: 'Tanggal', sortable: true, render: (r) => `<span class="whitespace-nowrap">${formatDate(r.transaction_date)}</span>` },
  { key: 'due_date', label: 'Jatuh Tempo', sortable: true, render: (r) => `<span class="whitespace-nowrap ${r.is_overdue ? 'font-medium text-red-600' : ''}">${formatDate(r.due_date)}</span>` },
  { key: 'unit_count', label: 'Item', align: 'right', render: (r) => `<span class="whitespace-nowrap">${formatNumber(r.unit_count)} unit</span>` },
  { key: 'status', label: 'Status', render: (r) => statusBadge(r, 'sm') },
  {
    key: 'actions',
    label: 'Aksi',
    align: 'right',
    render: (r) => `<div class="flex items-center justify-end gap-0.5">${button({ variant: 'ghost', size: 'sm', icon: 'eye', href: detailHref(r.id), ariaLabel: `Lihat ${r.transaction_number}` })}${rowMenu(r)}</div>`,
  },
];

function mobileCard(r) {
  return `<div class="flex items-start gap-3">
    <div class="min-w-0 flex-1">
      <a href="${detailHref(r.id)}" class="block"><p class="font-semibold text-slate-900">${escapeHtml(r.transaction_number)}</p><p class="truncate text-sm text-slate-600">${escapeHtml(r.borrower_name)} · ${escapeHtml(r.activity)}</p></a>
      <div class="mt-2 flex flex-wrap items-center gap-1.5">${typeBadge(r.type, 'sm')}${statusBadge(r, 'sm')}</div>
      <p class="mt-2 text-sm text-slate-700">${formatDate(r.transaction_date)} → <span class="${r.is_overdue ? 'font-medium text-red-600' : ''}">${formatDate(r.due_date)}</span> · ${formatNumber(r.unit_count)} unit</p>
    </div>
    ${rowMenu(r)}
  </div>`;
}

function statsHtml(s) {
  if (!s) return Array.from({ length: 4 }, () => `<div class="${CARD_CLASS} h-[88px] animate-pulse sm:h-[96px]"></div>`).join('');
  const pct = (n) => (s.total ? `${Math.round((n / s.total) * 100)}%` : '0%');
  return [
    statCard({ label: 'Total Transaksi', value: formatNumber(s.total), icon: 'file-text', tone: 'primary', delta: s.cancelled ? `${formatNumber(s.cancelled)} dibatalkan` : undefined, deltaTone: 'neutral' }),
    statCard({ label: 'Berjalan', value: formatNumber(s.ongoing), icon: 'clock', tone: 'warning', delta: pct(s.ongoing), deltaTone: 'warning' }),
    statCard({ label: 'Selesai', value: formatNumber(s.completed), icon: 'circle-check', tone: 'success', delta: pct(s.completed), deltaTone: 'success' }),
    statCard({ label: 'Terlambat', value: formatNumber(s.overdue), icon: 'calendar-clock', tone: 'danger', delta: pct(s.overdue), deltaTone: 'danger' }),
  ].join('');
}

/** Tab aktif: "Semua" bila tanpa status; satu status → tab itu; lebih dari satu → tidak ada tab aktif. */
function segmentHtml(q) {
  const active = q.status.length === 0 ? 'all' : q.status.length === 1 ? q.status[0] : '';
  return segmented({
    active,
    label: 'Filter status transaksi',
    action: 'segment',
    items: [{ key: 'all', label: 'Semua' }, ...STATUSES.map((key) => ({ key, label: STATUS_ITEMS[key].label, icon: STATUS_ITEMS[key].icon }))],
  });
}

/** entries: [value, label, info?] – info tampil sebagai ikon "i" (D-079). */
function checkGroup(name, filterKey, entries, values) {
  return `<div class="flex flex-col">${entries
    .map(([value, label, info]) => checkbox({ name, value, label, checked: values.includes(value), suffix: info ? infoTip({ text: info, label }) : '', attributes: { 'data-filter': filterKey } }))
    .join('')}</div>`;
}

function filterBody(q) {
  return `
    ${filterGroup({
      label: 'Periode (Tanggal Transaksi)',
      body: `<div class="grid gap-2">
        <label class="text-xs text-slate-500" for="tf-from">Dari</label>${dateInput({ id: 'tf-from', value: q.from, attributes: { 'data-filter': 'from' } })}
        <label class="text-xs text-slate-500" for="tf-to">Sampai</label>${dateInput({ id: 'tf-to', value: q.to, attributes: { 'data-filter': 'to' } })}
      </div>`,
    })}
    ${filterGroup({ label: 'Jenis', body: checkGroup('tf-type', 'type', Object.entries(TYPE_LABEL), q.type) })}
    ${filterGroup({ label: 'Status', body: checkGroup('tf-status', 'status', STATUSES.map((k) => [k, STATUS_ITEMS[k].label, STATUS_ITEMS[k].info]), q.status) })}
    ${filterGroup({ label: 'Tipe Peminjam', body: checkGroup('tf-borrower', 'borrower', Object.entries(BORROWER_TYPE_LABEL), q.borrower) })}`;
}

/* ---------- controller ---------- */

function createController(root, initialCtx) {
  let ctx = initialCtx;
  let q = readListQuery(ctx.query);
  let listRes = null;
  let reqId = 0;
  const selected = new Map();
  const el = (s) => qs(s, root);

  async function load() {
    const id = ++reqId;
    const params = toServiceParams(q);
    el('[data-list-body]').innerHTML = skeletonRows();
    el('[data-list-footer]').innerHTML = '';
    el('[data-list-summary]').innerHTML = '<span class="text-sm text-slate-500">Memuat…</span>';
    el('[data-stats]').innerHTML = statsHtml(null);
    const [res, sum] = await Promise.all([transaksiService.list(params), transaksiService.summary({ search: params.search, filters: baseFilters(q) })]);
    if (id !== reqId) return;
    listRes = res;
    el('[data-stats]').innerHTML = sum.success ? statsHtml(sum.data) : `<p class="col-span-full text-sm text-red-600">${escapeHtml(sum.message)}</p>`;
    renderList();
  }

  function renderList() {
    const body = el('[data-list-body]');
    const res = listRes;
    if (!res) return;
    if (!res.success) {
      el('[data-list-summary]').innerHTML = '';
      el('[data-list-footer]').innerHTML = '';
      body.innerHTML = errorState({ message: res.message, retryAction: 'retry' });
      return;
    }
    if (res.meta.page !== q.page && q.page !== 1) ctx.router.updateQuery({ page: res.meta.page > 1 ? res.meta.page : undefined });
    el('[data-list-summary]').innerHTML = resultSummary({ meta: res.meta, itemLabel: 'transaksi' });
    el('[data-list-footer]').innerHTML = res.data.length ? pagination({ meta: res.meta }) : '';
    if (res.data.length === 0) {
      const filtered = q.search || activeFilterCount(q) > 0;
      body.innerHTML = emptyState({
        icon: filtered ? 'search-x' : 'arrow-left-right',
        title: filtered ? 'Transaksi tidak ditemukan' : 'Belum ada transaksi',
        message: filtered ? 'Tidak ada transaksi yang cocok dengan pencarian atau filter.' : 'Catat peminjaman atau penggunaan inventaris pertama.',
        action: filtered
          ? button({ label: 'Reset Filter', icon: 'rotate-cw', variant: 'outline', attributes: { 'data-action': 'reset-filter' } })
          : button({ label: 'Tambah Transaksi', icon: 'plus', variant: 'primary', href: `#${BASE}/tambah` }),
      });
      renderSelectionBar();
      return;
    }
    body.innerHTML = dataTable({ columns: COLUMNS, rows: res.data, selectable: true, selected: new Set(selected.keys()), sort: { by: q.sort_by, order: q.sort_order }, mobileCard, caption: 'Daftar transaksi', minWidth: 760 });
    syncIndeterminate(body);
    renderSelectionBar();
  }

  function renderSelectionBar() {
    const bar = el('[data-selection-bar]');
    const n = selected.size;
    bar.classList.toggle('hidden', n === 0);
    bar.classList.toggle('flex', n > 0);
    bar.innerHTML = n
      ? `<span class="text-sm font-medium text-slate-700">${n} dipilih</span>
        ${button({ label: 'Batalkan Pilihan', size: 'sm', variant: 'ghost', attributes: { 'data-action': 'clear-selection' } })}
        ${button({ label: 'Export Terpilih', size: 'sm', variant: 'secondary', icon: 'download', attributes: { 'data-action': 'export-selected' } })}`
      : '';
  }

  function syncControls() {
    const search = el('#transaksi-search');
    if (search && document.activeElement !== search) search.value = q.search;
    el('[data-segment-slot]').innerHTML = segmentHtml(q);
    el('[data-filter-toggle-slot]').innerHTML = filterToggleButton({ id: FILTER_ID, activeCount: activeFilterCount(q) });
    el('#tf-from').value = q.from;
    el('#tf-to').value = q.to;
    ['type', 'status', 'borrower'].forEach((key) => qsa(`[data-filter="${key}"]`, root).forEach((i) => (i.checked = q[key].includes(i.value))));
  }

  const update = (patch) => ctx.router.updateQuery({ ...patch, page: undefined });
  const pushSearch = debounce((v) => update({ search: v.trim() || undefined }), 350);

  async function exportCsv(ids) {
    const params = toServiceParams(q);
    const res = await transaksiService.exportRows({ search: params.search, sort_by: q.sort_by, sort_order: q.sort_order, filters: params.filters, ids });
    if (!res.success) {
      toast.error(res.message, 'Export gagal');
      return;
    }
    if (res.data.length === 0) {
      toast.warning('Tidak ada data untuk diekspor.');
      return;
    }
    downloadText(datedFilename('transaksi'), toCsv(res.data, EXPORT_COLUMNS));
    toast.success(`${res.data.length} baris diekspor ke CSV.`);
  }

  async function handleAction(action, target) {
    switch (action) {
      case 'segment':
        update({ status: target.dataset.key === 'all' ? undefined : [target.dataset.key] });
        break;
      case 'sort': {
        const next = nextSort({ by: q.sort_by, order: q.sort_order }, target.dataset.sortKey);
        update({ sort_by: next.by, sort_order: next.order });
        break;
      }
      case 'page': {
        const page = Number(target.dataset.page);
        if (page >= 1) ctx.router.updateQuery({ page: page > 1 ? page : undefined });
        el('[data-list-summary]')?.scrollIntoView({ block: 'nearest' });
        break;
      }
      case 'reset-filter':
        ctx.router.updateQuery({ search: undefined, type: undefined, status: undefined, borrower: undefined, from: undefined, to: undefined, page: undefined });
        break;
      case 'retry':
        load();
        break;
      case 'export':
        await exportCsv();
        break;
      case 'export-selected':
        await exportCsv([...selected.keys()]);
        break;
      case 'clear-selection':
        selected.clear();
        renderList();
        break;
      default:
        break;
    }
  }

  const offs = [
    on(root, 'input', '#transaksi-search', (e) => pushSearch(e.target.value)),
    on(root, 'change', '[data-filter="from"], [data-filter="to"]', (e) => update({ [e.target.dataset.filter]: e.target.value || undefined })),
    on(root, 'change', '[data-filter="type"], [data-filter="status"], [data-filter="borrower"]', (e) => {
      const key = e.target.dataset.filter;
      const values = qsa(`[data-filter="${key}"]:checked`, root).map((i) => i.value);
      update({ [key]: values.length ? values : undefined });
    }),
    on(root, 'change', '[data-action="page-size"]', (e) => update({ page_size: Number(e.target.value) })),
    on(root, 'change', '[data-action="select-row"]', (_e, input) => {
      const row = listRes?.data?.find((r) => r.id === input.dataset.rowId) ?? selected.get(input.dataset.rowId);
      if (input.checked && row) selected.set(row.id, row);
      else selected.delete(input.dataset.rowId);
      renderList();
    }),
    on(root, 'change', '[data-action="select-all"]', (_e, input) => {
      (listRes?.data ?? []).forEach((r) => (input.checked ? selected.set(r.id, r) : selected.delete(r.id)));
      renderList();
    }),
    on(root, 'click', '[data-action]', (_e, target) => {
      if (target.matches('input, select')) return;
      handleAction(target.dataset.action, target);
    }),
  ];

  load();

  return {
    update(nextCtx) {
      ctx = nextCtx;
      q = readListQuery(ctx.query);
      syncControls();
      load();
    },
    destroy() {
      pushSearch.cancel();
      offs.forEach((off) => off());
    },
  };
}

let controller = null;

export default {
  render(ctx) {
    const q = readListQuery(ctx.query);
    return `${pageHeader({
      title: 'Transaksi',
      subtitle: 'Kelola transaksi peminjaman, penggunaan, dan pengembalian inventaris YAPALA.',
      icon: 'arrow-left-right',
      actions: `<div class="w-full lg:w-96">${searchInput({ id: 'transaksi-search', value: q.search, placeholder: 'Cari nomor, nama peminjam, atau kegiatan…' })}</div>`,
    })}
    <div class="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4" data-stats aria-live="polite">${statsHtml(null)}</div>
    <div class="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <div data-segment-slot class="min-w-0">${segmentHtml(q)}</div>
      <div class="flex flex-wrap gap-2">
        ${button({ label: 'Export', icon: 'download', variant: 'secondary', attributes: { 'data-action': 'export' } })}
        ${button({ label: 'Tambah Transaksi', icon: 'plus', variant: 'primary', href: `#${BASE}/tambah` })}
      </div>
    </div>
    <div class="flex flex-col gap-4 lg:grid lg:grid-cols-[250px_minmax(0,1fr)] lg:items-start lg:gap-5">
      ${filterPanel({
        id: FILTER_ID,
        body: `<div data-filter-body class="space-y-5">${filterBody(q)}</div>`,
        footer: button({ label: 'Reset Filter', icon: 'rotate-cw', variant: 'outline', block: true, attributes: { 'data-action': 'reset-filter' } }),
      })}
      <section class="${CARD_CLASS} @container min-w-0">
        <div class="flex flex-wrap items-center justify-between gap-3 px-4 pt-4 pb-3">
          <div data-list-summary></div>
          <span data-filter-toggle-slot>${filterToggleButton({ id: FILTER_ID, activeCount: activeFilterCount(q) })}</span>
        </div>
        <div data-selection-bar class="hidden flex-wrap items-center gap-2 border-y border-primary-100 bg-primary-50/50 px-4 py-2"></div>
        <div data-list-body>${skeletonRows()}</div>
        <div class="border-t border-slate-100 p-4" data-list-footer></div>
      </section>
    </div>`;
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
