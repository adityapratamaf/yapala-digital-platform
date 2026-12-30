/**
 * Halaman demo komponen – HANYA mode development (D-027).
 * Route: #/dev/components. Tidak tampil di sidebar dan tidak ikut build produksi/GAS.
 *
 * Bagian "Daftar Data" memakai alur lengkap: UI → demoItemsService → api client → mock adapter,
 * dengan state list (page, page_size, search, sort, filter) tersimpan di query hash (D-004, D-013).
 */
import { escapeHtml, on, qs, qsa } from '../../core/dom.js';
import { icon, iconNames } from '../../core/icons.js';
import { debounce, formatCurrency, formatDate, formatDateTime, formatNumber } from '../../core/utils.js';
import { badge, BADGE_TONES } from '../../components/badge.js';
import { button, setButtonLoading } from '../../components/button.js';
import { card, CARD_CLASS, imagePlaceholder, statCard } from '../../components/card.js';
import { dropdown } from '../../components/dropdown.js';
import { filterGroup, filterPanel, filterToggleButton } from '../../components/filter-panel.js';
import {
  applyFieldErrors,
  checkbox,
  clearFieldErrors,
  dateInput,
  field,
  radioCard,
  searchInput,
  select,
  textarea,
  textInput,
} from '../../components/form.js';
import { segmented, stepper, tabs, viewToggle } from '../../components/navigation.js';
import { confirmDialog, openDrawer, openModal } from '../../components/overlay.js';
import { pageHeader } from '../../components/page-header.js';
import { DEFAULT_PAGE_SIZES, pagination, resultSummary } from '../../components/pagination.js';
import { emptyState, errorState, loadingState, notFoundState, skeletonRows } from '../../components/states.js';
import { dataTable, nextSort, syncIndeterminate } from '../../components/table.js';
import { toast } from '../../components/toast.js';
import { infoTip, tooltipAttrs } from '../../components/tooltip.js';
import { demoItemsService } from '../../services/dev/demo-items.service.js';

const GROUP_OPTIONS = ['Grup A', 'Grup B', 'Grup C'];
const FILTER_ID = 'demo-filter';

/* Kelas warna ditulis eksplisit agar terdeteksi oleh Tailwind. */
const BRAND_SWATCHES = [
  ['50', 'bg-brand-50'], ['100', 'bg-brand-100'], ['200', 'bg-brand-200'], ['300', 'bg-brand-300'],
  ['400', 'bg-brand-400'], ['500', 'bg-brand-500'], ['600', 'bg-brand-600'], ['700', 'bg-brand-700'],
  ['800', 'bg-brand-800'], ['900', 'bg-brand-900'], ['950', 'bg-brand-950'],
];
const PRIMARY_SWATCHES = [
  ['50', 'bg-primary-50'], ['100', 'bg-primary-100'], ['200', 'bg-primary-200'], ['300', 'bg-primary-300'],
  ['400', 'bg-primary-400'], ['500', 'bg-primary-500'], ['600', 'bg-primary-600'], ['700', 'bg-primary-700'],
  ['800', 'bg-primary-800'], ['900', 'bg-primary-900'],
];

const STEPS = [
  { title: 'Data Utama', description: 'Informasi dasar' },
  { title: 'Pilih Item', description: 'Tentukan item' },
  { title: 'Konfirmasi', description: 'Cek dan simpan' },
];

const TAB_ITEMS = [
  { key: 'info', label: 'Informasi', icon: 'info' },
  { key: 'riwayat', label: 'Riwayat', icon: 'list' },
  { key: 'lampiran', label: 'Lampiran', icon: 'paperclip', count: 2 },
];

function section(id, title, body, description) {
  return `<section id="${id}" class="scroll-mt-24">
    <div class="mb-3">
      <h2 class="text-lg font-semibold text-slate-900">${escapeHtml(title)}</h2>
      ${description ? `<p class="text-sm text-slate-500">${escapeHtml(description)}</p>` : ''}
    </div>
    ${body}
  </section>`;
}

/* ---------- State list dari query ---------- */

function readListQuery(query = {}) {
  const pageSize = Number(query.page_size);
  return {
    page: Math.max(1, Number(query.page) || 1),
    page_size: DEFAULT_PAGE_SIZES.includes(pageSize) ? pageSize : 10,
    search: typeof query.search === 'string' ? query.search : '',
    sort_by: query.sort_by || undefined,
    sort_order: query.sort_order === 'desc' ? 'desc' : 'asc',
    filters: { group: [].concat(query.group ?? []).filter((g) => GROUP_OPTIONS.includes(g)) },
  };
}

/* ---------- Bagian statis ---------- */

function colorsSection() {
  const row = (label, swatches) => `<div>
    <p class="mb-2 text-sm font-medium text-slate-700">${label}</p>
    <div class="grid grid-cols-6 gap-2 sm:grid-cols-11">
      ${swatches.map(([k, cls]) => `<div><div class="h-10 rounded-lg ring-1 ring-black/5 ${cls}"></div><p class="mt-1 text-center text-[11px] text-slate-500">${k}</p></div>`).join('')}
    </div>
  </div>`;
  return card({
    body: `<div class="space-y-5">
      ${row('Brand – Forest Green (identitas, sidebar)', BRAND_SWATCHES)}
      ${row('Primary – Orange (aksi)', PRIMARY_SWATCHES)}
      <div class="grid gap-2 border-t border-slate-100 pt-4 text-sm sm:grid-cols-2">
        <p><span class="text-slate-500">Font:</span> <span class="font-medium">Inter</span> – <span class="font-normal">400</span> <span class="font-medium">500</span> <span class="font-semibold">600</span> <span class="font-bold">700</span></p>
        <p><span class="text-slate-500">Tanggal:</span> ${formatDate('2026-12-29')} · ${formatDateTime('2026-12-29T08:30:00+07:00')}</p>
        <p><span class="text-slate-500">Angka:</span> ${formatNumber(1234567)}</p>
        <p><span class="text-slate-500">Mata uang:</span> ${formatCurrency(150000)}</p>
      </div>
    </div>`,
  });
}

function buttonsSection() {
  const variants = ['primary', 'secondary', 'outline', 'ghost', 'danger', 'danger-solid', 'success'];
  return card({
    body: `<div class="space-y-4">
      <div class="flex flex-wrap gap-2">${variants.map((v) => button({ label: v, variant: v })).join('')}</div>
      <div class="flex flex-wrap items-center gap-2">
        ${button({ label: 'Kecil', size: 'sm', variant: 'primary', icon: 'plus' })}
        ${button({ label: 'Sedang', size: 'md', variant: 'primary', icon: 'plus' })}
        ${button({ label: 'Besar', size: 'lg', variant: 'primary', icon: 'plus' })}
        ${button({ label: 'Lanjutkan', variant: 'primary', iconRight: 'arrow-right' })}
        ${button({ variant: 'secondary', icon: 'pencil', ariaLabel: 'Edit' })}
        ${button({ label: 'Nonaktif', variant: 'primary', disabled: true })}
        ${button({ label: 'Memuat', variant: 'primary', loading: true })}
      </div>
      <div class="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
        ${button({ label: 'Simpan (simulasi 1,5 detik)', variant: 'primary', icon: 'save', attributes: { 'data-action': 'demo-loading-button' } })}
        <p class="text-xs text-slate-500">Tombol dinonaktifkan selama proses untuk mencegah submit ganda.</p>
      </div>
    </div>`,
  });
}

function badgesSection() {
  return card({
    body: `<div class="flex flex-wrap gap-2">
      ${BADGE_TONES.map((tone) => badge({ label: tone, tone })).join('')}
      ${badge({ label: 'Dengan ikon', tone: 'success', icon: 'circle-check' })}
      ${badge({ label: 'Kecil', tone: 'info', size: 'sm' })}
    </div>
    <p class="mt-3 text-xs text-slate-500">Pemetaan status bisnis → warna badge ditentukan per menu setelah status final disepakati.</p>`,
  });
}

/** Tooltip / ikon info (D-079). */
function tooltipSection() {
  return card({
    body: `<div class="grid gap-6 md:grid-cols-2">
      <div>
        <p class="mb-2 text-sm font-semibold text-slate-800">Ikon info di samping teks – <code class="text-xs">infoTip()</code></p>
        <p class="flex items-center gap-1 text-sm text-slate-700">Total Stok ${infoTip({ text: 'Jumlah seluruh stok/unit pada semua kelompok ketersediaan.', label: 'Total Stok' })}</p>
        <p class="mt-2 flex items-center gap-1 text-sm text-slate-700">Ukuran sm ${infoTip({ text: 'Contoh ikon info ukuran sm.', size: 'sm' })}</p>
      </div>
      <div>
        <p class="mb-2 text-sm font-semibold text-slate-800">Di dalam checkbox – <code class="text-xs">checkbox({ suffix })</code></p>
        <div class="flex flex-col">
          ${checkbox({ name: 'demo-tip', value: 'a', label: 'Berjalan', suffix: infoTip({ text: 'Termasuk transaksi yang terlambat.', label: 'Berjalan' }) })}
          ${checkbox({ name: 'demo-tip', value: 'b', label: 'Selesai' })}
        </div>
        <p class="mt-1 text-xs text-slate-500">Klik ikon tidak mencentang checkbox.</p>
      </div>
      <div>
        <p class="mb-2 text-sm font-semibold text-slate-800">Pada elemen apa pun – <code class="text-xs">tooltipAttrs()</code></p>
        <div class="flex flex-wrap gap-2">
          ${button({ icon: 'save', variant: 'secondary', ariaLabel: 'Simpan', attributes: { 'data-tooltip': 'Simpan perubahan' } })}
          ${button({ icon: 'trash-2', variant: 'ghost', ariaLabel: 'Hapus', attributes: { 'data-tooltip': 'Hapus baris (contoh)' } })}
          <span class="rounded-md bg-slate-100 px-2 py-1 text-sm text-slate-700" tabindex="0" ${tooltipAttrs('Teks bebas juga bisa diberi tooltip.')}>Teks</span>
        </div>
      </div>
      <div>
        <p class="mb-2 text-sm font-semibold text-slate-800">Di container ber-overflow (tidak terpotong)</p>
        <div class="h-16 overflow-auto rounded-lg border border-slate-200 p-3 text-sm text-slate-700">Panel sempit ${infoTip({ text: 'Tooltip memakai position: fixed sehingga tetap tampil penuh walau container memotong isinya.' })}</div>
      </div>
    </div>
    <p class="mt-4 text-xs text-slate-500">Desktop: hover atau fokus keyboard (Tab). Layar sentuh: ketuk untuk membuka, ketuk di luar atau Esc untuk menutup.</p>`,
  });
}

function formSection() {
  return card({
    body: `<form data-demo-form novalidate class="space-y-5">
      <div class="grid gap-4 md:grid-cols-2">
        ${field({ id: 'demo-name', name: 'name', label: 'Nama', required: true, maxLength: 60, control: textInput({ id: 'demo-name', name: 'name', placeholder: 'Contoh: Item Demo', maxLength: 60 }) })}
        ${field({ id: 'demo-group', name: 'group', label: 'Grup', required: true, control: select({ id: 'demo-group', name: 'group', placeholder: 'Pilih grup', options: GROUP_OPTIONS.map((g) => ({ value: g, label: g })) }) })}
        ${field({ id: 'demo-qty', name: 'quantity', label: 'Jumlah', hint: 'Bilangan bulat, tidak boleh negatif.', control: textInput({ id: 'demo-qty', name: 'quantity', type: 'number', inputMode: 'numeric', placeholder: '0' }) })}
        ${field({ id: 'demo-date', name: 'date', label: 'Tanggal', optionalHint: true, control: dateInput({ id: 'demo-date', name: 'date' }) })}
        ${field({ id: 'demo-locked', name: 'locked', label: 'Nomor (dibuat sistem)', control: textInput({ id: 'demo-locked', name: 'locked', value: 'Dibuat otomatis', readOnly: true, trailing: icon('lock', { size: 'sm' }) }) })}
        ${field({ id: 'demo-search', name: 'search_demo', label: 'Input dengan ikon', control: textInput({ id: 'demo-search', name: 'search_demo', icon: 'search', placeholder: 'Cari…' }) })}
      </div>
      ${field({ id: 'demo-notes', name: 'notes', label: 'Catatan', maxLength: 250, control: textarea({ id: 'demo-notes', name: 'notes', maxLength: 250, placeholder: 'Tulis catatan…' }) })}
      <div class="grid gap-3 md:grid-cols-2">
        ${radioCard({ name: 'demo_type', value: 'a', title: 'Pilihan A', description: 'Kartu pilihan radio dengan deskripsi.', icon: 'package', checked: true })}
        ${radioCard({ name: 'demo_type', value: 'b', title: 'Pilihan B', description: 'Kartu pilihan radio kedua.', icon: 'layers' })}
      </div>
      <div class="flex flex-wrap gap-4">${checkbox({ name: 'demo_check', value: '1', label: 'Checkbox aktif', checked: true })}${checkbox({ name: 'demo_check2', value: '1', label: 'Checkbox nonaktif', disabled: true })}</div>
      <div class="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
        ${button({ label: 'Reset', type: 'reset', variant: 'secondary' })}
        ${button({ label: 'Validasi via Mock Service', type: 'submit', variant: 'primary', icon: 'check' })}
      </div>
      <p class="text-xs text-slate-500">Kosongkan Nama/Grup lalu klik validasi: error dikembalikan mock service (VALIDATION_ERROR) dan dipasang ke field. Data tidak disimpan.</p>
    </form>`,
  });
}

function cardsSection() {
  return `<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      ${statCard({ label: 'Contoh statistik', value: '328', icon: 'package', tone: 'primary', delta: '+12 item', deltaTone: 'success' })}
      ${statCard({ label: 'Contoh tersedia', value: '276', icon: 'layers', tone: 'success', delta: '84%', deltaTone: 'success' })}
      ${statCard({ label: 'Contoh berjalan', value: '32', icon: 'calendar-days', tone: 'warning', delta: '10%', deltaTone: 'warning' })}
      ${statCard({ label: 'Contoh perlu tindakan', value: '20', icon: 'wrench', tone: 'danger', delta: '6%', deltaTone: 'danger' })}
    </div>
    <p class="mt-2 text-xs text-slate-500">Di halaman sebenarnya, nilai statistik wajib berasal dari service (PRD §7.1).</p>
    <div class="mt-4 grid gap-4 md:grid-cols-2">
      ${card({ title: 'Kartu dengan judul', icon: 'info', actions: button({ label: 'Aksi', size: 'sm', variant: 'outline', icon: 'plus', attributes: { 'data-action': 'demo-toast-info' } }), body: '<p class="text-sm text-slate-600">Isi kartu. Kartu dipakai sebagai wadah informasi pada halaman detail dan form.</p>' })}
      ${card({ title: 'Placeholder gambar', icon: 'image', body: `<div class="flex items-center gap-3">${imagePlaceholder({ size: 'sm' })}${imagePlaceholder({ size: 'md', icon: 'package' })}<p class="text-sm text-slate-600">Dipakai sampai foto asli tersedia dari Google Drive (D-007).</p></div>` })}
    </div>
    <div class="mt-4 ${CARD_CLASS} p-4 sm:p-5">
      ${pageHeader({ title: 'Contoh Header Detail', subtitle: 'Header dengan tombol kembali dan aksi.', backHref: '#/dev/components', actions: `${button({ label: 'Edit', icon: 'pencil', variant: 'secondary', attributes: { 'data-action': 'demo-toast-info' } })}${button({ label: 'Simpan', icon: 'save', variant: 'primary', attributes: { 'data-action': 'demo-toast-success' } })}` })}
    </div>`;
}

function overlaysSection() {
  return card({
    body: `<div class="flex flex-wrap gap-2">
      ${button({ label: 'Buka Modal', variant: 'secondary', attributes: { 'data-action': 'demo-modal' } })}
      ${button({ label: 'Konfirmasi', variant: 'secondary', attributes: { 'data-action': 'demo-confirm' } })}
      ${button({ label: 'Konfirmasi Hapus', variant: 'danger', icon: 'trash-2', attributes: { 'data-action': 'demo-confirm-danger' } })}
      ${button({ label: 'Drawer Kanan', variant: 'secondary', attributes: { 'data-action': 'demo-drawer-right' } })}
      ${button({ label: 'Bottom Sheet', variant: 'secondary', attributes: { 'data-action': 'demo-drawer-bottom' } })}
    </div>
    <div class="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
      ${button({ label: 'Toast Sukses', variant: 'success', attributes: { 'data-action': 'demo-toast-success' } })}
      ${button({ label: 'Toast Error', variant: 'danger', attributes: { 'data-action': 'demo-toast-error' } })}
      ${button({ label: 'Toast Peringatan', variant: 'secondary', attributes: { 'data-action': 'demo-toast-warning' } })}
      ${button({ label: 'Toast Info', variant: 'secondary', attributes: { 'data-action': 'demo-toast-info' } })}
      ${dropdown({
        align: 'left',
        trigger: button({ label: 'Dropdown', variant: 'secondary', iconRight: 'chevron-down' }),
        items: [
          { label: 'Lihat', icon: 'eye', action: 'demo-toast-info' },
          { label: 'Edit', icon: 'pencil', action: 'demo-toast-info' },
          { label: 'Hapus', icon: 'trash-2', action: 'demo-confirm-danger', danger: true },
        ],
      })}
    </div>`,
  });
}

function statesSection() {
  return `<div class="grid gap-4 md:grid-cols-2">
    ${card({ title: 'Loading', padded: false, body: loadingState({ compact: true }) })}
    ${card({ title: 'Skeleton', padded: false, body: skeletonRows({ rows: 3 }) })}
    ${card({ title: 'Empty', padded: false, body: emptyState({ compact: true, title: 'Belum ada data', message: 'Data akan tampil di sini setelah ditambahkan.' }) })}
    ${card({ title: 'Error', padded: false, body: errorState({ compact: true, retryAction: 'demo-toast-info' }) })}
    ${card({ title: 'Not Found', padded: false, className: 'md:col-span-2', body: notFoundState({ message: 'Contoh tampilan bila ID pada parameter URL tidak ditemukan.' }) })}
  </div>`;
}

function iconsSection() {
  return card({
    body: `<div class="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-8">
      ${iconNames()
        .map((name) => `<div class="flex flex-col items-center gap-1.5 rounded-lg p-2 text-slate-700 hover:bg-slate-50">${icon(name, { size: 'md' })}<span class="w-full truncate text-center text-[10px] text-slate-500">${name}</span></div>`)
        .join('')}
    </div>`,
  });
}

/* ---------- Bagian list ---------- */

function listSection(listQuery) {
  const groupFilter = filterGroup({
    label: 'Grup',
    body: `<div class="flex flex-col gap-1">${GROUP_OPTIONS.map((g) =>
      checkbox({ name: 'filter_group', value: g, label: g, checked: listQuery.filters.group.includes(g), attributes: { 'data-filter-input': 'group' } }),
    ).join('')}</div>`,
  });
  const scenario = filterGroup({
    label: 'Simulasi Mock',
    body: select({
      id: 'demo-scenario',
      options: [
        { value: '', label: 'Normal' },
        { value: 'SERVER_ERROR', label: 'Error server' },
        { value: 'FORBIDDEN', label: 'Tidak memiliki akses' },
      ],
      attributes: { 'data-action': 'demo-scenario' },
    }),
  });

  return `<div class="flex flex-col gap-4 lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start lg:gap-5">
    ${filterPanel({
      id: FILTER_ID,
      body: `${groupFilter}${scenario}`,
      footer: button({ label: 'Reset Filter', icon: 'rotate-cw', variant: 'outline', block: true, attributes: { 'data-action': 'reset-filter' } }),
    })}
    <section class="${CARD_CLASS} min-w-0">
      <div class="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center">
        <div class="min-w-0 flex-1">${searchInput({ id: 'demo-list-search', value: listQuery.search, placeholder: 'Cari nama atau kode…' })}</div>
        <div class="flex items-center gap-2">
          <span data-filter-toggle-slot>${filterToggleButton({ id: FILTER_ID, activeCount: listQuery.filters.group.length })}</span>
          <span data-view-toggle-slot>${viewToggle({ value: 'list' })}</span>
        </div>
      </div>
      <div class="flex min-h-12 flex-wrap items-center justify-between gap-2 px-4 py-3">
        <div data-list-summary></div>
        <div data-selection-bar class="hidden items-center gap-2"></div>
      </div>
      <div data-list-body>${skeletonRows()}</div>
      <div class="border-t border-slate-100 p-4" data-list-footer></div>
    </section>
  </div>`;
}

const LIST_COLUMNS = [
  { key: 'id', label: 'Kode', className: 'font-medium text-slate-900 whitespace-nowrap' },
  { key: 'name', label: 'Nama', sortable: true },
  { key: 'group', label: 'Grup', render: (r) => badge({ label: r.group, tone: r.group === 'Grup A' ? 'primary' : r.group === 'Grup B' ? 'info' : 'neutral' }) },
  { key: 'quantity', label: 'Jumlah', sortable: true, align: 'right', render: (r) => `${formatNumber(r.quantity)} unit` },
  { key: 'created_at', label: 'Tanggal', sortable: true, render: (r) => formatDate(r.created_at) },
  { key: 'actions', label: 'Aksi', align: 'right', render: (r) => rowActions(r) },
];

function rowActions(row) {
  return dropdown({
    label: `Aksi ${row.name}`,
    trigger: button({ variant: 'ghost', size: 'sm', icon: 'ellipsis', ariaLabel: `Aksi untuk ${row.name}` }),
    items: [
      { label: 'Lihat', icon: 'eye', action: 'row-view', attributes: { 'data-row-id': row.id } },
      { label: 'Hapus', icon: 'trash-2', action: 'row-delete', danger: true, attributes: { 'data-row-id': row.id } },
    ],
  });
}

function mobileCard(row) {
  return `<div class="flex items-start justify-between gap-3">
    <div class="min-w-0">
      <p class="truncate font-semibold text-slate-900">${escapeHtml(row.name)}</p>
      <p class="text-xs text-slate-500">${escapeHtml(row.id)} · ${formatDate(row.created_at)}</p>
      <div class="mt-2 flex flex-wrap items-center gap-2">${badge({ label: row.group, tone: 'neutral', size: 'sm' })}<span class="text-sm text-slate-700">${formatNumber(row.quantity)} unit</span></div>
    </div>
    ${rowActions(row)}
  </div>`;
}

function gridView(rows) {
  return `<div class="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
    ${rows
      .map(
        (r) => `<div class="rounded-xl border border-slate-200 p-4">
          <div class="flex items-start gap-3">${imagePlaceholder({ size: 'sm', icon: 'package' })}<div class="min-w-0"><p class="truncate font-semibold text-slate-900">${escapeHtml(r.name)}</p><p class="text-xs text-slate-500">${escapeHtml(r.id)}</p></div></div>
          <div class="mt-3 flex items-center justify-between">${badge({ label: r.group, size: 'sm' })}<span class="text-sm text-slate-700">${formatNumber(r.quantity)} unit</span></div>
        </div>`,
      )
      .join('')}
  </div>`;
}

/* ---------- Page ---------- */

function createController(root, initialCtx) {
  let ctx = initialCtx;
  let listQuery = readListQuery(ctx.query);
  let lastResponse = null;
  let requestId = 0;
  let view = 'list';
  let step = 0;
  let activeTab = 'info';
  let segment = 'all';
  const selected = new Set();
  const cleanups = [];

  const el = (sel) => qs(sel, root);

  /* --- List --- */
  async function loadList() {
    const id = ++requestId;
    el('[data-list-body]').innerHTML = skeletonRows();
    el('[data-list-footer]').innerHTML = '';
    el('[data-list-summary]').innerHTML = '<span class="text-sm text-slate-500">Memuat…</span>';
    const res = await demoItemsService.list(listQuery);
    if (id !== requestId) return; // response lama diabaikan
    lastResponse = res;
    renderList();
  }

  function renderList() {
    const res = lastResponse;
    const body = el('[data-list-body]');
    if (!res) return;
    if (!res.success) {
      body.innerHTML = errorState({ title: res.code === 'FORBIDDEN' ? 'Akses ditolak' : 'Gagal memuat data', message: res.message, retryAction: 'list-retry' });
      el('[data-list-summary]').innerHTML = '';
      el('[data-list-footer]').innerHTML = '';
      return;
    }
    // Halaman diminta melebihi total → backend mengembalikan halaman terakhir; selaraskan URL.
    if (res.meta.page !== listQuery.page && listQuery.page !== 1) {
      ctx.router.updateQuery({ page: res.meta.page > 1 ? res.meta.page : undefined });
    }
    el('[data-list-summary]').innerHTML = resultSummary({ meta: res.meta, itemLabel: 'item demo' });
    el('[data-list-footer]').innerHTML = res.data.length ? pagination({ meta: res.meta }) : '';
    if (res.data.length === 0) {
      const filtered = listQuery.search || listQuery.filters.group.length;
      body.innerHTML = emptyState({
        icon: filtered ? 'search-x' : 'inbox',
        title: filtered ? 'Data tidak ditemukan' : 'Belum ada data',
        message: filtered ? 'Tidak ada item yang cocok dengan pencarian atau filter. Ubah kata kunci atau reset filter.' : undefined,
        action: filtered ? button({ label: 'Reset Filter', icon: 'rotate-cw', variant: 'outline', attributes: { 'data-action': 'reset-filter' } }) : '',
      });
      return;
    }
    body.innerHTML =
      view === 'grid'
        ? gridView(res.data)
        : dataTable({
            columns: LIST_COLUMNS,
            rows: res.data,
            selectable: true,
            selected,
            sort: listQuery.sort_by ? { by: listQuery.sort_by, order: listQuery.sort_order } : null,
            mobileCard,
            caption: 'Daftar item demo',
          });
    syncIndeterminate(body);
    renderSelectionBar();
  }

  function renderSelectionBar() {
    const bar = el('[data-selection-bar]');
    bar.classList.toggle('hidden', selected.size === 0);
    bar.classList.toggle('flex', selected.size > 0);
    bar.innerHTML = selected.size
      ? `<span class="text-sm font-medium text-slate-700">${selected.size} dipilih</span>
         ${button({ label: 'Batalkan', size: 'sm', variant: 'ghost', attributes: { 'data-action': 'clear-selection' } })}
         ${button({ label: 'Hapus Terpilih', size: 'sm', variant: 'danger', icon: 'trash-2', attributes: { 'data-action': 'bulk-delete' } })}`
      : '';
  }

  function syncControls() {
    const search = el('#demo-list-search');
    if (search && document.activeElement !== search) search.value = listQuery.search;
    qsa('[data-filter-input="group"]', root).forEach((input) => {
      input.checked = listQuery.filters.group.includes(input.value);
    });
    el('[data-filter-toggle-slot]').innerHTML = filterToggleButton({ id: FILTER_ID, activeCount: listQuery.filters.group.length });
  }

  const pushSearch = debounce((value) => ctx.router.updateQuery({ search: value.trim() || undefined, page: undefined }), 350);
  cleanups.push(() => pushSearch.cancel());

  /* --- Events --- */
  const off = [
    on(root, 'input', '#demo-list-search', (e) => pushSearch(e.target.value)),
    on(root, 'change', '[data-filter-input="group"]', () => {
      const groups = qsa('[data-filter-input="group"]:checked', root).map((i) => i.value);
      ctx.router.updateQuery({ group: groups.length ? groups : undefined, page: undefined });
    }),
    on(root, 'change', '[data-action="demo-scenario"]', (e) => {
      const code = e.target.value;
      demoItemsService.setScenario(code ? { operation: 'demo_item.list', code } : null);
      loadList();
    }),
    on(root, 'change', '[data-action="page-size"]', (e) => ctx.router.updateQuery({ page_size: Number(e.target.value), page: undefined })),
    on(root, 'click', '[data-action]', (e, target) => handleAction(target.dataset.action, target, e)),
    on(root, 'change', '[data-action="select-row"]', (_e, input) => {
      if (input.checked) selected.add(input.dataset.rowId);
      else selected.delete(input.dataset.rowId);
      renderList();
    }),
    on(root, 'change', '[data-action="select-all"]', (_e, input) => {
      (lastResponse?.data ?? []).forEach((r) => (input.checked ? selected.add(r.id) : selected.delete(r.id)));
      renderList();
    }),
    on(root, 'submit', '[data-demo-form]', (e) => {
      e.preventDefault();
      submitForm(e.target);
    }),
    on(root, 'reset', '[data-demo-form]', (e) => {
      clearFieldErrors(e.target);
      setTimeout(() => qsa('[data-counter-source]', e.target).forEach((c) => c.dispatchEvent(new Event('input', { bubbles: true }))));
    }),
  ];
  cleanups.push(...off);

  async function submitForm(form) {
    const submitBtn = form.querySelector('[type="submit"]');
    setButtonLoading(submitBtn, true, 'Memvalidasi…');
    const data = Object.fromEntries(new FormData(form));
    const res = await demoItemsService.validate({ name: data.name, group: data.group, quantity: data.quantity === '' ? undefined : Number(data.quantity) });
    setButtonLoading(submitBtn, false);
    if (res.success) {
      clearFieldErrors(form);
      toast.success(res.message, 'Validasi berhasil');
    } else if (res.code === 'VALIDATION_ERROR') {
      const rest = applyFieldErrors(form, res.errors);
      toast.error(res.message + (rest.length ? ` (${rest.map((r) => r.message).join(', ')})` : ''));
    } else {
      toast.error(res.message);
    }
  }

  async function handleAction(action, target) {
    switch (action) {
      case 'sort': {
        const next = nextSort(listQuery.sort_by ? { by: listQuery.sort_by, order: listQuery.sort_order } : null, target.dataset.sortKey);
        ctx.router.updateQuery({ sort_by: next.by, sort_order: next.order, page: undefined });
        break;
      }
      case 'page': {
        const page = Number(target.dataset.page);
        if (page >= 1) ctx.router.updateQuery({ page: page > 1 ? page : undefined });
        el('[data-list-summary]')?.scrollIntoView({ block: 'nearest' });
        break;
      }
      case 'view':
        view = target.dataset.key;
        el('[data-view-toggle-slot]').innerHTML = viewToggle({ value: view });
        renderList();
        break;
      case 'reset-filter':
        ctx.router.updateQuery({ search: undefined, group: undefined, page: undefined });
        break;
      case 'list-retry':
        loadList();
        break;
      case 'clear-selection':
        selected.clear();
        renderList();
        break;
      case 'bulk-delete':
        if (await confirmDialog({ title: 'Hapus item terpilih?', message: `${selected.size} item demo akan dihapus. Ini hanya simulasi dan tidak mengubah data.`, confirmLabel: 'Ya, Hapus', tone: 'danger' })) {
          toast.success(`${selected.size} item demo (simulasi) dihapus.`);
          selected.clear();
          renderList();
        }
        break;
      case 'row-view':
        toast.info(`Membuka ${target.dataset.rowId} (simulasi).`);
        break;
      case 'row-delete':
        if (await confirmDialog({ title: 'Hapus item?', message: `${target.dataset.rowId} akan dihapus (simulasi).`, confirmLabel: 'Ya, Hapus', tone: 'danger' })) {
          toast.success(`${target.dataset.rowId} (simulasi) dihapus.`);
        }
        break;
      case 'demo-loading-button':
        setButtonLoading(target, true, 'Menyimpan…');
        setTimeout(() => {
          setButtonLoading(target, false);
          toast.success('Simulasi simpan selesai.');
        }, 1500);
        break;
      case 'demo-modal': {
        const modal = openModal({
          title: 'Contoh Modal',
          body: `<p>Modal menyesuaikan viewport: bottom sheet di mobile, dialog di tengah pada layar lebar.</p>
            <div class="mt-4">${field({ id: 'modal-input', label: 'Contoh input', control: textInput({ id: 'modal-input', placeholder: 'Ketik sesuatu…', attributes: { 'data-autofocus': '' } }) })}</div>`,
          footer: `${button({ label: 'Batal', variant: 'secondary', attributes: { 'data-overlay-close': '' } })}${button({ label: 'Simpan', variant: 'primary', attributes: { 'data-modal-save': '' } })}`,
        });
        modal.el.querySelector('[data-modal-save]').addEventListener('click', () => {
          modal.close();
          toast.success('Modal disimpan (simulasi).');
        });
        break;
      }
      case 'demo-confirm':
        toast.info((await confirmDialog({ title: 'Lanjutkan proses?', message: 'Contoh dialog konfirmasi untuk perubahan status penting.' })) ? 'Dikonfirmasi.' : 'Dibatalkan.');
        break;
      case 'demo-confirm-danger':
        toast.info((await confirmDialog({ title: 'Hapus data?', message: 'Contoh konfirmasi tindakan destruktif.', confirmLabel: 'Ya, Hapus', tone: 'danger' })) ? 'Dikonfirmasi.' : 'Dibatalkan.');
        break;
      case 'demo-drawer-right':
        openDrawer({ title: 'Drawer Kanan', body: '<p>Drawer untuk konten tambahan seperti detail singkat atau filter.</p>' });
        break;
      case 'demo-drawer-bottom':
        openDrawer({ title: 'Bottom Sheet', side: 'bottom', body: '<p>Bottom sheet cocok untuk layar mobile.</p>' });
        break;
      case 'demo-toast-success':
        toast.success('Data berhasil disimpan.', 'Berhasil');
        break;
      case 'demo-toast-error':
        toast.error('Terjadi kesalahan pada server. Silakan coba lagi.', 'Gagal');
        break;
      case 'demo-toast-warning':
        toast.warning('Data sudah berubah. Muat ulang sebelum menyimpan.', 'Perhatian');
        break;
      case 'demo-toast-info':
        toast.info('Contoh informasi.');
        break;
      case 'step-prev':
      case 'step-next':
        step = Math.min(STEPS.length - 1, Math.max(0, step + (action === 'step-next' ? 1 : -1)));
        renderStepper();
        break;
      case 'tab':
        activeTab = target.dataset.key;
        renderTabs();
        break;
      case 'segment':
        segment = target.dataset.key;
        el('[data-segment-slot]').innerHTML = segmentedDemo();
        break;
      default:
        break;
    }
  }

  function segmentedDemo() {
    return `${segmented({
      active: segment,
      label: 'Contoh filter cepat',
      items: [
        { key: 'all', label: 'Semua' },
        { key: 'a', label: 'Opsi A', icon: 'package' },
        { key: 'b', label: 'Opsi B', icon: 'layers' },
      ],
    })}<p class="mt-2 text-xs text-slate-500">Dipilih: ${escapeHtml(segment)}</p>`;
  }

  function renderStepper() {
    el('[data-stepper-slot]').innerHTML = `${stepper({ steps: STEPS, current: step })}
      <div class="mt-3 flex justify-between gap-2">
        ${button({ label: 'Sebelumnya', icon: 'arrow-left', variant: 'secondary', disabled: step === 0, attributes: { 'data-action': 'step-prev' } })}
        ${button({ label: 'Lanjutkan', iconRight: 'arrow-right', variant: 'primary', disabled: step === STEPS.length - 1, attributes: { 'data-action': 'step-next' } })}
      </div>`;
  }

  function renderTabs() {
    const current = TAB_ITEMS.find((t) => t.key === activeTab);
    el('[data-tabs-slot]').innerHTML = `${tabs({ items: TAB_ITEMS, active: activeTab, label: 'Contoh tab' })}
      <div class="pt-4 text-sm text-slate-600" role="tabpanel">Konten tab <strong>${escapeHtml(current.label)}</strong>.</div>`;
  }

  renderStepper();
  renderTabs();
  el('[data-segment-slot]').innerHTML = segmentedDemo();
  loadList();

  return {
    update(nextCtx) {
      ctx = nextCtx;
      listQuery = readListQuery(ctx.query);
      syncControls();
      loadList();
    },
    destroy() {
      cleanups.forEach((fn) => fn());
      demoItemsService.setScenario(null);
    },
  };
}

let controller = null;

export default {
  render(ctx) {
    const listQuery = readListQuery(ctx.query);
    const toc = [
      ['warna', 'Warna & Format'], ['tombol', 'Tombol'], ['badge', 'Badge'], ['tooltip', 'Tooltip'], ['form', 'Form'], ['kartu', 'Kartu & Header'],
      ['navigasi', 'Tabs & Stepper'], ['daftar', 'Daftar Data'], ['overlay', 'Overlay & Toast'], ['state', 'State'], ['ikon', 'Ikon'],
    ];
    return `${pageHeader({ title: 'Demo Komponen', subtitle: 'Hanya tersedia di mode development (npm run dev). Tidak ikut build produksi.', icon: 'layers' })}
      <nav class="mb-6 flex flex-wrap gap-2" aria-label="Daftar isi demo">
        ${toc.map(([id, label]) => `<a href="#/dev/components" data-scroll-to="${id}" class="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 hover:border-primary-300 hover:text-primary-600">${label}</a>`).join('')}
      </nav>
      <div class="space-y-10">
        ${section('warna', 'Warna & Format', colorsSection(), 'Design tokens (D-001) dan format tampilan Indonesia (D-015).')}
        ${section('tombol', 'Tombol', buttonsSection())}
        ${section('badge', 'Badge', badgesSection())}
        ${section('tooltip', 'Tooltip & Ikon Info', tooltipSection(), 'Keterangan singkat saat hover/fokus/ketuk (D-079). Reusable: infoTip(), tooltipAttrs(), checkbox({ suffix }).')}
        ${section('form', 'Form', formSection(), 'Label, tanda wajib, hint, counter, error per field dari response mock.')}
        ${section('kartu', 'Kartu & Header', cardsSection())}
        ${section('navigasi', 'Tabs, Segmented & Stepper', `<div class="space-y-4">${card({ title: 'Tabs', body: '<div data-tabs-slot></div>' })}${card({ title: 'Segmented', body: '<div data-segment-slot></div>' })}<div data-stepper-slot></div></div>`)}
        ${section('daftar', 'Daftar Data', listSection(listQuery), 'Search, filter, sort, pagination, seleksi, dan simulasi error lewat mock service. State tersimpan di URL.')}
        ${section('overlay', 'Overlay, Toast & Dropdown', overlaysSection())}
        ${section('state', 'State', statesSection())}
        ${section('ikon', 'Ikon (Lucide)', iconsSection(), 'Ikon yang terdaftar di core/icons.js.')}
      </div>`;
  },
  mount(root, ctx) {
    controller = createController(root, ctx);
    const offScroll = on(root, 'click', '[data-scroll-to]', (e, link) => {
      e.preventDefault();
      document.getElementById(link.dataset.scrollTo)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return () => {
      offScroll();
      controller?.destroy();
      controller = null;
    };
  },
  update(root, ctx) {
    controller?.update(ctx);
  },
};
