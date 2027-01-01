/**
 * Buat / Edit Stock Opname – wizard 3 langkah (module-logistik.md §5.0; D-099, D-105, D-107, D-114):
 *   1. Informasi Opname (nama, periode, lokasi – boleh lebih dari satu, penyelenggara, deskripsi)
 *   2. Pilih Peralatan (Pilih Peralatan Tertentu | Semua Peralatan di Lokasi)
 *   3. Konfirmasi
 * Route:
 *   #/logistik/stock-opname/tambah
 *   #/logistik/stock-opname/edit?id=SOP-00001  (Draf: semua; Penghitungan/Review: data info saja)
 * Referensi UI: ui/module-logistik/stock-opname/ (YAPALA Stock Opname Dashboard (1), Buat Stock Opname, Confirmation).
 * Perbedaan dari mockup (keputusan): lokasi boleh lebih dari satu (D-107); Penyelenggara teks bebas (D-105).
 */
import { escapeHtml, on, qs, qsa } from '../../../core/dom.js';
import { icon } from '../../../core/icons.js';
import { paginationMeta } from '../../../core/response.js';
import { debounce, formatDate, formatNumber, toIsoDate } from '../../../core/utils.js';
import { button, setButtonLoading } from '../../../components/button.js';
import { card, CARD_CLASS } from '../../../components/card.js';
import { applyFieldErrors, checkbox, dateInput, field, radioCard, searchInput, select, textarea, textInput } from '../../../components/form.js';
import { stepper } from '../../../components/navigation.js';
import { confirmDialog } from '../../../components/overlay.js';
import { pageHeader } from '../../../components/page-header.js';
import { pagination } from '../../../components/pagination.js';
import { emptyState, errorState, loadingState, notFoundState, skeletonRows } from '../../../components/states.js';
import { toast } from '../../../components/toast.js';
import { masterDataService } from '../../../services/logistik/master-data.service.js';
import { stockOpnameService } from '../../../services/logistik/stock-opname.service.js';
import { NOTES_MAX, TEXT_MAX, validateOpnameInfo, validateOpnameScope } from '../../../services/logistik/stock-opname.validation.js';
import { trackingBadge, variantSpecText } from '../inventaris/inventaris-ui.js';
import { summaryRows, uomOf } from '../transaksi/transaksi-ui.js';
import { BASE, detailHref, SCOPE_LABEL, STATUS_LABEL } from './stock-opname-ui.js';

const STEPS = [
  { title: 'Informasi Opname', description: 'Data utama kegiatan' },
  { title: 'Pilih Peralatan', description: 'Tentukan peralatan yang akan dihitung' },
  { title: 'Konfirmasi', description: 'Cek dan simpan stock opname' },
];
const PAGE_SIZE = 10;

function initialState() {
  const today = toIsoDate(new Date());
  return { step: 0, name: '', period_start: today, period_end: today, organizer_name: '', description: '', location_ids: [], scope: 'SELECTED', variant_ids: [] };
}

/* ---------- helper ---------- */

/** Peringatan barang yang akan menghalangi Mulai Hitung (D-099, D-114 #4). */
function warningText(item) {
  const parts = [];
  item.locations.forEach((l) => {
    const w = [];
    if (l.out_quantity) w.push(`${formatNumber(l.out_quantity)} dipinjam/digunakan`);
    if (l.held_quantity) w.push(`${formatNumber(l.held_quantity)} sedang dirawat`);
    if (l.locked_by) w.push(`sedang dihitung di ${l.locked_by.opname_number}`);
    if (w.length) parts.push(`${l.location.name}: ${w.join(', ')}`);
  });
  return parts.join(' · ');
}

function selectionTotals(items) {
  const ser = items.filter((i) => i.tracking_type === 'SERIALIZED');
  const non = items.filter((i) => i.tracking_type !== 'SERIALIZED');
  const sum = (list) => list.reduce((s, i) => s + i.total_system, 0);
  return { kinds: items.length, units: sum(items), serKinds: ser.length, serUnits: sum(ser), nonKinds: non.length, nonUnits: sum(non) };
}

function selectionCard(items) {
  const t = selectionTotals(items);
  return card({
    title: 'Ringkasan Seleksi',
    icon: 'layers',
    body: `${summaryRows([
      ['package', 'Total Dipilih', `<span data-sel-kinds>${formatNumber(t.kinds)} jenis</span>`],
      ['package', 'Total Unit (Stok Sistem)', `${formatNumber(t.units)} unit`],
      ['barcode', 'Serialized', `${formatNumber(t.serKinds)} jenis (${formatNumber(t.serUnits)} unit)`],
      ['layers', 'Non-Serialized', `${formatNumber(t.nonKinds)} jenis (${formatNumber(t.nonUnits)} unit)`],
    ])}<p class="mt-2 hidden text-sm text-red-600" data-error-for="variant_ids"></p>`,
  });
}

/* ---------- render langkah ---------- */

function summaryCard(s, number, m) {
  const locs = m.locations.filter((l) => s.location_ids.includes(l.id)).map((l) => l.name);
  return card({
    title: 'Ringkasan',
    icon: 'layers',
    body: summaryRows([
      ['file-text', 'No. Opname', `${escapeHtml(number || '-')}${number && !m.edit ? ' <span class="text-xs text-slate-500">(perkiraan)</span>' : ''}`],
      ['calendar', 'Periode', escapeHtml(s.period_start ? `${formatDate(s.period_start)}${s.period_end && s.period_end !== s.period_start ? ` – ${formatDate(s.period_end)}` : ''}` : '')],
      ['map-pin', 'Lokasi', escapeHtml(locs.join(', '))],
      ['user-round', 'Penyelenggara', escapeHtml(s.organizer_name)],
      ['layers', 'Status', escapeHtml(STATUS_LABEL[m.status] ?? 'Draf')],
    ]),
  });
}

const FLOW = [
  ['Buat Stock Opname', 'Isi informasi kegiatan dan lokasi.'],
  ['Pilih Peralatan', 'Tentukan daftar peralatan yang akan dihitung.'],
  ['Input Hasil Hitung', 'Masukkan hasil pemeriksaan fisik (stok aktual).'],
  ['Review & Penyesuaian', 'Lihat selisih dan sesuaikan stok bila tidak ditemukan.'],
  ['Selesaikan', 'Kunci hasil stock opname.'],
];

function flowCard(active) {
  return card({
    title: 'Alur Stock Opname',
    icon: 'list',
    body: `<ol class="space-y-3">${FLOW.map(
      ([t, d], i) => `<li class="flex gap-3"><span class="mt-0.5 h-4 w-4 shrink-0 rounded-full ${i === active ? 'border-4 border-primary-500 bg-white' : i < active ? 'bg-emerald-500' : 'bg-slate-300'}"></span><div><p class="text-sm font-semibold text-slate-900">${escapeHtml(t)}</p><p class="text-xs text-slate-500">${escapeHtml(d)}</p></div></li>`,
    ).join('')}</ol>`,
  });
}

function stepOne(s, number, m) {
  const infoOnly = m.edit && m.status !== 'DRAFT';
  const locBoxes = m.locations
    .map((l) => checkbox({ name: 'so_location', value: l.id, label: l.name, checked: s.location_ids.includes(l.id), disabled: infoOnly }))
    .join('');
  return `<div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
    <div class="min-w-0 space-y-4">
      ${card({
        title: 'Informasi Stock Opname',
        icon: 'clipboard-list',
        body: `<div class="grid gap-4 md:grid-cols-2">
          ${field({ id: 'sof-number', name: 'opname_number', label: 'No. Opname', hint: m.edit ? 'Nomor tidak berubah.' : 'Dibuat sistem saat disimpan.', control: textInput({ id: 'sof-number', value: number, readOnly: true, trailing: icon('lock', { size: 'sm' }), attributes: { 'aria-readonly': 'true' } }) })}
          ${field({ id: 'sof-name', name: 'name', label: 'Nama Stock Opname', required: true, maxLength: TEXT_MAX, value: s.name, control: textInput({ id: 'sof-name', value: s.name, maxLength: TEXT_MAX, placeholder: 'Contoh: Stock Opname Akhir Tahun 2026', attributes: { 'data-bind': 'name' } }) })}
          ${field({ id: 'sof-start', name: 'period_start', label: 'Periode Mulai', required: true, hint: infoOnly ? 'Tidak dapat diubah setelah penghitungan dimulai.' : undefined, control: dateInput({ id: 'sof-start', value: s.period_start, disabled: infoOnly, attributes: { 'data-bind': 'period_start' } }) })}
          ${field({ id: 'sof-end', name: 'period_end', label: 'Periode Selesai', required: true, control: dateInput({ id: 'sof-end', value: s.period_end, min: s.period_start, attributes: { 'data-bind': 'period_end' } }) })}
          ${field({ id: 'sof-organizer', name: 'organizer_name', label: 'Penyelenggara', required: true, maxLength: TEXT_MAX, value: s.organizer_name, control: textInput({ id: 'sof-organizer', value: s.organizer_name, maxLength: TEXT_MAX, icon: 'user-round', placeholder: 'Contoh: Dimas Pratama', attributes: { 'data-bind': 'organizer_name' } }) })}
          ${field({ id: 'sof-desc', name: 'description', label: 'Deskripsi / Tujuan', optionalHint: true, className: 'md:col-span-2', maxLength: NOTES_MAX, value: s.description, control: textarea({ id: 'sof-desc', value: s.description, rows: 3, maxLength: NOTES_MAX, placeholder: 'Contoh: Pemeriksaan dan pencocokan seluruh stok peralatan akhir tahun.', attributes: { 'data-bind': 'description' } }) })}
        </div>
        <div class="mt-5 border-t border-slate-100 pt-4" data-field="location_ids">
          <div class="mb-1 flex items-center justify-between gap-2">
            <p class="text-sm font-medium text-slate-700">Lokasi Penyimpanan<span class="ml-0.5 text-red-500" aria-hidden="true">*</span></p>
            ${infoOnly ? '' : button({ label: 'Pilih semua', size: 'sm', variant: 'ghost', attributes: { 'data-action': 'all-locations' } })}
          </div>
          <p class="mb-2 text-xs text-slate-500">${infoOnly ? 'Lokasi tidak dapat diubah setelah penghitungan dimulai.' : 'Boleh lebih dari satu lokasi. Barang dihitung per lokasi.'}</p>
          <div class="grid gap-1 sm:grid-cols-2">${locBoxes}</div>
          <p class="mt-1 hidden text-xs text-red-600" data-error-for="location_ids"></p>
        </div>`,
      })}
      <div class="rounded-(--radius-card) border border-primary-100 bg-primary-50 p-4 text-sm text-slate-700">
        <p class="mb-2 flex items-center gap-2 font-semibold text-slate-900">${icon('info', { size: 'sm' })}Panduan Stock Opname</p>
        <ul class="list-disc space-y-1.5 pl-5">
          <li>Pilih peralatan yang akan diperiksa fisik pada langkah berikutnya.</li>
          <li>Sebelum mulai menghitung, semua barang di daftar harus sudah kembali (tidak dipinjam/digunakan/dirawat).</li>
          <li>Selama penghitungan, barang di daftar dikunci dan tidak bisa dipinjam.</li>
        </ul>
      </div>
    </div>
    <div class="space-y-4">
      <div data-summary>${summaryCard(s, number, m)}</div>
      ${flowCard(0)}
    </div>
  </div>`;
}

function pickerTable(rows, selected, readonly) {
  if (!rows.length) return emptyState({ compact: true, icon: 'search-x', title: 'Peralatan tidak ditemukan', message: 'Tidak ada peralatan di lokasi terpilih yang cocok dengan pencarian.' });
  const body = rows
    .map((item) => {
      const v = item.variant;
      const spec = variantSpecText(v);
      const warn = warningText(item);
      const checked = readonly || selected.has(v.id);
      return `<tr data-picker-row="${escapeHtml(v.id)}" class="${checked ? 'bg-primary-50/40' : ''}">
        <td class="px-3 py-3"><input type="checkbox" class="h-4 w-4 accent-primary-500" data-pick="${escapeHtml(v.id)}" ${checked ? 'checked' : ''} ${readonly ? 'disabled' : ''} aria-label="Pilih ${escapeHtml(v.variant_code)}"></td>
        <td class="px-3 py-3"><p class="font-semibold text-slate-900">${escapeHtml(v.name)}${v.is_active ? '' : ' <span class="text-xs font-medium text-slate-500">(nonaktif)</span>'}</p><p class="text-xs text-slate-500">${escapeHtml(v.variant_code)}</p></td>
        <td class="px-3 py-3 text-slate-700">${escapeHtml(spec)}${warn ? `<p class="mt-1 flex items-start gap-1 text-xs text-amber-700">${icon('triangle-alert', { size: 'xs', className: 'mt-0.5 shrink-0' })}<span>${escapeHtml(warn)}</span></p>` : ''}</td>
        <td class="px-3 py-3">${trackingBadge(item.tracking_type, 'sm')}</td>
        <td class="px-3 py-3 text-right font-medium whitespace-nowrap text-slate-900">${formatNumber(item.total_system)} ${escapeHtml(uomOf(v))}</td>
      </tr>`;
    })
    .join('');
  return `<div class="overflow-x-auto"><table class="w-full min-w-[640px] text-sm">
    <thead class="bg-slate-50 text-left text-xs font-semibold text-slate-600"><tr><th class="w-10 px-3 py-3"><span class="sr-only">Pilih</span></th><th class="px-3 py-3">Peralatan</th><th class="px-3 py-3">Varian / Spesifikasi</th><th class="px-3 py-3">Tipe</th><th class="px-3 py-3 text-right">Stok Sistem</th></tr></thead>
    <tbody class="divide-y divide-slate-100">${body}</tbody></table></div>`;
}

function stepTwo(s, m) {
  if (m.edit && m.status !== 'DRAFT') {
    return `<div class="${CARD_CLASS} p-5">${emptyState({ compact: true, icon: 'lock', title: 'Peralatan tidak dapat diubah', message: 'Penghitungan sudah dimulai; lokasi dan daftar peralatan terkunci. Batalkan stock opname bila daftar salah.' })}</div>`;
  }
  const locNames = m.locations.filter((l) => s.location_ids.includes(l.id)).map((l) => l.name).join(', ');
  return `<div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
    <section class="${CARD_CLASS} min-w-0">
      <div class="px-4 pt-4 sm:px-5 sm:pt-5">
        <h2 class="flex items-center gap-2.5 text-base font-semibold text-slate-900">${icon('layers', { size: 'md' })}Pilih Peralatan</h2>
        <p class="mt-0.5 text-sm text-slate-500">Tentukan daftar peralatan yang akan dihitung di ${escapeHtml(locNames)}.</p>
        <div class="mt-4 grid gap-3 md:grid-cols-2" data-field="scope">
          ${radioCard({ name: 'so_scope', value: 'SELECTED', title: SCOPE_LABEL.SELECTED, description: 'Pilih peralatan berdasarkan kategori atau item.', icon: 'list', checked: s.scope === 'SELECTED' })}
          ${radioCard({ name: 'so_scope', value: 'ALL_IN_LOCATIONS', title: SCOPE_LABEL.ALL_IN_LOCATIONS, description: `Seluruh peralatan pada ${locNames} saat stock opname dibuat.`, icon: 'package', checked: s.scope === 'ALL_IN_LOCATIONS' })}
        </div>
        <div class="mt-4 grid gap-2 md:grid-cols-[minmax(0,1fr)_11rem_11rem]">
          ${searchInput({ id: 'sof-picker-search', value: m.picker.search, placeholder: 'Cari peralatan (nama, kode, atau varian)…' })}
          ${select({ id: 'sof-picker-cat', placeholder: 'Semua Kategori', options: m.categories.map((c) => ({ value: c.id, label: c.name })), value: m.picker.category, attributes: { 'aria-label': 'Filter kategori', 'data-picker-filter': 'category' } })}
          ${select({ id: 'sof-picker-type', placeholder: 'Semua Tipe', options: [{ value: 'SERIALIZED', label: 'Serialized' }, { value: 'NON_SERIALIZED', label: 'Non-Serialized' }], value: m.picker.tracking, attributes: { 'aria-label': 'Filter tipe', 'data-picker-filter': 'tracking' } })}
        </div>
      </div>
      <div class="mt-3" data-picker-body>${skeletonRows({ rows: 4 })}</div>
      <div class="flex flex-col gap-3 border-t border-slate-100 p-4" data-picker-footer></div>
    </section>
    <div class="space-y-4">
      <div data-selection>${selectionCard([])}</div>
      <div class="rounded-(--radius-card) border border-sky-100 bg-sky-50 p-4 text-sm text-slate-700">
        <p class="mb-2 flex items-center gap-2 font-semibold text-slate-900">${icon('info', { size: 'sm' })}Informasi</p>
        <ul class="list-disc space-y-1.5 pl-5">
          <li>Stok Sistem = stok di gudang (Tersedia + Perawatan + Karantina) di lokasi terpilih.</li>
          <li>Barang Serialized dihitung per unit/kode inventaris.</li>
          <li>Tanda ${icon('triangle-alert', { size: 'xs', className: 'inline text-amber-600' })} = barang belum terkumpul; harus kembali sebelum Mulai Hitung.</li>
        </ul>
      </div>
    </div>
  </div>`;
}

function stepThree(s, number, m, items) {
  const locs = m.locations.filter((l) => s.location_ids.includes(l.id)).map((l) => l.name).join(', ');
  const infoOnly = m.edit && m.status !== 'DRAFT';
  const info = `<div class="grid gap-x-8 md:grid-cols-2">
    ${summaryRows([
      ['file-text', 'Nama Opname', escapeHtml(s.name)],
      ['calendar', 'Periode', escapeHtml(`${formatDate(s.period_start)} – ${formatDate(s.period_end)}`)],
      ['map-pin', 'Lokasi', escapeHtml(locs)],
    ])}
    ${summaryRows([
      ['user-round', 'Penyelenggara', escapeHtml(s.organizer_name)],
      ['list', 'Cara Memilih', escapeHtml(SCOPE_LABEL[s.scope])],
      ['file-text', 'Deskripsi', escapeHtml(s.description)],
    ])}
  </div>`;
  const rows = items
    .map(
      (item, i) => `<tr>
        <td class="px-4 py-3 text-slate-500">${i + 1}</td>
        <td class="px-4 py-3"><p class="font-semibold text-slate-900">${escapeHtml(item.variant.name)}</p><p class="text-xs text-slate-500">${escapeHtml(item.variant.variant_code)}</p></td>
        <td class="px-4 py-3 text-slate-700">${escapeHtml(variantSpecText(item.variant))}${warningText(item) ? `<p class="mt-1 text-xs text-amber-700">${escapeHtml(warningText(item))}</p>` : ''}</td>
        <td class="px-4 py-3">${trackingBadge(item.tracking_type, 'sm')}</td>
        <td class="px-4 py-3 text-right font-semibold whitespace-nowrap text-slate-900">${formatNumber(item.total_system)} ${escapeHtml(uomOf(item.variant))}</td>
      </tr>`,
    )
    .join('');
  return `<div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
    <div class="min-w-0 space-y-4">
      ${card({ title: 'Konfirmasi Data Stock Opname', subtitle: 'Periksa kembali seluruh data sebelum menyimpan.', icon: 'clipboard-list', actions: button({ label: 'Edit Data', size: 'sm', icon: 'pencil', variant: 'secondary', attributes: { 'data-action': 'goto-step', 'data-step': 0 } }), body: info })}
      ${
        infoOnly
          ? ''
          : card({
              title: 'Daftar Peralatan yang Akan Diopname',
              icon: 'layers',
              padded: false,
              actions: button({ label: 'Edit Peralatan', size: 'sm', icon: 'pencil', variant: 'secondary', attributes: { 'data-action': 'goto-step', 'data-step': 1 } }),
              body: `<div class="mt-3 overflow-x-auto"><table class="w-full min-w-[620px] text-sm"><thead class="bg-slate-50 text-left text-xs font-semibold text-slate-600"><tr><th class="px-4 py-3">No.</th><th class="px-4 py-3">Peralatan</th><th class="px-4 py-3">Varian / Spesifikasi</th><th class="px-4 py-3">Tipe</th><th class="px-4 py-3 text-right">Stok Sistem</th></tr></thead><tbody class="divide-y divide-slate-100">${rows}</tbody></table></div>`,
            })
      }
    </div>
    <div class="space-y-4">
      ${infoOnly ? '' : selectionCard(items)}
      <div class="rounded-(--radius-card) border border-sky-100 bg-sky-50 p-4 text-sm text-slate-700">
        <p class="mb-2 font-semibold text-slate-900">${infoOnly ? 'Setelah disimpan' : 'Setelah Dibuat'}</p>
        <ul class="space-y-2">
          ${(infoOnly
            ? ['Perubahan tercatat di riwayat aktivitas.']
            : ['Status stock opname menjadi Draf; barang belum dikunci.', 'Klik "Mulai Hitung" setelah semua barang terkumpul.', 'Isi hasil hitung fisik, review selisih, lalu finalisasi.']
          )
            .map((t) => `<li class="flex gap-2">${icon('circle-check', { size: 'sm', className: 'mt-0.5 shrink-0 text-emerald-600' })}<span>${escapeHtml(t)}</span></li>`)
            .join('')}
        </ul>
      </div>
    </div>
  </div>`;
}

/* ---------- controller ---------- */

function createController(root, ctx, { edit }) {
  let s = initialState();
  let initialSnapshot = JSON.stringify(s);
  let number = '';
  let submitting = false;
  let advancing = false; // klik "Lanjutkan" berulang saat data lokasi dimuat tidak boleh melompati langkah
  const m = { edit, status: 'DRAFT', id: null, updated_at: null, categories: [], locations: [], picker: { search: '', category: '', tracking: '', page: 1, pageSize: PAGE_SIZE }, items: null, itemsKey: '' };
  const el = (sel) => qs(sel, root);
  const title = edit ? 'Edit Stock Opname' : 'Buat Stock Opname';
  const infoOnly = () => edit && m.status !== 'DRAFT';

  /** Seluruh barang di lokasi terpilih (all = true), di-cache per kombinasi lokasi. */
  async function loadItems() {
    const key = [...s.location_ids].sort().join(',');
    if (m.items && m.itemsKey === key) return m.items;
    const res = await stockOpnameService.availableItems({ all: true, filters: { location_id: s.location_ids } });
    if (!res.success) return res;
    m.items = res.data;
    m.itemsKey = key;
    const present = new Set(m.items.map((i) => i.variant.id));
    s.variant_ids = s.variant_ids.filter((id) => present.has(id));
    return m.items;
  }

  const selectedItems = () => {
    if (!m.items) return [];
    if (s.scope === 'ALL_IN_LOCATIONS') return m.items;
    const set = new Set(s.variant_ids);
    return m.items.filter((i) => set.has(i.variant.id));
  };

  async function refreshNumber() {
    if (edit) return;
    const res = await stockOpnameService.nextNumber(s.period_start);
    number = res.success ? res.data.opname_number : '';
    const input = el('#sof-number');
    if (input) input.value = number;
    refreshSummary();
  }

  function shell() {
    root.innerHTML = `${pageHeader({
      title: edit ? `Edit ${number}` : title,
      subtitle: edit ? (infoOnly() ? 'Penghitungan sudah dimulai: hanya data info yang dapat diubah.' : 'Ubah informasi, lokasi, dan daftar peralatan selama masih Draf.') : 'Buat kegiatan stock opname untuk memeriksa dan mencocokkan stok peralatan.',
      backHref: edit ? detailHref(m.id) : `#${BASE}`,
      backLabel: edit ? 'Kembali ke detail' : 'Kembali ke daftar',
    })}
      <div data-stepper class="mb-5"></div>
      <form data-so-form novalidate>
        <div data-step-body></div>
        <div class="sticky bottom-0 z-10 -mx-4 mt-6 flex items-center justify-between gap-2 border-t border-slate-200 bg-surface-app px-4 py-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8" data-footer></div>
      </form>`;
    renderStep();
  }

  function renderStep() {
    el('[data-stepper]').innerHTML = stepper({ steps: STEPS, current: s.step });
    el('[data-step-body]').innerHTML = s.step === 0 ? stepOne(s, number, m) : s.step === 1 ? stepTwo(s, m) : stepThree(s, number, m, selectedItems());
    el('[data-footer]').innerHTML = `${button({ label: 'Batal', variant: 'secondary', attributes: { 'data-action': 'cancel' } })}
      <div class="flex gap-2">
        ${button({ icon: 'arrow-left', variant: 'secondary', ariaLabel: 'Sebelumnya', disabled: s.step === 0, className: 'sm:hidden', attributes: { 'data-action': 'prev' } })}
        <span class="hidden sm:inline-flex">${button({ label: 'Sebelumnya', icon: 'arrow-left', variant: 'secondary', disabled: s.step === 0, attributes: { 'data-action': 'prev' } })}</span>
        ${s.step < 2 ? button({ label: 'Lanjutkan', iconRight: 'arrow-right', variant: 'primary', type: 'submit' }) : button({ label: edit ? 'Simpan Perubahan' : 'Buat Stock Opname', icon: 'save', variant: 'primary', type: 'submit' })}
      </div>`;
    if (s.step === 1 && !infoOnly()) renderPicker();
  }

  function refreshSummary() {
    const target = el('[data-summary]');
    if (target) target.innerHTML = summaryCard(s, number, m);
  }

  async function renderPicker() {
    const body = el('[data-picker-body]');
    if (!body) return;
    if (!m.items || m.itemsKey !== [...s.location_ids].sort().join(',')) {
      body.innerHTML = skeletonRows({ rows: 4 });
      const res = await loadItems();
      if (!Array.isArray(res)) {
        body.innerHTML = errorState({ compact: true, message: res.message, retryAction: 'picker-retry' });
        return;
      }
    }
    const p = m.picker;
    const term = p.search.trim().toLowerCase();
    const rows = m.items
      .filter((i) => !p.category || i.variant.category?.id === p.category)
      .filter((i) => !p.tracking || i.tracking_type === p.tracking)
      .filter((i) => {
        if (!term) return true;
        const a = i.variant.attributes;
        return [i.variant.variant_code, i.variant.catalog_code, i.variant.name, i.variant.brand?.name, a.color, a.length, a.size, a.model, a.specification].filter(Boolean).join(' ').toLowerCase().includes(term);
      });
    const meta = paginationMeta({ page: 1, pageSize: p.pageSize, totalItems: rows.length });
    meta.page = Math.min(Math.max(1, p.page), meta.total_pages);
    p.page = meta.page;
    const readonly = s.scope === 'ALL_IN_LOCATIONS';
    body.innerHTML = pickerTable(rows.slice((meta.page - 1) * p.pageSize, meta.page * p.pageSize), new Set(s.variant_ids), readonly);
    const chosen = selectedItems();
    el('[data-picker-footer]').innerHTML = `<p class="text-sm font-medium text-slate-700" data-picked-count>${formatNumber(chosen.length)} peralatan dipilih</p>${rows.length ? pagination({ meta }) : ''}`;
    el('[data-selection]').innerHTML = selectionCard(chosen);
  }

  function infoPayload() {
    return { name: s.name.trim(), period_start: s.period_start, period_end: s.period_end, organizer_name: s.organizer_name.trim(), description: s.description.trim() || null, location_ids: [...s.location_ids] };
  }

  function buildPayload() {
    const scope = { scope: s.scope, ...(s.scope === 'SELECTED' ? { variant_ids: [...s.variant_ids] } : {}) };
    if (!edit) return { ...infoPayload(), ...scope };
    const base = { id: m.id, updated_at: m.updated_at };
    if (infoOnly()) return { ...base, name: s.name.trim(), period_end: s.period_end, organizer_name: s.organizer_name.trim(), description: s.description.trim() || null };
    return { ...base, ...infoPayload(), ...scope };
  }

  function errorsForStep(step) {
    if (step === 0) return validateOpnameInfo(infoPayload(), { mode: edit ? 'update' : 'create', status: m.status });
    if (step === 1) {
      if (infoOnly()) return [];
      const errors = validateOpnameScope({ scope: s.scope, variant_ids: s.variant_ids });
      if (s.scope === 'ALL_IN_LOCATIONS' && m.items && !m.items.length) errors.push({ field: 'variant_ids', message: 'Tidak ada peralatan di lokasi terpilih.' });
      return errors;
    }
    return [];
  }

  function showErrors(errors) {
    const form = el('[data-so-form]');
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
    const res = edit ? await stockOpnameService.update(buildPayload()) : await stockOpnameService.create(buildPayload());
    setButtonLoading(btn, false);
    submitting = false;
    if (res.success) {
      initialSnapshot = JSON.stringify(s);
      toast.success(res.message, edit ? 'Stock opname diperbarui' : 'Stock opname dibuat');
      ctx.router.navigate(`${BASE}/detail`, { id: res.data.id });
      return;
    }
    if (res.code === 'VALIDATION_ERROR') {
      s.step = res.errors.some((e) => ['variant_ids', 'scope'].includes(e.field)) ? 1 : 0;
      m.items = null;
      renderStep();
      showErrors(res.errors);
      return;
    }
    toast.error(res.message, res.code === 'CONFLICT' ? 'Data berubah' : 'Gagal menyimpan');
  }

  async function next(btn) {
    if (advancing) return;
    advancing = true;
    try {
      await advance(btn);
    } finally {
      advancing = false;
    }
  }

  async function advance(btn) {
    const errors = errorsForStep(s.step);
    if (errors.length) {
      showErrors(errors);
      return;
    }
    if (s.step === 0 && !infoOnly()) {
      // Pastikan daftar barang lokasi terpilih sudah dimuat sebelum langkah 2/3.
      const res = await loadItems();
      if (!Array.isArray(res)) {
        toast.error(res.message);
        return;
      }
    }
    if (s.step < 2) {
      s.step += 1;
      renderStep();
      window.scrollTo({ top: 0 });
    } else submit(btn);
  }

  const pushSearch = debounce((v) => {
    m.picker.search = v;
    m.picker.page = 1;
    renderPicker();
  }, 250);

  const offs = [
    on(root, 'input', '[data-bind]', (_e, input) => {
      s[input.dataset.bind] = input.value;
      refreshSummary();
    }),
    on(root, 'change', '[data-bind]', (_e, input) => {
      s[input.dataset.bind] = input.value;
      if (input.dataset.bind === 'period_start') {
        el('#sof-end')?.setAttribute('min', input.value);
        refreshNumber();
      }
      refreshSummary();
    }),
    on(root, 'change', 'input[name="so_location"]', () => {
      s.location_ids = qsa('input[name="so_location"]:checked', root).map((i) => i.value);
      refreshSummary();
    }),
    on(root, 'change', 'input[name="so_scope"]', (_e, input) => {
      s.scope = input.value;
      renderPicker();
    }),
    on(root, 'change', '[data-pick]', (_e, input) => {
      const id = input.dataset.pick;
      s.variant_ids = input.checked ? [...new Set([...s.variant_ids, id])] : s.variant_ids.filter((x) => x !== id);
      input.closest('tr')?.classList.toggle('bg-primary-50/40', input.checked);
      const chosen = selectedItems();
      el('[data-picked-count]').textContent = `${formatNumber(chosen.length)} peralatan dipilih`;
      el('[data-selection]').innerHTML = selectionCard(chosen);
    }),
    on(root, 'input', '#sof-picker-search', (e) => pushSearch(e.target.value)),
    on(root, 'change', '[data-picker-filter]', (e) => {
      m.picker[e.target.dataset.pickerFilter] = e.target.value;
      m.picker.page = 1;
      renderPicker();
    }),
    on(root, 'change', '[data-action="page-size"]', (e) => {
      m.picker.pageSize = Number(e.target.value) || PAGE_SIZE;
      m.picker.page = 1;
      renderPicker();
    }),
    on(root, 'submit', '[data-so-form]', (e) => {
      e.preventDefault();
      next(e.submitter ?? root.querySelector('[data-footer] [type="submit"]'));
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
        case 'all-locations':
          s.location_ids = m.locations.map((l) => l.id);
          qsa('input[name="so_location"]', root).forEach((i) => (i.checked = true));
          refreshSummary();
          break;
        case 'cancel':
          if (JSON.stringify(s) === initialSnapshot || (await confirmDialog({ title: edit ? 'Batalkan perubahan?' : 'Batalkan pengisian?', message: 'Data yang sudah diisi akan hilang.', confirmLabel: 'Ya, Batalkan', tone: 'danger' }))) {
            initialSnapshot = JSON.stringify(s);
            ctx.router.navigate(edit ? `${BASE}/detail` : BASE, edit ? { id: m.id } : undefined);
          }
          break;
        case 'page': {
          const page = Number(t.dataset.page);
          if (page >= 1 && el('[data-picker-footer]')?.contains(t)) {
            m.picker.page = page;
            renderPicker();
          }
          break;
        }
        case 'picker-retry':
          m.items = null;
          renderPicker();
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
      root.innerHTML = `${pageHeader({ title, backHref: `#${BASE}` })}<div class="${CARD_CLASS}">${notFoundState({ title: 'Stock opname tidak ditemukan', message: 'ID stock opname tidak ada pada alamat halaman.' })}</div>`;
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
    if (edit) {
      const res = await stockOpnameService.get(ctx.query.id);
      if (!res.success) {
        root.innerHTML =
          res.code === 'NOT_FOUND'
            ? `${pageHeader({ title, backHref: `#${BASE}` })}<div class="${CARD_CLASS}">${notFoundState({ title: 'Stock opname tidak ditemukan', message: 'Data stock opname dengan ID tersebut tidak ada.', action: button({ label: 'Kembali ke Daftar', icon: 'arrow-left', variant: 'primary', href: `#${BASE}` }) })}</div>`
            : `${pageHeader({ title, backHref: `#${BASE}` })}<div class="${CARD_CLASS}">${errorState({ message: res.message, retryAction: 'retry' })}</div>`;
        return;
      }
      const d = res.data;
      if (!['DRAFT', 'COUNTING', 'REVIEW'].includes(d.status)) {
        root.innerHTML = `${pageHeader({ title, backHref: detailHref(d.id) })}<div class="${CARD_CLASS}">${notFoundState({ title: `Stock opname ${d.opname_number} sudah ${d.status === 'COMPLETED' ? 'selesai' : 'dibatalkan'}`, message: 'Stock opname yang sudah selesai atau batal tidak dapat diedit.', action: button({ label: 'Lihat Detail', icon: 'eye', variant: 'primary', href: detailHref(d.id) }) })}</div>`;
        return;
      }
      Object.assign(m, { status: d.status, id: d.id, updated_at: d.updated_at });
      number = d.opname_number;
      Object.assign(s, {
        name: d.name,
        period_start: d.period_start,
        period_end: d.period_end,
        organizer_name: d.organizer_name,
        description: d.description ?? '',
        location_ids: d.locations.map((l) => l.id),
        scope: d.scope,
        variant_ids: d.scope === 'SELECTED' ? [...new Set(d.lines.map((l) => l.variant.id))] : [],
      });
    } else {
      const numRes = await stockOpnameService.nextNumber(s.period_start);
      number = numRes.success ? numRes.data.opname_number : '';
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

export const stockOpnameCreatePage = pageFor(false);
export const stockOpnameEditPage = pageFor(true);
