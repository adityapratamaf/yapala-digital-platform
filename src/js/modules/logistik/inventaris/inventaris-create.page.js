/**
 * Tambah Inventaris – wizard 3 langkah (D-029):
 *   1. Informasi Inventaris (equipment baru ATAU pilih equipment yang ada)
 *   2. Varian & Stok (satu atau lebih varian + stok/unit awal)
 *   3. Konfirmasi
 * Route: #/logistik/inventaris/tambah            (baru)
 *        #/logistik/inventaris/tambah?duplicate_from=VAR-0001   (Duplikasi, D-044)
 * Referensi UI: ui/module-logistik/inventaris/YAPALA Equipment Creation Dashboard.png (langkah 1).
 * Langkah 2–3 belum memiliki mockup; dibuat mengikuti gaya langkah 1 dan mockup konfirmasi lain.
 */
import { escapeHtml, on, qs } from '../../../core/dom.js';
import { icon } from '../../../core/icons.js';
import { formatCurrency, formatNumber } from '../../../core/utils.js';
import { button, setButtonLoading } from '../../../components/button.js';
import { card, CARD_CLASS } from '../../../components/card.js';
import { applyFieldErrors, dateInput, field, radioCard, select, textarea, textInput } from '../../../components/form.js';
import { stepper } from '../../../components/navigation.js';
import { confirmDialog } from '../../../components/overlay.js';
import { pageHeader } from '../../../components/page-header.js';
import { mountPhotoInput, photoInput } from '../../../components/photo-input.js';
import { errorState, loadingState, notFoundState } from '../../../components/states.js';
import { toast } from '../../../components/toast.js';
import { masterDataService } from '../../../services/logistik/master-data.service.js';
import { inventarisService } from '../../../services/logistik/inventaris.service.js';
import { DESCRIPTION_MAX, validateEquipment, validateNewVariant } from '../../../services/logistik/inventaris.validation.js';
import { parseInteger, parseMoney, textOrNull } from './inventaris-form-utils.js';
import { TRACKING_DESC, trackingBadge } from './inventaris-ui.js';

const BASE = '/logistik/inventaris';
const STEPS = [
  { title: 'Informasi Inventaris', description: 'Data utama inventaris' },
  { title: 'Varian & Stok', description: 'Atribut, merk, dan stok awal' },
  { title: 'Konfirmasi', description: 'Cek kembali data' },
];

let keySeq = 0;
const newKey = () => `k${++keySeq}`;

function emptyVariant(base = {}) {
  return {
    key: newKey(),
    brand_id: base.brand_id ?? '',
    color: base.color ?? '',
    length: base.length ?? '',
    size: base.size ?? '',
    model: base.model ?? '',
    specification: base.specification ?? '',
    unit_price: base.unit_price ?? '',
    // D-063: data pengadaan stok/unit awal varian ini (default tahun berjalan).
    procurement_year: String(new Date().getFullYear()),
    funding_source_id: '',
    initial_stock: [],
    units: [],
  };
}

function initialState() {
  return {
    step: 0,
    mode: 'new',
    equipment_id: '',
    equipment: { name: '', category_id: '', uom_id: '', tracking_type: '', description: '', default_unit_price: '' },
    variants: [emptyVariant()],
    duplicateFrom: null,
  };
}

/** Path "variants[0].initial_stock[1].quantity" → ['variants', 0, 'initial_stock', 1, 'quantity'] */
function parsePath(path) {
  return path
    .split(/[.[\]]/)
    .filter(Boolean)
    .map((p) => (/^\d+$/.test(p) ? Number(p) : p));
}

function setPath(obj, path, value) {
  const keys = parsePath(path);
  let cur = obj;
  keys.slice(0, -1).forEach((k) => {
    cur = cur[k];
  });
  cur[keys.at(-1)] = value;
}

const opts = (list) => list.map((x) => ({ value: x.id, label: x.name }));
const categoryOpts = (list) => list.map((c) => ({ value: c.id, label: c.code ? `${c.name} (${c.code})` : c.name }));

/**
 * D-062: perkiraan kode katalog = <kode kategori>-<3 digit berikutnya>.
 * Hanya pratinjau; kode final dibuat sistem (backend) saat disimpan.
 */
function previewCatalogCode(m, categoryId) {
  const cat = m.categories.find((c) => c.id === categoryId);
  if (!cat?.code) return '';
  const prefix = `${cat.code}-`;
  const nums = m.equipment.filter((e) => e.catalog_code?.startsWith(prefix)).map((e) => Number(e.catalog_code.slice(prefix.length)) || 0);
  return `${prefix}${String(Math.max(0, ...nums) + 1).padStart(3, '0')}`;
}

/* ---------- render langkah ---------- */

function guideHtml() {
  const item = (title, body) => `<details class="group rounded-lg border border-slate-200 bg-white">
    <summary class="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold text-slate-800">${title}<span class="transition-transform group-open:rotate-180">${icon('chevron-down', { size: 'sm' })}</span></summary>
    <div class="px-4 pb-3 text-sm leading-relaxed text-slate-600">${body}</div>
  </details>`;
  return `<div class="space-y-2">
    ${item('Tipe Tracking', '<b>Serialized</b>: setiap barang dicatat per unit dengan kode inventaris unik (mis. carabiner, helm). <b>Non-Serialized</b>: barang dicatat berdasarkan jumlah stok per varian dan lokasi (mis. webbing). Tipe tracking tidak dapat diubah setelah disimpan.')}
    ${item('Kode Katalog', 'Dibuat otomatis dari kode kategori: <b>&lt;KODE KATEGORI&gt;-&lt;nomor urut&gt;</b>, mis. Climbing (CLB) → CLB-005. Kode varian (CLB-005-0001) dan kode unit (CLB-005-0001-01) juga dibuat sistem. Kategori dan kode katalog tidak dapat diubah setelah disimpan.')}
    ${item('Varian Inventaris', 'Satu inventaris dapat memiliki beberapa varian, misalnya berbeda warna, panjang, ukuran, model, atau merk. Merk diisi per varian dan boleh kosong.')}
    ${item('Satuan & Harga', 'Satuan dipilih dari master satuan. Harga default berlaku untuk semua varian; harga varian (opsional) menggantikan harga default. Harga perolehan dicatat per unit Serialized.')}
  </div>
  <div class="mt-3 flex items-start gap-2 rounded-lg bg-primary-50 px-3 py-3 text-sm text-primary-800">${icon('info', { size: 'sm', className: 'mt-0.5' })}<span>Pastikan data yang diisi sudah sesuai dan konsisten dengan katalog inventaris YAPALA.</span></div>`;
}

function stepOne(s, m) {
  const modeCards = `<div class="grid gap-3 md:grid-cols-2">
    ${radioCard({ name: 'create_mode', value: 'new', title: 'Inventaris Baru', description: 'Membuat kode katalog baru beserta variannya.', icon: 'plus', checked: s.mode === 'new' })}
    ${radioCard({ name: 'create_mode', value: 'existing', title: 'Tambah Varian ke Inventaris yang Ada', description: 'Menambah varian baru pada kode katalog yang sudah terdaftar.', icon: 'layers', checked: s.mode === 'existing' })}
  </div>`;

  let main;
  if (s.mode === 'existing') {
    const eq = m.equipment.find((e) => e.id === s.equipment_id);
    main = card({
      title: 'Pilih Inventaris',
      icon: 'package',
      body: `${field({
        id: 'pc-equipment', name: 'equipment_id', label: 'Kode Katalog', required: true,
        control: select({ id: 'pc-equipment', placeholder: 'Pilih kode katalog', value: s.equipment_id, options: m.equipment.map((e) => ({ value: e.id, label: `${e.catalog_code} – ${e.name} (${e.variant_count} varian)` })), attributes: { 'data-bind': 'equipment_id' } }),
      })}
      ${
        eq
          ? `<dl class="mt-4 grid gap-3 rounded-lg bg-slate-50 p-4 text-sm sm:grid-cols-2">
              <div><dt class="text-slate-500">Nama</dt><dd class="font-medium text-slate-900">${escapeHtml(eq.name)}</dd></div>
              <div><dt class="text-slate-500">Kategori</dt><dd class="font-medium text-slate-900">${escapeHtml(eq.category?.name)}</dd></div>
              <div><dt class="text-slate-500">Tipe Tracking</dt><dd class="mt-0.5">${trackingBadge(eq.tracking_type, 'sm')}</dd></div>
              <div><dt class="text-slate-500">Satuan</dt><dd class="font-medium text-slate-900">${escapeHtml(eq.uom?.name)}</dd></div>
              <div><dt class="text-slate-500">Harga Default</dt><dd class="font-medium text-slate-900">${eq.default_unit_price === null ? '-' : formatCurrency(eq.default_unit_price)}</dd></div>
              <div class="sm:col-span-2"><dt class="text-slate-500">Deskripsi</dt><dd class="text-slate-700">${escapeHtml(eq.description || '-')}</dd></div>
            </dl>`
          : ''
      }`,
    });
  } else {
    const e = s.equipment;
    main = `${card({
      title: 'Informasi Utama',
      icon: 'info',
      body: `<div class="grid gap-4 md:grid-cols-2">
        ${field({ id: 'pc-category', name: 'equipment.category_id', label: 'Kategori', required: true, control: select({ id: 'pc-category', placeholder: 'Pilih kategori', options: categoryOpts(m.categories), value: e.category_id, attributes: { 'data-bind': 'equipment.category_id' } }) })}
        ${field({ id: 'pc-name', name: 'equipment.name', label: 'Nama Inventaris', required: true, control: textInput({ id: 'pc-name', value: e.name, placeholder: 'Contoh: Webbing', attributes: { 'data-bind': 'equipment.name' } }) })}
        ${field({ id: 'pc-code', name: 'equipment.catalog_code', label: 'Kode Katalog', hint: 'Terisi otomatis dari kategori. Nomor final ditetapkan sistem saat disimpan.', control: textInput({ id: 'pc-code', value: previewCatalogCode(m, e.category_id), placeholder: 'Pilih kategori terlebih dahulu', readOnly: true, trailing: icon('lock', { size: 'sm' }), attributes: { 'aria-readonly': 'true' } }) })}
        ${field({ id: 'pc-desc', name: 'equipment.description', label: 'Deskripsi', maxLength: DESCRIPTION_MAX, value: e.description, control: textarea({ id: 'pc-desc', value: e.description, rows: 3, maxLength: DESCRIPTION_MAX, placeholder: 'Kegunaan atau keterangan umum inventaris', attributes: { 'data-bind': 'equipment.description' } }) })}
      </div>`,
    })}
    ${card({
      title: 'Tipe Pengelolaan',
      icon: 'layers',
      body: `<div data-field="equipment.tracking_type">
        <p class="mb-2 text-sm font-medium text-slate-700">Tipe Tracking<span class="ml-0.5 text-red-500">*</span></p>
        <div class="grid gap-3 md:grid-cols-2">
          ${radioCard({ name: 'tracking_type', value: 'SERIALIZED', title: 'Serialized (Per Unit)', description: TRACKING_DESC.SERIALIZED, icon: 'barcode', checked: e.tracking_type === 'SERIALIZED' })}
          ${radioCard({ name: 'tracking_type', value: 'NON_SERIALIZED', title: 'Non-Serialized (Stok)', description: TRACKING_DESC.NON_SERIALIZED, icon: 'layers', checked: e.tracking_type === 'NON_SERIALIZED' })}
        </div>
        <p class="mt-1 hidden text-xs text-red-600" data-error-for="equipment.tracking_type"></p>
        <p class="mt-2 flex items-center gap-1.5 text-xs text-slate-500">${icon('lock', { size: 14 })}Tipe tracking tidak dapat diubah setelah disimpan.</p>
      </div>`,
    })}
    ${card({
      title: 'Satuan & Harga',
      icon: 'tag',
      body: `<div class="grid gap-4 md:grid-cols-2">
        ${field({ id: 'pc-uom', name: 'equipment.uom_id', label: 'Satuan', required: true, control: select({ id: 'pc-uom', placeholder: 'Pilih satuan', options: opts(m.uoms), value: e.uom_id, attributes: { 'data-bind': 'equipment.uom_id' } }) })}
        ${field({ id: 'pc-price', name: 'equipment.default_unit_price', label: 'Harga Default (Rp)', optionalHint: true, hint: 'Harga referensi untuk semua varian.', control: textInput({ id: 'pc-price', value: e.default_unit_price, inputMode: 'numeric', placeholder: '0', attributes: { 'data-bind': 'equipment.default_unit_price' } }) })}
      </div>`,
    })}`;
  }

  return `<div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
    <div class="min-w-0 space-y-4">${modeCards}${main}</div>
    <div class="space-y-4">
      ${card({ title: 'Foto Inventaris', icon: 'image', body: photoInput({ id: 'pc-photos' }) })}
      ${card({ title: 'Panduan Pengisian', icon: 'lightbulb', body: guideHtml() })}
    </div>
  </div>`;
}

function stockRowsHtml(v, i, m, uom) {
  const rows = v.initial_stock
    .map(
      (r, j) => `<div class="grid grid-cols-[minmax(0,1fr)_7rem_auto] items-start gap-2">
        ${field({ id: `pc-v${i}-s${j}-loc`, name: `variants[${i}].initial_stock[${j}].location_id`, control: select({ id: `pc-v${i}-s${j}-loc`, placeholder: 'Pilih lokasi', options: opts(m.locations), value: r.location_id, attributes: { 'data-bind': `variants[${i}].initial_stock[${j}].location_id`, 'aria-label': 'Lokasi' } }) })}
        ${field({ id: `pc-v${i}-s${j}-qty`, name: `variants[${i}].initial_stock[${j}].quantity`, control: textInput({ id: `pc-v${i}-s${j}-qty`, type: 'number', inputMode: 'numeric', value: r.quantity, placeholder: '0', attributes: { min: '1', step: '1', 'data-bind': `variants[${i}].initial_stock[${j}].quantity`, 'aria-label': `Jumlah (${uom})` } }) })}
        ${button({ variant: 'ghost', icon: 'trash-2', ariaLabel: 'Hapus baris stok', attributes: { 'data-action': 'remove-stock', 'data-v': i, 'data-r': j } })}
      </div>`,
    )
    .join('');
  return `<div class="space-y-2">
    ${v.initial_stock.length ? `<div class="grid grid-cols-[minmax(0,1fr)_7rem_2.5rem] gap-2 text-xs font-medium text-slate-500"><span>Lokasi</span><span>Jumlah (${escapeHtml(uom)})</span><span></span></div>` : '<p class="text-sm text-slate-500">Belum ada stok awal (stok 0). Tambahkan lokasi untuk mengisi stok awal.</p>'}
    ${rows}
    ${button({ label: 'Tambah lokasi stok', size: 'sm', variant: 'outline', icon: 'plus', attributes: { 'data-action': 'add-stock', 'data-v': i } })}
  </div>`;
}

function unitRowsHtml(v, i, m) {
  const rows = v.units
    .map(
      (u, j) => `<div class="grid gap-2 rounded-lg border border-slate-200 p-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_10rem_9rem_auto] md:items-start md:border-0 md:p-0">
        ${field({ id: `pc-v${i}-u${j}-loc`, name: `variants[${i}].units[${j}].location_id`, label: j === 0 ? 'Lokasi' : '', required: j === 0, control: select({ id: `pc-v${i}-u${j}-loc`, placeholder: 'Pilih lokasi', options: opts(m.locations), value: u.location_id, attributes: { 'data-bind': `variants[${i}].units[${j}].location_id`, 'aria-label': 'Lokasi' } }) })}
        ${field({ id: `pc-v${i}-u${j}-sn`, name: `variants[${i}].units[${j}].serial_number`, label: j === 0 ? 'No. Seri (opsional)' : '', control: textInput({ id: `pc-v${i}-u${j}-sn`, value: u.serial_number, placeholder: 'Kosongkan bila tidak ada', attributes: { 'data-bind': `variants[${i}].units[${j}].serial_number`, 'aria-label': 'Nomor seri' } }) })}
        ${field({ id: `pc-v${i}-u${j}-date`, name: `variants[${i}].units[${j}].acquisition_date`, label: j === 0 ? 'Tgl Perolehan' : '', control: dateInput({ id: `pc-v${i}-u${j}-date`, value: u.acquisition_date, attributes: { 'data-bind': `variants[${i}].units[${j}].acquisition_date`, 'aria-label': 'Tanggal perolehan' } }) })}
        ${field({ id: `pc-v${i}-u${j}-price`, name: `variants[${i}].units[${j}].acquisition_price`, label: j === 0 ? 'Harga Perolehan' : '', control: textInput({ id: `pc-v${i}-u${j}-price`, value: u.acquisition_price, inputMode: 'numeric', placeholder: 'Rp 0', attributes: { 'data-bind': `variants[${i}].units[${j}].acquisition_price`, 'aria-label': 'Harga perolehan' } }) })}
        <div class="${j === 0 ? 'md:pt-7' : ''}">${button({ variant: 'ghost', icon: 'trash-2', ariaLabel: `Hapus unit ${j + 1}`, attributes: { 'data-action': 'remove-unit', 'data-v': i, 'data-r': j } })}</div>
      </div>`,
    )
    .join('');
  return `<div class="space-y-2">
    ${v.units.length ? `<p class="text-xs text-slate-500">${v.units.length} unit · kode unit dibuat otomatis saat disimpan</p>` : '<p class="text-sm text-slate-500">Belum ada unit awal. Tambahkan unit yang sudah dimiliki.</p>'}
    ${rows}
    <div class="flex flex-wrap items-center gap-2">
      ${button({ label: 'Tambah unit', size: 'sm', variant: 'outline', icon: 'plus', attributes: { 'data-action': 'add-unit', 'data-v': i } })}
      <span class="text-sm text-slate-500">atau</span>
      <input type="number" min="1" max="100" step="1" value="5" class="h-9 w-20 rounded-lg border border-slate-200 px-2 text-sm" aria-label="Jumlah unit sekaligus" data-bulk-count="${i}">
      ${button({ label: 'Tambah sekaligus', size: 'sm', variant: 'ghost', icon: 'layers', attributes: { 'data-action': 'add-units-bulk', 'data-v': i } })}
    </div>
  </div>`;
}

/** D-063: Tahun Pengadaan & Sumber Pendanaan untuk stok/unit awal satu varian. */
function procurementHtml(v, i, m) {
  const year = new Date().getFullYear();
  return `<div class="mb-4 grid gap-4 rounded-lg bg-slate-50 p-3 sm:grid-cols-2">
    ${field({ id: `pc-v${i}-year`, name: `variants[${i}].procurement_year`, label: 'Tahun Pengadaan', required: true, control: textInput({ id: `pc-v${i}-year`, type: 'number', inputMode: 'numeric', value: v.procurement_year, placeholder: String(year), attributes: { min: '1000', max: String(year), step: '1', 'data-bind': `variants[${i}].procurement_year` } }) })}
    ${field({ id: `pc-v${i}-funding`, name: `variants[${i}].funding_source_id`, label: 'Sumber Pendanaan', required: true, control: select({ id: `pc-v${i}-funding`, placeholder: 'Pilih Sumber Pendanaan', options: opts(m.fundingSources), value: v.funding_source_id, attributes: { 'data-bind': `variants[${i}].funding_source_id` } }) })}
    <p class="text-xs text-slate-500 sm:col-span-2">Wajib diisi bila varian memiliki stok/unit awal. Tambahan stok berikutnya dicatat lewat “Tambah Stok/Unit”.</p>
  </div>`;
}

function stepTwo(s, m, eq) {
  const tracking = eq.tracking_type;
  const uom = (m.uoms.find((u) => u.id === eq.uom_id)?.name ?? 'unit').toLowerCase();
  const defaultPrice = parseMoney(eq.default_unit_price);
  const variantsHtml = s.variants
    .map(
      (v, i) => `<section class="${CARD_CLASS} p-4 sm:p-5" data-variant="${i}">
        <div class="mb-4 flex items-center justify-between gap-3">
          <h2 class="flex items-center gap-2 text-base font-semibold text-slate-900">${icon('layers', { size: 'md' })}Varian #${i + 1}</h2>
          ${s.variants.length > 1 ? button({ label: 'Hapus varian', size: 'sm', variant: 'ghost', icon: 'trash-2', attributes: { 'data-action': 'remove-variant', 'data-v': i } }) : ''}
        </div>
        <div class="grid gap-4 md:grid-cols-3">
          ${field({ id: `pc-v${i}-brand`, name: `variants[${i}].brand_id`, label: 'Merk', optionalHint: true, control: select({ id: `pc-v${i}-brand`, placeholder: 'Tanpa merk', options: opts(m.brands), value: v.brand_id, attributes: { 'data-bind': `variants[${i}].brand_id` } }) })}
          ${field({ id: `pc-v${i}-model`, name: `variants[${i}].model`, label: 'Model / Tipe', control: textInput({ id: `pc-v${i}-model`, value: v.model, placeholder: 'Contoh: Screw Lock', attributes: { 'data-bind': `variants[${i}].model` } }) })}
          ${field({ id: `pc-v${i}-color`, name: `variants[${i}].color`, label: 'Warna', control: textInput({ id: `pc-v${i}-color`, value: v.color, placeholder: 'Contoh: Orange', attributes: { 'data-bind': `variants[${i}].color` } }) })}
          ${field({ id: `pc-v${i}-length`, name: `variants[${i}].length`, label: 'Panjang', control: textInput({ id: `pc-v${i}-length`, value: v.length, placeholder: 'Contoh: 1 m', attributes: { 'data-bind': `variants[${i}].length` } }) })}
          ${field({ id: `pc-v${i}-size`, name: `variants[${i}].size`, label: 'Ukuran', control: textInput({ id: `pc-v${i}-size`, value: v.size, placeholder: 'Contoh: M', attributes: { 'data-bind': `variants[${i}].size` } }) })}
          ${field({ id: `pc-v${i}-price`, name: `variants[${i}].unit_price`, label: 'Harga Varian (Rp)', optionalHint: true, control: textInput({ id: `pc-v${i}-price`, value: v.unit_price, inputMode: 'numeric', placeholder: Number.isFinite(defaultPrice) && defaultPrice !== null ? `Mengikuti default (${formatCurrency(defaultPrice)})` : 'Mengikuti harga default', attributes: { 'data-bind': `variants[${i}].unit_price` } }) })}
          ${field({ id: `pc-v${i}-spec`, name: `variants[${i}].specification`, label: 'Spesifikasi', className: 'md:col-span-3', control: textInput({ id: `pc-v${i}-spec`, value: v.specification, placeholder: 'Contoh: Lebar ± 25 mm, material nylon/polyester', attributes: { 'data-bind': `variants[${i}].specification` } }) })}
        </div>
        <div class="mt-5 border-t border-slate-100 pt-4">
          <h3 class="mb-3 text-sm font-semibold text-slate-800">${tracking === 'SERIALIZED' ? 'Unit Awal (Serialized)' : 'Stok Awal per Lokasi (Non-Serialized)'}</h3>
          ${procurementHtml(v, i, m)}
          ${tracking === 'SERIALIZED' ? unitRowsHtml(v, i, m) : stockRowsHtml(v, i, m, uom)}
        </div>
      </section>`,
    )
    .join('');

  return `<div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
    <div class="min-w-0 space-y-4">
      ${variantsHtml}
      <p class="hidden text-sm text-red-600" data-error-for="variants"></p>
      ${button({ label: 'Tambah Varian', icon: 'plus', variant: 'outline', block: true, attributes: { 'data-action': 'add-variant' } })}
    </div>
    <div class="space-y-4"><div data-summary>${summaryCard(s, m, eq)}</div>
      <div class="rounded-(--radius-card) border border-primary-100 bg-primary-50 p-4 text-sm text-slate-700">
        <p class="mb-2 font-semibold text-slate-900">Keterangan Tipe Tracking</p>
        <p class="flex items-start gap-2">${trackingBadge('SERIALIZED', 'sm')}<span>${TRACKING_DESC.SERIALIZED}</span></p>
        <p class="mt-2 flex items-start gap-2">${trackingBadge('NON_SERIALIZED', 'sm')}<span>${TRACKING_DESC.NON_SERIALIZED}</span></p>
      </div>
    </div>
  </div>`;
}

function totalsOf(s, tracking) {
  return s.variants.reduce(
    (acc, v) => acc + (tracking === 'SERIALIZED' ? v.units.length : v.initial_stock.reduce((n, r) => n + (Number.isInteger(parseInteger(r.quantity)) ? parseInteger(r.quantity) : 0), 0)),
    0,
  );
}

function summaryCard(s, m, eq) {
  const uom = (m.uoms.find((u) => u.id === eq.uom_id)?.name ?? 'unit').toLowerCase();
  return card({
    title: 'Ringkasan',
    icon: 'clipboard-list',
    body: `<dl class="space-y-2.5 text-sm">
      <div class="flex justify-between gap-3"><dt class="text-slate-500">Inventaris</dt><dd class="text-right font-medium text-slate-900">${escapeHtml(eq.name || '-')}</dd></div>
      <div class="flex justify-between gap-3"><dt class="text-slate-500">Kode Katalog</dt><dd class="font-medium text-slate-900">${escapeHtml(eq.catalog_code || '-')}</dd></div>
      <div class="flex justify-between gap-3"><dt class="text-slate-500">Tipe Tracking</dt><dd>${eq.tracking_type ? trackingBadge(eq.tracking_type, 'sm') : '-'}</dd></div>
      <div class="flex justify-between gap-3"><dt class="text-slate-500">Jumlah Varian</dt><dd class="font-medium text-slate-900">${s.variants.length}</dd></div>
      <div class="flex justify-between gap-3 rounded-lg bg-primary-50 px-3 py-2 font-semibold text-slate-900"><dt>Total Stok Awal</dt><dd>${formatNumber(totalsOf(s, eq.tracking_type))} ${escapeHtml(uom)}</dd></div>
    </dl>`,
  });
}

function stepThree(s, m, eq) {
  const name = (list, id) => list.find((x) => x.id === id)?.name ?? '-';
  const uom = name(m.uoms, eq.uom_id).toLowerCase();
  const rows = s.variants
    .map((v, i) => {
      const spec = [name(m.brands, v.brand_id) !== '-' ? name(m.brands, v.brand_id) : null, v.color, v.length, v.size, v.model, v.specification].filter(Boolean).join(' • ') || '-';
      const qty = eq.tracking_type === 'SERIALIZED' ? v.units.length : v.initial_stock.reduce((n, r) => n + (parseInteger(r.quantity) || 0), 0);
      const where =
        eq.tracking_type === 'SERIALIZED'
          ? [...new Set(v.units.map((u) => name(m.locations, u.location_id)))].join(', ')
          : v.initial_stock.map((r) => `${name(m.locations, r.location_id)} (${r.quantity})`).join(', ');
      const price = parseMoney(v.unit_price);
      const procurement = qty > 0 ? `${v.procurement_year || '-'} · ${name(m.fundingSources, v.funding_source_id)}` : '';
      return `<tr>
        <td class="px-4 py-3 text-slate-500">${i + 1}</td>
        <td class="px-4 py-3"><p class="font-medium text-slate-900">${escapeHtml(eq.catalog_code)}-…</p><p class="text-slate-600">${escapeHtml(spec)}</p></td>
        <td class="px-4 py-3 text-slate-700">${price === null ? '<span class="text-slate-500">Default</span>' : formatCurrency(price)}</td>
        <td class="px-4 py-3 text-right"><p class="font-semibold text-slate-900">${formatNumber(qty)} ${escapeHtml(uom)}</p><p class="text-xs text-slate-500">${escapeHtml(where || '-')}</p>${procurement ? `<p class="text-xs text-slate-500">Pengadaan ${escapeHtml(procurement)}</p>` : ''}</td>
      </tr>`;
    })
    .join('');
  const info = `<dl class="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
    <div><dt class="text-slate-500">Mode</dt><dd class="font-medium text-slate-900">${s.mode === 'existing' ? 'Tambah varian ke inventaris yang ada' : 'Inventaris baru'}</dd></div>
    <div><dt class="text-slate-500">Kategori</dt><dd class="font-medium text-slate-900">${escapeHtml(eq.category_name ?? name(m.categories, eq.category_id))}</dd></div>
    <div><dt class="text-slate-500">Nama Inventaris</dt><dd class="font-medium text-slate-900">${escapeHtml(eq.name)}</dd></div>
    <div><dt class="text-slate-500">Kode Katalog</dt><dd class="font-medium text-slate-900">${escapeHtml(eq.catalog_code)}${eq.catalog_code_preview ? ' <span class="text-xs font-normal text-slate-500">(perkiraan)</span>' : ''}</dd></div>
    <div><dt class="text-slate-500">Tipe Tracking</dt><dd class="mt-0.5">${trackingBadge(eq.tracking_type, 'sm')}</dd></div>
    <div><dt class="text-slate-500">Satuan</dt><dd class="font-medium text-slate-900">${escapeHtml(name(m.uoms, eq.uom_id))}</dd></div>
    <div><dt class="text-slate-500">Harga Default</dt><dd class="font-medium text-slate-900">${parseMoney(eq.default_unit_price) === null ? '-' : formatCurrency(parseMoney(eq.default_unit_price))}</dd></div>
    <div class="sm:col-span-2"><dt class="text-slate-500">Deskripsi</dt><dd class="text-slate-700">${escapeHtml(eq.description || '-')}</dd></div>
  </dl>`;
  return `<div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
    <div class="min-w-0 space-y-4">
      ${card({ title: 'Informasi Inventaris', icon: 'info', actions: button({ label: 'Edit', size: 'sm', icon: 'pencil', variant: 'secondary', attributes: { 'data-action': 'goto-step', 'data-step': 0 } }), body: info })}
      ${card({
        title: `Daftar Varian (${s.variants.length})`,
        icon: 'layers',
        padded: false,
        actions: button({ label: 'Edit', size: 'sm', icon: 'pencil', variant: 'secondary', attributes: { 'data-action': 'goto-step', 'data-step': 1 } }),
        body: `<div class="mt-3 overflow-x-auto"><table class="w-full min-w-[560px] text-sm"><thead class="bg-slate-50 text-left text-xs font-semibold text-slate-600"><tr><th class="px-4 py-3">No.</th><th class="px-4 py-3">Varian / Spesifikasi</th><th class="px-4 py-3">Harga</th><th class="px-4 py-3 text-right">Stok Awal</th></tr></thead><tbody class="divide-y divide-slate-100">${rows}</tbody></table></div>`,
      })}
    </div>
    <div class="space-y-4">
      ${summaryCard(s, m, eq)}
      <div class="rounded-(--radius-card) border border-sky-100 bg-sky-50 p-4 text-sm text-slate-700">
        <p class="mb-2 font-semibold text-slate-900">Setelah disimpan</p>
        <ul class="space-y-2">
          <li class="flex gap-2">${icon('circle-check', { size: 'sm', className: 'mt-0.5 text-emerald-600' })}<span>Kode varian${eq.tracking_type === 'SERIALIZED' ? ' dan kode unit' : ''} dibuat otomatis oleh sistem.</span></li>
          <li class="flex gap-2">${icon('circle-check', { size: 'sm', className: 'mt-0.5 text-emerald-600' })}<span>Stok awal tercatat sebagai transaksi "Stok Awal".</span></li>
          <li class="flex gap-2">${icon('circle-check', { size: 'sm', className: 'mt-0.5 text-emerald-600' })}<span>Tipe tracking dan kode katalog tidak dapat diubah lagi.</span></li>
        </ul>
      </div>
    </div>
  </div>`;
}

/* ---------- controller ---------- */

function createController(root, ctx) {
  let s = initialState();
  let initialSnapshot = '';
  let m = null; // master: categories, brands, uoms, locations, equipment
  let photo = null;
  let submitting = false;
  const el = (sel) => qs(sel, root);

  /** Data equipment efektif (baru atau yang dipilih). */
  function currentEquipment() {
    if (s.mode === 'existing') {
      const e = m.equipment.find((x) => x.id === s.equipment_id);
      return e
        ? { catalog_code: e.catalog_code, name: e.name, category_id: e.category?.id, category_name: e.category?.name, uom_id: e.uom?.id, tracking_type: e.tracking_type, description: e.description, default_unit_price: e.default_unit_price ?? '' }
        : { catalog_code: '', name: '', tracking_type: '', uom_id: '' };
    }
    return { ...s.equipment, catalog_code: previewCatalogCode(m, s.equipment.category_id), catalog_code_preview: true };
  }

  function shell() {
    const subtitle = s.duplicateFrom ? `Duplikasi dari ${s.duplicateFrom}. Kode, stok, unit, dan riwayat tidak ikut disalin.` : 'Tambah data katalog inventaris, varian, dan informasi stok.';
    root.innerHTML = `${pageHeader({ title: 'Tambah Inventaris', subtitle, backHref: `#${BASE}`, backLabel: 'Kembali ke daftar' })}
      <div data-stepper class="mb-5"></div>
      <form data-create-form novalidate>
        <div data-step-body></div>
        <div class="sticky bottom-0 z-10 -mx-4 mt-6 flex items-center justify-between gap-2 border-t border-slate-200 bg-surface-app px-4 py-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8" data-footer></div>
      </form>`;
    renderStep();
  }

  function renderStep() {
    photo?.destroy();
    photo = null;
    el('[data-stepper]').innerHTML = stepper({ steps: STEPS, current: s.step });
    const eq = currentEquipment();
    el('[data-step-body]').innerHTML = s.step === 0 ? stepOne(s, m) : s.step === 1 ? stepTwo(s, m, eq) : stepThree(s, m, eq);
    if (s.step === 0) photo = mountPhotoInput(root, 'pc-photos');
    el('[data-footer]').innerHTML = `${button({ label: 'Batal', variant: 'secondary', attributes: { 'data-action': 'cancel' } })}
      <div class="flex gap-2">
        ${button({ icon: 'arrow-left', variant: 'secondary', ariaLabel: 'Sebelumnya', disabled: s.step === 0, className: 'sm:hidden', attributes: { 'data-action': 'prev' } })}
        <span class="hidden sm:inline-flex">${button({ label: 'Sebelumnya', icon: 'arrow-left', variant: 'secondary', disabled: s.step === 0, attributes: { 'data-action': 'prev' } })}</span>
        ${
          s.step < 2
            ? button({ label: 'Lanjutkan', iconRight: 'arrow-right', variant: 'primary', type: 'submit' })
            : button({ label: 'Simpan Inventaris', icon: 'save', variant: 'primary', type: 'submit', attributes: { 'data-save': '' } })
        }
      </div>`;
  }

  function refreshSummary() {
    if (s.step !== 1) return;
    const target = el('[data-summary]');
    if (target) target.innerHTML = summaryCard(s, m, currentEquipment());
  }

  function errorsForStep(step) {
    const eq = currentEquipment();
    if (step === 0) {
      if (s.mode === 'existing') return s.equipment_id ? [] : [{ field: 'equipment_id', message: 'Pilih kode katalog inventaris.' }];
      return validateEquipment({ ...s.equipment, default_unit_price: parseMoney(s.equipment.default_unit_price) });
    }
    if (step === 1) {
      const payload = buildPayload();
      const errors = payload.variants.flatMap((v, i) => validateNewVariant(v, i, eq.tracking_type));
      if (payload.variants.length === 0) errors.push({ field: 'variants', message: 'Tambahkan minimal satu varian.' });
      return errors;
    }
    return [];
  }

  function showErrors(errors) {
    const form = el('[data-create-form]');
    const unmatched = applyFieldErrors(form, errors);
    // error tingkat daftar ("variants") & radio tracking tidak punya input biasa
    unmatched.forEach((u) => {
      const target = form.querySelector(`[data-error-for="${CSS.escape(u.field)}"]`);
      if (target) {
        target.textContent = u.message;
        target.classList.remove('hidden');
      }
    });
    const stillUnmatched = unmatched.filter((u) => !form.querySelector(`[data-error-for="${CSS.escape(u.field)}"]`));
    toast.error(stillUnmatched.length ? stillUnmatched.map((u) => u.message).join(' ') : 'Periksa kembali isian yang ditandai.', 'Data belum lengkap');
    form.querySelector('[aria-invalid="true"], [data-error-for]:not(.hidden)')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function buildPayload() {
    const eq = currentEquipment();
    const variants = s.variants.map((v) => {
      const base = {
        brand_id: v.brand_id || null,
        color: textOrNull(v.color),
        length: textOrNull(v.length),
        size: textOrNull(v.size),
        model: textOrNull(v.model),
        specification: textOrNull(v.specification),
        unit_price: parseMoney(v.unit_price),
      };
      if (eq.tracking_type === 'SERIALIZED') {
        base.units = v.units.map((u) => ({ location_id: u.location_id, serial_number: textOrNull(u.serial_number), acquisition_date: u.acquisition_date || null, acquisition_price: parseMoney(u.acquisition_price) }));
      } else {
        base.initial_stock = v.initial_stock.map((r) => ({ location_id: r.location_id, quantity: parseInteger(r.quantity) }));
      }
      // D-063: data pengadaan hanya dikirim bila ada stok/unit awal.
      if ((base.units ?? base.initial_stock).length > 0) {
        base.procurement_year = parseInteger(v.procurement_year);
        base.funding_source_id = v.funding_source_id || null;
      }
      return base;
    });
    if (s.mode === 'existing') return { equipment_id: s.equipment_id, variants };
    return {
      equipment: {
        name: s.equipment.name.trim(),
        category_id: s.equipment.category_id,
        uom_id: s.equipment.uom_id,
        tracking_type: s.equipment.tracking_type,
        description: textOrNull(s.equipment.description),
        default_unit_price: parseMoney(s.equipment.default_unit_price),
      },
      variants,
    };
  }

  async function submit(btn) {
    if (submitting) return;
    submitting = true;
    setButtonLoading(btn, true, 'Menyimpan…');
    const res = await inventarisService.create(buildPayload());
    setButtonLoading(btn, false);
    submitting = false;
    if (res.success) {
      initialSnapshot = JSON.stringify(s);
      toast.success(res.message, 'Inventaris disimpan');
      ctx.router.navigate(`${BASE}/detail`, { id: res.data.variants[0].id });
      return;
    }
    if (res.code === 'VALIDATION_ERROR') {
      const firstStep = res.errors.some((e) => e.field.startsWith('equipment')) ? 0 : 1;
      s.step = firstStep;
      renderStep();
      showErrors(res.errors);
      return;
    }
    toast.error(res.message, 'Gagal menyimpan');
  }

  const offs = [
    on(root, 'input', '[data-bind]', (_e, input) => {
      if (input.hasAttribute('data-uppercase')) {
        const pos = input.selectionStart;
        input.value = input.value.toUpperCase().replace(/\s/g, '');
        input.setSelectionRange?.(pos, pos);
      }
      setPath(s, input.dataset.bind, input.value);
      if (/quantity$/.test(input.dataset.bind)) refreshSummary();
    }),
    on(root, 'change', '[data-bind]', (_e, input) => {
      setPath(s, input.dataset.bind, input.value);
      if (input.dataset.bind === 'equipment_id') renderStep();
      // D-062: perbarui pratinjau kode katalog saat kategori dipilih.
      if (input.dataset.bind === 'equipment.category_id') {
        const code = el('#pc-code');
        if (code) code.value = previewCatalogCode(m, input.value);
      }
    }),
    on(root, 'change', 'input[name="create_mode"]', (_e, input) => {
      s.mode = input.value;
      renderStep();
    }),
    on(root, 'change', 'input[name="tracking_type"]', (_e, input) => {
      s.equipment.tracking_type = input.value;
      const err = root.querySelector('[data-error-for="equipment.tracking_type"]');
      err?.classList.add('hidden');
    }),
    on(root, 'submit', '[data-create-form]', (e) => {
      e.preventDefault();
      const btn = e.submitter ?? root.querySelector('[data-footer] [type="submit"]');
      const errors = errorsForStep(s.step);
      if (errors.length) {
        showErrors(errors);
        return;
      }
      if (s.step < 2) {
        s.step += 1;
        renderStep();
        window.scrollTo({ top: 0 });
      } else {
        submit(btn);
      }
    }),
    on(root, 'click', '[data-action]', async (_e, t) => {
      const v = Number(t.dataset.v);
      const r = Number(t.dataset.r);
      const firstLoc = m?.locations[0]?.id ?? '';
      switch (t.dataset.action) {
        case 'prev':
          if (s.step > 0) {
            s.step -= 1;
            renderStep();
          }
          break;
        case 'goto-step':
          s.step = Number(t.dataset.step);
          renderStep();
          break;
        case 'cancel':
          if (JSON.stringify(s) === initialSnapshot || (await confirmDialog({ title: 'Batalkan penambahan?', message: 'Data yang sudah diisi akan hilang.', confirmLabel: 'Ya, Batalkan', tone: 'danger' }))) {
            initialSnapshot = JSON.stringify(s);
            ctx.router.navigate(BASE);
          }
          break;
        case 'add-variant':
          s.variants.push(emptyVariant());
          renderStep();
          root.querySelector(`[data-variant="${s.variants.length - 1}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
          break;
        case 'remove-variant':
          s.variants.splice(v, 1);
          renderStep();
          break;
        case 'add-stock': {
          const used = new Set(s.variants[v].initial_stock.map((x) => x.location_id));
          s.variants[v].initial_stock.push({ key: newKey(), location_id: m.locations.find((l) => !used.has(l.id))?.id ?? '', quantity: '' });
          renderStep();
          break;
        }
        case 'remove-stock':
          s.variants[v].initial_stock.splice(r, 1);
          renderStep();
          break;
        case 'add-unit':
          s.variants[v].units.push({ key: newKey(), location_id: s.variants[v].units.at(-1)?.location_id ?? firstLoc, serial_number: '', acquisition_date: '', acquisition_price: '' });
          renderStep();
          break;
        case 'add-units-bulk': {
          const count = Math.min(100, Math.max(1, parseInt(root.querySelector(`[data-bulk-count="${v}"]`)?.value, 10) || 1));
          const last = s.variants[v].units.at(-1);
          for (let k = 0; k < count; k += 1) {
            s.variants[v].units.push({ key: newKey(), location_id: last?.location_id ?? firstLoc, serial_number: '', acquisition_date: last?.acquisition_date ?? '', acquisition_price: last?.acquisition_price ?? '' });
          }
          renderStep();
          break;
        }
        case 'remove-unit':
          s.variants[v].units.splice(r, 1);
          renderStep();
          break;
        case 'retry':
          start();
          break;
        default:
          break;
      }
    }),
  ];

  async function start() {
    root.innerHTML = loadingState({ label: 'Menyiapkan formulir…' });
    const [masterRes, eqRes] = await Promise.all([masterDataService.all(), inventarisService.listEquipment()]);
    const failed = [masterRes, eqRes].find((r) => !r.success);
    if (failed) {
      root.innerHTML = `${pageHeader({ title: 'Tambah Inventaris', backHref: `#${BASE}` })}<div class="${CARD_CLASS}">${errorState({ message: failed.message, retryAction: 'retry' })}</div>`;
      return;
    }
    m = { ...masterRes.data, equipment: eqRes.data };

    const dupId = ctx.query.duplicate_from;
    if (typeof dupId === 'string' && dupId) {
      const src = await inventarisService.get(dupId);
      if (!src.success) {
        root.innerHTML = `${pageHeader({ title: 'Tambah Inventaris', backHref: `#${BASE}` })}<div class="${CARD_CLASS}">${
          src.code === 'NOT_FOUND'
            ? notFoundState({ title: 'Sumber duplikasi tidak ditemukan', message: 'Inventaris yang akan diduplikasi tidak ada.', action: button({ label: 'Tambah Inventaris Baru', variant: 'primary', icon: 'plus', href: `#${BASE}/tambah` }) })
            : errorState({ message: src.message, retryAction: 'retry' })
        }</div>`;
        return;
      }
      const d = src.data;
      s.mode = 'existing';
      s.equipment_id = d.equipment.id;
      s.duplicateFrom = d.variant_code;
      s.variants = [emptyVariant({ brand_id: d.brand?.id ?? '', ...Object.fromEntries(Object.entries(d.attributes).map(([k, val]) => [k, val ?? ''])), unit_price: d.unit_price ?? '' })];
    }
    initialSnapshot = JSON.stringify(s);
    shell();
  }

  start();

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
    return loadingState({ label: 'Menyiapkan formulir…' });
  },
  mount(root, ctx) {
    controller = createController(root, ctx);
    return () => {
      controller?.destroy();
      controller = null;
    };
  },
};
