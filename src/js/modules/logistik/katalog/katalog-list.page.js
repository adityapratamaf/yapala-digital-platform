/**
 * Daftar Katalog – READ-ONLY (module-logistik.md §7, D-059).
 * Satu baris = satu equipment (D-028). Tidak ada tombol tambah/edit/hapus atau aksi massal.
 * Tab: Katalog Inventaris | Kategori | Merek / Brand | Satuan | Sumber Pendanaan (daftar baca).
 * Route: #/logistik/katalog?tab=katalog|kategori|merek|satuan|pendanaan&page=..&search=..&category=..&tracking=..&active=..&view=grid
 * Referensi UI: ui/module-logistik/katalog/YAPALA Outdoor Equipment Catalog Dashboard.png
 */
import { escapeHtml, on, qs, qsa } from '../../../core/dom.js';
import { datedFilename, downloadText, toCsv } from '../../../core/csv.js';
import { icon } from '../../../core/icons.js';
import { debounce, formatCurrency, formatNumber } from '../../../core/utils.js';
import { button } from '../../../components/button.js';
import { CARD_CLASS, statCard } from '../../../components/card.js';
import { filterGroup, filterPanel, filterToggleButton } from '../../../components/filter-panel.js';
import { checkbox, searchInput, select } from '../../../components/form.js';
import { segmented, viewToggle } from '../../../components/navigation.js';
import { pageHeader } from '../../../components/page-header.js';
import { DEFAULT_PAGE_SIZES, pagination, resultSummary } from '../../../components/pagination.js';
import { emptyState, errorState, skeletonRows } from '../../../components/states.js';
import { dataTable, nextSort } from '../../../components/table.js';
import { toast } from '../../../components/toast.js';
import { masterDataService } from '../../../services/logistik/master-data.service.js';
import { katalogService } from '../../../services/logistik/katalog.service.js';
import { activeBadge, categoryBadge, thumb, TRACKING_LABEL, trackingBadge } from '../inventaris/inventaris-ui.js';

const BASE = '/logistik/katalog';
const FILTER_ID = 'katalog-filter';
const TABS = [
  { key: 'katalog', label: 'Katalog Inventaris', icon: 'book-open' },
  { key: 'kategori', label: 'Kategori', icon: 'layers' },
  { key: 'merek', label: 'Merek / Brand', icon: 'tag' },
  { key: 'satuan', label: 'Satuan', icon: 'package' },
  { key: 'pendanaan', label: 'Sumber Pendanaan', icon: 'wallet' }, // D-063
];
const MASTER_TYPE = { kategori: 'category', merek: 'brand', satuan: 'uom', pendanaan: 'funding' };
const SORTS = ['name', 'catalog_code', 'category', 'variant_count'];
const detailHref = (id) => `#${BASE}/detail?id=${encodeURIComponent(id)}`;
const arr = (v) => [].concat(v ?? []).filter(Boolean);

/* ---------- state query ---------- */

function readQuery(query = {}) {
  const pageSize = Number(query.page_size);
  return {
    tab: TABS.some((t) => t.key === query.tab) ? query.tab : 'katalog',
    page: Math.max(1, Number(query.page) || 1),
    page_size: DEFAULT_PAGE_SIZES.includes(pageSize) ? pageSize : 10,
    search: typeof query.search === 'string' ? query.search : '',
    sort_by: SORTS.includes(query.sort_by) ? query.sort_by : 'name',
    sort_order: query.sort_order === 'desc' ? 'desc' : 'asc',
    category: typeof query.category === 'string' ? query.category : '',
    tracking: arr(query.tracking).filter((t) => t === 'SERIALIZED' || t === 'NON_SERIALIZED'),
    active: arr(query.active).filter((a) => a === 'true' || a === 'false'),
    view: query.view === 'grid' ? 'grid' : 'list',
  };
}

function serviceParams(q) {
  const filters = {};
  if (q.category) filters.category_id = q.category;
  if (q.tracking.length) filters.tracking_type = q.tracking;
  if (q.active.length) filters.is_active = q.active.map((a) => a === 'true');
  return { page: q.page, page_size: q.page_size, search: q.search.trim(), sort_by: q.sort_by, sort_order: q.sort_order, filters };
}

const filterCount = (q) => (q.category ? 1 : 0) + q.tracking.length + q.active.length;

/* ---------- render ---------- */

const EXPORT_COLUMNS = [
  { label: 'Kode Katalog', value: (r) => r.catalog_code },
  { label: 'Nama Katalog', value: (r) => r.name },
  { label: 'Kategori', value: (r) => r.category?.name },
  { label: 'Tipe Tracking', value: (r) => TRACKING_LABEL[r.tracking_type] },
  { label: 'Jumlah Varian', value: (r) => r.variant_count },
  { label: 'Varian Aktif', value: (r) => r.active_variant_count },
  { label: 'Satuan', value: (r) => r.uom?.name },
  { label: 'Merk', value: (r) => r.brands.map((b) => b.name).join(', ') },
  { label: 'Deskripsi', value: (r) => r.description },
  { label: 'Status', value: (r) => (r.is_active ? 'Aktif' : 'Nonaktif') },
];

// Kolom tambahan hanya bila AREA TABEL ≥ 64rem (container query); bila lebih sempit, digabung ke sel Nama.
const WIDE = 'hidden @5xl:table-cell';

function nameCell(r) {
  return `<div class="min-w-0">
    <a href="${detailHref(r.id)}" class="font-semibold text-slate-900 hover:text-primary-600">${escapeHtml(r.name)}</a>
    <div class="mt-1 flex flex-wrap items-center gap-1.5 @5xl:hidden"><span class="text-xs font-medium text-slate-500">${escapeHtml(r.catalog_code)}</span>${categoryBadge(r.category, 'sm')}</div>
  </div>`;
}

function columnsFor(meta) {
  const offset = meta ? (meta.page - 1) * meta.page_size : 0;
  return [
    { key: 'no', label: 'No.', render: (r) => `<span class="text-slate-500">${offset + r.__index + 1}</span>`, className: 'w-12' },
    { key: 'foto', label: 'Foto', render: () => thumb('sm'), className: WIDE, headerClassName: WIDE },
    { key: 'name', label: 'Nama Katalog', sortable: true, render: nameCell, className: 'min-w-48' },
    { key: 'catalog_code', label: 'Kode', sortable: true, render: (r) => `<span class="font-medium text-slate-700">${escapeHtml(r.catalog_code)}</span>`, className: WIDE, headerClassName: WIDE },
    { key: 'category', label: 'Kategori', sortable: true, render: (r) => categoryBadge(r.category), className: WIDE, headerClassName: WIDE },
    { key: 'tracking', label: 'Tipe Tracking', render: (r) => trackingBadge(r.tracking_type) },
    { key: 'variant_count', label: 'Varian', sortable: true, render: (r) => `${formatNumber(r.variant_count)} varian` },
    { key: 'uom', label: 'Satuan', render: (r) => escapeHtml(r.uom?.name ?? '-'), className: WIDE, headerClassName: WIDE },
    { key: 'status', label: 'Status', render: (r) => activeBadge(r.is_active) },
    { key: 'actions', label: 'Aksi', align: 'right', render: (r) => button({ variant: 'ghost', size: 'sm', icon: 'eye', href: detailHref(r.id), ariaLabel: `Lihat detail ${r.name}` }) },
  ];
}

function mobileCard(r) {
  return `<a href="${detailHref(r.id)}" class="flex items-start gap-3">
    ${thumb('md')}
    <div class="min-w-0 flex-1">
      <p class="font-semibold text-slate-900">${escapeHtml(r.name)} <span class="font-medium text-slate-500">· ${escapeHtml(r.catalog_code)}</span></p>
      <div class="mt-2 flex flex-wrap items-center gap-1.5">${categoryBadge(r.category, 'sm')}${trackingBadge(r.tracking_type, 'sm')}${activeBadge(r.is_active, 'sm')}</div>
      <p class="mt-2 text-sm text-slate-700">${formatNumber(r.variant_count)} varian · ${escapeHtml(r.uom?.name ?? '-')}</p>
    </div>
    <span class="text-slate-400">${icon('chevron-right', { size: 'md' })}</span>
  </a>`;
}

function gridView(rows) {
  return `<ul class="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
    ${rows
      .map(
        (r) => `<li><a href="${detailHref(r.id)}" class="flex h-full flex-col rounded-xl border border-slate-200 p-4 transition-colors hover:border-primary-200">
          ${thumb('lg')}
          <p class="mt-3 font-semibold text-slate-900">${escapeHtml(r.name)} <span class="font-medium text-slate-500">· ${escapeHtml(r.catalog_code)}</span></p>
          <p class="mt-0.5 line-clamp-2 text-sm text-slate-600">${escapeHtml(r.description || '-')}</p>
          <div class="mt-3 flex flex-wrap gap-1.5">${categoryBadge(r.category, 'sm')}${trackingBadge(r.tracking_type, 'sm')}${activeBadge(r.is_active, 'sm')}</div>
          <p class="mt-3 text-sm text-slate-700">${formatNumber(r.variant_count)} varian · ${escapeHtml(r.uom?.name ?? '-')}</p>
        </a></li>`,
      )
      .join('')}
  </ul>`;
}

function statsHtml(s) {
  const skeleton = (n) => Array.from({ length: n }, () => `<div class="${CARD_CLASS} h-[88px] animate-pulse sm:h-[96px]"></div>`).join('');
  if (!s) {
    return `<div class="grid grid-cols-2 gap-3 xl:grid-cols-4">${skeleton(4)}</div>
      <div class="grid gap-3 sm:grid-cols-3">${skeleton(3)}</div>`;
  }
  // D-060: estimasi nilai berdasarkan harga referensi × total stok/unit (bukan harga perolehan).
  const unpriced = s.unpriced_variant_count ? `${formatNumber(s.unpriced_variant_count)} varian belum memiliki harga` : 'Estimasi dari harga referensi × stok';
  return `<div class="grid grid-cols-2 gap-3 xl:grid-cols-4">
      ${statCard({ label: 'Total Katalog', value: formatNumber(s.catalog_count), icon: 'package', tone: 'primary' })}
      ${statCard({ label: 'Total Kategori', value: formatNumber(s.category_count), icon: 'layers', tone: 'success' })}
      ${statCard({ label: 'Total Varian', value: formatNumber(s.variant_count), icon: 'tag', tone: 'info' })}
      ${statCard({ label: 'Serialized / Non-Serialized', value: `${formatNumber(s.serialized_count)} / ${formatNumber(s.non_serialized_count)}`, icon: 'barcode', tone: 'brand' })}
    </div>
    <div class="grid gap-3 sm:grid-cols-3" data-value-stats>
      ${statCard({ label: 'Total Nilai Inventaris', value: formatCurrency(s.value_total), icon: 'chart-column', tone: 'primary', note: unpriced })}
      ${statCard({ label: 'Nilai Inventaris Aktif', value: formatCurrency(s.value_active), icon: 'circle-check', tone: 'success', delta: `${formatNumber(s.active_variant_count)} varian`, deltaTone: 'success' })}
      ${statCard({ label: 'Nilai Inventaris Nonaktif', value: formatCurrency(s.value_inactive), icon: 'ban', tone: 'danger', delta: `${formatNumber(s.inactive_variant_count)} varian`, deltaTone: 'neutral' })}
    </div>`;
}

function filterBody(q, categories) {
  return `
    ${filterGroup({ label: 'Pencarian', body: searchInput({ id: 'katalog-search', value: q.search, placeholder: 'Cari nama, kode, atau deskripsi…' }) })}
    ${filterGroup({ label: 'Kategori', body: select({ id: 'kf-category', placeholder: 'Semua Kategori', options: categories.map((c) => ({ value: c.id, label: c.name })), value: q.category, attributes: { 'data-filter': 'category', 'aria-label': 'Filter kategori' } }) })}
    ${filterGroup({ label: 'Tipe Tracking', body: `<div class="flex flex-col">${checkbox({ name: 'kf-tracking', value: 'SERIALIZED', label: 'Serialized (Per Unit)', checked: q.tracking.includes('SERIALIZED'), attributes: { 'data-filter': 'tracking' } })}${checkbox({ name: 'kf-tracking', value: 'NON_SERIALIZED', label: 'Non-Serialized (Stok)', checked: q.tracking.includes('NON_SERIALIZED'), attributes: { 'data-filter': 'tracking' } })}</div>` })}
    ${filterGroup({ label: 'Status', body: `<div class="flex flex-col">${checkbox({ name: 'kf-active', value: 'true', label: 'Aktif', checked: q.active.includes('true'), attributes: { 'data-filter': 'active' } })}${checkbox({ name: 'kf-active', value: 'false', label: 'Nonaktif', checked: q.active.includes('false'), attributes: { 'data-filter': 'active' } })}</div>` })}`;
}

function katalogTabHtml(q) {
  return `<div class="flex flex-col gap-4 lg:grid lg:grid-cols-[250px_minmax(0,1fr)] lg:items-start lg:gap-5">
    ${filterPanel({
      id: FILTER_ID,
      body: '<div data-filter-body class="space-y-5"><div class="h-40 animate-pulse rounded-lg bg-slate-100"></div></div>',
      footer: button({ label: 'Reset Filter', icon: 'rotate-cw', variant: 'outline', block: true, attributes: { 'data-action': 'reset-filter' } }),
    })}
    <section class="${CARD_CLASS} @container min-w-0">
      <div class="flex flex-wrap items-center justify-between gap-3 px-4 pt-4 pb-3">
        <div data-list-summary></div>
        <div class="flex items-center gap-2">
          <span data-filter-toggle-slot>${filterToggleButton({ id: FILTER_ID, activeCount: filterCount(q) })}</span>
          <span data-view-slot>${viewToggle({ value: q.view })}</span>
        </div>
      </div>
      <div data-list-body>${skeletonRows()}</div>
      <div class="border-t border-slate-100 p-4" data-list-footer></div>
    </section>
  </div>`;
}

function masterTabHtml(q) {
  const tab = TABS.find((t) => t.key === q.tab);
  return `<section class="${CARD_CLASS} min-w-0">
    <div class="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
      <h2 class="flex items-center gap-2 text-base font-semibold text-slate-900">${icon(tab.icon, { size: 'md' })}${escapeHtml(tab.label)}</h2>
      <div class="w-full sm:w-72">${searchInput({ id: 'master-search', value: q.search, placeholder: `Cari ${tab.label.toLowerCase()}…` })}</div>
    </div>
    <div data-master-body>${skeletonRows({ rows: 4 })}</div>
  </section>`;
}

function masterTable(items, q) {
  const term = q.search.trim().toLowerCase();
  const rows = term ? items.filter((i) => i.name.toLowerCase().includes(term)) : items;
  if (!rows.length) return emptyState({ compact: true, icon: 'search-x', title: 'Data tidak ditemukan' });
  const link = (r) => {
    if (q.tab === 'kategori') return `#${BASE}?category=${encodeURIComponent(r.id)}`;
    if (q.tab === 'merek') return `#${BASE}?search=${encodeURIComponent(r.name)}`;
    // D-063: sumber pendanaan dicatat per penerimaan stok → arahkan ke daftar Inventaris (filter varian).
    if (q.tab === 'pendanaan') return `#/logistik/inventaris?funding=${encodeURIComponent(r.id)}`;
    return null;
  };
  return dataTable({
    rows,
    minWidth: 520,
    caption: TABS.find((t) => t.key === q.tab).label,
    columns: [
      // D-062: kode kategori menjadi awalan kode katalog (CLB-001, CLB-002, …)
      ...(q.tab === 'kategori' ? [{ key: 'code', label: 'Kode', render: (r) => `<span class="font-semibold text-slate-700">${escapeHtml(r.code ?? '-')}</span>` }] : []),
      { key: 'name', label: 'Nama', render: (r) => `<span class="font-medium text-slate-900">${escapeHtml(r.name)}</span>` },
      { key: 'catalog_count', label: 'Jumlah Katalog', align: 'right', render: (r) => formatNumber(r.catalog_count) },
      { key: 'variant_count', label: 'Jumlah Varian', align: 'right', render: (r) => formatNumber(r.variant_count) },
      { key: 'status', label: 'Status', render: (r) => activeBadge(r.is_active) },
      { key: 'link', label: 'Aksi', align: 'right', render: (r) => (link(r) && r.catalog_count ? `<a href="${link(r)}" class="text-sm font-medium text-primary-600 hover:underline">${q.tab === 'pendanaan' ? 'Lihat inventaris' : 'Lihat katalog'}</a>` : '-') },
    ],
    mobileCard: (r) => `<div class="flex items-center justify-between gap-3">
      <div><p class="font-medium text-slate-900">${escapeHtml(r.name)}${q.tab === 'kategori' && r.code ? ` <span class="text-slate-500">· ${escapeHtml(r.code)}</span>` : ''}</p><p class="text-sm text-slate-600">${formatNumber(r.catalog_count)} katalog · ${formatNumber(r.variant_count)} varian</p></div>
      ${link(r) && r.catalog_count ? `<a href="${link(r)}" class="text-sm font-medium text-primary-600">Lihat</a>` : activeBadge(r.is_active, 'sm')}
    </div>`,
  });
}

/* ---------- controller ---------- */

function createController(root, initialCtx) {
  let ctx = initialCtx;
  let q = readQuery(ctx.query);
  let renderedTab = null;
  let categories = null;
  let listRes = null;
  let reqId = 0;
  const masterCache = {};
  const el = (s) => qs(s, root);

  function renderTabShell() {
    renderedTab = q.tab;
    el('[data-tab-slot]').innerHTML = segmented({ items: TABS, active: q.tab, action: 'tab', label: 'Bagian katalog' });
    el('[data-export-slot]').innerHTML = q.tab === 'katalog' ? button({ label: 'Export', icon: 'download', variant: 'secondary', attributes: { 'data-action': 'export' } }) : '';
    el('[data-tab-body]').innerHTML = q.tab === 'katalog' ? katalogTabHtml(q) : masterTabHtml(q);
    if (q.tab === 'katalog') renderFilters();
  }

  async function renderFilters() {
    if (!categories) {
      const res = await masterDataService.categories();
      categories = res.success ? res.data : [];
    }
    const target = el('[data-filter-body]');
    if (target) target.innerHTML = filterBody(q, categories);
  }

  async function loadStats() {
    el('[data-stats]').innerHTML = statsHtml(null);
    const p = serviceParams(q);
    const res = await katalogService.summary(q.tab === 'katalog' ? { search: p.search, filters: p.filters } : {});
    el('[data-stats]').innerHTML = res.success ? statsHtml(res.data) : `<p class="col-span-full text-sm text-red-600">${escapeHtml(res.message)}</p>`;
  }

  async function loadList() {
    const id = ++reqId;
    el('[data-list-body]').innerHTML = skeletonRows();
    el('[data-list-footer]').innerHTML = '';
    el('[data-list-summary]').innerHTML = '<span class="text-sm text-slate-500">Memuat…</span>';
    const res = await katalogService.list(serviceParams(q));
    if (id !== reqId || q.tab !== 'katalog') return;
    listRes = res;
    renderList();
  }

  function renderList() {
    const res = listRes;
    const body = el('[data-list-body]');
    if (!res || !body) return;
    if (!res.success) {
      el('[data-list-summary]').innerHTML = '';
      el('[data-list-footer]').innerHTML = '';
      body.innerHTML = errorState({ message: res.message, retryAction: 'retry' });
      return;
    }
    if (res.meta.page !== q.page && q.page !== 1) ctx.router.updateQuery({ page: res.meta.page > 1 ? res.meta.page : undefined });
    el('[data-list-summary]').innerHTML = resultSummary({ meta: res.meta, itemLabel: 'katalog' });
    el('[data-list-footer]').innerHTML = res.data.length ? pagination({ meta: res.meta }) : '';
    if (!res.data.length) {
      const filtered = q.search || filterCount(q) > 0;
      body.innerHTML = emptyState({
        icon: filtered ? 'search-x' : 'book-open',
        title: filtered ? 'Katalog tidak ditemukan' : 'Belum ada katalog',
        message: filtered ? 'Tidak ada katalog yang cocok dengan pencarian atau filter.' : 'Katalog terbentuk otomatis saat inventaris ditambahkan di menu Inventaris.',
        action: filtered ? button({ label: 'Reset Filter', icon: 'rotate-cw', variant: 'outline', attributes: { 'data-action': 'reset-filter' } }) : '',
      });
      return;
    }
    const rows = res.data.map((r, i) => ({ ...r, __index: i }));
    body.innerHTML =
      q.view === 'grid'
        ? gridView(rows)
        : dataTable({ columns: columnsFor(res.meta), rows, sort: { by: q.sort_by, order: q.sort_order }, mobileCard, caption: 'Daftar katalog', minWidth: 640 });
  }

  async function loadMaster() {
    const type = MASTER_TYPE[q.tab];
    const body = el('[data-master-body]');
    if (!masterCache[type]) masterCache[type] = await katalogService.masterSummary(type);
    const res = masterCache[type];
    const target = el('[data-master-body]') ?? body;
    if (!target) return;
    target.innerHTML = res.success ? masterTable(res.data, q) : errorState({ compact: true, message: res.message, retryAction: 'retry-master' });
  }

  function syncKatalogControls() {
    const search = el('#katalog-search');
    if (search && document.activeElement !== search) search.value = q.search;
    el('[data-view-slot]').innerHTML = viewToggle({ value: q.view });
    el('[data-filter-toggle-slot]').innerHTML = filterToggleButton({ id: FILTER_ID, activeCount: filterCount(q) });
    if (el('#kf-category')) {
      el('#kf-category').value = q.category;
      qsa('[data-filter="tracking"]', root).forEach((i) => (i.checked = q.tracking.includes(i.value)));
      qsa('[data-filter="active"]', root).forEach((i) => (i.checked = q.active.includes(i.value)));
    }
  }

  function refresh() {
    if (renderedTab !== q.tab) renderTabShell();
    else if (q.tab === 'katalog') syncKatalogControls();
    loadStats();
    if (q.tab === 'katalog') loadList();
    else loadMaster();
  }

  const update = (patch) => ctx.router.updateQuery({ ...patch, page: undefined });
  const pushSearch = debounce((v) => update({ search: v.trim() || undefined }), 350);

  async function exportCsv() {
    const p = serviceParams(q);
    const res = await katalogService.exportRows({ search: p.search, sort_by: q.sort_by, sort_order: q.sort_order, filters: p.filters });
    if (!res.success) {
      toast.error(res.message, 'Export gagal');
      return;
    }
    if (!res.data.length) {
      toast.warning('Tidak ada data untuk diekspor.');
      return;
    }
    downloadText(datedFilename('katalog'), toCsv(res.data, EXPORT_COLUMNS));
    toast.success(`${res.data.length} baris diekspor ke CSV.`);
  }

  const offs = [
    on(root, 'input', '#katalog-search', (e) => pushSearch(e.target.value)),
    on(root, 'input', '#master-search', (e) => {
      q.search = e.target.value;
      const type = MASTER_TYPE[q.tab];
      if (masterCache[type]?.success) el('[data-master-body]').innerHTML = masterTable(masterCache[type].data, q);
    }),
    on(root, 'change', '[data-filter="category"]', (e) => update({ category: e.target.value || undefined })),
    on(root, 'change', '[data-filter="tracking"], [data-filter="active"]', (e) => {
      const key = e.target.dataset.filter;
      const values = qsa(`[data-filter="${key}"]:checked`, root).map((i) => i.value);
      update({ [key]: values.length ? values : undefined });
    }),
    on(root, 'change', '[data-action="page-size"]', (e) => update({ page_size: Number(e.target.value) })),
    on(root, 'click', '[data-action]', (_e, t) => {
      if (t.matches('input, select')) return;
      switch (t.dataset.action) {
        case 'tab':
          ctx.router.updateQuery({ tab: t.dataset.key === 'katalog' ? undefined : t.dataset.key, search: undefined, page: undefined });
          break;
        case 'sort': {
          const next = nextSort({ by: q.sort_by, order: q.sort_order }, t.dataset.sortKey);
          update({ sort_by: next.by, sort_order: next.order });
          break;
        }
        case 'page': {
          const page = Number(t.dataset.page);
          if (page >= 1) ctx.router.updateQuery({ page: page > 1 ? page : undefined });
          break;
        }
        case 'view':
          ctx.router.updateQuery({ view: t.dataset.key === 'grid' ? 'grid' : undefined });
          break;
        case 'reset-filter':
          ctx.router.updateQuery({ search: undefined, category: undefined, tracking: undefined, active: undefined, page: undefined });
          break;
        case 'retry':
          loadList();
          break;
        case 'retry-master':
          delete masterCache[MASTER_TYPE[q.tab]];
          loadMaster();
          break;
        case 'export':
          exportCsv();
          break;
        default:
          break;
      }
    }),
  ];

  refresh();

  return {
    update(nextCtx) {
      ctx = nextCtx;
      q = readQuery(ctx.query);
      refresh();
    },
    destroy() {
      pushSearch.cancel();
      offs.forEach((off) => off());
    },
  };
}

let controller = null;

export default {
  render() {
    return `${pageHeader({
      title: 'Katalog',
      subtitle: 'Referensi data jenis inventaris, kategori, varian, dan spesifikasi yang digunakan di YAPALA.',
      icon: 'book-open',
    })}
    <div class="mb-5 space-y-3" data-stats aria-live="polite">${statsHtml(null)}</div>
    <div class="mb-3 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <div data-tab-slot class="min-w-0"></div>
      <div data-export-slot></div>
    </div>
    <p class="mb-4 flex items-start gap-2 rounded-lg border border-sky-100 bg-sky-50 px-3 py-2 text-sm text-sky-800">${icon('lock', { size: 'sm', className: 'mt-0.5' })}<span>Katalog bersifat <b>read-only</b>. Penambahan dan perubahan data dilakukan melalui menu <a href="#/logistik/inventaris" class="font-semibold underline">Inventaris</a>.</span></p>
    <div data-tab-body></div>`;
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
