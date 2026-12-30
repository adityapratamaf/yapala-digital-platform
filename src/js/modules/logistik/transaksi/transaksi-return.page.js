/**
 * Pengembalian Transaksi – satu sesi untuk seluruh inventaris, tanpa parsial (D-064, D-072, D-074, D-076).
 * Route: #/logistik/transaksi/kembali?id=TRX-00001
 * Mockup belum tersedia; tampilan mengikuti design system & halaman Transaksi lain.
 *  - Non-Serialized: jumlah dipecah per kondisi Baik / Rusak / Hilang (total = jumlah keluar).
 *  - Serialized: kondisi per unit.
 *  - Rusak → pilih Perawatan / Karantina; Rusak & Hilang wajib keterangan.
 */
import { escapeHtml, on, qs } from '../../../core/dom.js';
import { icon } from '../../../core/icons.js';
import { formatDate, formatNumber, toIsoDate } from '../../../core/utils.js';
import { button, setButtonLoading } from '../../../components/button.js';
import { card, CARD_CLASS } from '../../../components/card.js';
import { applyFieldErrors, dateInput, field, select, textarea, textInput } from '../../../components/form.js';
import { confirmDialog } from '../../../components/overlay.js';
import { pageHeader } from '../../../components/page-header.js';
import { errorState, loadingState, notFoundState } from '../../../components/states.js';
import { toast } from '../../../components/toast.js';
import { transaksiService } from '../../../services/logistik/transaksi.service.js';
import { NOTES_MAX, validateReturnTransaction } from '../../../services/logistik/transaksi.validation.js';
import { parseInteger } from '../inventaris/inventaris-form-utils.js';
import { trackingBadge, variantSpecText } from '../inventaris/inventaris-ui.js';
import { BASE, BORROWER_TYPE_LABEL, CONDITION_LABEL, DESTINATION_OPTIONS, detailHref, statusBadge, summaryRows, TYPE_LABEL, uomOf } from './transaksi-ui.js';

const CONDITION_OPTIONS = Object.entries(CONDITION_LABEL).map(([value, label]) => ({ value, label }));

function initialForm(d) {
  return {
    return_date: toIsoDate(new Date()),
    notes: '',
    lines: d.lines.map((l) =>
      l.tracking_type === 'SERIALIZED'
        ? { units: l.units.map((u) => ({ unit_id: u.id, condition: 'GOOD', destination: '', notes: '' })) }
        : { GOOD: String(l.quantity), DAMAGED: '0', LOST: '0', destination: '', damaged_notes: '', lost_notes: '' },
    ),
  };
}

/** Form → payload transaction.return; juga peta index outcome → nama field form. */
function buildPayload(d, f) {
  const fieldMap = {};
  const lines = d.lines.map((l, i) => {
    const s = f.lines[i];
    if (l.tracking_type === 'SERIALIZED') {
      return {
        line_id: l.id,
        units: s.units.map((u) => ({ unit_id: u.unit_id, condition: u.condition, destination: u.condition === 'DAMAGED' ? u.destination || null : null, notes: u.notes.trim() || null })),
      };
    }
    const outcomes = [];
    ['GOOD', 'DAMAGED', 'LOST'].forEach((cond) => {
      const qty = parseInteger(s[cond]);
      if (!qty) return;
      fieldMap[`lines[${i}].outcomes[${outcomes.length}]`] = `lines[${i}].${cond}`;
      outcomes.push({
        condition: cond,
        quantity: qty,
        destination: cond === 'DAMAGED' ? s.destination || null : null,
        notes: cond === 'DAMAGED' ? s.damaged_notes.trim() || null : cond === 'LOST' ? s.lost_notes.trim() || null : null,
      });
    });
    return { line_id: l.id, outcomes };
  });
  return { payload: { id: d.id, updated_at: d.updated_at, return_date: f.return_date, notes: f.notes.trim() || null, lines }, fieldMap };
}

/** "lines[0].outcomes[1].notes" → "lines[0].DAMAGED.notes" (nama field di form Non-Serialized). */
function mapErrors(errors, fieldMap) {
  return errors.map((e) => {
    const m = /^(lines\[\d+\]\.outcomes\[\d+\])\.(\w+)$/.exec(e.field);
    if (m && fieldMap[m[1]]) return { ...e, field: `${fieldMap[m[1]]}.${m[2] === 'quantity' ? 'quantity' : m[2]}` };
    return e;
  });
}

function nonSerializedBlock(l, i, s) {
  const uom = uomOf(l.variant);
  const qtyField = (cond, label) =>
    field({
      id: `tr-${i}-${cond}`,
      name: `lines[${i}].${cond}.quantity`,
      label,
      control: textInput({ id: `tr-${i}-${cond}`, type: 'number', inputMode: 'numeric', value: s[cond], attributes: { min: '0', max: String(l.quantity), step: '1', 'data-line': i, 'data-key': cond } }),
    });
  const damaged = parseInteger(s.DAMAGED) > 0;
  const lost = parseInteger(s.LOST) > 0;
  return `<div class="grid gap-3 sm:grid-cols-3">
      ${qtyField('GOOD', `Baik (${uom})`)}
      ${qtyField('DAMAGED', `Rusak (${uom})`)}
      ${qtyField('LOST', `Hilang (${uom})`)}
    </div>
    <p class="mt-1 hidden text-xs text-red-600" data-error-for="lines[${i}].outcomes"></p>
    <div class="mt-3 grid gap-3 sm:grid-cols-2 ${damaged ? '' : 'hidden'}" data-damaged-block="${i}">
      ${field({ id: `tr-${i}-dest`, name: `lines[${i}].DAMAGED.destination`, label: 'Tujuan barang rusak', required: true, control: select({ id: `tr-${i}-dest`, placeholder: 'Pilih tujuan', options: DESTINATION_OPTIONS, value: s.destination, attributes: { 'data-line': i, 'data-key': 'destination' } }) })}
      ${field({ id: `tr-${i}-dnotes`, name: `lines[${i}].DAMAGED.notes`, label: 'Keterangan rusak', required: true, control: textInput({ id: `tr-${i}-dnotes`, value: s.damaged_notes, maxLength: NOTES_MAX, placeholder: 'Contoh: sobek di bagian ujung', attributes: { 'data-line': i, 'data-key': 'damaged_notes' } }) })}
    </div>
    <div class="mt-3 ${lost ? '' : 'hidden'}" data-lost-block="${i}">
      ${field({ id: `tr-${i}-lnotes`, name: `lines[${i}].LOST.notes`, label: 'Keterangan hilang', required: true, control: textInput({ id: `tr-${i}-lnotes`, value: s.lost_notes, maxLength: NOTES_MAX, placeholder: 'Contoh: tertinggal di lokasi kegiatan', attributes: { 'data-line': i, 'data-key': 'lost_notes' } }) })}
    </div>`;
}

function serializedBlock(l, i, s) {
  const rows = l.units
    .map((u, j) => {
      const st = s.units[j];
      return `<li class="grid gap-2 py-3 md:grid-cols-[9rem_9rem_10rem_minmax(0,1fr)] md:items-start" data-unit-row="${escapeHtml(u.id)}">
        <p class="pt-2 font-semibold text-slate-900">${escapeHtml(u.inventory_code)}<span class="block text-xs font-normal text-slate-500">${escapeHtml(u.location?.name ?? '')}</span></p>
        ${field({ id: `tr-${i}-u${j}-cond`, name: `lines[${i}].units[${j}].condition`, control: select({ id: `tr-${i}-u${j}-cond`, options: CONDITION_OPTIONS, value: st.condition, attributes: { 'data-line': i, 'data-unit': j, 'data-key': 'condition', 'aria-label': `Kondisi ${u.inventory_code}` } }) })}
        <div class="${st.condition === 'DAMAGED' ? '' : 'invisible max-md:hidden'}">${field({ id: `tr-${i}-u${j}-dest`, name: `lines[${i}].units[${j}].destination`, control: select({ id: `tr-${i}-u${j}-dest`, placeholder: 'Tujuan', options: DESTINATION_OPTIONS, value: st.destination, attributes: { 'data-line': i, 'data-unit': j, 'data-key': 'destination', 'aria-label': `Tujuan ${u.inventory_code}` } }) })}</div>
        <div class="${st.condition === 'GOOD' ? 'invisible max-md:hidden' : ''}">${field({ id: `tr-${i}-u${j}-notes`, name: `lines[${i}].units[${j}].notes`, control: textInput({ id: `tr-${i}-u${j}-notes`, value: st.notes, maxLength: NOTES_MAX, placeholder: 'Keterangan', attributes: { 'data-line': i, 'data-unit': j, 'data-key': 'notes', 'aria-label': `Keterangan ${u.inventory_code}` } }) })}</div>
      </li>`;
    })
    .join('');
  return `<div class="hidden grid-cols-[9rem_9rem_10rem_minmax(0,1fr)] gap-2 text-xs font-medium text-slate-500 md:grid"><span>Unit</span><span>Kondisi</span><span>Tujuan (rusak)</span><span>Keterangan</span></div>
    <ul class="divide-y divide-slate-100">${rows}</ul>
    <p class="mt-1 hidden text-xs text-red-600" data-error-for="lines[${i}].units"></p>`;
}

function linesHtml(d, f) {
  return d.lines
    .map(
      (l, i) => `<section class="${CARD_CLASS} p-4 sm:p-5" data-line-block="${i}">
        <div class="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div class="min-w-0"><p class="font-semibold text-slate-900">${i + 1}. ${escapeHtml(l.variant.name)} <span class="font-medium text-slate-500">· ${escapeHtml(l.variant.variant_code)}</span></p><p class="text-sm text-slate-600">${escapeHtml(variantSpecText(l.variant))}</p></div>
          <div class="flex items-center gap-2">${trackingBadge(l.tracking_type, 'sm')}<span class="rounded-md bg-slate-100 px-2 py-0.5 text-sm font-semibold text-slate-800">${formatNumber(l.quantity)} ${escapeHtml(uomOf(l.variant))}</span></div>
        </div>
        ${l.tracking_type === 'SERIALIZED' ? serializedBlock(l, i, f.lines[i]) : `<p class="mb-3 text-xs text-slate-500">Kembali ke lokasi asal: <strong>${escapeHtml(l.location?.name ?? '-')}</strong></p>${nonSerializedBlock(l, i, f.lines[i])}`}
      </section>`,
    )
    .join('');
}

function counts(d, f) {
  const c = { GOOD: 0, DAMAGED: 0, LOST: 0 };
  d.lines.forEach((l, i) => {
    const s = f.lines[i];
    if (l.tracking_type === 'SERIALIZED') s.units.forEach((u) => (c[u.condition] += 1));
    else ['GOOD', 'DAMAGED', 'LOST'].forEach((k) => (c[k] += parseInteger(s[k]) || 0));
  });
  return c;
}

function sideSummary(d, f) {
  const c = counts(d, f);
  const total = d.summary.unit_count;
  const sum = c.GOOD + c.DAMAGED + c.LOST;
  return card({
    title: 'Ringkasan Pengembalian',
    icon: 'clipboard-list',
    body: `<ul class="space-y-2 text-sm">
      <li class="flex justify-between"><span class="flex items-center gap-2 text-slate-700"><span class="h-2.5 w-2.5 rounded-full bg-emerald-500"></span>Baik → Tersedia</span><span class="font-semibold text-slate-900">${formatNumber(c.GOOD)}</span></li>
      <li class="flex justify-between"><span class="flex items-center gap-2 text-slate-700"><span class="h-2.5 w-2.5 rounded-full bg-amber-500"></span>Rusak → Perawatan/Karantina</span><span class="font-semibold text-slate-900">${formatNumber(c.DAMAGED)}</span></li>
      <li class="flex justify-between"><span class="flex items-center gap-2 text-slate-700"><span class="h-2.5 w-2.5 rounded-full bg-red-500"></span>Hilang → keluar dari stok</span><span class="font-semibold text-slate-900">${formatNumber(c.LOST)}</span></li>
    </ul>
    <div class="mt-3 flex items-center justify-between rounded-lg px-3 py-3 text-sm font-semibold ${sum === total ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}"><span>Dicatat</span><span data-return-total>${formatNumber(sum)} / ${formatNumber(total)} unit</span></div>`,
  });
}

function createController(root, initialCtx) {
  const ctx = initialCtx;
  let d = null;
  let f = null;
  let submitting = false;
  const el = (s) => qs(s, root);

  function renderNotFound(message) {
    root.innerHTML = `${pageHeader({ title: 'Pengembalian', backHref: `#${BASE}` })}<div class="${CARD_CLASS}">${notFoundState({ title: 'Transaksi tidak ditemukan', message, action: button({ label: 'Kembali ke Daftar Transaksi', icon: 'arrow-left', variant: 'primary', href: `#${BASE}` }) })}</div>`;
  }

  async function load() {
    const id = ctx.query.id;
    if (typeof id !== 'string' || !id.trim()) {
      renderNotFound('ID transaksi tidak ada pada alamat halaman.');
      return;
    }
    root.innerHTML = loadingState({ label: 'Memuat transaksi…' });
    const res = await transaksiService.get(id);
    if (!res.success) {
      if (res.code === 'NOT_FOUND') renderNotFound('Data transaksi dengan ID tersebut tidak ada.');
      else root.innerHTML = `${pageHeader({ title: 'Pengembalian', backHref: `#${BASE}` })}<div class="${CARD_CLASS}">${errorState({ message: res.message, retryAction: 'retry' })}</div>`;
      return;
    }
    d = res.data;
    if (d.status !== 'ONGOING') {
      root.innerHTML = `${pageHeader({ title: 'Pengembalian', backHref: detailHref(d.id) })}<div class="${CARD_CLASS}">${notFoundState({
        title: `Transaksi ${d.transaction_number} sudah ${d.status === 'COMPLETED' ? 'selesai' : 'dibatalkan'}`,
        message: 'Pengembalian hanya dapat dicatat satu kali untuk transaksi yang masih berjalan.',
        action: button({ label: 'Lihat Detail', icon: 'eye', variant: 'primary', href: detailHref(d.id) }),
      })}</div>`;
      return;
    }
    f = initialForm(d);
    render();
  }

  function render() {
    root.innerHTML = `${pageHeader({ title: `Pengembalian ${d.transaction_number}`, subtitle: 'Catat kondisi seluruh inventaris dalam satu sesi (tanpa pengembalian parsial).', backHref: detailHref(d.id), backLabel: 'Kembali ke detail' })}
      <form data-return-form novalidate>
        <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div class="min-w-0 space-y-4">
            ${card({
              title: 'Data Pengembalian',
              icon: 'undo-2',
              body: `<div class="grid gap-4 md:grid-cols-2">
                ${field({ id: 'tr-date', name: 'return_date', label: 'Tanggal Pengembalian', required: true, hint: `Antara ${formatDate(d.transaction_date)} dan hari ini.`, control: dateInput({ id: 'tr-date', value: f.return_date, min: d.transaction_date, max: toIsoDate(new Date()) }) })}
                ${field({ id: 'tr-notes', name: 'notes', label: 'Catatan', optionalHint: true, maxLength: NOTES_MAX, control: textarea({ id: 'tr-notes', rows: 1, maxLength: NOTES_MAX, placeholder: 'Catatan umum pengembalian' }) })}
              </div>`,
            })}
            <p class="hidden text-sm text-red-600" data-error-for="lines"></p>
            ${linesHtml(d, f)}
          </div>
          <div class="space-y-4">
            ${card({
              title: 'Transaksi',
              icon: 'file-text',
              actions: statusBadge(d, 'sm'),
              body: summaryRows([
                ['arrow-left-right', 'Jenis', escapeHtml(TYPE_LABEL[d.type])],
                ['user-round', 'Peminjam', `${escapeHtml(d.borrower_name)} <span class="text-xs text-slate-500">(${escapeHtml(BORROWER_TYPE_LABEL[d.borrower_type])})</span>`],
                ['mountain', 'Kegiatan', escapeHtml(d.activity)],
                ['calendar-clock', 'Jatuh Tempo', escapeHtml(formatDate(d.due_date))],
              ]),
            })}
            <div data-side-summary>${sideSummary(d, f)}</div>
            <div class="rounded-(--radius-card) border border-sky-100 bg-sky-50 p-4 text-sm text-slate-700">
              <p class="mb-2 flex items-center gap-2 font-semibold text-slate-900">${icon('info', { size: 'sm' })}Ketentuan</p>
              <ul class="list-disc space-y-1.5 pl-5">
                <li>Semua inventaris wajib dicatat; total per baris harus sama dengan jumlah keluar.</li>
                <li>Barang Baik kembali ke lokasi asal sebagai Tersedia.</li>
                <li>Barang Rusak masuk Perawatan atau Karantina; Hilang keluar dari stok. Keduanya wajib keterangan.</li>
              </ul>
            </div>
          </div>
        </div>
        <div class="sticky bottom-0 z-10 -mx-4 mt-6 flex items-center justify-between gap-2 border-t border-slate-200 bg-surface-app px-4 py-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          ${button({ label: 'Batal', variant: 'secondary', href: detailHref(d.id) })}
          ${button({ label: 'Simpan Pengembalian', icon: 'save', variant: 'primary', type: 'submit' })}
        </div>
      </form>`;
  }

  function refreshSide() {
    const target = el('[data-side-summary]');
    if (target) target.innerHTML = sideSummary(d, f);
  }

  function showErrors(errors) {
    const form = el('[data-return-form]');
    const unmatched = applyFieldErrors(form, errors);
    unmatched.forEach((u) => {
      const target = form.querySelector(`[data-error-for="${CSS.escape(u.field)}"]`);
      if (target) {
        target.textContent = u.message;
        target.classList.remove('hidden');
      }
    });
    const rest = unmatched.filter((u) => !form.querySelector(`[data-error-for="${CSS.escape(u.field)}"]`));
    toast.error(rest.length ? rest.map((u) => u.message).join(' ') : 'Periksa kembali isian yang ditandai.', 'Pengembalian belum lengkap');
    form.querySelector('[aria-invalid="true"], [data-error-for]:not(.hidden)')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function collectTop() {
    f.return_date = el('#tr-date').value;
    f.notes = el('#tr-notes').value;
  }

  async function submit(btn) {
    if (submitting) return;
    collectTop();
    const { payload, fieldMap } = buildPayload(d, f);
    const shape = d.lines.map((l) => ({ id: l.id, tracking_type: l.tracking_type, quantity: l.quantity, unit_ids: l.units.map((u) => u.id) }));
    const errors = validateReturnTransaction(payload, shape, { transactionDate: d.transaction_date, today: toIsoDate(new Date()) });
    if (errors.length) {
      showErrors(mapErrors(errors, fieldMap));
      return;
    }
    const c = counts(d, f);
    const ok = await confirmDialog({
      title: 'Simpan pengembalian?',
      message: `${c.GOOD} baik, ${c.DAMAGED} rusak, ${c.LOST} hilang. Setelah disimpan, transaksi selesai dan tidak dapat diubah.`,
      confirmLabel: 'Ya, Simpan',
      tone: c.LOST || c.DAMAGED ? 'danger' : 'primary',
    });
    if (!ok) return;
    submitting = true;
    setButtonLoading(btn, true, 'Menyimpan…');
    const res = await transaksiService.returnItems(payload);
    setButtonLoading(btn, false);
    submitting = false;
    if (res.success) {
      toast.success(res.message, 'Pengembalian dicatat');
      ctx.router.navigate(`${BASE}/detail`, { id: d.id });
      return;
    }
    if (res.code === 'VALIDATION_ERROR') {
      showErrors(mapErrors(res.errors, fieldMap));
      return;
    }
    toast.error(res.message, res.code === 'CONFLICT' ? 'Data berubah' : 'Gagal menyimpan');
    if (res.code === 'CONFLICT') load();
  }

  const onEdit = (_e, input) => {
    const i = Number(input.dataset.line);
    const key = input.dataset.key;
    if (input.dataset.unit !== undefined) {
      const u = f.lines[i].units[Number(input.dataset.unit)];
      u[key] = input.value;
      if (key === 'condition') {
        collectTop();
        const scroll = window.scrollY;
        const block = el(`[data-line-block="${i}"]`);
        const fresh = document.createElement('div');
        fresh.innerHTML = linesHtml(d, f);
        block.replaceWith(fresh.querySelector(`[data-line-block="${i}"]`));
        window.scrollTo({ top: scroll });
      }
    } else {
      f.lines[i][key] = input.value;
      if (['DAMAGED', 'LOST'].includes(key)) {
        el(`[data-damaged-block="${i}"]`)?.classList.toggle('hidden', !(parseInteger(f.lines[i].DAMAGED) > 0));
        el(`[data-lost-block="${i}"]`)?.classList.toggle('hidden', !(parseInteger(f.lines[i].LOST) > 0));
      }
    }
    refreshSide();
  };

  const offs = [
    on(root, 'input', '[data-line]', onEdit),
    on(root, 'change', 'select[data-line]', onEdit),
    on(root, 'submit', '[data-return-form]', (e) => {
      e.preventDefault();
      submit(e.submitter ?? root.querySelector('[data-return-form] [type="submit"]'));
    }),
    on(root, 'click', '[data-action="retry"]', () => load()),
  ];

  load();

  return {
    destroy() {
      offs.forEach((off) => off());
    },
  };
}

let controller = null;

export default {
  render() {
    return loadingState({ label: 'Memuat transaksi…' });
  },
  mount(root, ctx) {
    controller = createController(root, ctx);
    return () => {
      controller?.destroy();
      controller = null;
    };
  },
};
