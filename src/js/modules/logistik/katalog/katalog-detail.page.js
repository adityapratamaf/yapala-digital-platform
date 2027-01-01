/**
 * Detail Katalog – READ-ONLY (module-logistik.md §7, D-059).
 * Menampilkan definisi equipment, daftar varian, dan SELURUH riwayat inventarisnya
 * (transaksi peminjaman/penggunaan, stok, stock opname, perawatan, perubahan) – digabung
 * dari semua varian. Tidak ada aksi tambah/ubah/hapus; tautan hanya menuju Detail Inventaris.
 * Route: #/logistik/katalog/detail?id=EQP-001&tab=varian
 * Belum ada mockup khusus; mengikuti gaya Detail Inventaris.
 */
import { escapeHtml, on, qs } from '../../../core/dom.js';
import { icon } from '../../../core/icons.js';
import { formatCurrency, formatDateTime, formatNumber } from '../../../core/utils.js';
import { button } from '../../../components/button.js';
import { card, CARD_CLASS } from '../../../components/card.js';
import { tabs } from '../../../components/navigation.js';
import { pageHeader } from '../../../components/page-header.js';
import { emptyState, errorState, loadingState, notFoundState, skeletonRows } from '../../../components/states.js';
import { dataTable } from '../../../components/table.js';
import { katalogService } from '../../../services/logistik/katalog.service.js';
import { transaksiService } from '../../../services/logistik/transaksi.service.js';
import { transactionHistoryList } from '../transaksi/transaksi-ui.js';
import { perawatanService } from '../../../services/logistik/perawatan.service.js';
import { maintenanceHistoryList } from '../perawatan/perawatan-ui.js';
import { stockOpnameService } from '../../../services/logistik/stock-opname.service.js';
import { opnameHistoryList } from '../stock-opname/stock-opname-ui.js';
import { changeTimeline, stockLedger } from '../inventaris/inventaris-parts.js';
import { activeBadge, categoryBadge, stockCell, stockStatusList, thumb, trackingBadge, uomLabel, variantSpecText } from '../inventaris/inventaris-ui.js';

const BASE = '/logistik/katalog';
const INV = '/logistik/inventaris';

const TABS = [
  { key: 'varian', label: 'Varian', icon: 'layers' },
  { key: 'transaksi', label: 'Riwayat Transaksi', icon: 'arrow-left-right' },
  { key: 'stok', label: 'Riwayat Stok', icon: 'package' },
  { key: 'opname', label: 'Riwayat Stock Opname', icon: 'clipboard-check' },
  { key: 'perawatan', label: 'Riwayat Perawatan', icon: 'wrench' },
  { key: 'perubahan', label: 'Riwayat Perubahan', icon: 'history' },
];
const TAB_KEYS = TABS.map((t) => t.key);

/** Riwayat yang menunggu menu terkait (D-041, D-056). Fase 6: semua tab riwayat sudah aktif. */
const PENDING = {};

function tile(iconName, label, value) {
  return `<div class="flex items-center gap-3 rounded-lg bg-slate-50 px-3 py-2.5">
    <span class="text-slate-500">${icon(iconName, { size: 'md' })}</span>
    <span class="min-w-0"><span class="block text-xs text-slate-500">${escapeHtml(label)}</span><span class="block truncate text-sm font-semibold text-slate-900">${escapeHtml(value || '-')}</span></span>
  </div>`;
}

function headerCard(d) {
  return `<section class="${CARD_CLASS} min-w-0 p-4 sm:p-5">
    <div class="grid gap-5 md:grid-cols-[minmax(0,12rem)_minmax(0,1fr)] 2xl:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
      <div>${thumb('lg')}<p class="mt-2 text-center text-xs text-slate-500">Foto belum tersedia</p></div>
      <div class="min-w-0">
        <div class="flex flex-wrap items-start justify-between gap-2">${categoryBadge(d.category)}${trackingBadge(d.tracking_type)}</div>
        <h2 class="mt-3 text-2xl font-bold tracking-tight text-slate-900">${escapeHtml(d.name)}</h2>
        <div class="mt-2 inline-flex items-center overflow-hidden rounded-lg border border-slate-200 text-sm">
          <span class="bg-white px-3 py-1.5 text-slate-600">Kode Katalog</span>
          <span class="bg-primary-50 px-3 py-1.5 font-bold text-primary-600" data-catalog-code>${escapeHtml(d.catalog_code)}</span>
        </div>
        ${d.description ? `<p class="mt-3 text-sm leading-relaxed text-slate-700">${escapeHtml(d.description)}</p>` : ''}
        <div class="mt-4 grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 2xl:grid-cols-4">
          ${tile('layers', 'Satuan', d.uom?.name)}
          ${tile('tag', 'Varian (aktif / total)', `${d.active_variant_count} / ${d.variant_count}`)}
          ${tile('package', 'Harga Default', d.default_unit_price === null ? '-' : formatCurrency(d.default_unit_price))}
          ${tile('tag', 'Merk', d.brands.map((b) => b.name).join(', '))}
        </div>
      </div>
    </div>
  </section>`;
}

function statusCard(d) {
  return `<section class="${CARD_CLASS} p-4 sm:p-5">
    <div class="mb-2 flex items-center justify-between gap-2">
      <h2 class="text-lg font-semibold text-slate-900">Ringkasan Stok</h2>
      ${activeBadge(d.is_active)}
    </div>
    <p class="mb-2 text-xs text-slate-500">Gabungan seluruh varian</p>
    ${stockStatusList(d.stock, uomLabel(d))}
  </section>`;
}

function variantTable(d) {
  if (!d.variants.length) return emptyState({ compact: true, icon: 'layers', title: 'Belum ada varian' });
  const invHref = (v) => `#${INV}/detail?id=${encodeURIComponent(v.id)}`;
  return `<div class="pt-3">${dataTable({
    rows: d.variants,
    minWidth: 640,
    caption: 'Daftar varian',
    columns: [
      { key: 'variant_code', label: 'Kode Varian', render: (v) => `<a href="${invHref(v)}" class="font-semibold text-slate-900 hover:text-primary-600">${escapeHtml(v.variant_code)}</a>` },
      { key: 'spec', label: 'Varian / Spesifikasi', render: (v) => `<span class="text-slate-700">${escapeHtml(variantSpecText(v))}</span>` },
      { key: 'stock', label: 'Stok (tersedia / total)', render: stockCell },
      { key: 'status', label: 'Status', render: (v) => activeBadge(v.is_active) },
      { key: 'link', label: 'Aksi', align: 'right', render: (v) => button({ variant: 'ghost', size: 'sm', icon: 'eye', href: invHref(v), ariaLabel: `Lihat ${v.variant_code} di Inventaris` }) },
    ],
    mobileCard: (v) => `<a href="${invHref(v)}" class="block">
      <div class="flex items-center justify-between gap-2"><p class="font-semibold text-slate-900">${escapeHtml(v.variant_code)}</p>${activeBadge(v.is_active, 'sm')}</div>
      <p class="mt-0.5 text-sm text-slate-600">${escapeHtml(variantSpecText(v))}</p>
      <p class="mt-1 text-sm text-slate-700">Stok: ${formatNumber(v.stock.AVAILABLE)} / ${formatNumber(v.stock.total)} ${escapeHtml(uomLabel(v))}</p>
    </a>`,
  })}</div>`;
}

function createController(root, initialCtx) {
  let ctx = initialCtx;
  let d = null;
  let tab = TAB_KEYS.includes(ctx.query.tab) ? ctx.query.tab : 'varian';
  const cache = {};
  const el = (s) => qs(s, root);

  function renderNotFound(message) {
    root.innerHTML = `${pageHeader({ title: 'Detail Katalog', backHref: `#${BASE}` })}
      <div class="${CARD_CLASS}">${notFoundState({
        title: 'Katalog tidak ditemukan',
        message: message || 'Data katalog dengan ID tersebut tidak ada. Periksa kembali tautan atau kembali ke daftar.',
        action: button({ label: 'Kembali ke Katalog', icon: 'arrow-left', variant: 'primary', href: `#${BASE}` }),
      })}</div>`;
  }

  async function load() {
    const id = ctx.query.id;
    if (typeof id !== 'string' || !id.trim()) {
      renderNotFound('ID katalog tidak ada pada alamat halaman.');
      return;
    }
    root.innerHTML = loadingState({ label: 'Memuat detail katalog…' });
    const res = await katalogService.get(id);
    if (!res.success) {
      if (res.code === 'NOT_FOUND') renderNotFound();
      else root.innerHTML = `${pageHeader({ title: 'Detail Katalog', backHref: `#${BASE}` })}<div class="${CARD_CLASS}">${errorState({ message: res.message, retryAction: 'retry' })}</div>`;
      return;
    }
    d = res.data;
    Object.keys(cache).forEach((k) => delete cache[k]);
    renderPage();
  }

  function renderPage() {
    root.innerHTML = `${pageHeader({
      title: 'Detail Katalog',
      subtitle: 'Definisi inventaris, varian, dan seluruh riwayatnya (read-only).',
      backHref: `#${BASE}`,
      actions: button({ label: 'Lihat di Inventaris', icon: 'package', variant: 'secondary', href: `#${INV}?search=${encodeURIComponent(d.catalog_code)}` }),
    })}
      ${d.is_active ? '' : `<div class="mb-4 flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-100 px-4 py-3 text-sm text-slate-700" role="status">${icon('ban', { size: 'sm', className: 'mt-0.5' })}<span>Seluruh varian katalog ini <strong>nonaktif</strong>. Riwayat tetap tersimpan.</span></div>`}
      <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        ${headerCard(d)}
        ${statusCard(d)}
      </div>
      <div class="mt-5" data-tabs-slot></div>
      <div class="mt-4" data-tab-panel role="tabpanel"></div>`;
    renderTab();
  }

  async function renderTab() {
    const panel = el('[data-tab-panel]');
    if (!panel || !d) return;
    el('[data-tabs-slot]').innerHTML = tabs({ items: TABS, active: tab, label: 'Bagian detail katalog' });
    if (tab === 'varian') {
      panel.innerHTML = card({ title: `Daftar Varian (${d.variant_count})`, icon: 'layers', padded: false, body: variantTable(d) });
      return;
    }
    if (PENDING[tab]) {
      panel.innerHTML = `<div class="${CARD_CLASS}">${emptyState({ icon: 'history', ...PENDING[tab] })}</div>`;
      return;
    }
    if (tab === 'stok') {
      panel.innerHTML = card({ title: 'Riwayat Stok', icon: 'package', actions: '<span class="text-xs text-slate-500">Seluruh varian</span>', body: `<div data-ledger>${skeletonRows({ rows: 3 })}</div>` });
      if (!cache.ledger) cache.ledger = await katalogService.stockTransactions(d.id);
      const target = el('[data-ledger]');
      if (target) target.innerHTML = cache.ledger.success ? stockLedger(cache.ledger.data, d, { showVariant: true }) : errorState({ compact: true, message: cache.ledger.message, retryAction: 'retry-tab' });
      return;
    }
    if (tab === 'opname') {
      panel.innerHTML = card({ title: 'Riwayat Stock Opname', icon: 'clipboard-check', actions: '<span class="text-xs text-slate-500">Seluruh varian</span>', body: `<div data-so>${skeletonRows({ rows: 3 })}</div>` });
      if (!cache.so) cache.so = await stockOpnameService.historyFor({ equipmentId: d.id });
      const target = el('[data-so]');
      if (target) {
        target.innerHTML = cache.so.success
          ? opnameHistoryList(cache.so.data) || emptyState({ compact: true, icon: 'history', title: 'Belum ada riwayat stock opname', message: 'Penghitungan fisik seluruh varian akan tampil di sini.' })
          : errorState({ compact: true, message: cache.so.message, retryAction: 'retry-tab' });
      }
      return;
    }
    if (tab === 'perawatan') {
      panel.innerHTML = card({ title: 'Riwayat Perawatan', icon: 'wrench', actions: '<span class="text-xs text-slate-500">Seluruh varian</span>', body: `<div data-mnt>${skeletonRows({ rows: 3 })}</div>` });
      if (!cache.mnt) cache.mnt = await perawatanService.historyFor({ equipmentId: d.id });
      const target = el('[data-mnt]');
      if (target) {
        target.innerHTML = cache.mnt.success
          ? maintenanceHistoryList(cache.mnt.data) || emptyState({ compact: true, icon: 'history', title: 'Belum ada riwayat perawatan', message: 'Pemeriksaan dan perawatan seluruh varian akan tampil di sini.' })
          : errorState({ compact: true, message: cache.mnt.message, retryAction: 'retry-tab' });
      }
      return;
    }
    if (tab === 'transaksi') {
      panel.innerHTML = card({ title: 'Riwayat Transaksi', icon: 'arrow-left-right', actions: '<span class="text-xs text-slate-500">Seluruh varian</span>', body: `<div data-trx>${skeletonRows({ rows: 3 })}</div>` });
      if (!cache.trx) cache.trx = await transaksiService.historyFor({ equipmentId: d.id });
      const target = el('[data-trx]');
      if (target) {
        target.innerHTML = cache.trx.success
          ? transactionHistoryList(cache.trx.data) || emptyState({ compact: true, icon: 'history', title: 'Belum ada riwayat transaksi', message: 'Peminjaman dan penggunaan seluruh varian akan tampil di sini.' })
          : errorState({ compact: true, message: cache.trx.message, retryAction: 'retry-tab' });
      }
      return;
    }
    if (tab === 'perubahan') {
      panel.innerHTML = card({ title: 'Riwayat Perubahan', icon: 'history', actions: `<span class="text-xs text-slate-500">Dibuat ${formatDateTime(d.created_at)} oleh ${escapeHtml(d.created_by)}</span>`, body: `<div data-logs>${skeletonRows({ rows: 3 })}</div>` });
      if (!cache.logs) cache.logs = await katalogService.changeLogs(d.id);
      const target = el('[data-logs]');
      if (target) target.innerHTML = cache.logs.success ? changeTimeline(cache.logs.data, { showVariant: true }) : errorState({ compact: true, message: cache.logs.message, retryAction: 'retry-tab' });
    }
  }

  const offs = [
    on(root, 'click', '[data-action]', (_e, t) => {
      switch (t.dataset.action) {
        case 'tab':
          ctx.router.updateQuery({ tab: t.dataset.key === 'varian' ? undefined : t.dataset.key });
          break;
        case 'retry':
          load();
          break;
        case 'retry-tab':
          delete cache.ledger;
          delete cache.logs;
          delete cache.trx;
          delete cache.mnt;
          delete cache.so;
          renderTab();
          break;
        default:
          break;
      }
    }),
  ];

  load();

  return {
    update(nextCtx) {
      const idChanged = nextCtx.query.id !== ctx.query.id;
      ctx = nextCtx;
      tab = TAB_KEYS.includes(ctx.query.tab) ? ctx.query.tab : 'varian';
      if (idChanged) load();
      else renderTab();
    },
    destroy() {
      offs.forEach((off) => off());
    },
  };
}

let controller = null;

export default {
  render() {
    return loadingState({ label: 'Memuat detail katalog…' });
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
