/**
 * Tambah Transaksi – wizard 3 langkah (module-logistik.md §4.0; D-065 s.d. D-075):
 *   1. Data Transaksi (jenis, peminjam, kegiatan, tanggal, penanggung jawab)
 *   2. Pilih Inventaris (Serialized: centang unit, D-068; Non-Serialized: lokasi asal + jumlah, D-069)
 *   3. Konfirmasi (ringkasan + ketersediaan stok sebelum/sesudah)
 * Route: #/logistik/transaksi/tambah
 * Referensi UI: ui/module-logistik/peminjaman/ (Loan Form, Equipment Selection, Konfirmasi Peminjaman).
 */
import { escapeHtml, on, qs, qsa } from '../../../core/dom.js';
import { icon } from '../../../core/icons.js';
import { debounce, formatDate, formatNumber, toIsoDate } from '../../../core/utils.js';
import { button, setButtonLoading } from '../../../components/button.js';
import { card, CARD_CLASS } from '../../../components/card.js';
import { applyFieldErrors, checkbox, dateInput, field, radioCard, searchInput, select, textarea, textInput } from '../../../components/form.js';
import { stepper } from '../../../components/navigation.js';
import { confirmDialog, openModal } from '../../../components/overlay.js';
import { pageHeader } from '../../../components/page-header.js';
import { pagination } from '../../../components/pagination.js';
import { emptyState, errorState, loadingState, skeletonRows } from '../../../components/states.js';
import { toast } from '../../../components/toast.js';
import { masterDataService } from '../../../services/logistik/master-data.service.js';
import { transaksiService } from '../../../services/logistik/transaksi.service.js';
import { NOTES_MAX, TEXT_MAX, validateTransactionInfo, validateTransactionItems } from '../../../services/logistik/transaksi.validation.js';
import { parseInteger } from '../inventaris/inventaris-form-utils.js';
import { trackingBadge, variantSpecText } from '../inventaris/inventaris-ui.js';
import { BASE, BORROWER_TYPE_LABEL, BORROWER_TYPE_OPTIONS, durationText, summaryRows, TYPE_DESC, TYPE_LABEL, uomOf } from './transaksi-ui.js';

const STEPS = [
  { title: 'Data Transaksi', description: 'Peminjam, kegiatan, dan tanggal' },
  { title: 'Pilih Inventaris', description: 'Inventaris yang akan keluar' },
  { title: 'Konfirmasi', description: 'Cek dan simpan transaksi' },
];

let keySeq = 0;
const newKey = () => `c${++keySeq}`;

function initialState() {
  const today = toIsoDate(new Date());
  return {
    step: 0,
    type: 'LOAN',
    borrower_name: '',
    borrower_type: '',
    activity: '',
    activity_location: '',
    transaction_date: today,
    due_date: today,
    notes: '',
    pic_name: '',
    pic_phone: '',
    cart: [], // { key, source (available item), location_id, quantity, unit_ids }
  };
}

/* ---------- helper keranjang ---------- */

function availableAt(entry) {
  return entry.source.locations.find((l) => l.location.id === entry.location_id)?.available ?? 0;
}

function entryQty(entry) {
  return entry.source.tracking_type === 'SERIALIZED' ? entry.unit_ids.length : parseInteger(entry.quantity) || 0;
}

function cartTotals(cart) {
  return { kinds: new Set(cart.map((c) => c.source.variant.id)).size, units: cart.reduce((s, c) => s + entryQty(c), 0) };
}

/* ---------- render langkah ---------- */

function summaryCard(s, number) {
  const duration = durationText(s.transaction_date, s.due_date);
  return card({
    title: 'Ringkasan Transaksi',
    icon: 'file-text',
    body: summaryRows([
      ['file-text', 'No. Transaksi', `${escapeHtml(number || '-')} <span class="text-xs text-slate-500">(perkiraan)</span>`],
      ['arrow-left-right', 'Jenis', escapeHtml(TYPE_LABEL[s.type])],
      ['user-round', 'Peminjam', escapeHtml(s.borrower_name)],
      ['users', 'Tipe Peminjam', escapeHtml(BORROWER_TYPE_LABEL[s.borrower_type] ?? '')],
      ['mountain', 'Kegiatan', escapeHtml(s.activity)],
      ['calendar', 'Tanggal', escapeHtml(formatDate(s.transaction_date))],
      ['calendar-clock', 'Jatuh Tempo', `${escapeHtml(formatDate(s.due_date))}${duration ? ` <span class="ml-1 rounded-md bg-primary-50 px-1.5 py-0.5 text-xs font-medium text-primary-700">${escapeHtml(duration)}</span>` : ''}`],
    ]),
  });
}

function stepOne(s, number) {
  const duration = durationText(s.transaction_date, s.due_date);
  return `<div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
    <div class="min-w-0 space-y-4">
      ${card({
        title: 'Jenis Transaksi',
        icon: 'arrow-left-right',
        body: `<div class="grid gap-3 md:grid-cols-2" data-field="type">
          ${radioCard({ name: 'trx_type', value: 'LOAN', title: 'Peminjaman', description: TYPE_DESC.LOAN, icon: 'arrow-left-right', checked: s.type === 'LOAN' })}
          ${radioCard({ name: 'trx_type', value: 'USAGE', title: 'Penggunaan', description: TYPE_DESC.USAGE, icon: 'users', checked: s.type === 'USAGE' })}
          <p class="hidden text-xs text-red-600 md:col-span-2" data-error-for="type"></p>
        </div>`,
      })}
      ${card({
        title: 'Informasi Transaksi',
        subtitle: 'Lengkapi data peminjam dan kegiatan.',
        icon: 'clipboard-list',
        body: `<div class="grid gap-4 md:grid-cols-3">
          ${field({ id: 'tc-number', name: 'transaction_number', label: 'No. Transaksi', hint: 'Dibuat sistem saat disimpan.', control: textInput({ id: 'tc-number', value: number, readOnly: true, trailing: icon('lock', { size: 'sm' }), attributes: { 'aria-readonly': 'true' } }) })}
          ${field({ id: 'tc-date', name: 'transaction_date', label: 'Tanggal Transaksi', required: true, control: dateInput({ id: 'tc-date', value: s.transaction_date, attributes: { 'data-bind': 'transaction_date' } }) })}
          ${field({ id: 'tc-due', name: 'due_date', label: 'Jatuh Tempo', required: true, hint: duration ? `Durasi ${duration}` : undefined, control: dateInput({ id: 'tc-due', value: s.due_date, min: s.transaction_date, attributes: { 'data-bind': 'due_date' } }) })}
        </div>
        <div class="mt-4 grid gap-4 md:grid-cols-2">
          ${field({ id: 'tc-borrower', name: 'borrower_name', label: 'Nama Peminjam', required: true, maxLength: TEXT_MAX, value: s.borrower_name, control: textInput({ id: 'tc-borrower', value: s.borrower_name, maxLength: TEXT_MAX, icon: 'user-round', placeholder: 'Contoh: Rizki Maulana', attributes: { 'data-bind': 'borrower_name' } }) })}
          ${field({ id: 'tc-borrower-type', name: 'borrower_type', label: 'Tipe Peminjam', required: true, control: select({ id: 'tc-borrower-type', placeholder: 'Pilih tipe peminjam', options: BORROWER_TYPE_OPTIONS, value: s.borrower_type, attributes: { 'data-bind': 'borrower_type' } }) })}
        </div>
        <h3 class="mt-6 mb-3 flex items-center gap-2 border-t border-slate-100 pt-5 text-sm font-semibold text-slate-800">${icon('mountain', { size: 'sm' })}Kegiatan & Keperluan</h3>
        <div class="grid gap-4 md:grid-cols-2">
          ${field({ id: 'tc-activity', name: 'activity', label: 'Kegiatan / Keperluan', required: true, maxLength: TEXT_MAX, value: s.activity, control: textInput({ id: 'tc-activity', value: s.activity, maxLength: TEXT_MAX, placeholder: 'Contoh: Latihan Panjat Tebing', attributes: { 'data-bind': 'activity' } }) })}
          ${field({ id: 'tc-location', name: 'activity_location', label: 'Lokasi Kegiatan', optionalHint: true, maxLength: TEXT_MAX, value: s.activity_location, control: textInput({ id: 'tc-location', value: s.activity_location, maxLength: TEXT_MAX, icon: 'map-pin', placeholder: 'Contoh: Tebing Citatah, Bandung', attributes: { 'data-bind': 'activity_location' } }) })}
          ${field({ id: 'tc-notes', name: 'notes', label: 'Deskripsi / Catatan', optionalHint: true, className: 'md:col-span-2', maxLength: NOTES_MAX, value: s.notes, control: textarea({ id: 'tc-notes', value: s.notes, rows: 2, maxLength: NOTES_MAX, placeholder: 'Keterangan tambahan', attributes: { 'data-bind': 'notes' } }) })}
        </div>
        <div class="mt-5 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
          <p class="flex items-center gap-2 text-sm font-semibold text-slate-900">${icon('clipboard-check', { size: 'sm' })}Penanggung Jawab <span class="font-normal text-slate-500">(opsional)</span></p>
          <p class="mt-0.5 mb-3 text-xs text-slate-600">Kontak yang dapat dihubungi selama transaksi berjalan.</p>
          <div class="grid gap-4 md:grid-cols-2">
            ${field({ id: 'tc-pic', name: 'pic_name', label: 'Nama', control: textInput({ id: 'tc-pic', value: s.pic_name, maxLength: TEXT_MAX, icon: 'user-round', placeholder: 'Contoh: Dimas Pratama', attributes: { 'data-bind': 'pic_name' } }) })}
            ${field({ id: 'tc-phone', name: 'pic_phone', label: 'No. Kontak', control: textInput({ id: 'tc-phone', value: s.pic_phone, inputMode: 'tel', icon: 'phone', placeholder: 'Contoh: 0812-3456-7890', attributes: { 'data-bind': 'pic_phone' } }) })}
          </div>
        </div>`,
      })}
    </div>
    <div class="space-y-4">
      <div data-summary>${summaryCard(s, number)}</div>
      <div class="rounded-(--radius-card) border border-sky-100 bg-sky-50 p-4 text-sm text-slate-700">
        <p class="mb-2 flex items-center gap-2 font-semibold text-slate-900">${icon('info', { size: 'sm' })}Informasi</p>
        <ul class="list-disc space-y-1.5 pl-5">
          <li>Pastikan data peminjam dan kegiatan sudah sesuai.</li>
          <li>Jatuh tempo menentukan batas pengembalian; lewat dari tanggal ini transaksi ditandai Terlambat.</li>
          <li>Inventaris dipilih pada langkah berikutnya.</li>
        </ul>
      </div>
    </div>
  </div>`;
}

function pickerRow(item, cart) {
  const v = item.variant;
  const inCart = cart.filter((c) => c.source.variant.id === v.id);
  const serialized = item.tracking_type === 'SERIALIZED';
  const usedLocations = new Set(inCart.map((c) => c.location_id));
  const canAddMore = !serialized && item.locations.some((l) => !usedLocations.has(l.location.id));
  let action;
  if (serialized) {
    action = button({ label: inCart.length ? 'Ubah Unit' : 'Pilih Unit', size: 'sm', variant: inCart.length ? 'secondary' : 'outline', icon: inCart.length ? 'pencil' : 'plus', attributes: { 'data-action': 'pick-units', 'data-variant': v.id } });
  } else if (inCart.length && !canAddMore) {
    action = `<span class="inline-flex items-center gap-1 text-sm font-medium text-emerald-700">${icon('check', { size: 'sm' })}Ditambahkan</span>`;
  } else {
    action = button({ label: inCart.length ? 'Lokasi lain' : 'Tambah', size: 'sm', variant: 'outline', icon: 'plus', attributes: { 'data-action': 'add-item', 'data-variant': v.id } });
  }
  const spec = variantSpecText(v);
  return `<li class="flex flex-col gap-3 py-3 sm:flex-row sm:items-center" data-picker-row="${escapeHtml(v.id)}">
    <div class="flex min-w-0 flex-1 items-start gap-3">
      ${inCart.length ? `<span class="mt-0.5 text-emerald-600">${icon('circle-check', { size: 'md' })}</span>` : `<span class="mt-0.5 text-slate-300">${icon('package', { size: 'md' })}</span>`}
      <div class="min-w-0">
        <p class="font-semibold text-slate-900">${escapeHtml(v.name)} <span class="font-medium text-slate-500">· ${escapeHtml(v.variant_code)}</span></p>
        ${spec === '-' ? '' : `<p class="truncate text-sm text-slate-600">${escapeHtml(spec)}</p>`}
        <div class="mt-1">${trackingBadge(item.tracking_type, 'sm')}</div>
      </div>
    </div>
    <div class="flex items-center justify-between gap-3 sm:justify-end">
      <span class="rounded-md bg-emerald-50 px-2 py-1 text-sm font-semibold whitespace-nowrap text-emerald-700">${formatNumber(item.available)} ${escapeHtml(uomOf(v))} tersedia</span>
      ${action}
    </div>
  </li>`;
}

function cartHtml(s) {
  const { kinds, units } = cartTotals(s.cart);
  const entries = s.cart
    .map((c, i) => {
      const v = c.source.variant;
      const spec = variantSpecText(v);
      const head = `<div class="flex items-start justify-between gap-2">
        <div class="min-w-0"><p class="font-semibold text-slate-900">${escapeHtml(v.name)}</p><p class="truncate text-xs text-slate-500">${escapeHtml(v.variant_code)}${spec === '-' ? '' : ` · ${escapeHtml(spec)}`}</p></div>
        ${button({ variant: 'ghost', size: 'sm', icon: 'trash-2', ariaLabel: `Hapus ${v.variant_code}`, attributes: { 'data-action': 'remove-item', 'data-key': c.key } })}
      </div>`;
      if (c.source.tracking_type === 'SERIALIZED') {
        return `<li class="py-3" data-cart-key="${c.key}">${head}
          <div data-field="items[${i}].unit_ids">
            <div class="mt-2 flex flex-wrap gap-1.5">${c.unit_ids
              .map((id) => {
                const u = c.source.units.find((x) => x.id === id);
                return `<span class="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">${escapeHtml(u?.inventory_code ?? id)}</span>`;
              })
              .join('')}</div>
            <div class="mt-2 flex items-center justify-between"><span class="text-sm text-slate-700">${c.unit_ids.length} unit</span>${button({ label: 'Ubah unit', size: 'sm', variant: 'ghost', icon: 'pencil', attributes: { 'data-action': 'pick-units', 'data-variant': v.id } })}</div>
            <p class="mt-1 hidden text-xs text-red-600" data-error-for="items[${i}].unit_ids"></p>
          </div>
        </li>`;
      }
      const used = new Set(s.cart.filter((x) => x !== c && x.source.variant.id === v.id).map((x) => x.location_id));
      const locOptions = c.source.locations.filter((l) => !used.has(l.location.id)).map((l) => ({ value: l.location.id, label: `${l.location.name} (${l.available})` }));
      const max = availableAt(c);
      return `<li class="py-3" data-cart-key="${c.key}">${head}
        <div class="mt-2 grid grid-cols-[minmax(0,1fr)_8.5rem] items-start gap-2">
          ${field({ id: `tc-${c.key}-loc`, name: `items[${i}].location_id`, control: select({ id: `tc-${c.key}-loc`, size: 'sm', options: locOptions, value: c.location_id, attributes: { 'data-cart-loc': c.key, 'aria-label': 'Lokasi asal' } }) })}
          ${field({
            id: `tc-${c.key}-qty`,
            name: `items[${i}].quantity`,
            control: `<div class="flex h-10 items-center rounded-lg border border-slate-200 bg-white">
              <button type="button" class="flex h-full w-8 items-center justify-center text-slate-600 hover:bg-slate-50" data-action="qty-dec" data-key="${c.key}" aria-label="Kurangi">${icon('minus', { size: 'sm' })}</button>
              <input id="tc-${c.key}-qty" type="number" inputmode="numeric" min="1" max="${max}" step="1" value="${escapeHtml(c.quantity)}" class="h-full w-full min-w-0 border-0 bg-transparent text-center text-sm focus:outline-none" data-cart-qty="${c.key}" aria-label="Jumlah (maks ${max})">
              <button type="button" class="flex h-full w-8 items-center justify-center text-slate-600 hover:bg-slate-50" data-action="qty-inc" data-key="${c.key}" aria-label="Tambah">${icon('plus', { size: 'sm' })}</button>
            </div>`,
          })}
        </div>
        <p class="text-xs text-slate-500">Maks. ${formatNumber(max)} ${escapeHtml(uomOf(v))} di lokasi ini</p>
      </li>`;
    })
    .join('');
  return card({
    title: `Daftar Inventaris Dipilih (${s.cart.length})`,
    icon: 'shopping-cart',
    body: `${s.cart.length ? `<ul class="-mt-2 divide-y divide-slate-100">${entries}</ul>` : '<p class="text-sm text-slate-500">Belum ada inventaris dipilih. Klik "Tambah" atau "Pilih Unit" pada daftar.</p>'}
      <p class="mt-2 hidden text-sm text-red-600" data-error-for="items"></p>
      <div class="mt-3 flex items-center justify-between rounded-lg bg-primary-50 px-3 py-3 text-sm font-semibold text-slate-900"><span class="flex items-center gap-2">${icon('layers', { size: 'sm' })}Total Item</span><span data-cart-total>${kinds} jenis / ${units} unit</span></div>`,
  });
}

function stepTwo(s, m) {
  return `<div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
    <div class="min-w-0 space-y-4">
      <section class="${CARD_CLASS} min-w-0">
        <div class="px-4 pt-4 sm:px-5 sm:pt-5">
          <h2 class="flex items-center gap-2.5 text-base font-semibold text-slate-900">${icon('layers', { size: 'md' })}Pilih Inventaris</h2>
          <p class="mt-0.5 text-sm text-slate-500">Hanya inventaris aktif dengan stok/unit Tersedia yang dapat dipilih.</p>
          <div class="mt-4 grid gap-2 md:grid-cols-[minmax(0,1fr)_11rem_11rem]">
            ${searchInput({ id: 'tc-picker-search', value: m.picker.search, placeholder: 'Cari nama, kode, atau varian…' })}
            ${select({ id: 'tc-picker-cat', placeholder: 'Semua Kategori', options: m.categories.map((c) => ({ value: c.id, label: c.name })), value: m.picker.category, attributes: { 'aria-label': 'Filter kategori', 'data-picker-filter': 'category' } })}
            ${select({ id: 'tc-picker-tracking', placeholder: 'Semua Tipe', options: [{ value: 'SERIALIZED', label: 'Serialized' }, { value: 'NON_SERIALIZED', label: 'Non-Serialized' }], value: m.picker.tracking, attributes: { 'aria-label': 'Filter tipe tracking', 'data-picker-filter': 'tracking' } })}
          </div>
        </div>
        <div class="px-4 sm:px-5" data-picker-body>${skeletonRows({ rows: 4 })}</div>
        <div class="border-t border-slate-100 p-4" data-picker-footer></div>
      </section>
      <div class="rounded-(--radius-card) border border-primary-100 bg-primary-50 p-4 text-sm text-slate-700">
        <p class="mb-2 font-semibold text-slate-900">Keterangan Tipe Tracking</p>
        <p class="flex items-start gap-2">${trackingBadge('SERIALIZED', 'sm')}<span>Pilih unit yang keluar (kode unit tercatat).</span></p>
        <p class="mt-2 flex items-start gap-2">${trackingBadge('NON_SERIALIZED', 'sm')}<span>Pilih lokasi asal dan jumlah; saat kembali, barang kembali ke lokasi asal.</span></p>
      </div>
    </div>
    <div class="space-y-4" data-cart>${cartHtml(s)}</div>
  </div>`;
}

function stepThree(s, number) {
  const duration = durationText(s.transaction_date, s.due_date);
  const info = `<div class="grid gap-x-8 md:grid-cols-2">
    ${summaryRows([
      ['file-text', 'No. Transaksi', `${escapeHtml(number)} <span class="text-xs text-slate-500">(perkiraan)</span>`],
      ['arrow-left-right', 'Jenis', escapeHtml(TYPE_LABEL[s.type])],
      ['user-round', 'Peminjam', escapeHtml(s.borrower_name)],
      ['users', 'Tipe Peminjam', escapeHtml(BORROWER_TYPE_LABEL[s.borrower_type])],
      ['clipboard-check', 'Penanggung Jawab', escapeHtml([s.pic_name, s.pic_phone].filter((x) => x.trim()).join(' · '))],
    ])}
    ${summaryRows([
      ['mountain', 'Kegiatan', escapeHtml(s.activity)],
      ['map-pin', 'Lokasi Kegiatan', escapeHtml(s.activity_location)],
      ['calendar', 'Tanggal', escapeHtml(formatDate(s.transaction_date))],
      ['calendar-clock', 'Jatuh Tempo', `${escapeHtml(formatDate(s.due_date))}${duration ? ` <span class="text-xs text-slate-500">(${escapeHtml(duration)})</span>` : ''}`],
      ['file-text', 'Catatan', escapeHtml(s.notes)],
    ])}
  </div>`;
  const rows = s.cart
    .map((c, i) => {
      const v = c.source.variant;
      const serialized = c.source.tracking_type === 'SERIALIZED';
      const where = serialized
        ? `Unit: ${c.unit_ids.map((id) => c.source.units.find((u) => u.id === id)?.inventory_code ?? id).join(', ')}`
        : `Dari: ${c.source.locations.find((l) => l.location.id === c.location_id)?.location.name ?? '-'}`;
      return `<tr>
        <td class="px-4 py-3 text-slate-500">${i + 1}</td>
        <td class="px-4 py-3"><p class="font-semibold text-slate-900">${escapeHtml(v.name)}</p><p class="text-xs text-slate-500">${escapeHtml(v.variant_code)}</p></td>
        <td class="px-4 py-3 text-slate-700">${escapeHtml(variantSpecText(v))}</td>
        <td class="px-4 py-3">${trackingBadge(c.source.tracking_type, 'sm')}</td>
        <td class="px-4 py-3 text-right"><p class="font-semibold text-slate-900">${formatNumber(entryQty(c))} ${escapeHtml(uomOf(v))}</p><p class="text-xs text-slate-500">${escapeHtml(where)}</p></td>
      </tr>`;
    })
    .join('');
  const { kinds, units } = cartTotals(s.cart);
  // Ketersediaan per varian: total Tersedia saat ini → setelah transaksi disimpan.
  const byVariant = new Map();
  s.cart.forEach((c) => {
    const id = c.source.variant.id;
    const cur = byVariant.get(id) ?? { source: c.source, out: 0 };
    cur.out += entryQty(c);
    byVariant.set(id, cur);
  });
  const stockRows = [...byVariant.values()]
    .map(
      ({ source, out }) => `<li class="flex items-center justify-between gap-3 py-2.5">
        <span class="min-w-0 truncate text-slate-700">${escapeHtml(source.variant.name)} <span class="text-xs text-slate-500">${escapeHtml(source.variant.variant_code)}</span></span>
        <span class="flex shrink-0 items-center gap-2"><span class="rounded-md bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">${source.available}</span>${icon('arrow-right', { size: 'sm', className: 'text-slate-400' })}<span class="rounded-md bg-primary-50 px-2 py-0.5 font-semibold text-primary-700">${source.available - out}</span></span>
      </li>`,
    )
    .join('');
  return `<div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
    <div class="min-w-0 space-y-4">
      ${card({ title: 'Informasi Transaksi', icon: 'info', actions: button({ label: 'Edit', size: 'sm', icon: 'pencil', variant: 'secondary', attributes: { 'data-action': 'goto-step', 'data-step': 0 } }), body: info })}
      ${card({
        title: 'Daftar Inventaris',
        icon: 'layers',
        padded: false,
        actions: button({ label: 'Edit', size: 'sm', icon: 'pencil', variant: 'secondary', attributes: { 'data-action': 'goto-step', 'data-step': 1 } }),
        body: `<div class="mt-3 overflow-x-auto"><table class="w-full min-w-[620px] text-sm"><thead class="bg-slate-50 text-left text-xs font-semibold text-slate-600"><tr><th class="px-4 py-3">No.</th><th class="px-4 py-3">Inventaris</th><th class="px-4 py-3">Varian / Spesifikasi</th><th class="px-4 py-3">Tipe</th><th class="px-4 py-3 text-right">Jumlah</th></tr></thead><tbody class="divide-y divide-slate-100">${rows}</tbody></table></div>
          <div class="m-4 flex items-center justify-between rounded-lg bg-primary-50 px-4 py-3 font-semibold text-slate-900"><span class="flex items-center gap-2">${icon('layers', { size: 'sm' })}Total</span><span>${kinds} jenis / ${units} unit</span></div>`,
      })}
    </div>
    <div class="space-y-4">
      ${card({ title: 'Ketersediaan Stok', subtitle: 'Stok Tersedia saat ini → setelah disimpan.', icon: 'package', body: `<ul class="-mt-2 divide-y divide-slate-100 text-sm">${stockRows}</ul>` })}
      <div class="rounded-(--radius-card) border border-sky-100 bg-sky-50 p-4 text-sm text-slate-700">
        <p class="mb-2 font-semibold text-slate-900">Setelah disimpan</p>
        <ul class="space-y-2">
          <li class="flex gap-2">${icon('circle-check', { size: 'sm', className: 'mt-0.5 text-emerald-600' })}<span>Stok/unit pindah ke kelompok "${s.type === 'USAGE' ? 'Penggunaan' : 'Peminjaman'}".</span></li>
          <li class="flex gap-2">${icon('circle-check', { size: 'sm', className: 'mt-0.5 text-emerald-600' })}<span>Nomor transaksi dibuat otomatis oleh sistem.</span></li>
          <li class="flex gap-2">${icon('circle-check', { size: 'sm', className: 'mt-0.5 text-emerald-600' })}<span>Pengembalian dilakukan sekaligus untuk semua inventaris.</span></li>
        </ul>
      </div>
    </div>
  </div>`;
}

/* ---------- dialog pilih unit (Serialized, D-068) ---------- */

function openUnitPicker(source, selectedIds) {
  return new Promise((resolve) => {
    let result = null;
    const body = `<p class="mb-3 text-sm text-slate-600">${escapeHtml(source.variant.name)} · ${escapeHtml(source.variant.variant_code)} — centang unit yang keluar.</p>
      <div class="mb-2 flex items-center justify-between text-sm"><span data-unit-count>${selectedIds.length} unit dipilih</span>${button({ label: 'Pilih semua', size: 'sm', variant: 'ghost', attributes: { 'data-select-all-units': '' } })}</div>
      <ul class="divide-y divide-slate-100 rounded-lg border border-slate-200">${source.units
        .map(
          (u) => `<li class="px-3 py-1.5">${checkbox({
            name: 'unit_pick',
            value: u.id,
            label: `${u.inventory_code}${u.serial_number ? ` · SN ${u.serial_number}` : ''} · ${u.location.name}`,
            checked: selectedIds.includes(u.id),
          })}</li>`,
        )
        .join('')}</ul>`;
    const modal = openModal({
      title: 'Pilih Unit',
      size: 'md',
      body,
      footer: `${button({ label: 'Batal', variant: 'secondary', attributes: { 'data-overlay-close': '' } })}${button({ label: 'Simpan Pilihan', variant: 'primary', icon: 'check', attributes: { 'data-save-units': '' } })}`,
      onClose: () => resolve(result),
    });
    const boxes = () => qsa('input[name="unit_pick"]', modal.el);
    const refresh = () => (qs('[data-unit-count]', modal.el).textContent = `${boxes().filter((b) => b.checked).length} unit dipilih`);
    modal.el.addEventListener('change', refresh);
    qs('[data-select-all-units]', modal.el).addEventListener('click', () => {
      boxes().forEach((b) => (b.checked = true));
      refresh();
    });
    qs('[data-save-units]', modal.el).addEventListener('click', () => {
      result = boxes().filter((b) => b.checked).map((b) => b.value);
      modal.close();
    });
  });
}

/* ---------- controller ---------- */

function createController(root, ctx) {
  let s = initialState();
  let initialSnapshot = JSON.stringify(s);
  let number = '';
  let submitting = false;
  const m = { categories: [], picker: { search: '', category: '', tracking: '', page: 1 }, pickerRes: null, sources: new Map() };
  const el = (sel) => qs(sel, root);

  async function refreshNumber() {
    const res = await transaksiService.nextNumber(s.type, s.transaction_date);
    number = res.success ? res.data.transaction_number : '';
    const input = el('#tc-number');
    if (input) input.value = number;
    refreshSummary();
  }

  function shell() {
    root.innerHTML = `${pageHeader({ title: 'Tambah Transaksi', subtitle: 'Catat peminjaman atau penggunaan inventaris untuk kegiatan YAPALA.', backHref: `#${BASE}`, backLabel: 'Kembali ke daftar' })}
      <div data-stepper class="mb-5"></div>
      <form data-create-form novalidate>
        <div data-step-body></div>
        <div class="sticky bottom-0 z-10 -mx-4 mt-6 flex items-center justify-between gap-2 border-t border-slate-200 bg-surface-app px-4 py-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8" data-footer></div>
      </form>`;
    renderStep();
  }

  function renderStep() {
    el('[data-stepper]').innerHTML = stepper({ steps: STEPS, current: s.step });
    el('[data-step-body]').innerHTML = s.step === 0 ? stepOne(s, number) : s.step === 1 ? stepTwo(s, m) : stepThree(s, number);
    el('[data-footer]').innerHTML = `${button({ label: 'Batal', variant: 'secondary', attributes: { 'data-action': 'cancel' } })}
      <div class="flex gap-2">
        ${button({ icon: 'arrow-left', variant: 'secondary', ariaLabel: 'Sebelumnya', disabled: s.step === 0, className: 'sm:hidden', attributes: { 'data-action': 'prev' } })}
        <span class="hidden sm:inline-flex">${button({ label: 'Sebelumnya', icon: 'arrow-left', variant: 'secondary', disabled: s.step === 0, attributes: { 'data-action': 'prev' } })}</span>
        ${s.step < 2 ? button({ label: 'Lanjutkan', iconRight: 'arrow-right', variant: 'primary', type: 'submit' }) : button({ label: 'Simpan Transaksi', icon: 'save', variant: 'primary', type: 'submit' })}
      </div>`;
    if (s.step === 1) loadPicker();
  }

  function refreshSummary() {
    const target = el('[data-summary]');
    if (target) target.innerHTML = summaryCard(s, number);
  }

  function renderCart() {
    const target = el('[data-cart]');
    if (target) target.innerHTML = cartHtml(s);
    renderPickerList();
  }

  async function loadPicker() {
    const body = el('[data-picker-body]');
    if (!body) return;
    body.innerHTML = skeletonRows({ rows: 4 });
    const p = m.picker;
    const filters = {};
    if (p.category) filters.category_id = p.category;
    if (p.tracking) filters.tracking_type = [p.tracking];
    const res = await transaksiService.availableItems({ page: p.page, page_size: 10, search: p.search, filters });
    m.pickerRes = res;
    if (res.success) res.data.forEach((item) => m.sources.set(item.variant.id, item));
    renderPickerList();
  }

  function renderPickerList() {
    const body = el('[data-picker-body]');
    const footer = el('[data-picker-footer]');
    const res = m.pickerRes;
    if (!body || !res) return;
    if (!res.success) {
      body.innerHTML = errorState({ compact: true, message: res.message, retryAction: 'picker-retry' });
      footer.innerHTML = '';
      return;
    }
    body.innerHTML = res.data.length
      ? `<ul class="divide-y divide-slate-100">${res.data.map((item) => pickerRow(item, s.cart)).join('')}</ul>`
      : emptyState({ compact: true, icon: 'search-x', title: 'Inventaris tidak ditemukan', message: 'Tidak ada inventaris aktif dengan stok tersedia yang cocok.' });
    footer.innerHTML = res.data.length ? pagination({ meta: res.meta }) : '';
  }

  function buildPayload() {
    return {
      type: s.type,
      borrower_name: s.borrower_name.trim(),
      borrower_type: s.borrower_type,
      activity: s.activity.trim(),
      activity_location: s.activity_location.trim() || null,
      transaction_date: s.transaction_date,
      due_date: s.due_date,
      notes: s.notes.trim() || null,
      pic_name: s.pic_name.trim() || null,
      pic_phone: s.pic_phone.trim() || null,
      items: s.cart.map((c) =>
        c.source.tracking_type === 'SERIALIZED'
          ? { variant_id: c.source.variant.id, unit_ids: [...c.unit_ids] }
          : { variant_id: c.source.variant.id, location_id: c.location_id, quantity: parseInteger(c.quantity) },
      ),
    };
  }

  /** Validasi langkah + batas stok yang diketahui di UI (backend tetap memeriksa ulang). */
  function errorsForStep(step) {
    if (step === 0) return validateTransactionInfo(buildPayload());
    if (step === 1) {
      const errors = validateTransactionItems(buildPayload().items);
      s.cart.forEach((c, i) => {
        if (c.source.tracking_type !== 'SERIALIZED' && parseInteger(c.quantity) > availableAt(c)) {
          errors.push({ field: `items[${i}].quantity`, message: `Maksimal ${availableAt(c)}.` });
        }
      });
      return errors;
    }
    return [];
  }

  function showErrors(errors) {
    const form = el('[data-create-form]');
    const unmatched = applyFieldErrors(form, errors);
    unmatched.forEach((u) => {
      const target = form.querySelector(`[data-error-for="${CSS.escape(u.field)}"]`);
      if (target) {
        target.textContent = u.message;
        target.classList.remove('hidden');
      }
    });
    const rest = unmatched.filter((u) => !form.querySelector(`[data-error-for="${CSS.escape(u.field)}"]`));
    toast.error(rest.length ? rest.map((u) => u.message).join(' ') : 'Periksa kembali isian yang ditandai.', 'Data belum lengkap');
    form.querySelector('[aria-invalid="true"], [data-error-for]:not(.hidden)')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  async function submit(btn) {
    if (submitting) return;
    submitting = true;
    setButtonLoading(btn, true, 'Menyimpan…');
    const res = await transaksiService.create(buildPayload());
    setButtonLoading(btn, false);
    submitting = false;
    if (res.success) {
      initialSnapshot = JSON.stringify(s);
      toast.success(res.message, 'Transaksi disimpan');
      ctx.router.navigate(`${BASE}/detail`, { id: res.data.id });
      return;
    }
    if (res.code === 'VALIDATION_ERROR') {
      s.step = res.errors.some((e) => e.field.startsWith('items')) ? 1 : 0;
      // Ketersediaan bisa berubah → muat ulang daftar pilihan.
      m.sources.clear();
      renderStep();
      showErrors(res.errors);
      return;
    }
    toast.error(res.message, 'Gagal menyimpan');
  }

  function addItem(variantId) {
    const source = m.sources.get(variantId);
    if (!source) return;
    const used = new Set(s.cart.filter((c) => c.source.variant.id === variantId).map((c) => c.location_id));
    const loc = source.locations.find((l) => !used.has(l.location.id));
    if (!loc) return;
    s.cart.push({ key: newKey(), source, location_id: loc.location.id, quantity: '1', unit_ids: [] });
    renderCart();
  }

  async function pickUnits(variantId) {
    const source = m.sources.get(variantId);
    if (!source) return;
    const existing = s.cart.find((c) => c.source.variant.id === variantId);
    const ids = await openUnitPicker(source, existing?.unit_ids ?? []);
    if (ids === null) return;
    if (existing && ids.length === 0) s.cart = s.cart.filter((c) => c !== existing);
    else if (existing) existing.unit_ids = ids;
    else if (ids.length) s.cart.push({ key: newKey(), source, location_id: null, quantity: '', unit_ids: ids });
    renderCart();
  }

  const pushSearch = debounce((v) => {
    m.picker.search = v.trim();
    m.picker.page = 1;
    loadPicker();
  }, 300);

  const offs = [
    on(root, 'input', '[data-bind]', (_e, input) => {
      s[input.dataset.bind] = input.value;
      refreshSummary();
    }),
    on(root, 'change', '[data-bind]', (_e, input) => {
      s[input.dataset.bind] = input.value;
      if (input.dataset.bind === 'transaction_date') {
        el('#tc-due')?.setAttribute('min', input.value);
        refreshNumber();
      }
      if (input.dataset.bind === 'transaction_date' || input.dataset.bind === 'due_date') {
        const hint = root.querySelector('[data-hint-for="due_date"]');
        if (hint) hint.textContent = durationText(s.transaction_date, s.due_date) ? `Durasi ${durationText(s.transaction_date, s.due_date)}` : '';
      }
      refreshSummary();
    }),
    on(root, 'change', 'input[name="trx_type"]', (_e, input) => {
      s.type = input.value;
      refreshNumber();
    }),
    on(root, 'input', '#tc-picker-search', (e) => pushSearch(e.target.value)),
    on(root, 'change', '[data-picker-filter]', (e) => {
      m.picker[e.target.dataset.pickerFilter] = e.target.value;
      m.picker.page = 1;
      loadPicker();
    }),
    on(root, 'change', '[data-cart-loc]', (e) => {
      const c = s.cart.find((x) => x.key === e.target.dataset.cartLoc);
      if (c) c.location_id = e.target.value;
      renderCart();
    }),
    on(root, 'input', '[data-cart-qty]', (e) => {
      const c = s.cart.find((x) => x.key === e.target.dataset.cartQty);
      if (c) c.quantity = e.target.value;
      const total = el('[data-cart-total]');
      if (total) total.textContent = `${cartTotals(s.cart).kinds} jenis / ${cartTotals(s.cart).units} unit`;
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
      } else submit(btn);
    }),
    on(root, 'click', '[data-action]', async (e, t) => {
      if (t.matches('select, input')) return;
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
          if (JSON.stringify(s) === initialSnapshot || (await confirmDialog({ title: 'Batalkan transaksi?', message: 'Data yang sudah diisi akan hilang.', confirmLabel: 'Ya, Batalkan', tone: 'danger' }))) {
            initialSnapshot = JSON.stringify(s);
            ctx.router.navigate(BASE);
          }
          break;
        case 'add-item':
          addItem(t.dataset.variant);
          break;
        case 'pick-units':
          await pickUnits(t.dataset.variant);
          break;
        case 'remove-item':
          s.cart = s.cart.filter((c) => c.key !== t.dataset.key);
          renderCart();
          break;
        case 'qty-inc':
        case 'qty-dec': {
          const c = s.cart.find((x) => x.key === t.dataset.key);
          if (!c) break;
          const cur = parseInteger(c.quantity) || 0;
          const next = t.dataset.action === 'qty-inc' ? Math.min(availableAt(c), cur + 1) : Math.max(1, cur - 1);
          c.quantity = String(next);
          renderCart();
          break;
        }
        case 'page': {
          const page = Number(t.dataset.page);
          if (page >= 1 && el('[data-picker-footer]')?.contains(t)) {
            m.picker.page = page;
            loadPicker();
          }
          break;
        }
        case 'picker-retry':
          loadPicker();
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
    const [catRes, numRes] = await Promise.all([masterDataService.categories(), transaksiService.nextNumber(s.type, s.transaction_date)]);
    const failed = [catRes, numRes].find((r) => !r.success);
    if (failed) {
      root.innerHTML = `${pageHeader({ title: 'Tambah Transaksi', backHref: `#${BASE}` })}<div class="${CARD_CLASS}">${errorState({ message: failed.message, retryAction: 'retry' })}</div>`;
      return;
    }
    m.categories = catRes.data;
    number = numRes.data.transaction_number;
    initialSnapshot = JSON.stringify(s);
    shell();
  }

  start();

  return {
    destroy() {
      pushSearch.cancel();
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

