/**
 * Daftar Perawatan (module-logistik.md §6.0; D-081, D-090, D-093).
 * Referensi UI: ui/module-logistik/perawatan/YAPALA Equipment Maintenance Dashboard.png
 * Perbedaan dari mockup (keputusan): kartu tanpa "+N bulan ini" (D-093); tab = filter Status (pola D-077).
 */
import { escapeHtml, on, qs, qsa } from '../../../core/dom.js';
import { datedFilename, downloadText, toCsv } from '../../../core/csv.js';
import { debounce, formatDate, formatNumber } from '../../../core/utils.js';
import { button } from '../../../components/button.js';
import { CARD_CLASS, statCard } from '../../../components/card.js';
import { dropdown } from '../../../components/dropdown.js';
import { filterGroup, filterPanel, filterToggleButton } from '../../../components/filter-panel.js';
import { checkbox, dateInput, searchInput, select } from '../../../components/form.js';
import { infoTip } from '../../../components/tooltip.js';
import { segmented } from '../../../components/navigation.js';
import { pageHeader } from '../../../components/page-header.js';
import { pagination, resultSummary } from '../../../components/pagination.js';
import { emptyState, errorState, skeletonRows } from '../../../components/states.js';
import { dataTable, nextSort, syncIndeterminate } from '../../../components/table.js';
import { toast } from '../../../components/toast.js';
import { masterDataService } from '../../../services/logistik/master-data.service.js';
import { perawatanService } from '../../../services/logistik/perawatan.service.js';
import { activeFilterCount, baseFilters, readListQuery, STATUSES, toServiceParams } from './perawatan-query.js';
import { completeHref, createHref, detailHref, priorityBadge, PRIORITY_LABEL, REASON_LABEL, RESULT_LABEL, STATUS_LABEL, statusBadges, TYPE_LABEL } from './perawatan-ui.js';

const FILTER_ID = 'perawatan-filter';

/** D-093: tab & filter Status memakai daftar yang sama. */
const STATUS_ITEMS = {
  SCHEDULED: { label: 'Terjadwal', icon: 'calendar' },
  IN_PROGRESS: { label: 'Berjalan', icon: 'clock' },
  COMPLETED: { label: 'Selesai', icon: 'circle-check' },
  NEEDS_ACTION: { label: 'Perlu Tindakan', icon: 'triangle-alert', info: 'Terjadwal yang tanggalnya sudah lewat tetapi belum dimulai, atau Selesai dengan hasil "Perlu Perbaikan" yang belum masuk perawatan lanjutan.' },
  CANCELLED: { label: 'Batal', icon: 'circle-slash' },
};

const EXPORT_COLUMNS = [
  { label: 'No. Perawatan', value: (r) => r.maintenance_number },
  { label: 'Nama Perawatan', value: (r) => r.name },
  { label: 'Jenis', value: (r) => TYPE_LABEL[r.maintenance_type] },
  { label: 'Prioritas', value: (r) => PRIORITY_LABEL[r.priority] },
  { label: 'Status', value: (r) => `${STATUS_LABEL[r.status]}${r.needs_action ? ' (Perlu Tindakan)' : ''}` },
  { label: 'Tanggal Perawatan', value: (r) => r.scheduled_date },
  { label: 'Target Selesai', value: (r) => r.target_date },
  { label: 'Tanggal Mulai', value: (r) => r.started_date },
  { label: 'Tanggal Selesai', value: (r) => r.completed_date },
  { label: 'Jumlah Jenis', value: (r) => r.item_count },
  { label: 'Jumlah Unit', value: (r) => r.unit_count },
  { label: `Hasil ${RESULT_LABEL.FIT}`, value: (r) => r.result_counts?.fit },
  { label: `Hasil ${RESULT_LABEL.NEEDS_REPAIR}`, value: (r) => r.result_counts?.needs_repair },
  { label: `Hasil ${RESULT_LABEL.UNFIT}`, value: (r) => r.result_counts?.unfit },
  { label: `Hasil ${RESULT_LABEL.DISPOSED}`, value: (r) => r.result_counts?.disposed },
  { label: 'Pelaksana', value: (r) => r.executor_name },
  { label: 'Penanggung Jawab', value: (r) => r.pic_name },
  { label: 'No. Kontak', value: (r) => r.pic_phone },
  { label: 'Lokasi Pelaksanaan', value: (r) => r.work_location },
  { label: 'Biaya (Rp)', value: (r) => r.cost },
  { label: 'Perawatan Berikutnya', value: (r) => r.next_maintenance_date },
  { label: 'Deskripsi', value: (r) => r.description },
];

/* ---------- render bagian ---------- */

function rowMenu(r) {
  const items = [{ label: 'Lihat Detail', icon: 'eye', href: detailHref(r.id) }];
  if (r.status === 'IN_PROGRESS') items.push({ label: 'Selesaikan', icon: 'circle-check', href: completeHref(r.id) });
  return dropdown({
    label: `Aksi ${r.maintenance_number}`,
    trigger: button({ variant: 'ghost', size: 'sm', icon: 'ellipsis', ariaLabel: `Aksi lain untuk ${r.maintenance_number}` }),
    items,
  });
}

const WIDE_ONLY = 'hidden @7xl:table-cell';

function reasonText(r) {
  return r.needs_action ? `<p class="mt-1 text-xs text-red-600">${escapeHtml(r.needs_action_reasons.map((k) => REASON_LABEL[k]).join('; '))}</p>` : '';
}

const COLUMNS = [
  {
    key: 'maintenance_number',
    label: 'No. Perawatan',
    sortable: true,
    render: (r) => `<a href="${detailHref(r.id)}" class="font-semibold whitespace-nowrap text-slate-900 hover:text-primary-600">${escapeHtml(r.maintenance_number)}</a>`,
  },
  {
    key: 'name',
    label: 'Perawatan',
    sortable: true,
    className: 'min-w-52',
    render: (r) => `<p class="font-medium text-slate-900">${escapeHtml(r.name)}</p><p class="text-xs text-slate-500">${escapeHtml(TYPE_LABEL[r.maintenance_type])}</p>${reasonText(r)}`,
  },
  { key: 'priority', label: 'Prioritas', sortable: true, render: (r) => priorityBadge(r.priority), className: WIDE_ONLY, headerClassName: WIDE_ONLY },
  { key: 'scheduled_date', label: 'Tanggal', sortable: true, render: (r) => `<span class="whitespace-nowrap">${formatDate(r.scheduled_date)}</span>` },
  { key: 'target_date', label: 'Target Selesai', sortable: true, render: (r) => `<span class="whitespace-nowrap">${formatDate(r.target_date)}</span>`, className: WIDE_ONLY, headerClassName: WIDE_ONLY },
  { key: 'executor_name', label: 'Pelaksana', render: (r) => `<span class="line-clamp-2 max-w-44 text-slate-700">${escapeHtml(r.executor_name)}</span>`, className: WIDE_ONLY, headerClassName: WIDE_ONLY },
  { key: 'unit_count', label: 'Barang', align: 'right', render: (r) => `<span class="whitespace-nowrap">${formatNumber(r.unit_count)} unit</span>` },
  { key: 'status', label: 'Status', render: (r) => `<div class="flex flex-wrap gap-1">${statusBadges(r, 'sm')}</div>` },
  {
    key: 'actions',
    label: 'Aksi',
    align: 'right',
    render: (r) => `<div class="flex items-center justify-end gap-0.5">${button({ variant: 'ghost', size: 'sm', icon: 'eye', href: detailHref(r.id), ariaLabel: `Lihat ${r.maintenance_number}` })}${rowMenu(r)}</div>`,
  },
];

function mobileCard(r) {
  return `<div class="flex items-start gap-3">
    <div class="min-w-0 flex-1">
      <a href="${detailHref(r.id)}" class="block"><p class="font-semibold text-slate-900">${escapeHtml(r.maintenance_number)}</p><p class="truncate text-sm text-slate-600">${escapeHtml(r.name)}</p></a>
      <div class="mt-2 flex flex-wrap items-center gap-1.5">${statusBadges(r, 'sm')}${priorityBadge(r.priority)}</div>
      <p class="mt-2 text-sm text-slate-700">${escapeHtml(TYPE_LABEL[r.maintenance_type])} · ${formatDate(r.scheduled_date)} · ${formatNumber(r.unit_count)} unit</p>
      ${reasonText(r)}
    </div>
    ${rowMenu(r)}
  </div>`;
}

function statsHtml(s) {
  if (!s) return Array.from({ length: 4 }, () => `<div class="${CARD_CLASS} h-[88px] animate-pulse sm:h-[96px]"></div>`).join('');
  const pct = (n) => (s.total ? `${Math.round((n / s.total) * 100)}%` : '0%');
  return [
    statCard({ label: 'Total Perawatan', value: formatNumber(s.total), icon: 'wrench', tone: 'primary', delta: s.in_progress ? `${formatNumber(s.in_progress)} berjalan` : undefined, deltaTone: 'neutral' }),
    statCard({ label: 'Selesai', value: formatNumber(s.completed), icon: 'circle-check', tone: 'success', delta: pct(s.completed), deltaTone: 'success' }),
    statCard({ label: 'Terjadwal', value: formatNumber(s.scheduled), icon: 'calendar', tone: 'info', delta: pct(s.scheduled), deltaTone: 'neutral' }),
    statCard({ label: 'Perlu Tindakan', value: formatNumber(s.needs_action), icon: 'triangle-alert', tone: 'danger', delta: pct(s.needs_action), deltaTone: 'danger' }),
  ].join('');
}

function segmentHtml(q) {
  const active = q.status.length === 0 ? 'all' : q.status.length === 1 ? q.status[0] : '';
  return segmented({
    active,
    label: 'Filter status perawatan',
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

const opt = (list) => list.map((x) => ({ value: x.id, label: x.name }));

function filterBody(q, master) {
  return `
    ${filterGroup({
      label: 'Periode (Tanggal Perawatan)',
      body: `<div class="grid gap-2">
        <label class="text-xs text-slate-500" for="pf-from">Dari</label>${dateInput({ id: 'pf-from', value: q.from, attributes: { 'data-filter': 'from' } })}
        <label class="text-xs text-slate-500" for="pf-to">Sampai</label>${dateInput({ id: 'pf-to', value: q.to, attributes: { 'data-filter': 'to' } })}
      </div>`,
    })}
    ${filterGroup({ label: 'Status', body: checkGroup('pf-status', 'status', STATUSES.map((k) => [k, STATUS_ITEMS[k].label, STATUS_ITEMS[k].info]), q.status) })}
    ${filterGroup({ label: 'Jenis Perawatan', body: checkGroup('pf-mtype', 'mtype', Object.entries(TYPE_LABEL), q.mtype) })}
    ${filterGroup({ label: 'Prioritas', body: checkGroup('pf-priority', 'priority', Object.entries(PRIORITY_LABEL), q.priority) })}
    ${filterGroup({ label: 'Kategori', body: select({ id: 'pf-category', placeholder: 'Semua Kategori', options: opt(master.categories), value: q.category, attributes: { 'data-filter': 'category', 'aria-label': 'Filter kategori' } }) })}
    ${filterGroup({ label: 'Lokasi Barang', body: select({ id: 'pf-location', placeholder: 'Semua Lokasi', options: opt(master.locations), value: q.location, attributes: { 'data-filter': 'location', 'aria-label': 'Filter lokasi barang' } }) })}`;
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
    const [cats, locs] = await Promise.all([masterDataService.categories(), masterDataService.locations()]);
    const failed = [cats, locs].find((r) => !r.success);
    if (failed) {
      el('[data-filter-body]').innerHTML = `<p class="text-sm text-red-600">${escapeHtml(failed.message)}</p>`;
      return;
    }
    master = { categories: cats.data, locations: locs.data };
    el('[data-filter-body]').innerHTML = filterBody(q, master);
  }

  async function load() {
    const id = ++reqId;
    const params = toServiceParams(q);
    el('[data-list-body]').innerHTML = skeletonRows();
    el('[data-list-footer]').innerHTML = '';
    el('[data-list-summary]').innerHTML = '<span class="text-sm text-slate-500">Memuat…</span>';
    el('[data-stats]').innerHTML = statsHtml(null);
    const [res, sum] = await Promise.all([perawatanService.list(params), perawatanService.summary({ search: params.search, filters: baseFilters(q) })]);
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
    el('[data-list-summary]').innerHTML = resultSummary({ meta: res.meta, itemLabel: 'perawatan' });
    el('[data-list-footer]').innerHTML = res.data.length ? pagination({ meta: res.meta }) : '';
    if (res.data.length === 0) {
      const filtered = q.search || activeFilterCount(q) > 0;
      body.innerHTML = emptyState({
        icon: filtered ? 'search-x' : 'wrench',
        title: filtered ? 'Perawatan tidak ditemukan' : 'Belum ada perawatan',
        message: filtered ? 'Tidak ada perawatan yang cocok dengan pencarian atau filter.' : 'Jadwalkan pemeriksaan atau perawatan inventaris pertama.',
        action: filtered
          ? button({ label: 'Reset Filter', icon: 'rotate-cw', variant: 'outline', attributes: { 'data-action': 'reset-filter' } })
          : button({ label: 'Tambah Perawatan', icon: 'plus', variant: 'primary', href: createHref() }),
      });
      renderSelectionBar();
      return;
    }
    body.innerHTML = dataTable({ columns: COLUMNS, rows: res.data, selectable: true, selected: new Set(selected.keys()), sort: { by: q.sort_by, order: q.sort_order }, mobileCard, caption: 'Daftar perawatan', minWidth: 760 });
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
    const search = el('#perawatan-search');
    if (search && document.activeElement !== search) search.value = q.search;
    el('[data-segment-slot]').innerHTML = segmentHtml(q);
    el('[data-filter-toggle-slot]').innerHTML = filterToggleButton({ id: FILTER_ID, activeCount: activeFilterCount(q) });
    if (!master) return;
    el('#pf-from').value = q.from;
    el('#pf-to').value = q.to;
    el('#pf-category').value = q.category;
    el('#pf-location').value = q.location;
    ['status', 'mtype', 'priority'].forEach((key) => qsa(`[data-filter="${key}"]`, root).forEach((i) => (i.checked = q[key].includes(i.value))));
  }

  const update = (patch) => ctx.router.updateQuery({ ...patch, page: undefined });
  const pushSearch = debounce((v) => update({ search: v.trim() || undefined }), 350);

  async function exportCsv(ids) {
    const params = toServiceParams(q);
    const res = await perawatanService.exportRows({ search: params.search, sort_by: q.sort_by, sort_order: q.sort_order, filters: params.filters, ids });
    if (!res.success) {
      toast.error(res.message, 'Export gagal');
      return;
    }
    if (res.data.length === 0) {
      toast.warning('Tidak ada data untuk diekspor.');
      return;
    }
    downloadText(datedFilename('perawatan'), toCsv(res.data, EXPORT_COLUMNS));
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
        ctx.router.updateQuery({ search: undefined, status: undefined, mtype: undefined, priority: undefined, category: undefined, location: undefined, from: undefined, to: undefined, page: undefined });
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
    on(root, 'input', '#perawatan-search', (e) => pushSearch(e.target.value)),
    on(root, 'change', '[data-filter="from"], [data-filter="to"], [data-filter="category"], [data-filter="location"]', (e) => update({ [e.target.dataset.filter]: e.target.value || undefined })),
    on(root, 'change', '[data-filter="status"], [data-filter="mtype"], [data-filter="priority"]', (e) => {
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
      title: 'Perawatan',
      subtitle: 'Kelola jadwal, pelaksanaan, dan hasil perawatan inventaris YAPALA.',
      icon: 'wrench',
      actions: `<div class="w-full lg:w-96">${searchInput({ id: 'perawatan-search', value: q.search, placeholder: 'Cari nomor, nama perawatan, atau barang…' })}</div>`,
    })}
    <div class="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4" data-stats aria-live="polite">${statsHtml(null)}</div>
    <div class="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <div data-segment-slot class="min-w-0">${segmentHtml(q)}</div>
      <div class="flex flex-wrap gap-2">
        ${button({ label: 'Export', icon: 'download', variant: 'secondary', attributes: { 'data-action': 'export' } })}
        ${button({ label: 'Tambah Perawatan', icon: 'plus', variant: 'primary', href: createHref() })}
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

