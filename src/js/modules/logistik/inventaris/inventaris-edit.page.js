/**
 * Edit Inventaris per varian (module-logistik.md §3.3).
 * - Field equipment boleh diubah dengan peringatan "berlaku untuk n varian" (D-040).
 * - Kode katalog, kode varian, dan tipe tracking terkunci (D-030, D-038, D-040).
 * - Stok read-only (D-032). Tidak ada Hapus; yang ada Nonaktifkan/Aktifkan (D-037).
 * - Optimistic locking dengan updated_at (D-026).
 * Route: #/logistik/inventaris/edit?id=VAR-0001
 * Referensi UI: ui/module-logistik/inventaris/YAPALA Equipment Edit Dashboard.png
 */
import { escapeHtml, on, qs, qsa } from '../../../core/dom.js';
import { icon } from '../../../core/icons.js';
import { formatDateTime } from '../../../core/utils.js';
import { button, setButtonLoading } from '../../../components/button.js';
import { card, CARD_CLASS } from '../../../components/card.js';
import { applyFieldErrors, field, radioCard, select, textarea, textInput } from '../../../components/form.js';
import { tabs } from '../../../components/navigation.js';
import { confirmDialog } from '../../../components/overlay.js';
import { pageHeader } from '../../../components/page-header.js';
import { mountPhotoInput, photoInput } from '../../../components/photo-input.js';
import { errorState, loadingState, notFoundState } from '../../../components/states.js';
import { toast } from '../../../components/toast.js';
import { masterDataService } from '../../../services/logistik/master-data.service.js';
import { inventarisService } from '../../../services/logistik/inventaris.service.js';
import { DESCRIPTION_MAX, validateUpdatePayload } from '../../../services/logistik/inventaris.validation.js';
import { parseMoney, textOrNull } from './inventaris-form-utils.js';
import { changeTimeline, headerCard, statusCard, stockTable } from './inventaris-parts.js';
import { TRACKING_DESC } from './inventaris-ui.js';

const BASE = '/logistik/inventaris';
const TABS = [
  { key: 'info', label: 'Informasi & Varian', icon: 'info' },
  { key: 'stok', label: 'Stok & Lokasi', icon: 'layers' },
  { key: 'foto', label: 'Foto & Lampiran', icon: 'image' },
];

const opts = (list) => list.map((x) => ({ value: x.id, label: x.name }));
const money = (v) => (v === null || v === undefined ? '' : String(v));

function formHtml(d, m) {
  const a = d.attributes;
  const e = d.equipment;
  const shared = e.variant_count > 1
    ? `<div class="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-800">${icon('triangle-alert', { size: 'sm', className: 'mt-0.5' })}<span>Perubahan pada <b>Nama, Deskripsi, Satuan, dan Harga Default</b> berlaku untuk seluruh <b>${e.variant_count} varian</b> ${escapeHtml(e.catalog_code)}.</span></div>`
    : '';
  return `${card({
    title: 'Informasi Utama',
    icon: 'info',
    body: `${shared}<div class="grid gap-4 md:grid-cols-2">
      ${field({ id: 'pe-category', name: 'equipment.category_id', label: 'Kategori', hint: 'Terkunci setelah dibuat (kode katalog diturunkan dari kategori).', control: select({ id: 'pe-category', options: m.categories.map((c) => ({ value: c.id, label: c.code ? `${c.name} (${c.code})` : c.name })), value: e.category?.id, disabled: true, attributes: { 'data-input': '' } }) })}
      ${field({ id: 'pe-name', name: 'equipment.name', label: 'Nama Inventaris', required: true, control: textInput({ id: 'pe-name', value: e.name, attributes: { 'data-input': '' } }) })}
      ${field({ id: 'pe-catalog', name: 'catalog_code', label: 'Kode Katalog', hint: 'Terkunci setelah dibuat.', control: textInput({ id: 'pe-catalog', value: e.catalog_code, readOnly: true, trailing: icon('lock', { size: 'sm' }) }) })}
      ${field({ id: 'pe-variant-code', name: 'variant_code', label: 'Kode Varian', hint: 'Dibuat otomatis oleh sistem.', control: textInput({ id: 'pe-variant-code', value: d.variant_code, readOnly: true, trailing: icon('lock', { size: 'sm' }) }) })}
      ${field({ id: 'pe-desc', name: 'equipment.description', label: 'Deskripsi', className: 'md:col-span-2', maxLength: DESCRIPTION_MAX, value: e.description ?? '', control: textarea({ id: 'pe-desc', value: e.description ?? '', rows: 2, maxLength: DESCRIPTION_MAX, attributes: { 'data-input': '' } }) })}
    </div>`,
  })}
  ${card({
    title: 'Tipe Pengelolaan',
    icon: 'layers',
    body: `<div class="grid gap-3 md:grid-cols-2">
      ${radioCard({ name: 'tracking_type_locked', value: 'SERIALIZED', title: 'Serialized (Per Unit)', description: TRACKING_DESC.SERIALIZED, icon: 'barcode', checked: d.tracking_type === 'SERIALIZED', disabled: true })}
      ${radioCard({ name: 'tracking_type_locked', value: 'NON_SERIALIZED', title: 'Non-Serialized (Stok)', description: TRACKING_DESC.NON_SERIALIZED, icon: 'layers', checked: d.tracking_type === 'NON_SERIALIZED', disabled: true })}
    </div>
    <p class="mt-2 flex items-center gap-1.5 text-xs text-slate-500">${icon('lock', { size: 14 })}Tipe tracking tidak dapat diubah setelah inventaris dibuat.</p>`,
  })}
  ${card({
    title: 'Informasi Varian & Spesifikasi',
    icon: 'layers',
    body: `<div class="grid gap-4 md:grid-cols-3">
      ${field({ id: 'pe-brand', name: 'variant.brand_id', label: 'Merk', optionalHint: true, control: select({ id: 'pe-brand', placeholder: 'Tanpa merk', options: opts(m.brands), value: d.brand?.id ?? '', attributes: { 'data-input': '' } }) })}
      ${field({ id: 'pe-model', name: 'variant.model', label: 'Model / Tipe', control: textInput({ id: 'pe-model', value: a.model ?? '', attributes: { 'data-input': '' } }) })}
      ${field({ id: 'pe-color', name: 'variant.color', label: 'Warna', control: textInput({ id: 'pe-color', value: a.color ?? '', attributes: { 'data-input': '' } }) })}
      ${field({ id: 'pe-length', name: 'variant.length', label: 'Panjang', control: textInput({ id: 'pe-length', value: a.length ?? '', attributes: { 'data-input': '' } }) })}
      ${field({ id: 'pe-size', name: 'variant.size', label: 'Ukuran', control: textInput({ id: 'pe-size', value: a.size ?? '', attributes: { 'data-input': '' } }) })}
      ${field({ id: 'pe-uom', name: 'equipment.uom_id', label: 'Satuan', required: true, control: select({ id: 'pe-uom', options: opts(m.uoms), value: e.uom?.id, attributes: { 'data-input': '' } }) })}
      ${field({ id: 'pe-spec', name: 'variant.specification', label: 'Spesifikasi', className: 'md:col-span-3', control: textInput({ id: 'pe-spec', value: a.specification ?? '', attributes: { 'data-input': '' } }) })}
    </div>
    <div class="mt-4 grid gap-4 border-t border-slate-100 pt-4 md:grid-cols-2">
      ${field({ id: 'pe-default-price', name: 'equipment.default_unit_price', label: 'Harga Default (Rp)', optionalHint: true, hint: 'Berlaku untuk semua varian.', control: textInput({ id: 'pe-default-price', inputMode: 'numeric', value: money(e.default_unit_price), placeholder: '0', attributes: { 'data-input': '' } }) })}
      ${field({ id: 'pe-unit-price', name: 'variant.unit_price', label: 'Harga Varian (Rp)', optionalHint: true, hint: 'Kosongkan untuk mengikuti harga default.', control: textInput({ id: 'pe-unit-price', inputMode: 'numeric', value: money(d.unit_price), placeholder: 'Mengikuti harga default', attributes: { 'data-input': '' } }) })}
    </div>`,
  })}`;
}

function sideHtml(d, logs) {
  const info = `<dl class="space-y-3 text-sm">
    <div class="flex items-start justify-between gap-3"><dt class="flex items-center gap-2 text-slate-600">${icon('calendar', { size: 'sm' })}Tanggal Dibuat</dt><dd class="text-right text-slate-900">${formatDateTime(d.created_at)}</dd></div>
    <div class="flex items-start justify-between gap-3"><dt class="flex items-center gap-2 text-slate-600">${icon('pencil', { size: 'sm' })}Terakhir Diubah</dt><dd class="text-right text-slate-900">${formatDateTime(d.updated_at)}</dd></div>
    <div class="flex items-start justify-between gap-3"><dt class="flex items-center gap-2 text-slate-600">${icon('user-round', { size: 'sm' })}Diubah Oleh</dt><dd class="text-right text-slate-900">${escapeHtml(d.updated_by)}</dd></div>
    <div class="flex items-start justify-between gap-3"><dt class="flex items-center gap-2 text-slate-600">${icon('map-pin', { size: 'sm' })}Lokasi Penyimpanan</dt><dd class="text-right text-slate-900">${escapeHtml(d.locations.map((l) => l.location.name).join(', ') || '-')}</dd></div>
  </dl>`;
  return `${statusCard(d)}
    ${card({ title: 'Informasi Lainnya', icon: 'calendar', body: info })}
    ${card({
      title: 'Riwayat Perubahan',
      icon: 'history',
      actions: `<a href="#${BASE}/detail?id=${encodeURIComponent(d.id)}&tab=perubahan" class="text-sm font-medium text-primary-600 hover:underline">Lihat Semua</a>`,
      body: logs.success ? changeTimeline(logs.data, { limit: 3 }) : `<p class="text-sm text-red-600">${escapeHtml(logs.message)}</p>`,
    })}`;
}

function createController(root, ctx) {
  let d = null;
  let m = null;
  let tab = 'info';
  let photo = null;
  let snapshot = '';
  const el = (s) => qs(s, root);

  const header = () => pageHeader({ title: 'Edit Inventaris', subtitle: 'Perbarui informasi inventaris dan varian. Stok berubah hanya melalui transaksi tercatat.', backHref: d ? `#${BASE}/detail?id=${encodeURIComponent(d.id)}` : `#${BASE}` });

  async function load() {
    const id = ctx.query.id;
    if (typeof id !== 'string' || !id.trim()) {
      renderNotFound('ID inventaris tidak ada pada alamat halaman.');
      return;
    }
    root.innerHTML = loadingState({ label: 'Memuat data inventaris…' });
    const [res, master, logs] = await Promise.all([inventarisService.get(id), masterDataService.all(), inventarisService.changeLogs(id)]);
    if (!res.success) {
      if (res.code === 'NOT_FOUND') renderNotFound();
      else root.innerHTML = `${header()}<div class="${CARD_CLASS}">${errorState({ message: res.message, retryAction: 'retry' })}</div>`;
      return;
    }
    if (!master.success) {
      root.innerHTML = `${header()}<div class="${CARD_CLASS}">${errorState({ message: master.message, retryAction: 'retry' })}</div>`;
      return;
    }
    d = res.data;
    m = master.data;
    render(logs);
  }

  function renderNotFound(message) {
    root.innerHTML = `${pageHeader({ title: 'Edit Inventaris', backHref: `#${BASE}` })}<div class="${CARD_CLASS}">${notFoundState({
      title: 'Inventaris tidak ditemukan',
      message: message || 'Data inventaris dengan ID tersebut tidak ada.',
      action: button({ label: 'Kembali ke Daftar Inventaris', icon: 'arrow-left', variant: 'primary', href: `#${BASE}` }),
    })}</div>`;
  }

  function render(logs) {
    photo?.destroy();
    root.innerHTML = `${header()}
      <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div class="min-w-0 space-y-4">
          ${headerCard(d, { showAttributes: false })}
          <div data-tabs-slot>${tabs({ items: TABS, active: tab, label: 'Bagian edit' })}</div>
          <form data-edit-form novalidate class="space-y-4">
            <div data-panel="info" class="space-y-4">${formHtml(d, m)}</div>
            <div data-panel="stok" class="hidden">${card({ title: d.tracking_type === 'SERIALIZED' ? 'Daftar Unit' : 'Stok per Lokasi', icon: 'map-pin', padded: false, body: `<div class="flex items-start gap-2 bg-sky-50 px-4 py-3 text-sm text-sky-800">${icon('info', { size: 'sm', className: 'mt-0.5' })}<span>Stok tidak dapat diubah di sini. Gunakan <b>Tambah Stok/Unit</b> di halaman detail, atau transaksi/stock opname.</span></div>${stockTable(d)}` })}</div>
            <div data-panel="foto" class="hidden">${card({ title: 'Foto Inventaris', icon: 'image', body: photoInput({ id: 'pe-photos' }) })}</div>
          </form>
        </div>
        <div class="space-y-4">${sideHtml(d, logs)}</div>
      </div>
      <div class="sticky bottom-0 z-10 -mx-4 mt-6 flex items-center justify-between gap-2 border-t border-slate-200 bg-surface-app px-4 py-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        ${
          d.is_active
            ? `${button({ icon: 'power', variant: 'danger', ariaLabel: 'Nonaktifkan', className: 'sm:hidden', attributes: { 'data-action': 'deactivate' } })}<span class="hidden sm:inline-flex">${button({ label: 'Nonaktifkan', icon: 'power', variant: 'danger', attributes: { 'data-action': 'deactivate' } })}</span>`
            : `${button({ icon: 'power', variant: 'secondary', ariaLabel: 'Aktifkan Kembali', className: 'sm:hidden', attributes: { 'data-action': 'activate' } })}<span class="hidden sm:inline-flex">${button({ label: 'Aktifkan Kembali', icon: 'power', variant: 'secondary', attributes: { 'data-action': 'activate' } })}</span>`
        }
        <div class="flex gap-2">
          ${button({ label: 'Batal', variant: 'secondary', attributes: { 'data-action': 'cancel' } })}
          ${button({ label: 'Simpan', icon: 'save', variant: 'primary', className: 'sm:hidden', attributes: { 'data-action': 'save' } })}
          <span class="hidden sm:inline-flex">${button({ label: 'Simpan Perubahan', icon: 'save', variant: 'primary', attributes: { 'data-action': 'save' } })}</span>
        </div>
      </div>`;
    photo = mountPhotoInput(root, 'pe-photos');
    showTab();
    snapshot = JSON.stringify(collect());
  }

  function showTab() {
    el('[data-tabs-slot]').innerHTML = tabs({ items: TABS, active: tab, label: 'Bagian edit' });
    qsa('[data-panel]', root).forEach((p) => p.classList.toggle('hidden', p.dataset.panel !== tab));
  }

  function collect() {
    const v = (id) => el(`#${id}`)?.value ?? '';
    return {
      id: d.id,
      updated_at: d.updated_at,
      equipment: {
        name: v('pe-name').trim(),
        category_id: v('pe-category'),
        uom_id: v('pe-uom'),
        description: textOrNull(v('pe-desc')),
        default_unit_price: parseMoney(v('pe-default-price')),
      },
      variant: {
        brand_id: v('pe-brand') || null,
        color: textOrNull(v('pe-color')),
        length: textOrNull(v('pe-length')),
        size: textOrNull(v('pe-size')),
        model: textOrNull(v('pe-model')),
        specification: textOrNull(v('pe-spec')),
        unit_price: parseMoney(v('pe-unit-price')),
      },
    };
  }

  const isDirty = () => JSON.stringify(collect()) !== snapshot;

  async function save(btn) {
    const payload = collect();
    const form = el('[data-edit-form]');
    const errors = validateUpdatePayload(payload);
    if (errors.length) {
      tab = 'info';
      showTab();
      applyFieldErrors(form, errors);
      toast.error('Periksa kembali isian yang ditandai.', 'Data belum valid');
      return;
    }
    setButtonLoading(btn, true, 'Menyimpan…');
    const res = await inventarisService.update(payload);
    setButtonLoading(btn, false);
    if (res.success) {
      snapshot = JSON.stringify(collect());
      toast.success(res.message, 'Tersimpan');
      ctx.router.navigate(`${BASE}/detail`, { id: d.id });
    } else if (res.code === 'VALIDATION_ERROR') {
      tab = 'info';
      showTab();
      applyFieldErrors(form, res.errors);
      toast.error(res.message);
    } else if (res.code === 'CONFLICT') {
      const reload = await confirmDialog({ title: 'Data sudah berubah', message: `${res.message} Perubahan Anda belum tersimpan. Muat data terbaru sekarang?`, confirmLabel: 'Muat Ulang' });
      if (reload) load();
    } else {
      toast.error(res.message, 'Gagal menyimpan');
    }
  }

  async function setActive(isActive) {
    if (isDirty() && !(await confirmDialog({ title: 'Ada perubahan belum disimpan', message: 'Perubahan pada formulir akan hilang. Lanjutkan?', confirmLabel: 'Lanjutkan', tone: 'danger' }))) return;
    const okAction = await confirmDialog(
      isActive
        ? { title: 'Aktifkan kembali?', message: `${d.variant_code} akan dapat dipakai kembali pada transaksi baru.`, confirmLabel: 'Ya, Aktifkan' }
        : { title: 'Nonaktifkan inventaris?', message: `${d.variant_code} tidak dapat dipakai pada transaksi baru. Data dan riwayat tetap tersimpan.`, confirmLabel: 'Ya, Nonaktifkan', tone: 'danger' },
    );
    if (!okAction) return;
    const items = [{ id: d.id, updated_at: d.updated_at }];
    const res = isActive ? await inventarisService.activate(items) : await inventarisService.deactivate(items);
    if (res.success) toast.success(res.message);
    else toast.error(res.message, res.code === 'CONFLICT' ? 'Data berubah' : 'Gagal');
    load();
  }

  const offs = [
    on(root, 'click', '[data-action]', async (e, t) => {
      switch (t.dataset.action) {
        case 'tab':
          tab = t.dataset.key;
          showTab();
          break;
        case 'save':
          e.preventDefault();
          await save(t);
          break;
        case 'cancel':
          if (!isDirty() || (await confirmDialog({ title: 'Batalkan perubahan?', message: 'Perubahan yang belum disimpan akan hilang.', confirmLabel: 'Ya, Batalkan', tone: 'danger' }))) {
            snapshot = JSON.stringify(collect());
            ctx.router.navigate(`${BASE}/detail`, { id: d.id });
          }
          break;
        case 'deactivate':
          await setActive(false);
          break;
        case 'activate':
          await setActive(true);
          break;
        case 'retry':
          load();
          break;
        default:
          break;
      }
    }),
    on(root, 'submit', '[data-edit-form]', (e) => {
      e.preventDefault();
      save(root.querySelector('[data-action="save"]'));
    }),
  ];

  load();

  return {
    destroy() {
      photo?.destroy();
      offs.forEach((off) => off());
    },
  };
}

let controller = null;

export default {
  render() {
    return loadingState({ label: 'Memuat data inventaris…' });
  },
  mount(root, ctx) {
    controller = createController(root, ctx);
    return () => {
      controller?.destroy();
      controller = null;
    };
  },
};
