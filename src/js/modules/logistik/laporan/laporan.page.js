/**
 * Laporan Logistik (module-logistik.md §8.0; D-117 s.d. D-125).
 * Satu halaman, tab Inventaris · Transaksi · Stock Opname · Perawatan; tiap tab: filter, kartu ringkasan,
 * 2–3 chart (SVG, D-123), tabel data, Download CSV (D-122) & PDF via print browser (D-121).
 * Route: #/logistik/laporan?tab=transaksi&period=12m&location=LOC-001&category=CAT-001 (period=custom&from=…&to=…)
 * Belum ada mockup; tampilan mengikuti pola halaman lain.
 */
import { escapeHtml, on, qs } from '../../../core/dom.js';
import { datedFilename, downloadText, toCsv } from '../../../core/csv.js';
import { icon } from '../../../core/icons.js';
import { formatCurrency, formatDate, formatDateTime, formatNumber } from '../../../core/utils.js';
import { button } from '../../../components/button.js';
import { card, CARD_CLASS, statCard } from '../../../components/card.js';
import { barChart, CHART_COLORS, donutChart, hBarList, initChartTooltips, lineChart, monthLabel } from '../../../components/chart.js';
import { dateInput, select } from '../../../components/form.js';
import { tabs } from '../../../components/navigation.js';
import { pageHeader } from '../../../components/page-header.js';
import { emptyState, errorState } from '../../../components/states.js';
import { dataTable } from '../../../components/table.js';
import { toast } from '../../../components/toast.js';
import { masterDataService } from '../../../services/logistik/master-data.service.js';
import { reportService } from '../../../services/logistik/report.service.js';
import { isGasRuntime } from '../../../core/gas-adapter.js';
import { TRACKING_LABEL } from '../inventaris/inventaris-ui.js';
import { costText, detailHref as mntHref, statusBadges as mntBadges, STATUS_LABEL as MNT_STATUS, TYPE_LABEL as MNT_TYPE } from '../perawatan/perawatan-ui.js';
import { detailHref as soHref, locationsText, statusBadge as soBadge, STATUS_LABEL as SO_STATUS } from '../stock-opname/stock-opname-ui.js';
import { detailHref as trxHref, statusBadge as trxBadge, statusLabel as trxStatus, TYPE_LABEL as TRX_TYPE } from '../transaksi/transaksi-ui.js';
import { PERIOD_LABEL, PERIODS, periodRange } from './report-period.js';

const TABS = [
  { key: 'inventaris', label: 'Inventaris', icon: 'package' },
  { key: 'transaksi', label: 'Transaksi', icon: 'arrow-left-right' },
  { key: 'opname', label: 'Stock Opname', icon: 'clipboard-check' },
  { key: 'perawatan', label: 'Perawatan', icon: 'wrench' },
];
const TAB_KEYS = TABS.map((t) => t.key);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function readQuery(q = {}) {
  const str = (v) => (typeof v === 'string' ? v : '');
  return {
    tab: TAB_KEYS.includes(q.tab) ? q.tab : 'inventaris',
    period: PERIODS.includes(q.period) ? q.period : '6m',
    from: DATE.test(str(q.from)) ? q.from : '',
    to: DATE.test(str(q.to)) ? q.to : '',
    location: str(q.location),
    category: str(q.category),
  };
}

function filterOf(q) {
  const f = periodRange(q.period, { from: q.from, to: q.to });
  if (q.location) f.location_id = q.location;
  if (q.category) f.category_id = q.category;
  return f;
}

const num = (n) => formatNumber(n ?? 0);
const money = (n) => formatCurrency(n ?? 0);
const stockCell = (v) => `<span class="whitespace-nowrap">${num(v)}</span>`;

/* ---------- definisi tiap tab: kartu, chart, tabel, CSV ---------- */

const REPORTS = {
  inventaris: {
    title: 'Laporan Inventaris',
    load: (f) => reportService.inventory(f),
    note: 'Kartu, status, dan kategori = kondisi stok saat ini (varian aktif). Periode berlaku untuk tren.',
    cards: (d) => [
      ['Total Stok', num(d.summary.total), 'package', 'primary', `${num(d.summary.variant_count)} varian aktif`],
      ['Tersedia', num(d.summary.available), 'circle-check', 'success'],
      ['Sedang Keluar', num(d.summary.out), 'arrow-left-right', 'warning'],
      ['Perawatan + Karantina', num(d.summary.maintenance_quarantine), 'wrench', 'danger'],
    ],
    charts: (d) => [
      { title: 'Tren Total Stok', html: lineChart({ months: d.months, series: [{ name: 'Total stok', values: d.trend.total }], label: 'Tren total stok per bulan' }) },
      {
        title: 'Stok per Status',
        html: donutChart({
          label: 'Stok per status',
          segments: [
            { label: 'Tersedia', value: d.by_status.AVAILABLE, color: CHART_COLORS.brand },
            { label: 'Dipinjam', value: d.by_status.BORROWED, color: CHART_COLORS.amber },
            { label: 'Digunakan', value: d.by_status.IN_USE, color: CHART_COLORS.sky },
            { label: 'Perawatan', value: d.by_status.MAINTENANCE, color: CHART_COLORS.red },
            { label: 'Karantina', value: d.by_status.QUARANTINE, color: CHART_COLORS.slate },
          ],
        }),
      },
      { title: 'Stok per Kategori', html: hBarList({ label: 'Stok per kategori', items: d.by_category.map((c) => ({ label: c.category.name, value: c.total })), color: CHART_COLORS.brand }) },
    ],
    rowsLabel: 'varian',
    columns: [
      { key: 'variant_code', label: 'Kode', render: (r) => `<a class="font-semibold text-slate-900 hover:text-primary-600" href="#/logistik/inventaris/detail?id=${encodeURIComponent(r.id)}">${escapeHtml(r.variant_code)}</a>` },
      { key: 'name', label: 'Nama', render: (r) => `<p class="font-medium text-slate-900">${escapeHtml(r.name)}</p><p class="text-xs text-slate-500">${escapeHtml(r.category?.name ?? '-')} · ${escapeHtml(TRACKING_LABEL[r.tracking_type])}${r.is_active ? '' : ' · nonaktif'}</p>` },
      { key: 'avail', label: 'Tersedia', align: 'right', render: (r) => stockCell(r.stock.AVAILABLE) },
      { key: 'out', label: 'Keluar', align: 'right', render: (r) => stockCell(r.stock.BORROWED + r.stock.IN_USE) },
      { key: 'mnt', label: 'Perawatan', align: 'right', render: (r) => stockCell(r.stock.MAINTENANCE) },
      { key: 'qrt', label: 'Karantina', align: 'right', render: (r) => stockCell(r.stock.QUARANTINE) },
      { key: 'total', label: 'Total', align: 'right', render: (r) => `<strong>${num(r.stock.total)}</strong>` },
    ],
    mobile: (r) => `<p class="font-semibold text-slate-900">${escapeHtml(r.variant_code)} · ${escapeHtml(r.name)}</p><p class="text-sm text-slate-600">Tersedia ${num(r.stock.AVAILABLE)} · Keluar ${num(r.stock.BORROWED + r.stock.IN_USE)} · Total ${num(r.stock.total)}</p>`,
    csv: [
      { label: 'Kode Varian', value: (r) => r.variant_code },
      { label: 'Nama', value: (r) => r.name },
      { label: 'Kategori', value: (r) => r.category?.name },
      { label: 'Tipe', value: (r) => TRACKING_LABEL[r.tracking_type] },
      { label: 'Status Data', value: (r) => (r.is_active ? 'Aktif' : 'Nonaktif') },
      { label: 'Tersedia', value: (r) => r.stock.AVAILABLE },
      { label: 'Dipinjam', value: (r) => r.stock.BORROWED },
      { label: 'Digunakan', value: (r) => r.stock.IN_USE },
      { label: 'Perawatan', value: (r) => r.stock.MAINTENANCE },
      { label: 'Karantina', value: (r) => r.stock.QUARANTINE },
      { label: 'Total', value: (r) => r.stock.total },
    ],
  },

  transaksi: {
    title: 'Laporan Transaksi',
    load: (f) => reportService.transactions(f),
    note: 'Periode berdasarkan tanggal transaksi.',
    cards: (d) => [
      ['Total Transaksi', num(d.summary.total), 'arrow-left-right', 'primary', `${num(d.summary.loan)} peminjaman · ${num(d.summary.usage)} penggunaan`],
      ['Berjalan', num(d.summary.ongoing), 'clock', 'warning'],
      ['Terlambat', num(d.summary.overdue), 'calendar-clock', 'danger'],
      ['Unit Keluar', num(d.summary.units_out), 'package', 'info', 'Tanpa transaksi batal'],
    ],
    charts: (d) => [
      { title: 'Transaksi per Bulan', html: barChart({ labels: d.months, labelFormat: (m) => monthLabel(m), tipLabel: (m) => monthLabel(m, { withYear: true }), series: [{ name: 'Peminjaman', values: d.per_month.loan, color: CHART_COLORS.primary }, { name: 'Penggunaan', values: d.per_month.usage, color: CHART_COLORS.sky }], label: 'Jumlah transaksi per bulan' }) },
      {
        title: 'Status Transaksi',
        html: donutChart({
          label: 'Status transaksi',
          segments: [
            { label: 'Berjalan', value: d.by_status.ongoing, color: CHART_COLORS.amber },
            { label: 'Terlambat', value: d.by_status.overdue, color: CHART_COLORS.red },
            { label: 'Selesai', value: d.by_status.completed, color: CHART_COLORS.brand },
            { label: 'Batal', value: d.by_status.cancelled, color: CHART_COLORS.slate },
          ],
        }),
      },
      { title: '5 Barang Paling Sering Keluar', html: hBarList({ label: '5 barang paling sering keluar', items: d.top_items.map((t) => ({ label: t.variant.name, sub: t.variant.variant_code, value: t.quantity })), format: (n) => `${num(n)} unit` }) },
    ],
    rowsLabel: 'transaksi',
    columns: [
      { key: 'no', label: 'No. Transaksi', render: (r) => `<a class="font-semibold whitespace-nowrap text-slate-900 hover:text-primary-600" href="${trxHref(r.id)}">${escapeHtml(r.transaction_number)}</a>` },
      { key: 'borrower', label: 'Peminjam / Kegiatan', render: (r) => `<p class="font-medium text-slate-900">${escapeHtml(r.borrower_name)}</p><p class="text-xs text-slate-500">${escapeHtml(TRX_TYPE[r.type])} · ${escapeHtml(r.activity)}</p>` },
      { key: 'date', label: 'Tanggal', render: (r) => `<span class="whitespace-nowrap">${formatDate(r.transaction_date)}</span>` },
      { key: 'due', label: 'Jatuh Tempo', render: (r) => `<span class="whitespace-nowrap">${formatDate(r.due_date)}</span>` },
      { key: 'units', label: 'Unit', align: 'right', render: (r) => num(r.unit_count) },
      { key: 'status', label: 'Status', render: (r) => trxBadge(r, 'sm') },
    ],
    mobile: (r) => `<p class="font-semibold text-slate-900">${escapeHtml(r.transaction_number)} · ${escapeHtml(r.borrower_name)}</p><p class="text-sm text-slate-600">${formatDate(r.transaction_date)} · ${num(r.unit_count)} unit</p><div class="mt-1">${trxBadge(r, 'sm')}</div>`,
    csv: [
      { label: 'No. Transaksi', value: (r) => r.transaction_number },
      { label: 'Jenis', value: (r) => TRX_TYPE[r.type] },
      { label: 'Status', value: (r) => (r.is_overdue ? 'Terlambat' : trxStatus(r)) },
      { label: 'Peminjam', value: (r) => r.borrower_name },
      { label: 'Kegiatan', value: (r) => r.activity },
      { label: 'Tanggal', value: (r) => r.transaction_date },
      { label: 'Jatuh Tempo', value: (r) => r.due_date },
      { label: 'Jumlah Jenis', value: (r) => r.item_count },
      { label: 'Jumlah Unit', value: (r) => r.unit_count },
    ],
  },

  opname: {
    title: 'Laporan Stock Opname',
    load: (f) => reportService.stockOpname(f),
    note: 'Periode berdasarkan tanggal mulai periode opname.',
    cards: (d) => [
      ['Total Stock Opname', num(d.summary.total), 'clipboard-check', 'primary', `${num(d.summary.completed)} selesai`],
      ['Berjalan', num(d.summary.running), 'clock', 'warning'],
      ['Unit Disesuaikan', num(d.summary.adjusted_units), 'triangle-alert', 'danger', `${num(d.summary.short_units)} kurang belum disesuaikan`],
      ['Unit Lebih', num(d.summary.over_units), 'plus', 'info'],
    ],
    charts: (d) => [
      { title: 'Hasil per Stock Opname', html: barChart({ labels: d.per_opname.map((o) => o.opname_number), series: [{ name: 'Sesuai', values: d.per_opname.map((o) => o.match), color: CHART_COLORS.brand }, { name: 'Kurang', values: d.per_opname.map((o) => o.short), color: CHART_COLORS.red }, { name: 'Disesuaikan', values: d.per_opname.map((o) => o.adjusted), color: CHART_COLORS.amber }, { name: 'Lebih', values: d.per_opname.map((o) => o.over), color: CHART_COLORS.sky }], format: (n) => `${num(n)} barang`, label: 'Hasil per stock opname' }) },
      {
        title: 'Status Stock Opname',
        html: donutChart({
          label: 'Status stock opname',
          segments: [
            { label: 'Draf', value: d.by_status.draft, color: CHART_COLORS.slate },
            { label: 'Penghitungan', value: d.by_status.counting, color: CHART_COLORS.amber },
            { label: 'Review', value: d.by_status.review, color: CHART_COLORS.sky },
            { label: 'Selesai', value: d.by_status.completed, color: CHART_COLORS.brand },
            { label: 'Batal', value: d.by_status.cancelled, color: '#cbd5e1' },
          ],
        }),
      },
    ],
    rowsLabel: 'stock opname',
    columns: [
      { key: 'no', label: 'No. Opname', render: (r) => `<a class="font-semibold whitespace-nowrap text-slate-900 hover:text-primary-600" href="${soHref(r.id)}">${escapeHtml(r.opname_number)}</a>` },
      { key: 'name', label: 'Nama / Lokasi', render: (r) => `<p class="font-medium text-slate-900">${escapeHtml(r.name)}</p><p class="text-xs text-slate-500">${escapeHtml(locationsText(r.locations))}</p>` },
      { key: 'start', label: 'Tanggal Mulai', render: (r) => `<span class="whitespace-nowrap">${formatDate(r.period_start)}</span>` },
      { key: 'end', label: 'Tanggal Selesai', render: (r) => `<span class="whitespace-nowrap">${formatDate(r.completed_date)}</span>` },
      { key: 'diff', label: 'Kurang / Disesuaikan / Lebih', align: 'right', render: (r) => (r.counts.physical === null ? '-' : `${num(r.counts.short)} / ${num(r.counts.adjusted)} / ${num(r.counts.over)}`) },
      { key: 'status', label: 'Status', render: (r) => soBadge(r.status, 'sm') },
    ],
    mobile: (r) => `<p class="font-semibold text-slate-900">${escapeHtml(r.opname_number)} · ${escapeHtml(r.name)}</p><p class="text-sm text-slate-600">${formatDate(r.period_start)} · ${escapeHtml(locationsText(r.locations))}</p><div class="mt-1">${soBadge(r.status, 'sm')}</div>`,
    csv: [
      { label: 'No. Opname', value: (r) => r.opname_number },
      { label: 'Nama', value: (r) => r.name },
      { label: 'Status', value: (r) => SO_STATUS[r.status] },
      { label: 'Lokasi', value: (r) => locationsText(r.locations) },
      { label: 'Penyelenggara', value: (r) => r.organizer_name },
      { label: 'Tanggal Mulai', value: (r) => r.period_start },
      { label: 'Tanggal Selesai', value: (r) => r.completed_date },
      { label: 'Stok Sistem', value: (r) => r.counts.system },
      { label: 'Hasil Hitung', value: (r) => r.counts.physical },
      { label: 'Kurang', value: (r) => r.counts.short },
      { label: 'Disesuaikan', value: (r) => r.counts.adjusted },
      { label: 'Lebih', value: (r) => r.counts.over },
    ],
  },

  perawatan: {
    title: 'Laporan Perawatan',
    load: (f) => reportService.maintenance(f),
    note: 'Periode berdasarkan tanggal perawatan. Biaya tidak termasuk perawatan batal.',
    cards: (d) => [
      ['Total Perawatan', num(d.summary.total), 'wrench', 'primary', `${num(d.summary.completed)} selesai`],
      ['Berjalan / Terjadwal', `${num(d.summary.in_progress)} / ${num(d.summary.scheduled)}`, 'clock', 'warning'],
      ['Perlu Tindakan', num(d.summary.needs_action), 'triangle-alert', 'danger'],
      ['Total Biaya', money(d.summary.cost_total), 'wallet', 'info'],
    ],
    charts: (d) => [
      { title: 'Perawatan per Bulan', html: barChart({ labels: d.months, labelFormat: (m) => monthLabel(m), tipLabel: (m) => monthLabel(m, { withYear: true }), series: [{ name: 'Perawatan', values: d.per_month.count, color: CHART_COLORS.primary }], label: 'Jumlah perawatan per bulan' }) },
      {
        title: 'Hasil Perawatan (unit)',
        html: donutChart({
          label: 'Hasil perawatan',
          segments: [
            { label: 'Layak Digunakan', value: d.by_result.fit, color: CHART_COLORS.brand },
            { label: 'Perlu Perbaikan', value: d.by_result.needs_repair, color: CHART_COLORS.amber },
            { label: 'Tidak Layak', value: d.by_result.unfit, color: CHART_COLORS.slate },
            { label: 'Dihapuskan', value: d.by_result.disposed, color: CHART_COLORS.red },
          ],
        }),
      },
      { title: 'Biaya per Bulan', html: lineChart({ months: d.months, series: [{ name: 'Biaya', values: d.per_month.cost, color: CHART_COLORS.brand }], format: money, label: 'Biaya perawatan per bulan' }) },
    ],
    rowsLabel: 'perawatan',
    columns: [
      { key: 'no', label: 'No. Perawatan', render: (r) => `<a class="font-semibold whitespace-nowrap text-slate-900 hover:text-primary-600" href="${mntHref(r.id)}">${escapeHtml(r.maintenance_number)}</a>` },
      { key: 'name', label: 'Perawatan', render: (r) => `<p class="font-medium text-slate-900">${escapeHtml(r.name)}</p><p class="text-xs text-slate-500">${escapeHtml(MNT_TYPE[r.maintenance_type])}</p>` },
      { key: 'date', label: 'Tanggal', render: (r) => `<span class="whitespace-nowrap">${formatDate(r.scheduled_date)}</span>` },
      { key: 'units', label: 'Unit', align: 'right', render: (r) => num(r.unit_count) },
      { key: 'cost', label: 'Biaya', align: 'right', render: (r) => `<span class="whitespace-nowrap">${costText(r.cost)}</span>` },
      { key: 'status', label: 'Status', render: (r) => `<div class="flex flex-wrap gap-1">${mntBadges(r, 'sm')}</div>` },
    ],
    mobile: (r) => `<p class="font-semibold text-slate-900">${escapeHtml(r.maintenance_number)} · ${escapeHtml(r.name)}</p><p class="text-sm text-slate-600">${formatDate(r.scheduled_date)} · ${num(r.unit_count)} unit · ${costText(r.cost)}</p><div class="mt-1 flex flex-wrap gap-1">${mntBadges(r, 'sm')}</div>`,
    csv: [
      { label: 'No. Perawatan', value: (r) => r.maintenance_number },
      { label: 'Nama', value: (r) => r.name },
      { label: 'Jenis', value: (r) => MNT_TYPE[r.maintenance_type] },
      { label: 'Status', value: (r) => `${MNT_STATUS[r.status]}${r.needs_action ? ' (Perlu Tindakan)' : ''}` },
      { label: 'Tanggal', value: (r) => r.scheduled_date },
      { label: 'Tanggal Selesai', value: (r) => r.completed_date },
      { label: 'Jumlah Unit', value: (r) => r.unit_count },
      { label: 'Layak', value: (r) => r.result_counts?.fit },
      { label: 'Perlu Perbaikan', value: (r) => r.result_counts?.needs_repair },
      { label: 'Tidak Layak', value: (r) => r.result_counts?.unfit },
      { label: 'Dihapuskan', value: (r) => r.result_counts?.disposed },
      { label: 'Biaya (Rp)', value: (r) => r.cost },
    ],
  },
};

/* ---------- render ---------- */

function filterBar(q, master) {
  const opts = (list) => list.map((x) => ({ value: x.id, label: x.name }));
  return `<section class="${CARD_CLASS} p-4" data-report-filter>
    <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-[12rem_repeat(2,minmax(0,12rem))_1fr]">
      <div><label for="rp-period" class="mb-1 block text-xs font-medium text-slate-600">Periode</label>${select({ id: 'rp-period', value: q.period, options: PERIODS.map((p) => ({ value: p, label: PERIOD_LABEL[p] })), attributes: { 'data-rfilter': 'period' } })}</div>
      <div><label for="rp-location" class="mb-1 block text-xs font-medium text-slate-600">Lokasi</label>${select({ id: 'rp-location', placeholder: 'Semua Lokasi', value: q.location, options: opts(master.locations), attributes: { 'data-rfilter': 'location' } })}</div>
      <div><label for="rp-category" class="mb-1 block text-xs font-medium text-slate-600">Kategori</label>${select({ id: 'rp-category', placeholder: 'Semua Kategori', value: q.category, options: opts(master.categories), attributes: { 'data-rfilter': 'category' } })}</div>
      <div class="flex flex-wrap items-end gap-2 sm:col-span-2 xl:col-span-1 xl:justify-end">
        ${button({ label: 'Download CSV', icon: 'download', variant: 'secondary', attributes: { 'data-action': 'csv' } })}
        ${button({ label: 'Download PDF', icon: 'printer', variant: 'primary', attributes: { 'data-action': 'pdf' } })}
      </div>
    </div>
    ${
      q.period === 'custom'
        ? `<div class="mt-3 grid gap-3 sm:grid-cols-2 xl:max-w-md">
            <div><label for="rp-from" class="mb-1 block text-xs font-medium text-slate-600">Dari</label>${dateInput({ id: 'rp-from', value: filterOf(q).date_from, attributes: { 'data-rfilter': 'from' } })}</div>
            <div><label for="rp-to" class="mb-1 block text-xs font-medium text-slate-600">Sampai</label>${dateInput({ id: 'rp-to', value: filterOf(q).date_to, attributes: { 'data-rfilter': 'to' } })}</div>
          </div>`
        : ''
    }
  </section>`;
}

function filterText(q, master) {
  const f = filterOf(q);
  const name = (list, id) => list.find((x) => x.id === id)?.name;
  return {
    period: `${PERIOD_LABEL[q.period]} (${formatDate(f.date_from)} – ${formatDate(f.date_to)})`,
    location: name(master.locations, q.location) ?? 'Semua Lokasi',
    category: name(master.categories, q.category) ?? 'Semua Kategori',
  };
}

const INSIGHT_OFF = {
  LOCAL: ['Hanya tersedia di web app', 'AI Insight dibuat oleh server (Google Apps Script) sekali sehari. Mode lokal tidak memanggil AI.'],
  NOT_GENERATED: ['Ringkasan hari ini belum tersedia', 'Ringkasan AI dibuat otomatis tiap hari sekitar pukul 06.00.'],
  FAILED: ['AI Insight sedang tidak tersedia', 'Ringkasan hari ini gagal dibuat (mis. kuota AI habis). Akan dicoba lagi besok.'],
  ERROR: ['AI Insight gagal dimuat', 'Coba muat ulang halaman.'],
};

/**
 * Kartu AI Insight (D-126 s.d. D-129): kiri atas grid chart, isi = bagian tab aktif dari ringkasan harian.
 * insight: { available, sections, generated_at, period } | { available:false, reason }. Tidak ikut CSV/PDF.
 */
function insightCard(tab, insight) {
  const shell = (badge, body, center) =>
    `<div class="min-w-0" data-report-insight>${card({
      title: 'AI Insight',
      icon: 'lightbulb',
      actions: badge,
      className: 'flex h-full flex-col',
      bodyClassName: `flex flex-1 flex-col ${center ? 'items-center justify-center text-center' : ''}`,
      body,
    })}</div>`;
  if (!insight) return shell('', '<div class="h-24 w-full animate-pulse rounded-lg bg-slate-100"></div>', true);
  if (!insight.available) {
    const [title, text] = INSIGHT_OFF[insight.reason] ?? INSIGHT_OFF.NOT_GENERATED;
    return shell(
      '<span class="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">Nonaktif</span>',
      `<span class="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-400">${icon('lightbulb', { size: 'lg' })}</span>
        <p class="text-sm font-medium text-slate-700" data-insight-state="${escapeHtml(insight.reason)}">${escapeHtml(title)}</p>
        <p class="mt-1 max-w-xs text-xs text-slate-500">${escapeHtml(text)}</p>`,
      true,
    );
  }
  const sec = insight.sections[tab];
  return shell(
    '<span class="rounded-md bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-700">Dibuat oleh AI</span>',
    `<ul class="space-y-2 text-sm text-slate-700" data-insight-points>${sec.points.map((p) => `<li class="flex gap-2"><span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary-500"></span><span>${escapeHtml(p)}</span></li>`).join('')}</ul>
      <p class="mt-3 flex gap-2 rounded-lg bg-primary-50 px-3 py-2 text-sm text-slate-800">${icon('lightbulb', { size: 'sm', className: 'mt-0.5 shrink-0 text-primary-500' })}<span><strong>Saran:</strong> ${escapeHtml(sec.suggestion)}</span></p>
      <p class="mt-auto pt-3 text-xs text-slate-500">Berdasarkan ${escapeHtml(formatDate(insight.period.date_from))} – ${escapeHtml(formatDate(insight.period.date_to))} · semua lokasi · dibuat ${escapeHtml(formatDateTime(insight.generated_at))}. Periksa angka di laporan.</p>`,
    false,
  );
}

function reportBody(def, d, tableOpen = false, tab = 'inventaris', insight = null) {
  const cards = def.cards(d).map(([label, value, ic, tone, note]) => statCard({ label, value, icon: ic, tone, note })).join('');
  const charts = insightCard(tab, insight) + def
    .charts(d)
    .map((c) => `<div class="${c.wide ? 'xl:col-span-2' : ''} min-w-0" data-report-chart>${card({ title: c.title, body: c.html, className: 'flex h-full flex-col', bodyClassName: 'flex flex-1 flex-col justify-center' })}</div>`)
    .join('');
  const table = d.rows.length
    ? dataTable({ columns: def.columns, rows: d.rows, mobileCard: def.mobile, caption: def.title, minWidth: 720 })
    : emptyState({ compact: true, icon: 'search-x', title: 'Tidak ada data', message: 'Tidak ada data yang cocok dengan periode dan filter ini.' });
  return `<p class="mb-3 text-xs text-slate-500">${escapeHtml(def.note)}</p>
    <div class="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4" data-report-cards>${cards}</div>
    <div class="mb-5 grid gap-4 xl:grid-cols-2">${charts}</div>
    <section class="${CARD_CLASS} @container min-w-0" data-report-table>
      <div class="flex items-center justify-between gap-3 px-4 py-3"><h2 class="text-base font-semibold text-slate-900">Data ${escapeHtml(def.rowsLabel)}</h2>
        <div class="flex items-center gap-2"><span class="text-sm text-slate-500" data-report-count>${num(d.rows.length)} ${escapeHtml(def.rowsLabel)}</span>${tableToggle(tableOpen, def.rowsLabel)}</div>
      </div>
      <div id="report-table-body" data-report-table-body class="${tableOpen ? '' : 'hidden'}">${table}</div>
    </section>`;
}

/** Tombol expand/collapse tabel data. */
function tableToggle(open, label) {
  return button({ variant: 'ghost', size: 'sm', icon: open ? 'chevron-up' : 'chevron-down', ariaLabel: `${open ? 'Sembunyikan' : 'Tampilkan'} data ${label}`, attributes: { 'data-action': 'toggle-table', 'aria-expanded': String(open), 'aria-controls': 'report-table-body' } });
}

/** PDF lengkap (D-121): kop, judul, filter, ringkasan, chart, tabel. Dicetak lewat dialog print browser. */
function printReport(def, d, filters) {
  const cards = def.cards(d);
  const charts = def.charts(d);
  const rows = d.rows
    .map((r, i) => `<tr><td>${i + 1}</td>${def.csv.map((c) => `<td>${escapeHtml(c.value(r) ?? '')}</td>`).join('')}</tr>`)
    .join('');
  const html = `<article class="ydp-letter ydp-report">
    <header class="ydp-letter-head">
      <div class="ydp-letter-logo" aria-hidden="true">▲</div>
      <div><p class="ydp-letter-org">YAPALA</p><p class="ydp-letter-sub">Pecinta Alam · Divisi Logistik</p></div>
    </header>
    <h1>${escapeHtml(def.title.toUpperCase())}</h1>
    <table class="ydp-letter-info">
      <tr><th>Periode</th><td>${escapeHtml(filters.period)}</td></tr>
      <tr><th>Lokasi</th><td>${escapeHtml(filters.location)}</td></tr>
      <tr><th>Kategori</th><td>${escapeHtml(filters.category)}</td></tr>
      <tr><th>Catatan</th><td>${escapeHtml(def.note)}</td></tr>
    </table>
    <div class="ydp-report-cards">${cards.map(([label, value, , , note]) => `<div><p class="ydp-report-value">${escapeHtml(value)}</p><p>${escapeHtml(label)}</p>${note ? `<small>${escapeHtml(note)}</small>` : ''}</div>`).join('')}</div>
    <div class="ydp-report-charts">${charts.map((c) => `<section class="${c.wide ? 'wide' : ''}"><h2>${escapeHtml(c.title)}</h2>${c.html}</section>`).join('')}</div>
    <h2 class="ydp-report-h2">Data ${escapeHtml(def.rowsLabel)} (${num(d.rows.length)})</h2>
    <table class="ydp-letter-items"><thead><tr><th>No.</th>${def.csv.map((c) => `<th>${escapeHtml(c.label)}</th>`).join('')}</tr></thead><tbody>${rows || `<tr><td colspan="${def.csv.length + 1}">Tidak ada data.</td></tr>`}</tbody></table>
    <p class="ydp-letter-foot">Dicetak dari YAPALA Digital Platform · ${formatDateTime(new Date().toISOString())}</p>
  </article>`;
  document.getElementById('ydp-print-root')?.remove();
  const rootEl = document.createElement('div');
  rootEl.id = 'ydp-print-root';
  rootEl.innerHTML = html;
  document.body.appendChild(rootEl);
  document.documentElement.classList.add('ydp-printing');
  const cleanup = () => {
    document.documentElement.classList.remove('ydp-printing');
    rootEl.remove();
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  window.print();
}

/* ---------- controller ---------- */

function createController(root, initialCtx) {
  let ctx = initialCtx;
  let q = readQuery(ctx.query);
  let master = null;
  let data = null;
  let reqId = 0;
  let tableOpen = false; // default tertutup; status bertahan saat ganti tab
  let insight = null; // dimuat sekali per halaman (D-127: ringkasan harian, tidak ikut filter)
  const el = (s) => qs(s, root);

  async function loadInsight() {
    // D-129: lokal (mock) tidak memanggil AI → selalu nonaktif.
    if (!isGasRuntime()) insight = { available: false, reason: 'LOCAL' };
    else {
      const res = await reportService.insight();
      insight = res.success ? res.data : { available: false, reason: 'ERROR' };
    }
    const slot = el('[data-report-insight]');
    if (slot) slot.outerHTML = insightCard(q.tab, insight);
  }

  function renderShell() {
    el('[data-report-tabs]').innerHTML = tabs({ items: TABS, active: q.tab, label: 'Jenis laporan' });
    if (master) el('[data-report-filter-slot]').innerHTML = filterBar(q, master);
  }

  async function load() {
    const id = ++reqId;
    data = null;
    renderShell();
    const body = el('[data-report-body]');
    body.innerHTML = `<div class="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">${Array.from({ length: 4 }, () => `<div class="${CARD_CLASS} h-[88px] animate-pulse sm:h-[96px]"></div>`).join('')}</div><div class="${CARD_CLASS} h-72 animate-pulse"></div>`;
    if (!master) {
      const [cats, locs] = await Promise.all([masterDataService.categories(), masterDataService.locations()]);
      const failed = [cats, locs].find((r) => !r.success);
      if (failed) {
        body.innerHTML = `<div class="${CARD_CLASS}">${errorState({ message: failed.message, retryAction: 'retry' })}</div>`;
        return;
      }
      master = { categories: cats.data, locations: locs.data };
      renderShell();
    }
    const def = REPORTS[q.tab];
    const res = await def.load(filterOf(q));
    if (id !== reqId) return;
    if (!res.success) {
      body.innerHTML = `<div class="${CARD_CLASS}">${errorState({ message: `${res.message} ${(res.errors ?? []).map((e) => e.message).join(' ')}`.trim(), retryAction: 'retry' })}</div>`;
      return;
    }
    data = res.data;
    body.innerHTML = reportBody(def, data, tableOpen, q.tab, insight);
  }

  const update = (patch) => ctx.router.updateQuery(patch);

  const offs = [
    on(root, 'change', '[data-rfilter]', (e) => {
      const key = e.target.dataset.rfilter;
      const value = e.target.value;
      if (key === 'period') {
        const patch = { period: value === '6m' ? undefined : value, from: undefined, to: undefined };
        if (value === 'custom') Object.assign(patch, { from: filterOf(q).date_from, to: filterOf(q).date_to });
        update(patch);
      } else update({ [key]: value || undefined });
    }),
    on(root, 'click', '[data-action]', (_e, t) => {
      if (t.matches('select, input')) return;
      const def = REPORTS[q.tab];
      switch (t.dataset.action) {
        case 'tab':
          update({ tab: t.dataset.key === 'inventaris' ? undefined : t.dataset.key });
          break;
        case 'retry':
          load();
          break;
        case 'toggle-table': {
          tableOpen = !tableOpen;
          el('[data-report-table-body]')?.classList.toggle('hidden', !tableOpen);
          t.outerHTML = tableToggle(tableOpen, def.rowsLabel);
          break;
        }
        case 'csv':
          if (!data) break;
          if (!data.rows.length) {
            toast.warning('Tidak ada data untuk diunduh.');
            break;
          }
          downloadText(datedFilename(`laporan-${q.tab}`), toCsv(data.rows, def.csv));
          toast.success(`${data.rows.length} baris diunduh ke CSV.`);
          break;
        case 'pdf':
          if (data) printReport(def, data, filterText(q, master));
          break;
        default:
          break;
      }
    }),
  ];

  initChartTooltips();
  load();
  loadInsight();

  return {
    update(nextCtx) {
      ctx = nextCtx;
      q = readQuery(ctx.query);
      load();
    },
    destroy() {
      offs.forEach((off) => off());
    },
  };
}

let controller = null;

export default {
  render() {
    return `${pageHeader({ title: 'Laporan', subtitle: 'Laporan inventaris, transaksi, stock opname, dan perawatan beserta grafik.', icon: 'chart-column' })}
      <div class="mb-4" data-report-tabs></div>
      <div class="mb-5" data-report-filter-slot><div class="${CARD_CLASS} h-24 animate-pulse"></div></div>
      <div data-report-body></div>`;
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
