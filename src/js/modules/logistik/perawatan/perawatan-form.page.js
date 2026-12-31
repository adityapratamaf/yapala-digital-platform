/**
 * Tambah / Edit Perawatan – wizard 3 langkah (module-logistik.md §6.0; D-080, D-082, D-085 s.d. D-092, D-095):
 *   1. Informasi Perawatan (status awal, jenis, nama, prioritas, tanggal, pelaksana, PJ, biaya)
 *   2. Pilih Peralatan (manual atau "Berdasarkan Kategori"; Serialized per unit, Non-Serialized lokasi + kelompok + jumlah)
 *   3. Rencana & Konfirmasi (rencana tindakan, perawatan berikutnya, ringkasan)
 * Route:
 *   #/logistik/perawatan/tambah[?variant_id=VAR-0001 | ?from_transaction=TRX-00001 | ?from_maintenance=MNT-00001]
 *   #/logistik/perawatan/edit?id=MNT-00001  (Terjadwal: info + barang; Berjalan: info saja – D-090)
 * Referensi UI: ui/module-logistik/perawatan/ (Maintenance Planning, Equipment Care Selection, Details and Action Plan).
 */
import { escapeHtml, on, qs, qsa } from '../../../core/dom.js';
import { icon } from '../../../core/icons.js';
import { debounce, formatDate, formatNumber, toIsoDate } from '../../../core/utils.js';
import { button, setButtonLoading } from '../../../components/button.js';
import { card, CARD_CLASS } from '../../../components/card.js';
import { applyFieldErrors, checkbox, dateInput, field, radioCard, searchInput, select, textarea, textInput } from '../../../components/form.js';
import { segmented, stepper } from '../../../components/navigation.js';
import { confirmDialog, openModal } from '../../../components/overlay.js';
import { pageHeader } from '../../../components/page-header.js';
import { pagination } from '../../../components/pagination.js';
import { emptyState, errorState, loadingState, notFoundState, skeletonRows } from '../../../components/states.js';
import { toast } from '../../../components/toast.js';
import { masterDataService } from '../../../services/logistik/master-data.service.js';
import { perawatanService } from '../../../services/logistik/perawatan.service.js';
import { transaksiService } from '../../../services/logistik/transaksi.service.js';
import { NOTES_MAX, TEXT_MAX, validateMaintenanceInfo, validateMaintenanceItems } from '../../../services/logistik/perawatan.validation.js';
import { parseInteger } from '../inventaris/inventaris-form-utils.js';
import { trackingBadge, variantSpecText } from '../inventaris/inventaris-ui.js';
import { summaryRows, uomOf } from '../transaksi/transaksi-ui.js';
import { ACTION_LABEL, ACTION_OPTIONS, BASE, costText, detailHref, PRIORITY_LABEL, PRIORITY_OPTIONS, RESULT_LABEL, SOURCE_LABEL, sourceBadge, STATUS_LABEL, TYPE_LABEL, TYPE_OPTIONS } from './perawatan-ui.js';

const STEPS = [
  { title: 'Informasi Perawatan', description: 'Jenis, jadwal, dan pelaksana' },
  { title: 'Pilih Peralatan', description: 'Barang yang akan dirawat' },
  { title: 'Rencana & Konfirmasi', description: 'Rencana tindakan dan simpan' },
];
const SOURCES = ['AVAILABLE', 'MAINTENANCE', 'QUARANTINE'];

let keySeq = 0;
const newKey = () => `m${++keySeq}`;

function initialState() {
  const today = toIsoDate(new Date());
  return {
    step: 0,
    status: 'SCHEDULED',
    maintenance_type: '',
    name: '',
    priority: 'NORMAL',
    scheduled_date: today,
    target_date: '',
    description: '',
    executor_name: '',
    pic_name: '',
    pic_phone: '',
    work_location: '',
    cost: '',
    plan_notes: '',
    next_maintenance_date: '',
    source_transaction_id: '',
    // { key, variant, tracking_type, source (item available_items | null), location_id, stock_source, quantity, unit_ids, units: {id: info}, planned_action }
    cart: [],
  };
}

/* ---------- helper keranjang ---------- */

function maxFor(entry) {
  const loc = entry.source?.locations.find((l) => l.location.id === entry.location_id);
  return loc ? loc[entry.stock_source] ?? 0 : null;
}

function entryQty(entry) {
  return entry.tracking_type === 'SERIALIZED' ? entry.unit_ids.length : parseInteger(entry.quantity) || 0;
}

function cartTotals(cart) {
  return { kinds: new Set(cart.map((c) => c.variant.id)).size, units: cart.reduce((s, c) => s + entryQty(c), 0) };
}

function unitInfoFromSource(source) {
  return Object.fromEntries((source?.units ?? []).map((u) => [u.id, u]));
}

/** Entri default untuk satu varian: Serialized semua unit, Non-Serialized semua stok per lokasi × kelompok (D-089). */
function entriesForSource(source, { allUnits = false } = {}) {
  if (source.tracking_type === 'SERIALIZED') {
    return [{ key: newKey(), variant: source.variant, tracking_type: source.tracking_type, source, location_id: null, stock_source: null, quantity: '', unit_ids: allUnits ? source.units.map((u) => u.id) : [], units: unitInfoFromSource(source), planned_action: '' }];
  }
  const out = [];
  source.locations.forEach((l) =>
    SOURCES.forEach((k) => {
      if (l[k] > 0) out.push({ key: newKey(), variant: source.variant, tracking_type: source.tracking_type, source, location_id: l.location.id, stock_source: k, quantity: String(l[k]), unit_ids: [], units: {}, planned_action: '' });
    }),
  );
  return out;
}

const locationName = (entry) => entry.source?.locations.find((l) => l.location.id === entry.location_id)?.location.name ?? entry.location_name ?? '-';

/* ---------- render langkah ---------- */

function summaryCard(s, number) {
  return card({
    title: 'Ringkasan Perawatan',
    icon: 'file-text',
    body: summaryRows([
      ['file-text', 'No. Perawatan', `${escapeHtml(number || '-')}${number ? ' <span class="text-xs text-slate-500">(perkiraan)</span>' : ''}`],
      ['circle-check', 'Status Awal', escapeHtml(STATUS_LABEL[s.status])],
      ['wrench', 'Jenis', escapeHtml(TYPE_LABEL[s.maintenance_type] ?? '')],
      ['clipboard-list', 'Nama', escapeHtml(s.name)],
      ['flag', 'Prioritas', escapeHtml(PRIORITY_LABEL[s.priority] ?? '')],
      ['calendar', 'Tanggal', escapeHtml(formatDate(s.scheduled_date))],
      ['calendar-clock', 'Target Selesai', escapeHtml(s.target_date ? formatDate(s.target_date) : '')],
      ['user-round', 'Pelaksana', escapeHtml(s.executor_name)],
    ]),
  });
}

function stepOne(s, number, mode) {
  const lockedDate = mode.edit && mode.status !== 'SCHEDULED';
  const statusCard = mode.edit
    ? ''
    : card({
        title: 'Status Awal',
        subtitle: 'Terjadwal: stok belum berpindah. Berjalan: stok Tersedia langsung pindah ke kelompok Perawatan.',
        icon: 'circle-check',
        body: `<div class="grid gap-3 md:grid-cols-2" data-field="status">
          ${radioCard({ name: 'mnt_status', value: 'SCHEDULED', title: 'Terjadwal', description: 'Dikerjakan nanti; mulai lewat tombol "Mulai" di detail.', icon: 'calendar', checked: s.status === 'SCHEDULED' })}
          ${radioCard({ name: 'mnt_status', value: 'IN_PROGRESS', title: 'Berjalan', description: 'Dikerjakan sekarang (tanggal tidak boleh di masa depan).', icon: 'play', checked: s.status === 'IN_PROGRESS' })}
          <p class="hidden text-xs text-red-600 md:col-span-2" data-error-for="status"></p>
        </div>`,
      });
  return `<div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
    <div class="min-w-0 space-y-4">
      ${statusCard}
      ${card({
        title: 'Informasi Perawatan',
        subtitle: 'Lengkapi jenis, jadwal, dan pelaksana perawatan.',
        icon: 'clipboard-list',
        body: `<div class="grid gap-4 md:grid-cols-3">
          ${field({ id: 'mf-number', name: 'maintenance_number', label: 'No. Perawatan', hint: mode.edit ? 'Nomor tidak berubah.' : 'Dibuat sistem saat disimpan.', control: textInput({ id: 'mf-number', value: number, readOnly: true, trailing: icon('lock', { size: 'sm' }), attributes: { 'aria-readonly': 'true' } }) })}
          ${field({ id: 'mf-type', name: 'maintenance_type', label: 'Jenis Perawatan', required: true, control: select({ id: 'mf-type', placeholder: 'Pilih jenis', options: TYPE_OPTIONS, value: s.maintenance_type, attributes: { 'data-bind': 'maintenance_type' } }) })}
          ${field({ id: 'mf-priority', name: 'priority', label: 'Prioritas', required: true, control: select({ id: 'mf-priority', options: PRIORITY_OPTIONS, value: s.priority, attributes: { 'data-bind': 'priority' } }) })}
        </div>
        <div class="mt-4 grid gap-4">
          ${field({ id: 'mf-name', name: 'name', label: 'Nama Perawatan', required: true, maxLength: TEXT_MAX, value: s.name, control: textInput({ id: 'mf-name', value: s.name, maxLength: TEXT_MAX, placeholder: 'Contoh: Pemeriksaan Rutin Carabiner', attributes: { 'data-bind': 'name' } }) })}
        </div>
        <div class="mt-4 grid gap-4 md:grid-cols-2">
          ${field({ id: 'mf-date', name: 'scheduled_date', label: 'Tanggal Perawatan', required: true, hint: lockedDate ? 'Tidak dapat diubah setelah perawatan dimulai.' : undefined, control: dateInput({ id: 'mf-date', value: s.scheduled_date, disabled: lockedDate, attributes: { 'data-bind': 'scheduled_date' } }) })}
          ${field({ id: 'mf-target', name: 'target_date', label: 'Target Selesai', optionalHint: true, control: dateInput({ id: 'mf-target', value: s.target_date, min: s.scheduled_date, attributes: { 'data-bind': 'target_date' } }) })}
          ${field({ id: 'mf-desc', name: 'description', label: 'Deskripsi', optionalHint: true, className: 'md:col-span-2', maxLength: NOTES_MAX, value: s.description, control: textarea({ id: 'mf-desc', value: s.description, rows: 2, maxLength: NOTES_MAX, placeholder: 'Tujuan atau lingkup perawatan', attributes: { 'data-bind': 'description' } }) })}
        </div>
        <h3 class="mt-6 mb-3 flex items-center gap-2 border-t border-slate-100 pt-5 text-sm font-semibold text-slate-800">${icon('users', { size: 'sm' })}Pelaksana & Penanggung Jawab</h3>
        <div class="grid gap-4 md:grid-cols-2">
          ${field({ id: 'mf-executor', name: 'executor_name', label: 'Pelaksana', required: true, maxLength: TEXT_MAX, value: s.executor_name, control: textInput({ id: 'mf-executor', value: s.executor_name, maxLength: TEXT_MAX, icon: 'hammer', placeholder: 'Contoh: Tim Logistik / nama bengkel', attributes: { 'data-bind': 'executor_name' } }) })}
          ${field({ id: 'mf-location', name: 'work_location', label: 'Lokasi Pelaksanaan', optionalHint: true, maxLength: TEXT_MAX, value: s.work_location, control: textInput({ id: 'mf-location', value: s.work_location, maxLength: TEXT_MAX, icon: 'map-pin', placeholder: 'Contoh: Gudang Logistik / bengkel luar', attributes: { 'data-bind': 'work_location' } }) })}
          ${field({ id: 'mf-pic', name: 'pic_name', label: 'Penanggung Jawab', required: true, maxLength: TEXT_MAX, value: s.pic_name, control: textInput({ id: 'mf-pic', value: s.pic_name, maxLength: TEXT_MAX, icon: 'user-round', placeholder: 'Contoh: Dimas Pratama', attributes: { 'data-bind': 'pic_name' } }) })}
          ${field({ id: 'mf-phone', name: 'pic_phone', label: 'No. Kontak', optionalHint: true, control: textInput({ id: 'mf-phone', value: s.pic_phone, inputMode: 'tel', icon: 'phone', placeholder: 'Contoh: 0812-3456-7890', attributes: { 'data-bind': 'pic_phone' } }) })}
          ${field({ id: 'mf-cost', name: 'cost', label: 'Biaya (Rp)', optionalHint: true, hint: 'Total biaya perawatan, dapat diisi/diubah saat selesai.', control: textInput({ id: 'mf-cost', value: s.cost, inputMode: 'numeric', icon: 'wallet', placeholder: 'Contoh: 50000', attributes: { 'data-bind': 'cost' } }) })}
        </div>`,
      })}
    </div>
    <div class="space-y-4">
      <div data-summary>${summaryCard(s, number)}</div>
      <div class="rounded-(--radius-card) border border-sky-100 bg-sky-50 p-4 text-sm text-slate-700">
        <p class="mb-2 flex items-center gap-2 font-semibold text-slate-900">${icon('info', { size: 'sm' })}Informasi</p>
        <ul class="list-disc space-y-1.5 pl-5">
          <li>Barang yang bisa dirawat: stok/unit Tersedia, Perawatan, atau Karantina.</li>
          <li>Hasil pemeriksaan dicatat saat menyelesaikan perawatan.</li>
          <li>Target selesai hanya pengingat di daftar; tidak ada notifikasi.</li>
        </ul>
      </div>
    </div>
  </div>`;
}

function lastText(last) {
  return last ? `${escapeHtml(last.maintenance_number)} · ${formatDate(last.completed_date)}` : 'Belum diperiksa';
}

function pickerRow(item, cart) {
  const v = item.variant;
  const inCart = cart.filter((c) => c.variant.id === v.id);
  const serialized = item.tracking_type === 'SERIALIZED';
  const used = new Set(inCart.map((c) => `${c.location_id}|${c.stock_source}`));
  const canAddMore = !serialized && item.locations.some((l) => SOURCES.some((k) => l[k] > 0 && !used.has(`${l.location.id}|${k}`)));
  let action;
  if (serialized) action = button({ label: inCart.length ? 'Ubah Unit' : 'Pilih Unit', size: 'sm', variant: inCart.length ? 'secondary' : 'outline', icon: inCart.length ? 'pencil' : 'plus', attributes: { 'data-action': 'pick-units', 'data-variant': v.id } });
  else if (inCart.length && !canAddMore) action = `<span class="inline-flex items-center gap-1 text-sm font-medium text-emerald-700">${icon('check', { size: 'sm' })}Ditambahkan</span>`;
  else action = button({ label: inCart.length ? 'Tambah lagi' : 'Tambah', size: 'sm', variant: 'outline', icon: 'plus', attributes: { 'data-action': 'add-item', 'data-variant': v.id } });
  const spec = variantSpecText(v);
  const groups = serialized
    ? SOURCES.map((k) => [k, item.units.filter((u) => u.availability === k).length])
    : SOURCES.map((k) => [k, item.locations.reduce((s, l) => s + l[k], 0)]);
  return `<li class="flex flex-col gap-3 py-3 sm:flex-row sm:items-center" data-picker-row="${escapeHtml(v.id)}">
    <div class="flex min-w-0 flex-1 items-start gap-3">
      ${inCart.length ? `<span class="mt-0.5 text-emerald-600">${icon('circle-check', { size: 'md' })}</span>` : `<span class="mt-0.5 text-slate-300">${icon('package', { size: 'md' })}</span>`}
      <div class="min-w-0">
        <p class="font-semibold text-slate-900">${escapeHtml(v.name)} <span class="font-medium text-slate-500">· ${escapeHtml(v.variant_code)}</span>${v.is_active ? '' : ' <span class="text-xs font-medium text-slate-500">(nonaktif)</span>'}</p>
        ${spec === '-' ? '' : `<p class="truncate text-sm text-slate-600">${escapeHtml(spec)}</p>`}
        <div class="mt-1 flex flex-wrap items-center gap-1.5">${trackingBadge(item.tracking_type, 'sm')}<span class="text-xs text-slate-500">Terakhir: ${lastText(item.last_maintenance)}</span></div>
      </div>
    </div>
    <div class="flex items-center justify-between gap-3 sm:justify-end">
      <span class="flex flex-wrap justify-end gap-1 text-xs">${groups
        .filter(([, n]) => n > 0)
        .map(([k, n]) => `<span class="rounded-md bg-slate-100 px-1.5 py-0.5 font-medium whitespace-nowrap text-slate-700">${escapeHtml(SOURCE_LABEL[k])} ${formatNumber(n)}</span>`)
        .join('')}</span>
      ${action}
    </div>
  </li>`;
}

function plannedSelect(c) {
  return select({ id: `mf-${c.key}-plan`, size: 'sm', placeholder: 'Rencana tindakan (opsional)', options: ACTION_OPTIONS, value: c.planned_action, attributes: { 'data-cart-plan': c.key, 'aria-label': 'Rencana tindakan' } });
}

function cartHtml(s, locked) {
  const { kinds, units } = cartTotals(s.cart);
  const entries = s.cart
    .map((c, i) => {
      const v = c.variant;
      const spec = variantSpecText(v);
      const head = `<div class="flex items-start justify-between gap-2">
        <div class="min-w-0"><p class="font-semibold text-slate-900">${escapeHtml(v.name)}</p><p class="truncate text-xs text-slate-500">${escapeHtml(v.variant_code)}${spec === '-' ? '' : ` · ${escapeHtml(spec)}`}</p></div>
        ${locked ? '' : button({ variant: 'ghost', size: 'sm', icon: 'trash-2', ariaLabel: `Hapus ${v.variant_code}`, attributes: { 'data-action': 'remove-item', 'data-key': c.key } })}
      </div>`;
      if (c.tracking_type === 'SERIALIZED') {
        return `<li class="py-3" data-cart-key="${c.key}">${head}
          <div data-field="items[${i}].unit_ids">
            <div class="mt-2 flex flex-wrap gap-1.5">${c.unit_ids
              .map((id) => {
                const u = c.units[id];
                return `<span class="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">${escapeHtml(u?.inventory_code ?? id)}${u?.availability && u.availability !== 'AVAILABLE' ? ` · ${escapeHtml(SOURCE_LABEL[u.availability] ?? '')}` : ''}</span>`;
              })
              .join('')}</div>
            <div class="mt-2 flex items-center justify-between"><span class="text-sm text-slate-700">${c.unit_ids.length} unit</span>${locked ? '' : button({ label: 'Ubah unit', size: 'sm', variant: 'ghost', icon: 'pencil', attributes: { 'data-action': 'pick-units', 'data-variant': v.id } })}</div>
            <p class="mt-1 hidden text-xs text-red-600" data-error-for="items[${i}].unit_ids"></p>
          </div>
          ${locked ? '' : `<div class="mt-2">${plannedSelect(c)}</div>`}
        </li>`;
      }
      if (locked) {
        return `<li class="py-3" data-cart-key="${c.key}">${head}<p class="mt-1 text-sm text-slate-700">${formatNumber(entryQty(c))} ${escapeHtml(uomOf(v))} · ${escapeHtml(locationName(c))} · ${escapeHtml(SOURCE_LABEL[c.stock_source])}</p></li>`;
      }
      const used = new Set(s.cart.filter((x) => x !== c && x.variant.id === v.id).map((x) => `${x.location_id}|${x.stock_source}`));
      const combos = [];
      (c.source?.locations ?? []).forEach((l) =>
        SOURCES.forEach((k) => {
          const value = `${l.location.id}|${k}`;
          if ((l[k] > 0 || value === `${c.location_id}|${c.stock_source}`) && !used.has(value)) combos.push({ value, label: `${l.location.name} · ${SOURCE_LABEL[k]} (${l[k]})` });
        }),
      );
      if (!combos.some((o) => o.value === `${c.location_id}|${c.stock_source}`)) combos.unshift({ value: `${c.location_id}|${c.stock_source}`, label: `${locationName(c)} · ${SOURCE_LABEL[c.stock_source]}` });
      const max = maxFor(c);
      return `<li class="py-3" data-cart-key="${c.key}">${head}
        <div class="mt-2 grid grid-cols-[minmax(0,1fr)_8.5rem] items-start gap-2">
          ${field({ id: `mf-${c.key}-loc`, name: `items[${i}].source`, control: select({ id: `mf-${c.key}-loc`, size: 'sm', options: combos, value: `${c.location_id}|${c.stock_source}`, attributes: { 'data-cart-loc': c.key, 'aria-label': 'Lokasi dan kelompok stok' } }) })}
          ${field({
            id: `mf-${c.key}-qty`,
            name: `items[${i}].quantity`,
            control: `<div class="flex h-10 items-center rounded-lg border border-slate-200 bg-white">
              <button type="button" class="flex h-full w-8 items-center justify-center text-slate-600 hover:bg-slate-50" data-action="qty-dec" data-key="${c.key}" aria-label="Kurangi">${icon('minus', { size: 'sm' })}</button>
              <input id="mf-${c.key}-qty" type="number" inputmode="numeric" min="1" ${max === null ? '' : `max="${max}"`} step="1" value="${escapeHtml(c.quantity)}" class="h-full w-full min-w-0 border-0 bg-transparent text-center text-sm focus:outline-none" data-cart-qty="${c.key}" aria-label="Jumlah${max === null ? '' : ` (maks ${max})`}">
              <button type="button" class="flex h-full w-8 items-center justify-center text-slate-600 hover:bg-slate-50" data-action="qty-inc" data-key="${c.key}" aria-label="Tambah">${icon('plus', { size: 'sm' })}</button>
            </div>`,
          })}
        </div>
        ${max === null ? '' : `<p class="text-xs text-slate-500">Maks. ${formatNumber(max)} ${escapeHtml(uomOf(v))}</p>`}
        <div class="mt-2">${plannedSelect(c)}</div>
      </li>`;
    })
    .join('');
  return card({
    title: `Barang Dipilih (${s.cart.length})`,
    icon: 'shopping-cart',
    body: `${s.cart.length ? `<ul class="-mt-2 divide-y divide-slate-100">${entries}</ul>` : '<p class="text-sm text-slate-500">Belum ada barang dipilih. Klik "Tambah" atau "Pilih Unit" pada daftar.</p>'}
      <p class="mt-2 hidden text-sm text-red-600" data-error-for="items"></p>
      <div class="mt-3 flex items-center justify-between rounded-lg bg-primary-50 px-3 py-3 text-sm font-semibold text-slate-900"><span class="flex items-center gap-2">${icon('layers', { size: 'sm' })}Total</span><span data-cart-total>${kinds} jenis / ${units} unit</span></div>`,
  });
}

function stepTwo(s, m, locked) {
  if (locked) {
    return `<div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div class="${CARD_CLASS} p-5 text-sm text-slate-700">${emptyState({ compact: true, icon: 'lock', title: 'Barang tidak dapat diubah', message: 'Perawatan sudah Berjalan; daftar barang terkunci (D-090). Batalkan perawatan bila daftar barang salah.' })}</div>
      <div class="space-y-4" data-cart>${cartHtml(s, true)}</div>
    </div>`;
  }
  const byCategory = m.picker.mode === 'category';
  return `<div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
    <div class="min-w-0 space-y-4">
      <section class="${CARD_CLASS} min-w-0">
        <div class="px-4 pt-4 sm:px-5 sm:pt-5 ${byCategory ? 'pb-4 sm:pb-5' : ''}">
          <h2 class="flex items-center gap-2.5 text-base font-semibold text-slate-900">${icon('layers', { size: 'md' })}Pilih Peralatan</h2>
          <p class="mt-0.5 text-sm text-slate-500">Barang Tersedia, Perawatan, atau Karantina. Barang yang sedang dipinjam/digunakan tidak tampil.</p>
          <div class="mt-4" data-mode-slot>${segmented({ active: m.picker.mode, action: 'picker-mode', label: 'Cara memilih', items: [{ key: 'manual', label: 'Pilih Peralatan Tertentu', icon: 'list' }, { key: 'category', label: 'Berdasarkan Kategori', icon: 'layout-grid' }] })}</div>
          ${
            byCategory
              ? `<div class="mt-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-3">
                  ${field({ className: 'flex-1', id: 'mf-bulk-cat', name: 'bulk_category', label: 'Kategori', hint: 'Semua varian aktif kategori ini yang dapat dirawat dimasukkan (seluruh unit / stok). Hasilnya tetap dapat diubah.', control: select({ id: 'mf-bulk-cat', placeholder: 'Pilih kategori', options: m.categories.map((c) => ({ value: c.id, label: c.name })), value: m.picker.bulkCategory, attributes: { 'data-picker-bulk': '' } }) })}
                  <div class="sm:pt-6.5">${button({ label: 'Masukkan Semua', icon: 'plus', variant: 'primary', className: 'w-full sm:w-auto', attributes: { 'data-action': 'add-category' } })}</div>
                </div>`
              : `<div class="mt-4 grid gap-2 md:grid-cols-[minmax(0,1fr)_11rem_11rem]">
                  ${searchInput({ id: 'mf-picker-search', value: m.picker.search, placeholder: 'Cari nama, kode, atau unit…' })}
                  ${select({ id: 'mf-picker-cat', placeholder: 'Semua Kategori', options: m.categories.map((c) => ({ value: c.id, label: c.name })), value: m.picker.category, attributes: { 'aria-label': 'Filter kategori', 'data-picker-filter': 'category' } })}
                  ${select({ id: 'mf-picker-loc', placeholder: 'Semua Lokasi', options: m.locations.map((c) => ({ value: c.id, label: c.name })), value: m.picker.location, attributes: { 'aria-label': 'Filter lokasi', 'data-picker-filter': 'location' } })}
                </div>`
          }
        </div>
        <div class="px-4 sm:px-5" data-picker-body>${byCategory ? '' : skeletonRows({ rows: 4 })}</div>
        <div class="border-t border-slate-100 p-4 ${byCategory ? 'hidden' : ''}" data-picker-footer></div>
      </section>
      <div class="rounded-(--radius-card) border border-primary-100 bg-primary-50 p-4 text-sm text-slate-700">
        <p class="mb-2 font-semibold text-slate-900">Keterangan</p>
        <p class="flex items-start gap-2">${trackingBadge('SERIALIZED', 'sm')}<span>Pilih unit yang dirawat; kelompok stok unit terlihat di daftar.</span></p>
        <p class="mt-2 flex items-start gap-2">${trackingBadge('NON_SERIALIZED', 'sm')}<span>Pilih lokasi + kelompok stok (Tersedia/Perawatan/Karantina) dan jumlah.</span></p>
      </div>
    </div>
    <div class="space-y-4" data-cart>${cartHtml(s, false)}</div>
  </div>`;
}

function stepThree(s, number, mode) {
  const info = `<div class="grid gap-x-8 md:grid-cols-2">
    ${summaryRows([
      ['file-text', 'No. Perawatan', `${escapeHtml(number)}${mode.edit ? '' : ' <span class="text-xs text-slate-500">(perkiraan)</span>'}`],
      ['circle-check', 'Status', escapeHtml(STATUS_LABEL[mode.edit ? mode.status : s.status])],
      ['wrench', 'Jenis', escapeHtml(TYPE_LABEL[s.maintenance_type])],
      ['clipboard-list', 'Nama', escapeHtml(s.name)],
      ['flag', 'Prioritas', escapeHtml(PRIORITY_LABEL[s.priority])],
      ['wallet', 'Biaya', escapeHtml(s.cost.trim() ? costText(parseInteger(s.cost)) : '')],
    ])}
    ${summaryRows([
      ['calendar', 'Tanggal', escapeHtml(formatDate(s.scheduled_date))],
      ['calendar-clock', 'Target Selesai', escapeHtml(s.target_date ? formatDate(s.target_date) : '')],
      ['hammer', 'Pelaksana', escapeHtml(s.executor_name)],
      ['user-round', 'Penanggung Jawab', escapeHtml([s.pic_name, s.pic_phone].filter((x) => x.trim()).join(' · '))],
      ['map-pin', 'Lokasi Pelaksanaan', escapeHtml(s.work_location)],
    ])}
  </div>`;
  const rows = s.cart
    .map((c, i) => {
      const v = c.variant;
      const where =
        c.tracking_type === 'SERIALIZED'
          ? `Unit: ${c.unit_ids.map((id) => c.units[id]?.inventory_code ?? id).join(', ')}`
          : `${locationName(c)} · ${SOURCE_LABEL[c.stock_source]}`;
      return `<tr>
        <td class="px-4 py-3 text-slate-500">${i + 1}</td>
        <td class="px-4 py-3"><p class="font-semibold text-slate-900">${escapeHtml(v.name)}</p><p class="text-xs text-slate-500">${escapeHtml(v.variant_code)}</p></td>
        <td class="px-4 py-3">${trackingBadge(c.tracking_type, 'sm')}</td>
        <td class="px-4 py-3 text-right"><p class="font-semibold text-slate-900">${formatNumber(entryQty(c))} ${escapeHtml(uomOf(v))}</p><p class="text-xs text-slate-500">${escapeHtml(where)}</p></td>
        <td class="px-4 py-3 text-slate-700">${escapeHtml(ACTION_LABEL[c.planned_action] ?? '-')}</td>
      </tr>`;
    })
    .join('');
  const { kinds, units } = cartTotals(s.cart);
  const startNow = !mode.edit && s.status === 'IN_PROGRESS';
  return `<div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
    <div class="min-w-0 space-y-4">
      ${card({
        title: 'Rencana Tindakan',
        icon: 'clipboard-check',
        body: `<div class="grid gap-4 md:grid-cols-2">
          ${field({ id: 'mf-plan', name: 'plan_notes', label: 'Rencana Tindakan Umum', optionalHint: true, className: 'md:col-span-2', maxLength: NOTES_MAX, value: s.plan_notes, control: textarea({ id: 'mf-plan', value: s.plan_notes, rows: 3, maxLength: NOTES_MAX, placeholder: 'Contoh: periksa gate dan spring, bersihkan dengan air hangat', attributes: { 'data-bind': 'plan_notes' } }) })}
          ${field({ id: 'mf-next', name: 'next_maintenance_date', label: 'Rekomendasi Perawatan Berikutnya', optionalHint: true, hint: 'Disimpan sebagai jadwal; tanpa notifikasi.', control: dateInput({ id: 'mf-next', value: s.next_maintenance_date, attributes: { 'data-bind': 'next_maintenance_date' } }) })}
        </div>`,
      })}
      ${card({ title: 'Informasi Perawatan', icon: 'info', actions: button({ label: 'Edit', size: 'sm', icon: 'pencil', variant: 'secondary', attributes: { 'data-action': 'goto-step', 'data-step': 0 } }), body: info })}
      ${card({
        title: 'Daftar Barang',
        icon: 'layers',
        padded: false,
        actions: button({ label: mode.lockedItems ? 'Lihat' : 'Edit', size: 'sm', icon: 'pencil', variant: 'secondary', attributes: { 'data-action': 'goto-step', 'data-step': 1 } }),
        body: `<div class="mt-3 overflow-x-auto"><table class="w-full min-w-[620px] text-sm"><thead class="bg-slate-50 text-left text-xs font-semibold text-slate-600"><tr><th class="px-4 py-3">No.</th><th class="px-4 py-3">Barang</th><th class="px-4 py-3">Tipe</th><th class="px-4 py-3 text-right">Jumlah</th><th class="px-4 py-3">Rencana Tindakan</th></tr></thead><tbody class="divide-y divide-slate-100">${rows}</tbody></table></div>
          <div class="m-4 flex items-center justify-between rounded-lg bg-primary-50 px-4 py-3 font-semibold text-slate-900"><span class="flex items-center gap-2">${icon('layers', { size: 'sm' })}Total</span><span>${kinds} jenis / ${units} unit</span></div>`,
      })}
    </div>
    <div class="space-y-4">
      <div class="rounded-(--radius-card) border border-sky-100 bg-sky-50 p-4 text-sm text-slate-700">
        <p class="mb-2 font-semibold text-slate-900">Setelah disimpan</p>
        <ul class="space-y-2">
          <li class="flex gap-2">${icon('circle-check', { size: 'sm', className: 'mt-0.5 text-emerald-600' })}<span>${startNow ? 'Stok/unit Tersedia langsung pindah ke kelompok "Perawatan" (tidak bisa dipinjam).' : mode.edit ? 'Perubahan tercatat di riwayat perawatan.' : 'Stok belum berpindah sampai perawatan dimulai.'}</span></li>
          <li class="flex gap-2">${icon('circle-check', { size: 'sm', className: 'mt-0.5 text-emerald-600' })}<span>Hasil (${escapeHtml(Object.values(RESULT_LABEL).join(', '))}) dicatat saat menyelesaikan.</span></li>
        </ul>
      </div>
    </div>
  </div>`;
}

/* ---------- dialog pilih unit (Serialized) ---------- */

function openUnitPicker(source, selectedIds) {
  return new Promise((resolve) => {
    let result = null;
    const body = `<p class="mb-3 text-sm text-slate-600">${escapeHtml(source.variant.name)} · ${escapeHtml(source.variant.variant_code)} — centang unit yang dirawat.</p>
      <div class="mb-2 flex items-center justify-between text-sm"><span data-unit-count>${selectedIds.length} unit dipilih</span>${button({ label: 'Pilih semua', size: 'sm', variant: 'ghost', attributes: { 'data-select-all-units': '' } })}</div>
      <ul class="divide-y divide-slate-100 rounded-lg border border-slate-200">${source.units
        .map((u) => {
          const last = u.last_maintenance ? `${RESULT_LABEL[u.last_maintenance.result] ?? 'Diperiksa'} (${formatDate(u.last_maintenance.completed_date)})` : 'Belum diperiksa';
          return `<li class="flex items-center justify-between gap-2 px-3 py-1.5">${checkbox({
            name: 'unit_pick',
            value: u.id,
            label: `${u.inventory_code}${u.serial_number ? ` · SN ${u.serial_number}` : ''} · ${u.location.name} · Kondisi terakhir: ${last}`,
            checked: selectedIds.includes(u.id),
          })}${sourceBadge(u.availability)}</li>`;
        })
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

function createController(root, ctx, { edit }) {
  let s = initialState();
  let initialSnapshot = JSON.stringify(s);
  let number = '';
  let submitting = false;
  const mode = { edit, status: 'SCHEDULED', lockedItems: false, id: null, updated_at: null };
  const m = { categories: [], locations: [], picker: { mode: 'manual', search: '', category: '', location: '', page: 1, bulkCategory: '' }, pickerRes: null, sources: new Map() };
  const el = (sel) => qs(sel, root);
  const title = edit ? 'Edit Perawatan' : 'Tambah Perawatan';

  async function refreshNumber() {
    if (edit) return;
    const res = await perawatanService.nextNumber(s.scheduled_date);
    number = res.success ? res.data.maintenance_number : '';
    const input = el('#mf-number');
    if (input) input.value = number;
    refreshSummary();
  }

  function shell() {
    root.innerHTML = `${pageHeader({
      title: edit ? `Edit ${number}` : title,
      subtitle: edit ? (mode.lockedItems ? 'Perawatan Berjalan: hanya data info yang dapat diubah.' : 'Ubah data info dan daftar barang selama perawatan masih Terjadwal.') : 'Jadwalkan atau catat perawatan inventaris YAPALA.',
      backHref: edit ? detailHref(mode.id) : `#${BASE}`,
      backLabel: edit ? 'Kembali ke detail' : 'Kembali ke daftar',
    })}
      <div data-stepper class="mb-5"></div>
      <form data-mnt-form novalidate>
        <div data-step-body></div>
        <div class="sticky bottom-0 z-10 -mx-4 mt-6 flex items-center justify-between gap-2 border-t border-slate-200 bg-surface-app px-4 py-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8" data-footer></div>
      </form>`;
    renderStep();
  }

  function renderStep() {
    el('[data-stepper]').innerHTML = stepper({ steps: STEPS, current: s.step });
    el('[data-step-body]').innerHTML = s.step === 0 ? stepOne(s, number, mode) : s.step === 1 ? stepTwo(s, m, mode.lockedItems) : stepThree(s, number, mode);
    el('[data-footer]').innerHTML = `${button({ label: 'Batal', variant: 'secondary', attributes: { 'data-action': 'cancel' } })}
      <div class="flex gap-2">
        ${button({ icon: 'arrow-left', variant: 'secondary', ariaLabel: 'Sebelumnya', disabled: s.step === 0, className: 'sm:hidden', attributes: { 'data-action': 'prev' } })}
        <span class="hidden sm:inline-flex">${button({ label: 'Sebelumnya', icon: 'arrow-left', variant: 'secondary', disabled: s.step === 0, attributes: { 'data-action': 'prev' } })}</span>
        ${s.step < 2 ? button({ label: 'Lanjutkan', iconRight: 'arrow-right', variant: 'primary', type: 'submit' }) : button({ label: edit ? 'Simpan Perubahan' : 'Simpan Perawatan', icon: 'save', variant: 'primary', type: 'submit' })}
      </div>`;
    if (s.step === 1 && !mode.lockedItems && m.picker.mode === 'manual') loadPicker();
  }

  function refreshSummary() {
    const target = el('[data-summary]');
    if (target) target.innerHTML = summaryCard(s, number);
  }

  function renderCart() {
    const target = el('[data-cart]');
    if (target) target.innerHTML = cartHtml(s, mode.lockedItems);
    renderPickerList();
  }

  async function loadPicker() {
    const body = el('[data-picker-body]');
    if (!body) return;
    body.innerHTML = skeletonRows({ rows: 4 });
    const p = m.picker;
    const filters = {};
    if (p.category) filters.category_id = p.category;
    if (p.location) filters.location_id = p.location;
    const res = await perawatanService.availableItems({ page: p.page, page_size: 10, search: p.search, filters });
    m.pickerRes = res;
    if (res.success) res.data.forEach((item) => m.sources.set(item.variant.id, item));
    renderPickerList();
  }

  function renderPickerList() {
    const body = el('[data-picker-body]');
    const footer = el('[data-picker-footer]');
    const res = m.pickerRes;
    if (!body || !res || m.picker.mode !== 'manual') return;
    if (!res.success) {
      body.innerHTML = errorState({ compact: true, message: res.message, retryAction: 'picker-retry' });
      footer.innerHTML = '';
      return;
    }
    body.innerHTML = res.data.length
      ? `<ul class="divide-y divide-slate-100">${res.data.map((item) => pickerRow(item, s.cart)).join('')}</ul>`
      : emptyState({ compact: true, icon: 'search-x', title: 'Barang tidak ditemukan', message: 'Tidak ada barang yang dapat dirawat dan cocok dengan pencarian.' });
    footer.innerHTML = res.data.length ? pagination({ meta: res.meta }) : '';
  }

  const costValue = () => (s.cost.trim() === '' ? null : parseInteger(s.cost) ?? Number(s.cost));

  function infoPayload() {
    return {
      maintenance_type: s.maintenance_type,
      name: s.name.trim(),
      priority: s.priority,
      scheduled_date: s.scheduled_date,
      target_date: s.target_date || null,
      description: s.description.trim() || null,
      executor_name: s.executor_name.trim(),
      pic_name: s.pic_name.trim(),
      pic_phone: s.pic_phone.trim() || null,
      work_location: s.work_location.trim() || null,
      plan_notes: s.plan_notes.trim() || null,
      next_maintenance_date: s.next_maintenance_date || null,
      cost: costValue(),
    };
  }

  function itemsPayload() {
    return s.cart.map((c) =>
      c.tracking_type === 'SERIALIZED'
        ? { variant_id: c.variant.id, unit_ids: [...c.unit_ids], planned_action: c.planned_action || null }
        : { variant_id: c.variant.id, location_id: c.location_id, source: c.stock_source, quantity: parseInteger(c.quantity), planned_action: c.planned_action || null },
    );
  }

  function buildPayload() {
    if (!edit) return { status: s.status, ...infoPayload(), source_transaction_id: s.source_transaction_id || null, items: itemsPayload() };
    const p = { id: mode.id, updated_at: mode.updated_at, ...infoPayload() };
    if (mode.lockedItems) delete p.scheduled_date;
    else p.items = itemsPayload();
    return p;
  }

  function errorsForStep(step) {
    const today = toIsoDate(new Date());
    if (step === 0) {
      const errors = validateMaintenanceInfo({ status: s.status, ...infoPayload(), next_maintenance_date: null }, { today, mode: edit ? 'update' : 'create', status: mode.status });
      if (s.cost.trim() && !/^\d+$/.test(s.cost.trim())) errors.push({ field: 'cost', message: 'Biaya hanya angka (Rp, tanpa titik/koma).' });
      return errors.filter((e, i, a) => a.findIndex((x) => x.field === e.field) === i);
    }
    if (step === 1) {
      if (mode.lockedItems) return [];
      const errors = validateMaintenanceItems(itemsPayload());
      s.cart.forEach((c, i) => {
        const max = maxFor(c);
        if (c.tracking_type !== 'SERIALIZED' && max !== null && parseInteger(c.quantity) > max) errors.push({ field: `items[${i}].quantity`, message: `Maksimal ${max}.` });
      });
      return errors;
    }
    return validateMaintenanceInfo({ status: s.status, ...infoPayload() }, { today, mode: edit ? 'update' : 'create', status: mode.status }).filter((e) => ['plan_notes', 'next_maintenance_date'].includes(e.field));
  }

  function showErrors(errors) {
    const form = el('[data-mnt-form]');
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
    const res = edit ? await perawatanService.update(buildPayload()) : await perawatanService.create(buildPayload());
    setButtonLoading(btn, false);
    submitting = false;
    if (res.success) {
      initialSnapshot = JSON.stringify(s);
      toast.success(res.message, edit ? 'Perawatan diperbarui' : 'Perawatan disimpan');
      ctx.router.navigate(`${BASE}/detail`, { id: res.data.id });
      return;
    }
    if (res.code === 'VALIDATION_ERROR') {
      s.step = res.errors.some((e) => e.field.startsWith('items')) ? 1 : res.errors.some((e) => ['plan_notes', 'next_maintenance_date'].includes(e.field)) ? 2 : 0;
      m.sources.clear();
      renderStep();
      showErrors(res.errors);
      return;
    }
    toast.error(res.message, res.code === 'CONFLICT' ? 'Data berubah' : 'Gagal menyimpan');
  }

  function addItem(variantId) {
    const source = m.sources.get(variantId);
    if (!source) return;
    const used = new Set(s.cart.filter((c) => c.variant.id === variantId).map((c) => `${c.location_id}|${c.stock_source}`));
    for (const l of source.locations) {
      const k = SOURCES.find((x) => l[x] > 0 && !used.has(`${l.location.id}|${x}`));
      if (k) {
        s.cart.push({ key: newKey(), variant: source.variant, tracking_type: source.tracking_type, source, location_id: l.location.id, stock_source: k, quantity: '1', unit_ids: [], units: {}, planned_action: '' });
        break;
      }
    }
    renderCart();
  }

  async function pickUnits(variantId) {
    const existing = s.cart.find((c) => c.variant.id === variantId);
    const source = m.sources.get(variantId) ?? existing?.source;
    if (!source) return;
    const ids = await openUnitPicker(source, existing?.unit_ids ?? []);
    if (ids === null) return;
    if (existing && ids.length === 0) s.cart = s.cart.filter((c) => c !== existing);
    else if (existing) {
      existing.unit_ids = ids;
      existing.source = source;
      existing.units = { ...existing.units, ...unitInfoFromSource(source) };
    } else if (ids.length) s.cart.push({ ...entriesForSource(source)[0], unit_ids: ids });
    renderCart();
  }

  /** Pintasan "Berdasarkan Kategori" (D-089). */
  async function addCategory(btn) {
    const cat = m.picker.bulkCategory;
    if (!cat) {
      toast.warning('Pilih kategori terlebih dahulu.');
      return;
    }
    setButtonLoading(btn, true, 'Memuat…');
    const res = await perawatanService.availableItems({ all: true, filters: { category_id: cat } });
    setButtonLoading(btn, false);
    if (!res.success) {
      toast.error(res.message);
      return;
    }
    let added = 0;
    res.data.forEach((source) => {
      m.sources.set(source.variant.id, source);
      if (s.cart.some((c) => c.variant.id === source.variant.id)) return;
      const entries = entriesForSource(source, { allUnits: true });
      s.cart.push(...entries);
      added += entries.length ? 1 : 0;
    });
    renderCart();
    toast[added ? 'success' : 'info'](added ? `${added} varian dimasukkan. Periksa dan ubah bila perlu.` : 'Tidak ada varian baru yang dapat dimasukkan dari kategori ini.');
  }

  /* --- prefill --- */

  async function sourcesFor(variantIds) {
    if (!variantIds.length) return new Map();
    const res = await perawatanService.availableItems({ page_size: 50, filters: { variant_id: variantIds } });
    const map = new Map();
    if (res.success) res.data.forEach((item) => map.set(item.variant.id, item));
    map.forEach((v, k) => m.sources.set(k, v));
    return map;
  }

  /** Line perawatan tersimpan (edit / jadwalkan berikutnya) → entri keranjang. */
  function entriesFromLines(lines, sources) {
    return lines.map((l) => {
      const source = sources.get(l.variant.id) ?? null;
      const base = { key: newKey(), variant: l.variant, tracking_type: l.tracking_type, source, planned_action: l.planned_action ?? '' };
      if (l.tracking_type === 'SERIALIZED') {
        const units = { ...Object.fromEntries(l.units.map((u) => [u.id, { id: u.id, inventory_code: u.inventory_code, location: u.location, availability: u.source }])), ...unitInfoFromSource(source) };
        return { ...base, location_id: null, stock_source: null, quantity: '', unit_ids: l.units.map((u) => u.id), units };
      }
      return { ...base, location_id: l.location?.id, location_name: l.location?.name, stock_source: l.source, quantity: String(l.quantity), unit_ids: [], units: {} };
    });
  }

  function fillInfo(d) {
    Object.assign(s, {
      maintenance_type: d.maintenance_type,
      name: d.name,
      priority: d.priority,
      target_date: d.target_date ?? '',
      description: d.description ?? '',
      executor_name: d.executor_name,
      pic_name: d.pic_name,
      pic_phone: d.pic_phone ?? '',
      work_location: d.work_location ?? '',
      cost: d.cost === null || d.cost === undefined ? '' : String(d.cost),
      plan_notes: d.plan_notes ?? '',
    });
  }

  async function prefill() {
    const q = ctx.query;
    if (edit) {
      const res = await perawatanService.get(q.id);
      if (!res.success) return res;
      const d = res.data;
      if (!['SCHEDULED', 'IN_PROGRESS'].includes(d.status)) return { success: false, code: 'LOCKED', data: d };
      Object.assign(mode, { status: d.status, lockedItems: d.status !== 'SCHEDULED', id: d.id, updated_at: d.updated_at });
      number = d.maintenance_number;
      fillInfo(d);
      s.scheduled_date = d.scheduled_date;
      s.next_maintenance_date = d.next_maintenance_date ?? '';
      const sources = d.status === 'SCHEDULED' ? await sourcesFor([...new Set(d.lines.map((l) => l.variant.id))]) : new Map();
      s.cart = entriesFromLines(d.lines, sources);
      return { success: true };
    }
    if (typeof q.from_maintenance === 'string') {
      // "Jadwalkan perawatan berikutnya" (D-088)
      const res = await perawatanService.get(q.from_maintenance);
      if (res.success) {
        const d = res.data;
        fillInfo(d);
        s.cost = '';
        s.status = 'SCHEDULED';
        if (d.next_maintenance_date) s.scheduled_date = d.next_maintenance_date;
        s.target_date = '';
        const sources = await sourcesFor([...new Set(d.lines.map((l) => l.variant.id))]);
        s.cart = entriesFromLines(d.lines, sources).filter((c) => {
          if (!c.source) return false;
          if (c.tracking_type === 'SERIALIZED') c.unit_ids = c.unit_ids.filter((id) => c.source.units.some((u) => u.id === id));
          return c.tracking_type === 'SERIALIZED' ? c.unit_ids.length > 0 : true;
        });
      }
    } else if (typeof q.from_transaction === 'string') {
      // Barang kembali Rusak dari Detail Transaksi (D-090)
      const res = await transaksiService.get(q.from_transaction);
      if (res.success) {
        const t = res.data;
        s.source_transaction_id = t.id;
        s.maintenance_type = 'REPAIR';
        s.name = `Perbaikan barang rusak ${t.transaction_number}`;
        s.description = `Barang kembali rusak dari ${t.transaction_number} (${t.activity}).`;
        const damaged = t.lines.filter((l) => (l.return?.outcomes ?? []).some((o) => o.condition === 'DAMAGED') || (l.return?.units ?? []).some((u) => u.condition === 'DAMAGED'));
        const sources = await sourcesFor([...new Set(damaged.map((l) => l.variant.id))]);
        damaged.forEach((l) => {
          const source = sources.get(l.variant.id);
          if (!source) return;
          if (l.tracking_type === 'SERIALIZED') {
            const ids = l.return.units.filter((u) => u.condition === 'DAMAGED' && source.units.some((x) => x.id === u.unit_id)).map((u) => u.unit_id);
            if (ids.length) s.cart.push({ ...entriesForSource(source)[0], unit_ids: ids, planned_action: 'REPAIR' });
          } else {
            const o = l.return.outcomes.find((x) => x.condition === 'DAMAGED');
            const loc = source.locations.find((x) => x.location.id === l.location?.id);
            const avail = loc?.[o.destination] ?? 0;
            if (avail > 0) s.cart.push({ key: newKey(), variant: source.variant, tracking_type: source.tracking_type, source, location_id: loc.location.id, stock_source: o.destination, quantity: String(Math.min(o.quantity, avail)), unit_ids: [], units: {}, planned_action: 'REPAIR' });
          }
        });
        if (!s.cart.length) toast.info('Barang rusak dari transaksi ini sudah tidak dapat dirawat (mungkin sudah dirawat atau berpindah).');
      }
    } else if (typeof q.variant_id === 'string') {
      // Pintasan dari Detail Inventaris (D-090): varian terisi, pengguna memilih unit/jumlah.
      const sources = await sourcesFor([q.variant_id]);
      const source = sources.get(q.variant_id);
      if (source) {
        const entries = entriesForSource(source);
        s.cart.push(...(source.tracking_type === 'SERIALIZED' ? [] : entries.slice(0, 1).map((e) => ({ ...e, quantity: '1' }))));
        m.picker.search = source.variant.variant_code;
      } else toast.info('Varian ini tidak memiliki barang yang dapat dirawat saat ini.');
    }
    return { success: true };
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
      if (input.dataset.bind === 'scheduled_date') {
        el('#mf-target')?.setAttribute('min', input.value);
        refreshNumber();
      }
      refreshSummary();
    }),
    on(root, 'change', 'input[name="mnt_status"]', (_e, input) => {
      s.status = input.value;
      refreshSummary();
    }),
    on(root, 'input', '#mf-picker-search', (e) => pushSearch(e.target.value)),
    on(root, 'change', '[data-picker-filter]', (e) => {
      m.picker[e.target.dataset.pickerFilter] = e.target.value;
      m.picker.page = 1;
      loadPicker();
    }),
    on(root, 'change', '[data-picker-bulk]', (e) => (m.picker.bulkCategory = e.target.value)),
    on(root, 'change', '[data-cart-loc]', (e) => {
      const c = s.cart.find((x) => x.key === e.target.dataset.cartLoc);
      if (c) [c.location_id, c.stock_source] = e.target.value.split('|');
      renderCart();
    }),
    on(root, 'change', '[data-cart-plan]', (e) => {
      const c = s.cart.find((x) => x.key === e.target.dataset.cartPlan);
      if (c) c.planned_action = e.target.value;
    }),
    on(root, 'input', '[data-cart-qty]', (e) => {
      const c = s.cart.find((x) => x.key === e.target.dataset.cartQty);
      if (c) c.quantity = e.target.value;
      const total = el('[data-cart-total]');
      if (total) total.textContent = `${cartTotals(s.cart).kinds} jenis / ${cartTotals(s.cart).units} unit`;
    }),
    on(root, 'submit', '[data-mnt-form]', (e) => {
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
    on(root, 'click', '[data-action]', async (_e, t) => {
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
          if (JSON.stringify(s) === initialSnapshot || (await confirmDialog({ title: edit ? 'Batalkan perubahan?' : 'Batalkan pengisian?', message: 'Data yang sudah diisi akan hilang.', confirmLabel: 'Ya, Batalkan', tone: 'danger' }))) {
            initialSnapshot = JSON.stringify(s);
            ctx.router.navigate(edit ? `${BASE}/detail` : BASE, edit ? { id: mode.id } : undefined);
          }
          break;
        case 'picker-mode':
          m.picker.mode = t.dataset.key;
          renderStep();
          break;
        case 'add-category':
          await addCategory(t);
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
          const max = maxFor(c) ?? Infinity;
          c.quantity = String(t.dataset.action === 'qty-inc' ? Math.min(max, cur + 1) : Math.max(1, cur - 1));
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
    if (edit && (typeof ctx.query.id !== 'string' || !ctx.query.id)) {
      root.innerHTML = `${pageHeader({ title, backHref: `#${BASE}` })}<div class="${CARD_CLASS}">${notFoundState({ title: 'Perawatan tidak ditemukan', message: 'ID perawatan tidak ada pada alamat halaman.' })}</div>`;
      return;
    }
    const [catRes, locRes] = await Promise.all([masterDataService.categories(), masterDataService.locations()]);
    const failed = [catRes, locRes].find((r) => !r.success);
    if (failed) {
      root.innerHTML = `${pageHeader({ title, backHref: `#${BASE}` })}<div class="${CARD_CLASS}">${errorState({ message: failed.message, retryAction: 'retry' })}</div>`;
      return;
    }
    m.categories = catRes.data;
    m.locations = locRes.data;
    const pre = await prefill();
    if (!pre.success) {
      if (pre.code === 'LOCKED') {
        root.innerHTML = `${pageHeader({ title, backHref: detailHref(pre.data.id) })}<div class="${CARD_CLASS}">${notFoundState({ title: `Perawatan ${pre.data.maintenance_number} sudah ${pre.data.status === 'COMPLETED' ? 'selesai' : 'dibatalkan'}`, message: 'Perawatan yang sudah selesai atau batal tidak dapat diedit.', action: button({ label: 'Lihat Detail', icon: 'eye', variant: 'primary', href: detailHref(pre.data.id) }) })}</div>`;
      } else if (pre.code === 'NOT_FOUND') {
        root.innerHTML = `${pageHeader({ title, backHref: `#${BASE}` })}<div class="${CARD_CLASS}">${notFoundState({ title: 'Perawatan tidak ditemukan', message: 'Data perawatan dengan ID tersebut tidak ada.', action: button({ label: 'Kembali ke Daftar Perawatan', icon: 'arrow-left', variant: 'primary', href: `#${BASE}` }) })}</div>`;
      } else {
        root.innerHTML = `${pageHeader({ title, backHref: `#${BASE}` })}<div class="${CARD_CLASS}">${errorState({ message: pre.message, retryAction: 'retry' })}</div>`;
      }
      return;
    }
    if (!edit) {
      const numRes = await perawatanService.nextNumber(s.scheduled_date);
      number = numRes.success ? numRes.data.maintenance_number : '';
    }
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

function pageFor(edit) {
  let controller = null;
  return {
    render() {
      return loadingState({ label: 'Menyiapkan formulir…' });
    },
    mount(root, ctx) {
      controller = createController(root, ctx, { edit });
      return () => {
        controller?.destroy();
        controller = null;
      };
    },
  };
}

export const perawatanCreatePage = pageFor(false);
export const perawatanEditPage = pageFor(true);
