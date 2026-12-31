/**
 * Selesaikan Perawatan – hasil seluruh barang dalam satu sesi (D-082, D-083, D-085, D-094, D-095).
 * Route: #/logistik/perawatan/selesai?id=MNT-00001
 * Pola mengikuti halaman Pengembalian Transaksi:
 *  - Non-Serialized: jumlah dipecah per hasil (total = jumlah dirawat); tindakan per hasil.
 *  - Serialized: hasil & tindakan per unit.
 *  - Dihapuskan wajib keterangan dan mengurangi stok (ledger "Dihapuskan").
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
import { perawatanService } from '../../../services/logistik/perawatan.service.js';
import { NOTES_MAX, validateCompleteMaintenance } from '../../../services/logistik/perawatan.validation.js';
import { parseInteger } from '../inventaris/inventaris-form-utils.js';
import { trackingBadge, variantSpecText } from '../inventaris/inventaris-ui.js';
import { summaryRows, uomOf } from '../transaksi/transaksi-ui.js';
import { ACTION_OPTIONS, BASE, detailHref, RESULT_DEST, RESULT_LABEL, RESULT_OPTIONS, SOURCE_LABEL, statusBadges, TYPE_LABEL } from './perawatan-ui.js';

const RESULTS = ['FIT', 'NEEDS_REPAIR', 'UNFIT', 'DISPOSED'];
const DOT = { FIT: 'bg-emerald-500', NEEDS_REPAIR: 'bg-amber-500', UNFIT: 'bg-slate-500', DISPOSED: 'bg-red-500' };

function initialForm(d) {
  return {
    completed_date: toIsoDate(new Date()),
    cost: d.cost === null || d.cost === undefined ? '' : String(d.cost),
    result_summary: '',
    follow_up: '',
    next_maintenance_date: d.next_maintenance_date ?? '',
    lines: d.lines.map((l) => {
      const action = l.planned_action ?? 'NONE';
      if (l.tracking_type === 'SERIALIZED') return { units: l.units.map((u) => ({ unit_id: u.id, result: 'FIT', action, action_notes: '', notes: '' })) };
      return Object.fromEntries(RESULTS.map((r) => [r, { quantity: r === 'FIT' ? String(l.quantity) : '0', action, action_notes: '', notes: '' }]));
    }),
  };
}

/** Form → payload maintenance.complete; juga peta index outcome → nama field form. */
function buildPayload(d, f) {
  const fieldMap = {};
  const lines = d.lines.map((l, i) => {
    const s = f.lines[i];
    if (l.tracking_type === 'SERIALIZED') {
      return { line_id: l.id, units: s.units.map((u) => ({ unit_id: u.unit_id, result: u.result, action: u.action, action_notes: u.action_notes.trim() || null, notes: u.notes.trim() || null })) };
    }
    const outcomes = [];
    RESULTS.forEach((r) => {
      const qty = parseInteger(s[r].quantity);
      if (!qty) return;
      fieldMap[`lines[${i}].outcomes[${outcomes.length}]`] = `lines[${i}].${r}`;
      outcomes.push({ result: r, quantity: qty, action: s[r].action, action_notes: s[r].action_notes.trim() || null, notes: s[r].notes.trim() || null });
    });
    return { line_id: l.id, outcomes };
  });
  const cost = f.cost.trim() === '' ? null : parseInteger(f.cost);
  return {
    payload: {
      id: d.id,
      updated_at: d.updated_at,
      completed_date: f.completed_date,
      result_summary: f.result_summary.trim() || null,
      follow_up: f.follow_up.trim() || null,
      next_maintenance_date: f.next_maintenance_date || null,
      cost,
      lines,
    },
    fieldMap,
  };
}

/** "lines[0].outcomes[1].notes" → "lines[0].DISPOSED.notes". */
function mapErrors(errors, fieldMap) {
  return errors.map((e) => {
    const m = /^(lines\[\d+\]\.outcomes\[\d+\])\.(\w+)$/.exec(e.field);
    if (m && fieldMap[m[1]]) return { ...e, field: `${fieldMap[m[1]]}.${m[2]}` };
    return e;
  });
}

function outcomeDetail(i, r, st) {
  return `<div class="grid gap-2 rounded-lg bg-slate-50 p-3 md:grid-cols-[12rem_minmax(0,1fr)_minmax(0,1fr)] ${parseInteger(st.quantity) > 0 ? '' : 'hidden'}" data-outcome-block="${i}-${r}">
    <p class="flex items-center gap-2 text-sm font-medium text-slate-800 md:col-span-3"><span class="h-2.5 w-2.5 rounded-full ${DOT[r]}"></span>${escapeHtml(RESULT_LABEL[r])} → ${escapeHtml(RESULT_DEST[r])}</p>
    ${field({ id: `mc-${i}-${r}-action`, name: `lines[${i}].${r}.action`, control: select({ id: `mc-${i}-${r}-action`, size: 'sm', options: ACTION_OPTIONS, value: st.action, attributes: { 'data-line': i, 'data-result': r, 'data-key': 'action', 'aria-label': `Tindakan ${RESULT_LABEL[r]}` } }) })}
    ${field({ id: `mc-${i}-${r}-anotes`, name: `lines[${i}].${r}.action_notes`, control: textInput({ id: `mc-${i}-${r}-anotes`, value: st.action_notes, maxLength: NOTES_MAX, placeholder: 'Keterangan tindakan (opsional)', attributes: { 'data-line': i, 'data-result': r, 'data-key': 'action_notes' } }) })}
    ${field({ id: `mc-${i}-${r}-notes`, name: `lines[${i}].${r}.notes`, control: textInput({ id: `mc-${i}-${r}-notes`, value: st.notes, maxLength: NOTES_MAX, placeholder: r === 'DISPOSED' ? 'Keterangan dihapuskan (wajib)' : 'Catatan hasil (opsional)', attributes: { 'data-line': i, 'data-result': r, 'data-key': 'notes' } }) })}
  </div>`;
}

function nonSerializedBlock(l, i, s) {
  const uom = uomOf(l.variant);
  const qtyField = (r) =>
    field({
      id: `mc-${i}-${r}`,
      name: `lines[${i}].${r}.quantity`,
      label: `${RESULT_LABEL[r]} (${uom})`,
      control: textInput({ id: `mc-${i}-${r}`, type: 'number', inputMode: 'numeric', value: s[r].quantity, attributes: { min: '0', max: String(l.quantity), step: '1', 'data-line': i, 'data-result': r, 'data-key': 'quantity' } }),
    });
  return `<div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">${RESULTS.map(qtyField).join('')}</div>
    <p class="mt-1 hidden text-xs text-red-600" data-error-for="lines[${i}].outcomes"></p>
    <div class="mt-3 space-y-2">${RESULTS.map((r) => outcomeDetail(i, r, s[r])).join('')}</div>`;
}

function serializedBlock(l, i, s) {
  const rows = l.units
    .map((u, j) => {
      const st = s.units[j];
      const attrs = (key) => ({ 'data-line': i, 'data-unit': j, 'data-key': key });
      return `<li class="grid gap-2 py-3 md:grid-cols-[8rem_10rem_10rem_minmax(0,1fr)_minmax(0,1fr)] md:items-start" data-unit-row="${escapeHtml(u.id)}">
        <p class="pt-2 font-semibold text-slate-900">${escapeHtml(u.inventory_code)}<span class="block text-xs font-normal text-slate-500">${escapeHtml(u.location?.name ?? '')}${u.source ? ` · dari ${escapeHtml(SOURCE_LABEL[u.source] ?? '')}` : ''}</span></p>
        ${field({ id: `mc-${i}-u${j}-result`, name: `lines[${i}].units[${j}].result`, control: select({ id: `mc-${i}-u${j}-result`, options: RESULT_OPTIONS, value: st.result, attributes: { ...attrs('result'), 'aria-label': `Hasil ${u.inventory_code}` } }) })}
        ${field({ id: `mc-${i}-u${j}-action`, name: `lines[${i}].units[${j}].action`, control: select({ id: `mc-${i}-u${j}-action`, options: ACTION_OPTIONS, value: st.action, attributes: { ...attrs('action'), 'aria-label': `Tindakan ${u.inventory_code}` } }) })}
        ${field({ id: `mc-${i}-u${j}-anotes`, name: `lines[${i}].units[${j}].action_notes`, control: textInput({ id: `mc-${i}-u${j}-anotes`, value: st.action_notes, maxLength: NOTES_MAX, placeholder: 'Keterangan tindakan', attributes: { ...attrs('action_notes'), 'aria-label': `Keterangan tindakan ${u.inventory_code}` } }) })}
        ${field({ id: `mc-${i}-u${j}-notes`, name: `lines[${i}].units[${j}].notes`, control: textInput({ id: `mc-${i}-u${j}-notes`, value: st.notes, maxLength: NOTES_MAX, placeholder: st.result === 'DISPOSED' ? 'Keterangan dihapuskan (wajib)' : 'Catatan hasil', attributes: { ...attrs('notes'), 'aria-label': `Catatan ${u.inventory_code}` } }) })}
      </li>`;
    })
    .join('');
  return `<div class="hidden grid-cols-[8rem_10rem_10rem_minmax(0,1fr)_minmax(0,1fr)] gap-2 text-xs font-medium text-slate-500 md:grid"><span>Unit</span><span>Hasil</span><span>Tindakan</span><span>Keterangan tindakan</span><span>Catatan</span></div>
    <ul class="divide-y divide-slate-100">${rows}</ul>
    <p class="mt-1 hidden text-xs text-red-600" data-error-for="lines[${i}].units"></p>`;
}

function lineBlock(l, i, f) {
  const where = l.tracking_type === 'SERIALIZED' ? '' : `<p class="mb-3 text-xs text-slate-500">Lokasi: <strong>${escapeHtml(l.location?.name ?? '-')}</strong> · dari kelompok ${escapeHtml(SOURCE_LABEL[l.source] ?? '-')}</p>`;
  return `<section class="${CARD_CLASS} p-4 sm:p-5" data-line-block="${i}">
    <div class="mb-3 flex flex-wrap items-start justify-between gap-2">
      <div class="min-w-0"><p class="font-semibold text-slate-900">${i + 1}. ${escapeHtml(l.variant.name)} <span class="font-medium text-slate-500">· ${escapeHtml(l.variant.variant_code)}</span></p><p class="text-sm text-slate-600">${escapeHtml(variantSpecText(l.variant))}</p></div>
      <div class="flex items-center gap-2">${trackingBadge(l.tracking_type, 'sm')}<span class="rounded-md bg-slate-100 px-2 py-0.5 text-sm font-semibold text-slate-800">${formatNumber(l.quantity)} ${escapeHtml(uomOf(l.variant))}</span></div>
    </div>
    ${where}
    ${l.tracking_type === 'SERIALIZED' ? serializedBlock(l, i, f.lines[i]) : nonSerializedBlock(l, i, f.lines[i])}
  </section>`;
}

function counts(d, f) {
  const c = Object.fromEntries(RESULTS.map((r) => [r, 0]));
  d.lines.forEach((l, i) => {
    const s = f.lines[i];
    if (l.tracking_type === 'SERIALIZED') s.units.forEach((u) => (c[u.result] += 1));
    else RESULTS.forEach((r) => (c[r] += parseInteger(s[r].quantity) || 0));
  });
  return c;
}

function sideSummary(d, f) {
  const c = counts(d, f);
  const total = d.summary.unit_count;
  const sum = RESULTS.reduce((s, r) => s + c[r], 0);
  return card({
    title: 'Ringkasan Hasil',
    icon: 'clipboard-list',
    body: `<ul class="space-y-2 text-sm">${RESULTS.map(
      (r) => `<li class="flex justify-between"><span class="flex items-center gap-2 text-slate-700"><span class="h-2.5 w-2.5 rounded-full ${DOT[r]}"></span>${escapeHtml(RESULT_LABEL[r])} → ${escapeHtml(RESULT_DEST[r])}</span><span class="font-semibold text-slate-900">${formatNumber(c[r])}</span></li>`,
    ).join('')}</ul>
    <div class="mt-3 flex items-center justify-between rounded-lg px-3 py-3 text-sm font-semibold ${sum === total ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}"><span>Dicatat</span><span data-complete-total>${formatNumber(sum)} / ${formatNumber(total)} unit</span></div>`,
  });
}

function createController(root, initialCtx) {
  const ctx = initialCtx;
  let d = null;
  let f = null;
  let submitting = false;
  const el = (s) => qs(s, root);

  function renderNotFound(message) {
    root.innerHTML = `${pageHeader({ title: 'Selesaikan Perawatan', backHref: `#${BASE}` })}<div class="${CARD_CLASS}">${notFoundState({ title: 'Perawatan tidak ditemukan', message, action: button({ label: 'Kembali ke Daftar Perawatan', icon: 'arrow-left', variant: 'primary', href: `#${BASE}` }) })}</div>`;
  }

  async function load() {
    const id = ctx.query.id;
    if (typeof id !== 'string' || !id.trim()) {
      renderNotFound('ID perawatan tidak ada pada alamat halaman.');
      return;
    }
    root.innerHTML = loadingState({ label: 'Memuat perawatan…' });
    const res = await perawatanService.get(id);
    if (!res.success) {
      if (res.code === 'NOT_FOUND') renderNotFound('Data perawatan dengan ID tersebut tidak ada.');
      else root.innerHTML = `${pageHeader({ title: 'Selesaikan Perawatan', backHref: `#${BASE}` })}<div class="${CARD_CLASS}">${errorState({ message: res.message, retryAction: 'retry' })}</div>`;
      return;
    }
    d = res.data;
    if (d.status !== 'IN_PROGRESS') {
      const word = { SCHEDULED: 'belum dimulai', COMPLETED: 'sudah selesai', CANCELLED: 'sudah dibatalkan' }[d.status];
      root.innerHTML = `${pageHeader({ title: 'Selesaikan Perawatan', backHref: detailHref(d.id) })}<div class="${CARD_CLASS}">${notFoundState({
        title: `Perawatan ${d.maintenance_number} ${word}`,
        message: d.status === 'SCHEDULED' ? 'Mulai perawatan terlebih dahulu dari halaman detail, lalu catat hasilnya.' : 'Hasil perawatan hanya dapat dicatat satu kali untuk perawatan yang sedang berjalan.',
        action: button({ label: 'Lihat Detail', icon: 'eye', variant: 'primary', href: detailHref(d.id) }),
      })}</div>`;
      return;
    }
    f = initialForm(d);
    render();
  }

  function render() {
    root.innerHTML = `${pageHeader({ title: `Selesaikan ${d.maintenance_number}`, subtitle: 'Catat hasil pemeriksaan seluruh barang dalam satu sesi.', backHref: detailHref(d.id), backLabel: 'Kembali ke detail' })}
      <form data-complete-form novalidate>
        <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div class="min-w-0 space-y-4">
            ${card({
              title: 'Data Penyelesaian',
              icon: 'circle-check',
              body: `<div class="grid gap-4 md:grid-cols-3">
                ${field({ id: 'mc-date', name: 'completed_date', label: 'Tanggal Selesai', required: true, hint: `Antara ${formatDate(d.started_date)} dan hari ini.`, control: dateInput({ id: 'mc-date', value: f.completed_date, min: d.started_date, max: toIsoDate(new Date()) }) })}
                ${field({ id: 'mc-cost', name: 'cost', label: 'Biaya (Rp)', optionalHint: true, control: textInput({ id: 'mc-cost', value: f.cost, inputMode: 'numeric', icon: 'wallet', placeholder: 'Contoh: 50000' }) })}
                ${field({ id: 'mc-next', name: 'next_maintenance_date', label: 'Perawatan Berikutnya', optionalHint: true, hint: 'Rekomendasi; tanpa notifikasi.', control: dateInput({ id: 'mc-next', value: f.next_maintenance_date }) })}
                ${field({ id: 'mc-summary', name: 'result_summary', label: 'Ringkasan Hasil', optionalHint: true, className: 'md:col-span-3', maxLength: NOTES_MAX, control: textarea({ id: 'mc-summary', rows: 2, maxLength: NOTES_MAX, placeholder: 'Contoh: semua carabiner berfungsi normal, 1 gate macet' }) })}
                ${field({ id: 'mc-follow', name: 'follow_up', label: 'Rencana Tindak Lanjut', optionalHint: true, className: 'md:col-span-3', maxLength: NOTES_MAX, control: textarea({ id: 'mc-follow', rows: 2, maxLength: NOTES_MAX, placeholder: 'Contoh: ganti spring gate, periksa ulang minggu depan' }) })}
              </div>`,
            })}
            <p class="hidden text-sm text-red-600" data-error-for="lines"></p>
            ${d.lines.map((l, i) => lineBlock(l, i, f)).join('')}
          </div>
          <div class="space-y-4">
            ${card({
              title: 'Perawatan',
              icon: 'wrench',
              actions: `<div class="flex gap-1">${statusBadges(d, 'sm')}</div>`,
              body: summaryRows([
                ['clipboard-list', 'Nama', escapeHtml(d.name)],
                ['wrench', 'Jenis', escapeHtml(TYPE_LABEL[d.maintenance_type])],
                ['calendar', 'Mulai', escapeHtml(formatDate(d.started_date))],
                ['hammer', 'Pelaksana', escapeHtml(d.executor_name)],
              ]),
            })}
            <div data-side-summary>${sideSummary(d, f)}</div>
            <div class="rounded-(--radius-card) border border-sky-100 bg-sky-50 p-4 text-sm text-slate-700">
              <p class="mb-2 flex items-center gap-2 font-semibold text-slate-900">${icon('info', { size: 'sm' })}Ketentuan</p>
              <ul class="list-disc space-y-1.5 pl-5">
                <li>Semua barang wajib dicatat; total per baris harus sama dengan jumlah dirawat.</li>
                <li>Layak → Tersedia; Perlu Perbaikan → tetap Perawatan; Tidak Layak → Karantina.</li>
                <li>Dihapuskan keluar dari stok dan wajib keterangan.</li>
                <li>Setelah disimpan, perawatan selesai dan terkunci.</li>
              </ul>
            </div>
          </div>
        </div>
        <div class="sticky bottom-0 z-10 -mx-4 mt-6 flex items-center justify-between gap-2 border-t border-slate-200 bg-surface-app px-4 py-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          ${button({ label: 'Batal', variant: 'secondary', href: detailHref(d.id) })}
          ${button({ label: 'Simpan Hasil', icon: 'save', variant: 'primary', type: 'submit' })}
        </div>
      </form>`;
  }

  function refreshSide() {
    const target = el('[data-side-summary]');
    if (target) target.innerHTML = sideSummary(d, f);
  }

  function showErrors(errors) {
    const form = el('[data-complete-form]');
    const unmatched = applyFieldErrors(form, errors);
    unmatched.forEach((u) => {
      const target = form.querySelector(`[data-error-for="${CSS.escape(u.field)}"]`);
      if (target) {
        target.textContent = u.message;
        target.classList.remove('hidden');
      }
    });
    const rest = unmatched.filter((u) => !form.querySelector(`[data-error-for="${CSS.escape(u.field)}"]`));
    toast.error(rest.length ? rest.map((u) => u.message).join(' ') : 'Periksa kembali isian yang ditandai.', 'Hasil belum lengkap');
    form.querySelector('[aria-invalid="true"], [data-error-for]:not(.hidden)')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function collectTop() {
    f.completed_date = el('#mc-date').value;
    f.cost = el('#mc-cost').value;
    f.next_maintenance_date = el('#mc-next').value;
    f.result_summary = el('#mc-summary').value;
    f.follow_up = el('#mc-follow').value;
  }

  async function submit(btn) {
    if (submitting) return;
    collectTop();
    const { payload, fieldMap } = buildPayload(d, f);
    const shape = d.lines.map((l) => ({ id: l.id, tracking_type: l.tracking_type, quantity: l.quantity, unit_ids: l.units.map((u) => u.id) }));
    const errors = validateCompleteMaintenance(payload, shape, { startedDate: d.started_date, today: toIsoDate(new Date()) });
    if (f.cost.trim() && !/^\d+$/.test(f.cost.trim())) errors.push({ field: 'cost', message: 'Biaya hanya angka (Rp, tanpa titik/koma).' });
    if (errors.length) {
      showErrors(mapErrors(errors, fieldMap));
      return;
    }
    const c = counts(d, f);
    const ok = await confirmDialog({
      title: 'Simpan hasil perawatan?',
      message: `${c.FIT} layak, ${c.NEEDS_REPAIR} perlu perbaikan, ${c.UNFIT} tidak layak, ${c.DISPOSED} dihapuskan. Setelah disimpan, perawatan selesai dan tidak dapat diubah.`,
      confirmLabel: 'Ya, Simpan',
      tone: c.DISPOSED ? 'danger' : 'primary',
    });
    if (!ok) return;
    submitting = true;
    setButtonLoading(btn, true, 'Menyimpan…');
    const res = await perawatanService.complete(payload);
    setButtonLoading(btn, false);
    submitting = false;
    if (res.success) {
      toast.success(res.message, 'Perawatan selesai');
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
      if (key === 'result') {
        const notes = el(`#mc-${i}-u${input.dataset.unit}-notes`);
        if (notes) notes.placeholder = input.value === 'DISPOSED' ? 'Keterangan dihapuskan (wajib)' : 'Catatan hasil';
      }
    } else {
      const r = input.dataset.result;
      f.lines[i][r][key] = input.value;
      if (key === 'quantity') el(`[data-outcome-block="${i}-${r}"]`)?.classList.toggle('hidden', !(parseInteger(input.value) > 0));
    }
    refreshSide();
  };

  const offs = [
    on(root, 'input', '[data-line]', onEdit),
    on(root, 'change', 'select[data-line]', onEdit),
    on(root, 'submit', '[data-complete-form]', (e) => {
      e.preventDefault();
      submit(e.submitter ?? root.querySelector('[data-complete-form] [type="submit"]'));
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
    return loadingState({ label: 'Memuat perawatan…' });
  },
  mount(root, ctx) {
    controller = createController(root, ctx);
    return () => {
      controller?.destroy();
      controller = null;
    };
  },
};
