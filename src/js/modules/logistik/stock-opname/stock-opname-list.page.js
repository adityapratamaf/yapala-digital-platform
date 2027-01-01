/**
 * Daftar Stock Opname (module-logistik.md §5.0; D-098, D-106, D-110, D-114).
 * Referensi UI: ui/module-logistik/stock-opname/YAPALA Stock Opname Dashboard.png
 * Perbedaan dari mockup (keputusan): tab = filter Status lengkap (D-110); kartu tanpa "+N bulan ini";
 * filter Penyelenggara diganti pencarian (D-114 #9).
 */
import { escapeHtml, on, qs, qsa } from '../../../core/dom.js';
import { datedFilename, downloadText, toCsv } from '../../../core/csv.js';
import { debounce, formatDate, formatNumber } from '../../../core/utils.js';
import { button } from '../../../components/button.js';
import { CARD_CLASS, statCard } from '../../../components/card.js';
import { dropdown } from '../../../components/dropdown.js';
import { filterGroup, filterPanel, filterToggleButton } from '../../../components/filter-panel.js';
import { checkbox, dateInput, searchInput, select } from '../../../components/form.js';
import { segmented } from '../../../components/navigation.js';
import { pageHeader } from '../../../components/page-header.js';
import { pagination, resultSummary } from '../../../components/pagination.js';
import { emptyState, errorState, skeletonRows } from '../../../components/states.js';
import { dataTable, nextSort, syncIndeterminate } from '../../../components/table.js';
import { toast } from '../../../components/toast.js';
import { masterDataService } from '../../../services/logistik/master-data.service.js';
import { stockOpnameService } from '../../../services/logistik/stock-opname.service.js';
import { activeFilterCount, baseFilters, readListQuery, STATUSES, toServiceParams } from './stock-opname-query.js';
import { createHref, detailHref, diffText, locationsText, STATUS_LABEL, statusBadge } from './stock-opname-ui.js';

const FILTER_ID = 'so-filter';

/** D-110: tab & filter Status memakai daftar yang sama. */
const STATUS_ITEMS = {
  DRAFT: { label: 'Draf', icon: 'file-text' },
  COUNTING: { label: 'Penghitungan', icon: 'clock' },
  REVIEW: { label: 'Review', icon: 'clipboard-list' },
  COMPLETED: { label: 'Selesai', icon: 'circle-check' },
  CANCELLED: { label: 'Batal', icon: 'circle-slash' },
};

const EXPORT_COLUMNS = [
  { label: 'No. Opname', value: (r) => r.opname_number },
  { label: 'Nama Stock Opname', value: (r) => r.name },
  { label: 'Status', value: (r) => STATUS_LABEL[r.status] },
  { label: 'Lokasi', value: (r) => locationsText(r.locations) },
  { label: 'Penyelenggara', value: (r) => r.organizer_name },
  { label: 'Periode Mulai', value: (r) => r.period_start },
  { label: 'Periode Selesai', value: (r) => r.period_end },
  { label: 'Tanggal Mulai Hitung', value: (r) => r.started_date },
  { label: 'Tanggal Finalisasi', value: (r) => r.completed_date },
  { label: 'Jumlah Jenis', value: (r) => r.item_count },
  { label: 'Stok Sistem', value: (r) => r.counts.system },
  { label: 'Hasil Hitung', value: (r) => r.counts.physical },
  { label: 'Kurang (belum disesuaikan)', value: (r) => r.counts.short },
  { label: 'Disesuaikan', value: (r) => r.counts.adjusted },
  { label: 'Lebih', value: (r) => r.counts.over },
  { label: 'Deskripsi', value: (r) => r.description },
];

/* ---------- render bagian ---------- */

function rowMenu(r) {
  return dropdown({
    label: `Aksi ${r.opname_number}`,
    trigger: button({ variant: 'ghost', size: 'sm', icon: 'ellipsis', ariaLabel: `Aksi lain untuk ${r.opname_number}` }),
    items: [{ label: 'Lihat Detail', icon: 'eye', href: detailHref(r.id) }],
  });
}

const WIDE_ONLY = 'hidden @7xl:table-cell';

function diffCell(r) {
  const c = r.counts;
  if (c.physical === null) return '<span class="text-slate-400">-</span>';
  const parts = [];
  if (c.short) parts.push(`<span class="text-red-600">Kurang ${formatNumber(c.short)}</span>`);
  if (c.adjusted) parts.push(`<span class="text-amber-700">Disesuaikan ${formatNumber(c.adjusted)}</span>`);
  if (c.over) parts.push(`<span class="text-sky-700">Lebih ${formatNumber(c.over)}</span>`);
  return parts.length ? `<span class="flex flex-col text-xs font-medium">${parts.join('')}</span>` : '<span class="text-xs font-medium text-emerald-700">Sesuai</span>';
}

const COLUMNS = [
  {
    key: 'opname_number',
    label: 'No. Opname',
    sortable: true,
    render: (r) => `<a href="${detailHref(r.id)}" class="font-semibold whitespace-nowrap text-slate-900 hover:text-primary-600">${escapeHtml(r.opname_number)}</a>`,
  },
  {
    key: 'name',
    label: 'Nama Stock Opname',
    sortable: true,
    className: 'min-w-52',
    render: (r) => `<p class="font-medium text-slate-900">${escapeHtml(r.name)}</p><p class="text-xs text-slate-500">${formatNumber(r.item_count)} jenis · ${escapeHtml(r.organizer_name)}</p>`,
  },
  { key: 'locations', label: 'Lokasi', render: (r) => `<span class="line-clamp-2 max-w-44 text-slate-700">${escapeHtml(locationsText(r.locations))}</span>`, className: WIDE_ONLY, headerClassName: WIDE_ONLY },
  { key: 'period_start', label: 'Tanggal Mulai', sortable: true, render: (r) => `<span class="whitespace-nowrap">${formatDate(r.period_start)}</span>` },
  { key: 'completed_date', label: 'Tanggal Selesai', sortable: true, render: (r) => `<span class="whitespace-nowrap">${formatDate(r.completed_date)}</span>`, className: WIDE_ONLY, headerClassName: WIDE_ONLY },
  { key: 'diff', label: 'Selisih', render: diffCell },
  { key: 'status', label: 'Status', render: (r) => statusBadge(r.status, 'sm') },
  {
    key: 'actions',
    label: 'Aksi',
    align: 'right',
    render: (r) => `<div class="flex items-center justify-end gap-0.5">${button({ variant: 'ghost', size: 'sm', icon: 'eye', href: detailHref(r.id), ariaLabel: `Lihat ${r.opname_number}` })}${rowMenu(r)}</div>`,
  },
];

function mobileCard(r) {
  return `<div class="flex items-start gap-3">
    <div class="min-w-0 flex-1">
      <a href="${detailHref(r.id)}" class="block"><p class="font-semibold text-slate-900">${escapeHtml(r.opname_number)}</p><p class="truncate text-sm text-slate-600">${escapeHtml(r.name)}</p></a>
      <div class="mt-2 flex flex-wrap items-center gap-1.5">${statusBadge(r.status, 'sm')}</div>
      <p class="mt-2 text-sm text-slate-700">${escapeHtml(locationsText(r.locations))} · ${formatDate(r.period_start)} · ${formatNumber(r.item_count)} jenis</p>
      <div class="mt-1">${diffCell(r)}</div>
    </div>
    ${rowMenu(r)}
  </div>`;
}

function statsHtml(s) {
  if (!s) return Array.from({ length: 4 }, () => `<div class="${CARD_CLASS} h-[88px] animate-pulse sm:h-[96px]"></div>`).join('');
  const pct = (n) => (s.total ? `${Math.round((n / s.total) * 100)}%` : '0%');
  const running = s.counting + s.review;
  return [
    statCard({ label: 'Total Stock Opname', value: formatNumber(s.total), icon: 'clipboard-check', tone: 'primary' }),
    statCard({ label: 'Selesai', value: formatNumber(s.completed), icon: 'circle-check', tone: 'success', delta: pct(s.completed), deltaTone: 'success' }),
    statCard({ label: 'Berjalan', value: formatNumber(running), icon: 'clock', tone: 'warning', delta: pct(running), deltaTone: 'warning', note: 'Penghitungan + Review' }),
    statCard({ label: 'Draf', value: formatNumber(s.draft), icon: 'file-text', tone: 'danger', delta: pct(s.draft), deltaTone: 'danger' }),
  ].join('');
}

function segmentHtml(q) {
  const active = q.status.length === 0 ? 'all' : q.status.length === 1 ? q.status[0] : '';
  return segmented({
    active,
    label: 'Filter status stock opname',
    action: 'segment',
    items: [{ key: 'all', label: 'Semua' }, ...STATUSES.map((key) => ({ key, label: STATUS_ITEMS[key].label, icon: STATUS_ITEMS[key].icon }))],
  });
}

function checkGroup(name, filterKey, entries, values) {
  return `<div class="flex flex-col">${entries.map(([value, label]) => checkbox({ name, value, label, checked: values.includes(value), attributes: { 'data-filter': filterKey } })).join('')}</div>`;
}

function filterBody(q, master) {
  return `
    ${filterGroup({
      label: 'Periode (Tanggal Mulai)',
      body: `<div class="grid gap-2">
        <label class="text-xs text-slate-500" for="sf-from">Dari</label>${dateInput({ id: 'sf-from', value: q.from, attributes: { 'data-filter': 'from' } })}
        <label class="text-xs text-slate-500" for="sf-to">Sampai</label>${dateInput({ id: 'sf-to', value: q.to, attributes: { 'data-filter': 'to' } })}
      </div>`,
    })}
    ${filterGroup({ label: 'Status', body: checkGroup('sf-status', 'status', STATUSES.map((k) => [k, STATUS_ITEMS[k].label]), q.status) })}
    ${filterGroup({ label: 'Lokasi', body: select({ id: 'sf-location', placeholder: 'Semua Lokasi', options: master.locations.map((x) => ({ value: x.id, label: x.name })), value: q.location, attributes: { 'data-filter': 'location', 'aria-label': 'Filter lokasi' } }) })}`;
}

/* ---------- controller ---------- */

function createController(root, initialCtx) {
  let ctx = initialCtx;
  let q = readListQuery(ctx.query);
  let listRes = null;
  let master = null;
  let reqId = 0;
  const selected = new Map();
  const el = (s) => qs(s, root);

  async function loadMaster() {
    const locs = await masterDataService.locations();
    const failed = [locs].find((r) => !r.success);
    if (failed) {
      el('[data-filter-body]').innerHTML = `<p class="text-sm text-red-600">${escapeHtml(failed.message)}</p>`;
      return;
    }
    master = { locations: locs.data };
    el('[data-filter-body]').innerHTML = filterBody(q, master);
  }

  async function load() {
    const id = ++reqId;
    const params = toServiceParams(q);
    el('[data-list-body]').innerHTML = skeletonRows();
    el('[data-list-footer]').innerHTML = '';
    el('[data-list-summary]').innerHTML = '<span class="text-sm text-slate-500">Memuat…</span>';
    el('[data-stats]').innerHTML = statsHtml(null);
    const [res, sum] = await Promise.all([stockOpnameService.list(params), stockOpnameService.summary({ search: params.search, filters: baseFilters(q) })]);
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
    el('[data-list-summary]').innerHTML = resultSummary({ meta: res.meta, itemLabel: 'stock opname' });
    el('[data-list-footer]').innerHTML = res.data.length ? pagination({ meta: res.meta }) : '';
    if (res.data.length === 0) {
      const filtered = q.search || activeFilterCount(q) > 0;
      body.innerHTML = emptyState({
        icon: filtered ? 'search-x' : 'clipboard-check',
        title: filtered ? 'Stock opname tidak ditemukan' : 'Belum ada stock opname',
        message: filtered ? 'Tidak ada stock opname yang cocok dengan pencarian atau filter.' : 'Buat stock opname pertama untuk mencocokkan stok sistem dengan fisik.',
        action: filtered
          ? button({ label: 'Reset Filter', icon: 'rotate-cw', variant: 'outline', attributes: { 'data-action': 'reset-filter' } })
          : button({ label: 'Buat Stock Opname', icon: 'plus', variant: 'primary', href: createHref() }),
      });
      renderSelectionBar();
      return;
    }
    body.innerHTML = dataTable({ columns: COLUMNS, rows: res.data, selectable: true, selected: new Set(selected.keys()), sort: { by: q.sort_by, order: q.sort_order }, mobileCard, caption: 'Daftar stock opname', minWidth: 760 });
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
    const search = el('#so-search');
    if (search && document.activeElement !== search) search.value = q.search;
    el('[data-segment-slot]').innerHTML = segmentHtml(q);
    el('[data-filter-toggle-slot]').innerHTML = filterToggleButton({ id: FILTER_ID, activeCount: activeFilterCount(q) });
    if (!master) return;
    el('#sf-from').value = q.from;
    el('#sf-to').value = q.to;
    el('#sf-location').value = q.location;
    ['status'].forEach((key) => qsa(`[data-filter="${key}"]`, root).forEach((i) => (i.checked = q[key].includes(i.value))));
  }

  const update = (patch) => ctx.router.updateQuery({ ...patch, page: undefined });
  const pushSearch = debounce((v) => update({ search: v.trim() || undefined }), 350);

  async function exportCsv(ids) {
    const params = toServiceParams(q);
    const res = await stockOpnameService.exportRows({ search: params.search, sort_by: q.sort_by, sort_order: q.sort_order, filters: params.filters, ids });
    if (!res.success) {
      toast.error(res.message, 'Export gagal');
      return;
    }
    if (res.data.length === 0) {
      toast.warning('Tidak ada data untuk diekspor.');
      return;
    }
    downloadText(datedFilename('stock-opname'), toCsv(res.data, EXPORT_COLUMNS));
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
        ctx.router.updateQuery({ search: undefined, status: undefined, location: undefined, from: undefined, to: undefined, page: undefined });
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
    on(root, 'input', '#so-search', (e) => pushSearch(e.target.value)),
    on(root, 'change', '[data-filter="from"], [data-filter="to"], [data-filter="location"]', (e) => update({ [e.target.dataset.filter]: e.target.value || undefined })),
    on(root, 'change', '[data-filter="status"]', (e) => {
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

  loadMaster();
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
      title: 'Stock Opname',
      subtitle: 'Kelola kegiatan stock opname untuk memastikan kesesuaian data stok peralatan.',
      icon: 'clipboard-check',
      actions: `<div class="w-full lg:w-96">${searchInput({ id: 'so-search', value: q.search, placeholder: 'Cari nomor, nama, penyelenggara, atau barang…' })}</div>`,
    })}
    <div class="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4" data-stats aria-live="polite">${statsHtml(null)}</div>
    <div class="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <div data-segment-slot class="min-w-0">${segmentHtml(q)}</div>
      <div class="flex flex-wrap gap-2">
        ${button({ label: 'Export', icon: 'download', variant: 'secondary', attributes: { 'data-action': 'export' } })}
        ${button({ label: 'Buat Stock Opname', icon: 'plus', variant: 'primary', href: createHref() })}
      </div>
    </div>
    <div class="flex flex-col gap-4 lg:grid lg:grid-cols-[250px_minmax(0,1fr)] lg:items-start lg:gap-5">
      ${filterPanel({
        id: FILTER_ID,
        body: '<div data-filter-body class="space-y-5"><div class="h-40 animate-pulse rounded-lg bg-slate-100"></div></div>',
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
