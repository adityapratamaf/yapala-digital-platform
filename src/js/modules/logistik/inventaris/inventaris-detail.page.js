/**
 * Detail Inventaris per varian (module-logistik.md §3.4, D-028, D-041).
 * Route: #/logistik/inventaris/detail?id=VAR-0001&tab=info
 * Referensi UI: ui/module-logistik/inventaris/YAPALA Webbing Equipment Dashboard.png
 */
import { escapeHtml, on, qs } from '../../../core/dom.js';
import { icon } from '../../../core/icons.js';
import { formatCurrency, formatDateTime } from '../../../core/utils.js';
import { button } from '../../../components/button.js';
import { card, CARD_CLASS } from '../../../components/card.js';
import { dropdown } from '../../../components/dropdown.js';
import { tabs } from '../../../components/navigation.js';
import { confirmDialog } from '../../../components/overlay.js';
import { pageHeader } from '../../../components/page-header.js';
import { emptyState, errorState, loadingState, notFoundState, skeletonRows } from '../../../components/states.js';
import { toast } from '../../../components/toast.js';
import { inventarisService } from '../../../services/logistik/inventaris.service.js';
import { transaksiService } from '../../../services/logistik/transaksi.service.js';
import { transactionHistoryList } from '../transaksi/transaksi-ui.js';
import { perawatanService } from '../../../services/logistik/perawatan.service.js';
import { createHref as maintenanceCreateHref, maintenanceHistoryList } from '../perawatan/perawatan-ui.js';
import { stockOpnameService } from '../../../services/logistik/stock-opname.service.js';
import { opnameHistoryList } from '../stock-opname/stock-opname-ui.js';
import { hasLost, openRecoverDialog } from './recover.dialog.js';
import { changeTimeline, headerCard, priceText, statusCard, stockLedger, stockTable } from './inventaris-parts.js';
import { categoryBadge, infoList, stockDonut, TRACKING_LABEL, uomLabel } from './inventaris-ui.js';
import { openStockInDialog } from './stock-in.dialog.js';

const BASE = '/logistik/inventaris';

const TABS = [
  { key: 'info', label: 'Informasi Umum', icon: 'info' },
  { key: 'stok', label: 'Stok & Lokasi', icon: 'map-pin' },
  { key: 'transaksi', label: 'Riwayat Transaksi', icon: 'arrow-left-right' },
  { key: 'opname', label: 'Riwayat Stock Opname', icon: 'clipboard-check' },
  { key: 'perawatan', label: 'Riwayat Perawatan', icon: 'wrench' },
  { key: 'perubahan', label: 'Riwayat Perubahan', icon: 'history' },
];
const TAB_KEYS = TABS.map((t) => t.key);

/** Tab yang menunggu menu lain (D-041). Fase 6: semua tab riwayat sudah aktif. */
const PENDING_TABS = {};

function headerActions(d) {
  const items = [];
  if (d.is_active) items.push({ label: d.tracking_type === 'SERIALIZED' ? 'Tambah Unit' : 'Tambah Stok', icon: 'package-plus', action: 'stock-in' });
  items.push({ label: 'Buat Perawatan', icon: 'wrench', href: maintenanceCreateHref({ variant_id: d.id }) }); // D-090
  if (hasLost(d)) items.push({ label: 'Ditemukan Kembali', icon: 'package-check', action: 'recover' }); // D-104
  items.push(
    d.is_active
      ? { label: 'Nonaktifkan', icon: 'power', action: 'deactivate', danger: true }
      : { label: 'Aktifkan Kembali', icon: 'power', action: 'activate' },
  );
  return `${button({ label: 'Edit', icon: 'pencil', variant: 'secondary', href: `#${BASE}/edit?id=${encodeURIComponent(d.id)}` })}
    ${button({ label: 'Duplikasi', icon: 'copy', variant: 'secondary', href: `#${BASE}/tambah?duplicate_from=${encodeURIComponent(d.id)}` })}
    ${dropdown({ label: 'Aksi lain', trigger: button({ variant: 'secondary', icon: 'ellipsis', ariaLabel: 'Aksi lain' }), items })}`;
}

function infoTab(d) {
  const a = d.attributes;
  const uom = uomLabel(d);
  const details = infoList([
    ['Kategori', categoryBadge(d.category, 'sm')],
    ['Nama Inventaris', escapeHtml(d.name)],
    ['Kode Katalog', escapeHtml(d.catalog_code)],
    ['Kode Varian', escapeHtml(d.variant_code)],
    ['Tipe Tracking', `${icon(d.tracking_type === 'SERIALIZED' ? 'barcode' : 'layers', { size: 'sm', className: 'mr-1 inline align-[-3px]' })}${TRACKING_LABEL[d.tracking_type]}`],
    ['Warna', escapeHtml(a.color)],
    ['Panjang / Ukuran', escapeHtml([a.length, a.size].filter(Boolean).join(' · '))],
    ['Satuan', escapeHtml(d.uom?.name)],
    ['Merk', escapeHtml(d.brand?.name)],
    ['Model / Tipe', escapeHtml(a.model)],
    ['Spesifikasi', escapeHtml(a.specification)],
    ['Harga Default', d.equipment.default_unit_price === null ? '-' : formatCurrency(d.equipment.default_unit_price)],
    ['Harga Varian', priceText(d.unit_price)],
    ['Status Data', d.is_active ? 'Aktif' : 'Nonaktif'],
  ]);
  const locations = d.locations.length
    ? `<ul class="space-y-3">${d.locations
        .map(
          (l) => `<li class="flex items-start gap-3"><span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-500">${icon('map-pin', { size: 'sm' })}</span>
            <div class="min-w-0 flex-1"><p class="font-semibold text-slate-900">${escapeHtml(l.location.name)}</p>${l.location.description ? `<p class="text-xs text-slate-500">${escapeHtml(l.location.description)}</p>` : ''}</div>
            <span class="text-sm font-medium text-slate-700">${l.stock.total} ${escapeHtml(uom)}</span></li>`,
        )
        .join('')}</ul>`
    : '<p class="text-sm text-slate-500">Belum ada stok di lokasi mana pun.</p>';
  return `<div class="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
    ${card({ title: 'Informasi Detail', icon: 'list', body: details })}
    <div class="space-y-4">
      ${card({ title: 'Ringkasan Status', icon: 'chart-column', body: stockDonut(d.stock, uom) })}
      ${card({ title: 'Lokasi Penyimpanan', icon: 'map-pin', body: locations })}
      ${card({ title: 'Dokumen & Lampiran', icon: 'paperclip', body: emptyState({ compact: true, icon: 'paperclip', title: 'Belum ada lampiran', message: 'Unggah lampiran akan aktif setelah integrasi Google Drive (OQ-002).' }) })}
    </div>
  </div>`;
}

/** D-113: barang Hilang yang belum ditemukan (Non-Serialized per lokasi; Serialized lihat label unit). */
function lostCard(d) {
  if (!hasLost(d)) return '';
  const uom = uomLabel(d);
  const text =
    d.tracking_type === 'SERIALIZED'
      ? `Unit hilang: ${d.units.filter((u) => u.availability === 'LOST').map((u) => u.inventory_code).join(', ')}`
      : `Hilang (belum ditemukan): ${d.lost.map((l) => `${l.location.name} ${l.quantity} ${uom}`).join(' · ')}`;
  return `<div class="flex flex-wrap items-center justify-between gap-3 rounded-(--radius-card) border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" data-lost>
    <span class="flex items-start gap-2">${icon('triangle-alert', { size: 'sm', className: 'mt-0.5 shrink-0' })}${escapeHtml(text)}. Tidak dihitung di stok.</span>
    ${button({ label: 'Ditemukan Kembali', icon: 'package-check', size: 'sm', variant: 'secondary', attributes: { 'data-action': 'recover' } })}
  </div>`;
}

function createController(root, initialCtx) {
  let ctx = initialCtx;
  let detail = null;
  let tab = TAB_KEYS.includes(ctx.query.tab) ? ctx.query.tab : 'info';
  const cache = {}; // ledger, logs
  const el = (s) => qs(s, root);

  function renderNotFound(message) {
    root.innerHTML = `${pageHeader({ title: 'Detail Inventaris', backHref: `#${BASE}` })}
      <div class="${CARD_CLASS}">${notFoundState({
        title: 'Inventaris tidak ditemukan',
        message: message || 'Data inventaris dengan ID tersebut tidak ada. Periksa kembali tautan atau kembali ke daftar.',
        action: button({ label: 'Kembali ke Daftar Inventaris', icon: 'arrow-left', variant: 'primary', href: `#${BASE}` }),
      })}</div>`;
  }

  async function load() {
    const id = ctx.query.id;
    if (typeof id !== 'string' || !id.trim()) {
      renderNotFound('ID inventaris tidak ada pada alamat halaman.');
      return;
    }
    root.innerHTML = loadingState({ label: 'Memuat detail inventaris…' });
    const res = await inventarisService.get(id);
    if (!res.success) {
      if (res.code === 'NOT_FOUND') renderNotFound();
      else root.innerHTML = `${pageHeader({ title: 'Detail Inventaris', backHref: `#${BASE}` })}<div class="${CARD_CLASS}">${errorState({ message: res.message, retryAction: 'retry' })}</div>`;
      return;
    }
    detail = res.data;
    delete cache.ledger;
    delete cache.logs;
    delete cache.trx;
    delete cache.mnt;
    delete cache.so;
    renderPage();
  }

  function renderPage() {
    const d = detail;
    root.innerHTML = `${pageHeader({ title: 'Detail Inventaris', subtitle: 'Informasi lengkap, stok, riwayat, dan kondisi inventaris.', backHref: `#${BASE}`, actions: headerActions(d) })}
      ${d.is_active ? '' : `<div class="mb-4 flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-100 px-4 py-3 text-sm text-slate-700" role="status">${icon('ban', { size: 'sm', className: 'mt-0.5' })}<span>Varian ini <strong>nonaktif</strong> dan tidak dapat dipakai pada transaksi baru. Riwayat tetap tersimpan.</span></div>`}
      <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        ${headerCard(d)}
        ${statusCard(d)}
      </div>
      <div class="mt-5" data-tabs-slot>${tabs({ items: TABS, active: tab, label: 'Bagian detail inventaris' })}</div>
      <div class="mt-4" data-tab-panel role="tabpanel"></div>`;
    renderTab();
  }

  async function renderTab() {
    const panel = el('[data-tab-panel]');
    if (!panel || !detail) return;
    el('[data-tabs-slot]').innerHTML = tabs({ items: TABS, active: tab, label: 'Bagian detail inventaris' });
    if (tab === 'info') {
      panel.innerHTML = infoTab(detail);
      return;
    }
    if (PENDING_TABS[tab]) {
      panel.innerHTML = `<div class="${CARD_CLASS}">${emptyState({ icon: 'history', ...PENDING_TABS[tab] })}</div>`;
      return;
    }
    if (tab === 'stok') {
      panel.innerHTML = `<div class="space-y-4">
        ${card({ title: detail.tracking_type === 'SERIALIZED' ? 'Daftar Unit' : 'Stok per Lokasi', icon: 'map-pin', padded: false, body: `<div class="pt-3">${stockTable(detail)}</div>`, actions: `<span class="text-xs text-slate-500">Stok berubah hanya melalui transaksi tercatat</span>` })}
        ${lostCard(detail)}
        ${card({ title: 'Riwayat Stok', icon: 'history', body: '<div data-ledger>' + skeletonRows({ rows: 2 }) + '</div>' })}
      </div>`;
      if (!cache.ledger) cache.ledger = await inventarisService.stockTransactions(detail.id);
      const target = el('[data-ledger]');
      if (!target) return;
      target.innerHTML = cache.ledger.success ? stockLedger(cache.ledger.data, detail) : errorState({ compact: true, message: cache.ledger.message, retryAction: 'retry-tab' });
      return;
    }
    if (tab === 'transaksi') {
      panel.innerHTML = card({ title: 'Riwayat Transaksi', icon: 'arrow-left-right', body: `<div data-trx>${skeletonRows({ rows: 3 })}</div>` });
      if (!cache.trx) cache.trx = await transaksiService.historyFor({ variantId: detail.id });
      const target = el('[data-trx]');
      if (!target) return;
      target.innerHTML = cache.trx.success
        ? transactionHistoryList(cache.trx.data) || emptyState({ compact: true, icon: 'history', title: 'Belum ada riwayat transaksi', message: 'Peminjaman dan penggunaan varian ini akan tampil di sini.' })
        : errorState({ compact: true, message: cache.trx.message, retryAction: 'retry-tab' });
      return;
    }
    if (tab === 'opname') {
      panel.innerHTML = card({ title: 'Riwayat Stock Opname', icon: 'clipboard-check', body: `<div data-so>${skeletonRows({ rows: 3 })}</div>` });
      if (!cache.so) cache.so = await stockOpnameService.historyFor({ variantId: detail.id });
      const target = el('[data-so]');
      if (!target) return;
      target.innerHTML = cache.so.success
        ? opnameHistoryList(cache.so.data) || emptyState({ compact: true, icon: 'history', title: 'Belum ada riwayat stock opname', message: 'Penghitungan fisik varian ini akan tampil di sini.' })
        : errorState({ compact: true, message: cache.so.message, retryAction: 'retry-tab' });
      return;
    }
    if (tab === 'perawatan') {
      panel.innerHTML = card({ title: 'Riwayat Perawatan', icon: 'wrench', actions: button({ label: 'Buat Perawatan', icon: 'plus', size: 'sm', variant: 'secondary', href: maintenanceCreateHref({ variant_id: detail.id }) }), body: `<div data-mnt>${skeletonRows({ rows: 3 })}</div>` });
      if (!cache.mnt) cache.mnt = await perawatanService.historyFor({ variantId: detail.id });
      const target = el('[data-mnt]');
      if (!target) return;
      target.innerHTML = cache.mnt.success
        ? maintenanceHistoryList(cache.mnt.data) || emptyState({ compact: true, icon: 'history', title: 'Belum ada riwayat perawatan', message: 'Pemeriksaan dan perawatan varian ini akan tampil di sini.' })
        : errorState({ compact: true, message: cache.mnt.message, retryAction: 'retry-tab' });
      return;
    }
    if (tab === 'perubahan') {
      panel.innerHTML = card({ title: 'Riwayat Perubahan', icon: 'history', body: `<div data-logs>${skeletonRows({ rows: 3 })}</div>`, actions: `<span class="text-xs text-slate-500">Dibuat ${formatDateTime(detail.created_at)} oleh ${escapeHtml(detail.created_by)}</span>` });
      if (!cache.logs) cache.logs = await inventarisService.changeLogs(detail.id);
      const target = el('[data-logs]');
      if (!target) return;
      target.innerHTML = cache.logs.success ? changeTimeline(cache.logs.data) : errorState({ compact: true, message: cache.logs.message, retryAction: 'retry-tab' });
    }
  }

  async function setActive(isActive) {
    const ok = await confirmDialog(
      isActive
        ? { title: 'Aktifkan kembali?', message: `${detail.variant_code} akan dapat dipakai kembali pada transaksi baru.`, confirmLabel: 'Ya, Aktifkan' }
        : { title: 'Nonaktifkan inventaris?', message: `${detail.variant_code} tidak dapat dipakai pada transaksi baru. Data dan riwayat tetap tersimpan dan dapat diaktifkan kembali.`, confirmLabel: 'Ya, Nonaktifkan', tone: 'danger' },
    );
    if (!ok) return;
    const items = [{ id: detail.id, updated_at: detail.updated_at }];
    const res = isActive ? await inventarisService.activate(items) : await inventarisService.deactivate(items);
    if (res.success) toast.success(res.message);
    else toast.error(res.message, res.code === 'CONFLICT' ? 'Data berubah' : 'Gagal');
    load();
  }

  const offs = [
    on(root, 'click', '[data-action]', async (_e, target) => {
      switch (target.dataset.action) {
        case 'tab':
          ctx.router.updateQuery({ tab: target.dataset.key === 'info' ? undefined : target.dataset.key });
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
        case 'stock-in': {
          const result = await openStockInDialog(detail);
          if (result) load();
          break;
        }
        case 'recover': {
          const result = await openRecoverDialog(detail);
          if (result) load();
          break;
        }
        case 'deactivate':
          await setActive(false);
          break;
        case 'activate':
          await setActive(true);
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
      tab = TAB_KEYS.includes(ctx.query.tab) ? ctx.query.tab : 'info';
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
    return loadingState({ label: 'Memuat detail inventaris…' });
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
