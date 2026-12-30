/**
 * Daftar Inventaris (module-logistik.md §3.2) – satu baris = satu varian (D-028).
 * Referensi UI: ui/module-logistik/inventaris/YAPALA Logistics Equipment Dashboard.png
 */
import { escapeHtml, on, qs, qsa } from '../../../core/dom.js';
import { datedFilename, downloadText, toCsv } from '../../../core/csv.js';
import { debounce, formatNumber } from '../../../core/utils.js';
import { button } from '../../../components/button.js';
import { CARD_CLASS, statCard } from '../../../components/card.js';
import { dropdown } from '../../../components/dropdown.js';
import { filterGroup, filterPanel, filterToggleButton } from '../../../components/filter-panel.js';
import { checkbox, searchInput, select } from '../../../components/form.js';
import { segmented, viewToggle } from '../../../components/navigation.js';
import { confirmDialog } from '../../../components/overlay.js';
import { pageHeader } from '../../../components/page-header.js';
import { pagination, resultSummary } from '../../../components/pagination.js';
import { emptyState, errorState, skeletonRows } from '../../../components/states.js';
import { dataTable, nextSort, syncIndeterminate } from '../../../components/table.js';
import { toast } from '../../../components/toast.js';
import { masterDataService } from '../../../services/logistik/master-data.service.js';
import { inventarisService } from '../../../services/logistik/inventaris.service.js';
import { activeFilterCount, readListQuery, toServiceParams } from './inventaris-query.js';
import {
  activeBadge,
  AVAILABILITY,
  categoryBadge,
  stockCell,
  stockText,
  thumb,
  TRACKING_LABEL,
  trackingBadge,
  variantSpecText,
} from './inventaris-ui.js';
import { openStockInDialog } from './stock-in.dialog.js';

const FILTER_ID = 'inventaris-filter';
const BASE = '/logistik/inventaris';
const detailHref = (id) => `#${BASE}/detail?id=${encodeURIComponent(id)}`;
const editHref = (id) => `#${BASE}/edit?id=${encodeURIComponent(id)}`;
const duplicateHref = (id) => `#${BASE}/tambah?duplicate_from=${encodeURIComponent(id)}`;

const EXPORT_COLUMNS = [
  { label: 'Kode Varian', value: (r) => r.variant_code },
  { label: 'Kode Katalog', value: (r) => r.catalog_code },
  { label: 'Nama', value: (r) => r.name },
  { label: 'Kategori', value: (r) => r.category?.name },
  { label: 'Merk', value: (r) => r.brand?.name },
  { label: 'Warna', value: (r) => r.attributes.color },
  { label: 'Panjang/Ukuran', value: (r) => r.attributes.length },
  { label: 'Ukuran', value: (r) => r.attributes.size },
  { label: 'Model/Tipe', value: (r) => r.attributes.model },
  { label: 'Spesifikasi', value: (r) => r.attributes.specification },
  { label: 'Tipe Tracking', value: (r) => TRACKING_LABEL[r.tracking_type] },
  { label: 'Satuan', value: (r) => r.uom?.name },
  ...AVAILABILITY.map((a) => ({ label: a.label, value: (r) => r.stock[a.key] })),
  { label: 'Total', value: (r) => r.stock.total },
  // D-063: seluruh tahun/sumber dari penerimaan stok varian.
  { label: 'Tahun Pengadaan', value: (r) => (r.procurement_years ?? []).join(', ') },
  { label: 'Sumber Pendanaan', value: (r) => (r.funding_sources ?? []).map((f) => f.name).join(', ') },
  { label: 'Status', value: (r) => (r.is_active ? 'Aktif' : 'Nonaktif') },
];

/* ---------- render bagian ---------- */

function rowMenu(row) {
  const items = [
    { label: 'Lihat Detail', icon: 'eye', href: detailHref(row.id) },
    { label: 'Edit', icon: 'pencil', href: editHref(row.id) },
  ];
  if (row.is_active) items.push({ label: row.tracking_type === 'SERIALIZED' ? 'Tambah Unit' : 'Tambah Stok', icon: 'package-plus', action: 'row-stock-in', attributes: { 'data-row-id': row.id } });
  items.push({ label: 'Duplikasi', icon: 'copy', href: duplicateHref(row.id) });
  items.push(
    row.is_active
      ? { label: 'Nonaktifkan', icon: 'power', action: 'row-deactivate', danger: true, attributes: { 'data-row-id': row.id } }
      : { label: 'Aktifkan Kembali', icon: 'power', action: 'row-activate', attributes: { 'data-row-id': row.id } },
  );
  return dropdown({
    label: `Aksi ${row.variant_code}`,
    trigger: button({ variant: 'ghost', size: 'sm', icon: 'ellipsis', ariaLabel: `Aksi lain untuk ${row.variant_code}` }),
    items,
  });
}

function rowActions(row) {
  return `<div class="flex items-center justify-end gap-0.5">
    ${button({ variant: 'ghost', size: 'sm', icon: 'eye', href: detailHref(row.id), ariaLabel: `Lihat ${row.variant_code}` })}
    ${button({ variant: 'ghost', size: 'sm', icon: 'pencil', href: editHref(row.id), ariaLabel: `Edit ${row.variant_code}` })}
    ${rowMenu(row)}
  </div>`;
}

/**
 * Bila area tabel < 80rem, kolom Kategori dan Varian/Spesifikasi digabung ke sel Kode/Nama
 * agar kolom Stok, Status, dan Aksi tetap terlihat tanpa scroll horizontal di desktop.
 */
function codeName(row) {
  return `<div class="flex min-w-0 items-start gap-3">
    ${thumb('sm')}
    <div class="min-w-0">
      <a href="${detailHref(row.id)}" class="block hover:text-primary-600"><span class="block font-semibold text-slate-900">${escapeHtml(row.variant_code)}</span><span class="block truncate text-slate-600">${escapeHtml(row.name)}</span></a>
      <div class="mt-1 @7xl:hidden">${variantSpecText(row) === '-' ? '' : `<p class="line-clamp-1 text-xs text-slate-500">${escapeHtml(variantSpecText(row))}</p>`}<div class="mt-1 flex flex-wrap gap-1">${categoryBadge(row.category, 'sm')}${trackingBadge(row.tracking_type, 'sm')}</div></div>
    </div>
  </div>`;
}

// Container query: kolom dipisah hanya bila AREA TABEL ≥ 80rem (1280 px), bukan berdasarkan lebar layar,
// sehingga tetap pas baik saat sidebar expand maupun collapse.
const WIDE_ONLY = 'hidden @7xl:table-cell';

const COLUMNS = [
  { key: 'variant_code', label: 'Kode / Nama', sortable: true, render: codeName, className: 'min-w-48' },
  { key: 'category', label: 'Kategori', sortable: true, render: (r) => categoryBadge(r.category), className: WIDE_ONLY, headerClassName: WIDE_ONLY },
  { key: 'spec', label: 'Varian / Spesifikasi', render: (r) => `<span class="line-clamp-2 max-w-56 text-slate-700">${escapeHtml(variantSpecText(r))}</span>`, className: WIDE_ONLY, headerClassName: WIDE_ONLY },
  { key: 'tracking_type', label: 'Tipe', render: (r) => trackingBadge(r.tracking_type), className: WIDE_ONLY, headerClassName: WIDE_ONLY },
  { key: 'stock_available', label: 'Stok (tersedia / total)', sortable: true, render: stockCell },
  { key: 'is_active', label: 'Status', render: (r) => activeBadge(r.is_active) },
  { key: 'actions', label: 'Aksi', align: 'right', render: rowActions },
];

function mobileCard(row) {
  return `<div class="flex items-start gap-3">
    ${thumb('md')}
    <div class="min-w-0 flex-1">
      <a href="${detailHref(row.id)}" class="block"><p class="font-semibold text-slate-900">${escapeHtml(row.variant_code)}</p><p class="truncate text-sm text-slate-600">${escapeHtml([row.name, variantSpecText(row) === '-' ? null : variantSpecText(row)].filter(Boolean).join(' · '))}</p></a>
      <div class="mt-2 flex flex-wrap items-center gap-1.5">${categoryBadge(row.category, 'sm')}${trackingBadge(row.tracking_type, 'sm')}${activeBadge(row.is_active, 'sm')}</div>
      <p class="mt-2 text-sm text-slate-700">Stok: <span class="font-medium">${escapeHtml(stockText(row))}</span></p>
    </div>
    ${rowMenu(row)}
  </div>`;
}

function gridView(rows, selected) {
  return `<ul class="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
    ${rows
      .map(
        (r) => `<li class="relative flex flex-col rounded-xl border border-slate-200 p-4 transition-colors hover:border-primary-200">
          <div class="flex items-start justify-between gap-2">
            <input type="checkbox" class="mt-1 h-4.5 w-4.5 cursor-pointer accent-primary-500" data-action="select-row" data-row-id="${escapeHtml(r.id)}" aria-label="Pilih ${escapeHtml(r.variant_code)}"${selected.has(r.id) ? ' checked' : ''}>
            ${rowMenu(r)}
          </div>
          <a href="${detailHref(r.id)}" class="mt-2 block">${thumb('lg')}</a>
          <a href="${detailHref(r.id)}" class="mt-3 block"><p class="font-semibold text-slate-900">${escapeHtml(r.variant_code)} · ${escapeHtml(r.name)}</p><p class="mt-0.5 truncate text-sm text-slate-600">${escapeHtml(variantSpecText(r))}</p></a>
          <div class="mt-3 flex flex-wrap gap-1.5">${categoryBadge(r.category, 'sm')}${trackingBadge(r.tracking_type, 'sm')}${activeBadge(r.is_active, 'sm')}</div>
          <p class="mt-3 text-sm text-slate-700">Stok: <span class="font-medium">${escapeHtml(stockText(r))}</span></p>
        </li>`,
      )
      .join('')}
  </ul>`;
}

function statsHtml(summary) {
  if (!summary) {
    return Array.from({ length: 4 }, () => `<div class="${CARD_CLASS} h-[88px] animate-pulse sm:h-[96px]"></div>`).join('');
  }
  const pct = (n) => (summary.total ? `${Math.round((n / summary.total) * 100)}%` : '0%');
  const care = summary.MAINTENANCE + summary.QUARANTINE;
  return [
    statCard({ label: 'Total Stok/Unit', value: formatNumber(summary.total), icon: 'package', tone: 'primary', delta: `${formatNumber(summary.variant_count)} varian`, deltaTone: 'neutral' }),
    statCard({ label: 'Tersedia', value: formatNumber(summary.AVAILABLE), icon: 'layers', tone: 'success', delta: pct(summary.AVAILABLE), deltaTone: 'success' }),
    statCard({ label: 'Peminjaman', value: formatNumber(summary.BORROWED), icon: 'calendar-days', tone: 'warning', delta: pct(summary.BORROWED), deltaTone: 'warning' }),
    statCard({ label: 'Perawatan & Karantina', value: formatNumber(care), icon: 'wrench', tone: 'danger', delta: pct(care), deltaTone: 'danger' }),
  ].join('');
}

/** Pilihan tahun dari data (terbaru dulu); tahun di URL tetap muncul walau tidak ada di data. */
function yearOptions(q, master) {
  const years = [...new Set([...(master.years ?? []), ...(q.year ? [Number(q.year)] : [])])].sort((a, b) => b - a);
  return years.map((y) => ({ value: String(y), label: String(y) }));
}

function filterBody(q, master) {
  const opt = (list) => list.map((x) => ({ value: x.id, label: x.name }));
  return `
    ${filterGroup({ label: 'Kategori', body: select({ id: 'pf-category', placeholder: 'Semua Kategori', options: opt(master.categories), value: q.category, attributes: { 'data-filter': 'category', 'aria-label': 'Filter kategori' } }) })}
    ${filterGroup({ label: 'Merk', body: select({ id: 'pf-brand', placeholder: 'Semua Merk', options: opt(master.brands), value: q.brand, attributes: { 'data-filter': 'brand', 'aria-label': 'Filter merk' } }) })}
    ${filterGroup({ label: 'Tahun Pengadaan', body: select({ id: 'pf-year', placeholder: 'Semua Tahun', options: yearOptions(q, master), value: q.year, attributes: { 'data-filter': 'year', 'aria-label': 'Filter tahun pengadaan' } }) })}
    ${filterGroup({ label: 'Sumber Pendanaan', body: `<div class="flex flex-col">${master.fundingSources.map((f) => checkbox({ name: 'pf-funding', value: f.id, label: f.name, checked: q.funding.includes(f.id), attributes: { 'data-filter': 'funding' } })).join('')}</div>` })}
    ${filterGroup({ label: 'Ketersediaan', body: `<div class="flex flex-col">${AVAILABILITY.map((a) => checkbox({ name: 'pf-availability', value: a.key, label: a.label, checked: q.availability.includes(a.key), attributes: { 'data-filter': 'availability' } })).join('')}</div>` })}
    ${filterGroup({ label: 'Status Data', body: `<div class="flex flex-col">${checkbox({ name: 'pf-active', value: 'true', label: 'Aktif', checked: q.active.includes('true'), attributes: { 'data-filter': 'active' } })}${checkbox({ name: 'pf-active', value: 'false', label: 'Nonaktif', checked: q.active.includes('false'), attributes: { 'data-filter': 'active' } })}</div>` })}
    ${filterGroup({ label: 'Tipe Tracking', body: `<div class="flex flex-col">${checkbox({ name: 'pf-tracking', value: 'SERIALIZED', label: 'Serialized (Per Unit)', checked: q.tracking.includes('SERIALIZED'), attributes: { 'data-filter': 'tracking' } })}${checkbox({ name: 'pf-tracking', value: 'NON_SERIALIZED', label: 'Non-Serialized (Stok)', checked: q.tracking.includes('NON_SERIALIZED'), attributes: { 'data-filter': 'tracking' } })}</div>` })}`;
}

function segmentKey(q) {
  return q.tracking.length === 1 ? q.tracking[0] : 'ALL';
}

function segmentHtml(q) {
  return segmented({
    active: segmentKey(q),
    label: 'Filter tipe tracking',
    action: 'segment',
    items: [
      { key: 'ALL', label: 'Semua' },
      { key: 'SERIALIZED', label: 'Serialized', icon: 'barcode' },
      { key: 'NON_SERIALIZED', label: 'Non-Serialized', icon: 'layers' },
    ],
  });
}

/* ---------- controller ---------- */

function createController(root, initialCtx) {
  let ctx = initialCtx;
  let q = readListQuery(ctx.query);
  let master = null;
  let listRes = null;
  let reqId = 0;
  const selected = new Map(); // id → row (untuk updated_at aksi massal)
  const el = (s) => qs(s, root);

  async function loadMaster() {
    const [res, yearsRes] = await Promise.all([masterDataService.all(), masterDataService.procurementYears()]);
    const failed = [res, yearsRes].find((r) => !r.success);
    if (failed) {
      el('[data-filter-body]').innerHTML = `<p class="text-sm text-red-600">${escapeHtml(failed.message)}</p>`;
      return;
    }
    master = { ...res.data, years: yearsRes.data };
    el('[data-filter-body]').innerHTML = filterBody(q, master);
  }

  async function load() {
    const id = ++reqId;
    const params = toServiceParams(q);
    el('[data-list-body]').innerHTML = skeletonRows();
    el('[data-list-footer]').innerHTML = '';
    el('[data-list-summary]').innerHTML = '<span class="text-sm text-slate-500">Memuat…</span>';
    el('[data-stats]').innerHTML = statsHtml(null);
    const [res, sum] = await Promise.all([inventarisService.list(params), inventarisService.summary({ search: params.search, filters: params.filters })]);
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
    if (res.meta.page !== q.page && q.page !== 1) {
      ctx.router.updateQuery({ page: res.meta.page > 1 ? res.meta.page : undefined });
    }
    el('[data-list-summary]').innerHTML = resultSummary({ meta: res.meta, itemLabel: 'inventaris' });
    el('[data-list-footer]').innerHTML = res.data.length ? pagination({ meta: res.meta }) : '';
    if (res.data.length === 0) {
      const filtered = q.search || activeFilterCount(q) > 0;
      body.innerHTML = emptyState({
        icon: filtered ? 'search-x' : 'package',
        title: filtered ? 'Inventaris tidak ditemukan' : 'Belum ada inventaris',
        message: filtered ? 'Tidak ada inventaris yang cocok dengan pencarian atau filter. Ubah kata kunci atau reset filter.' : 'Tambahkan inventaris pertama untuk mulai mengelola inventaris.',
        action: filtered
          ? button({ label: 'Reset Filter', icon: 'rotate-cw', variant: 'outline', attributes: { 'data-action': 'reset-filter' } })
          : button({ label: 'Tambah Inventaris', icon: 'plus', variant: 'primary', href: `#${BASE}/tambah` }),
      });
      renderSelectionBar();
      return;
    }
    const ids = new Set([...selected.keys()]);
    body.innerHTML =
      q.view === 'grid'
        ? gridView(res.data, ids)
        : dataTable({ columns: COLUMNS, rows: res.data, selectable: true, selected: ids, sort: { by: q.sort_by, order: q.sort_order }, mobileCard, caption: 'Daftar inventaris', minWidth: 680 });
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
        ${button({ label: 'Batalkan', size: 'sm', variant: 'ghost', attributes: { 'data-action': 'clear-selection' } })}
        ${button({ label: 'Export Terpilih', size: 'sm', variant: 'secondary', icon: 'download', attributes: { 'data-action': 'export-selected' } })}
        ${button({ label: 'Aktifkan', size: 'sm', variant: 'secondary', icon: 'power', attributes: { 'data-action': 'bulk-activate' } })}
        ${button({ label: 'Nonaktifkan', size: 'sm', variant: 'danger', icon: 'power', attributes: { 'data-action': 'bulk-deactivate' } })}`
      : '';
  }

  function syncControls() {
    const search = el('#inventaris-search');
    if (search && document.activeElement !== search) search.value = q.search;
    el('[data-segment-slot]').innerHTML = segmentHtml(q);
    el('[data-view-slot]').innerHTML = viewToggle({ value: q.view });
    el('[data-filter-toggle-slot]').innerHTML = filterToggleButton({ id: FILTER_ID, activeCount: activeFilterCount(q) });
    if (master) {
      el('#pf-category').value = q.category;
      el('#pf-brand').value = q.brand;
      el('#pf-year').value = q.year;
      qsa('[data-filter="funding"]', root).forEach((i) => (i.checked = q.funding.includes(i.value)));
      qsa('[data-filter="availability"]', root).forEach((i) => (i.checked = q.availability.includes(i.value)));
      qsa('[data-filter="active"]', root).forEach((i) => (i.checked = q.active.includes(i.value)));
      qsa('[data-filter="tracking"]', root).forEach((i) => (i.checked = q.tracking.includes(i.value)));
    }
  }

  const update = (patch) => ctx.router.updateQuery({ ...patch, page: undefined });
  const pushSearch = debounce((v) => update({ search: v.trim() || undefined }), 350);

  function findRow(id) {
    return listRes?.data?.find((r) => r.id === id) ?? selected.get(id) ?? null;
  }

  async function setActive(rows, isActive) {
    const label = rows.length === 1 ? rows[0].variant_code : `${rows.length} inventaris`;
    const ok = await confirmDialog(
      isActive
        ? { title: 'Aktifkan kembali?', message: `${label} akan dapat dipakai kembali pada transaksi baru.`, confirmLabel: 'Ya, Aktifkan' }
        : { title: 'Nonaktifkan inventaris?', message: `${label} tidak dapat dipakai pada transaksi baru. Data dan riwayat tetap tersimpan dan dapat diaktifkan kembali.`, confirmLabel: 'Ya, Nonaktifkan', tone: 'danger' },
    );
    if (!ok) return;
    const items = rows.map((r) => ({ id: r.id, updated_at: r.updated_at }));
    const res = isActive ? await inventarisService.activate(items) : await inventarisService.deactivate(items);
    if (res.success) {
      toast.success(res.message);
      selected.clear();
    } else {
      toast.error(res.message, res.code === 'CONFLICT' ? 'Data berubah' : 'Gagal');
    }
    load();
  }

  async function exportCsv(ids) {
    const params = toServiceParams(q);
    const res = await inventarisService.exportRows({ search: params.search, sort_by: q.sort_by, sort_order: q.sort_order, filters: params.filters, ids });
    if (!res.success) {
      toast.error(res.message, 'Export gagal');
      return;
    }
    if (res.data.length === 0) {
      toast.warning('Tidak ada data untuk diekspor.');
      return;
    }
    downloadText(datedFilename('inventaris'), toCsv(res.data, EXPORT_COLUMNS));
    toast.success(`${res.data.length} baris diekspor ke CSV.`);
  }

  async function handleAction(action, target) {
    switch (action) {
      case 'segment': {
        const key = target.dataset.key;
        update({ tracking: key === 'ALL' ? undefined : [key] });
        break;
      }
      case 'view':
        ctx.router.updateQuery({ view: target.dataset.key === 'grid' ? 'grid' : undefined });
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
        ctx.router.updateQuery({ search: undefined, category: undefined, brand: undefined, tracking: undefined, availability: undefined, active: undefined, year: undefined, funding: undefined, page: undefined });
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
      case 'bulk-deactivate':
        await setActive([...selected.values()], false);
        break;
      case 'bulk-activate':
        await setActive([...selected.values()], true);
        break;
      case 'row-deactivate':
      case 'row-activate': {
        const row = findRow(target.dataset.rowId);
        if (row) await setActive([row], action === 'row-activate');
        break;
      }
      case 'row-stock-in': {
        const row = findRow(target.dataset.rowId);
        if (!row) break;
        const result = await openStockInDialog(row);
        if (result) load();
        break;
      }
      default:
        break;
    }
  }

  const offs = [
    on(root, 'input', '#inventaris-search', (e) => pushSearch(e.target.value)),
    on(root, 'change', '[data-filter="category"]', (e) => update({ category: e.target.value || undefined })),
    on(root, 'change', '[data-filter="brand"]', (e) => update({ brand: e.target.value || undefined })),
    on(root, 'change', '[data-filter="year"]', (e) => update({ year: e.target.value || undefined })),
    on(root, 'change', '[data-filter="availability"], [data-filter="active"], [data-filter="tracking"], [data-filter="funding"]', (e) => {
      const key = e.target.dataset.filter;
      const values = qsa(`[data-filter="${key}"]:checked`, root).map((i) => i.value);
      update({ [key]: values.length ? values : undefined });
    }),
    on(root, 'change', '[data-action="page-size"]', (e) => update({ page_size: Number(e.target.value) })),
    on(root, 'change', '[data-action="select-row"]', (_e, input) => {
      const row = findRow(input.dataset.rowId);
      if (input.checked && row) selected.set(row.id, row);
      else selected.delete(input.dataset.rowId);
      renderList();
    }),
    on(root, 'change', '[data-action="select-all"]', (_e, input) => {
      (listRes?.data ?? []).forEach((r) => (input.checked ? selected.set(r.id, r) : selected.delete(r.id)));
      renderList();
    }),
    on(root, 'click', '[data-action]', (e, target) => {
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
      title: 'Inventaris',
      subtitle: 'Kelola data inventaris, stok, dan kondisi inventaris YAPALA.',
      icon: 'package',
      actions: `<div class="w-full lg:w-96">${searchInput({ id: 'inventaris-search', value: q.search, placeholder: 'Cari inventaris, kode, atau kategori…' })}</div>`,
    })}
    <div class="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4" data-stats aria-live="polite">${statsHtml(null)}</div>
    <div class="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <div data-segment-slot class="min-w-0">${segmentHtml(q)}</div>
      <div class="flex flex-wrap gap-2">
        ${button({ label: 'Export', icon: 'download', variant: 'secondary', attributes: { 'data-action': 'export' } })}
        ${button({ label: 'Tambah Inventaris', icon: 'plus', variant: 'primary', href: `#${BASE}/tambah` })}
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
          <div class="flex items-center gap-2">
            <span data-filter-toggle-slot>${filterToggleButton({ id: FILTER_ID, activeCount: activeFilterCount(q) })}</span>
            <span data-view-slot>${viewToggle({ value: q.view })}</span>
          </div>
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
