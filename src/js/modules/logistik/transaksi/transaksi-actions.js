/**
 * Aksi Detail Transaksi: Edit data info (D-071), Batalkan (D-071), Cetak Surat (D-075).
 */
import { escapeHtml, on, qs } from '../../../core/dom.js';
import { formatDate, formatDateTime, formatNumber } from '../../../core/utils.js';
import { button, setButtonLoading } from '../../../components/button.js';
import { applyFieldErrors, dateInput, field, textarea, textInput } from '../../../components/form.js';
import { openModal } from '../../../components/overlay.js';
import { toast } from '../../../components/toast.js';
import { transaksiService } from '../../../services/logistik/transaksi.service.js';
import { NOTES_MAX, TEXT_MAX, validateCancelTransaction, validateUpdateTransaction } from '../../../services/logistik/transaksi.validation.js';
import { variantSpecText } from '../inventaris/inventaris-ui.js';
import { BORROWER_TYPE_LABEL, durationText, TYPE_LABEL, uomOf } from './transaksi-ui.js';

/** Jalankan form di modal; submit(payload) → response. Mengembalikan detail terbaru | 'reload' | null. */
function formModal({ title, body, submitLabel, tone = 'primary', collect, validate, send, successTitle }) {
  return new Promise((resolve) => {
    let result = null;
    const modal = openModal({
      title,
      size: 'lg',
      body: `<form data-action-form novalidate class="space-y-4">${body}</form>`,
      footer: `${button({ label: 'Batal', variant: 'secondary', attributes: { 'data-overlay-close': '' } })}${button({ label: submitLabel, variant: tone === 'danger' ? 'danger-solid' : 'primary', icon: tone === 'danger' ? 'circle-slash' : 'save', attributes: { 'data-submit': '' } })}`,
      onClose: () => {
        off();
        resolve(result);
      },
    });
    const form = qs('[data-action-form]', modal.el);
    const off = on(modal.el, 'click', '[data-submit]', async (_e, btn) => {
      const payload = collect(form);
      const errors = validate(payload);
      if (errors.length) {
        applyFieldErrors(form, errors);
        return;
      }
      setButtonLoading(btn, true, 'Menyimpan…');
      const res = await send(payload);
      setButtonLoading(btn, false);
      if (res.success) {
        toast.success(res.message, successTitle);
        result = res.data;
        modal.close();
      } else if (res.code === 'VALIDATION_ERROR') {
        const unmatched = applyFieldErrors(form, res.errors);
        if (unmatched.length) toast.error(unmatched.map((u) => u.message).join(' '));
      } else {
        toast.error(res.message, res.code === 'CONFLICT' ? 'Data berubah' : 'Gagal menyimpan');
        if (res.code === 'CONFLICT') {
          result = 'reload';
          modal.close();
        }
      }
    });
  });
}

const value = (form, sel) => qs(sel, form).value;

export function openEditDialog(d) {
  const body = `<p class="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">Hanya data info yang dapat diubah. Jenis, peminjam, tanggal transaksi, dan daftar inventaris tidak dapat diubah.</p>
    ${field({ id: 'te-activity', name: 'activity', label: 'Kegiatan / Keperluan', required: true, maxLength: TEXT_MAX, value: d.activity, control: textInput({ id: 'te-activity', value: d.activity, maxLength: TEXT_MAX }) })}
    ${field({ id: 'te-location', name: 'activity_location', label: 'Lokasi Kegiatan', optionalHint: true, maxLength: TEXT_MAX, value: d.activity_location ?? '', control: textInput({ id: 'te-location', value: d.activity_location ?? '', maxLength: TEXT_MAX }) })}
    ${field({ id: 'te-due', name: 'due_date', label: 'Jatuh Tempo', required: true, hint: `Tanggal transaksi ${formatDate(d.transaction_date)}`, control: dateInput({ id: 'te-due', value: d.due_date, min: d.transaction_date }) })}
    ${field({ id: 'te-notes', name: 'notes', label: 'Catatan', optionalHint: true, maxLength: NOTES_MAX, value: d.notes ?? '', control: textarea({ id: 'te-notes', value: d.notes ?? '', rows: 2, maxLength: NOTES_MAX }) })}
    <div class="grid gap-4 sm:grid-cols-2">
      ${field({ id: 'te-pic', name: 'pic_name', label: 'Penanggung Jawab', optionalHint: true, control: textInput({ id: 'te-pic', value: d.pic_name ?? '', maxLength: TEXT_MAX }) })}
      ${field({ id: 'te-phone', name: 'pic_phone', label: 'No. Kontak', optionalHint: true, control: textInput({ id: 'te-phone', value: d.pic_phone ?? '', inputMode: 'tel' }) })}
    </div>`;
  return formModal({
    title: `Edit ${d.transaction_number}`,
    body,
    submitLabel: 'Simpan Perubahan',
    successTitle: 'Transaksi diperbarui',
    collect: (form) => ({
      id: d.id,
      updated_at: d.updated_at,
      activity: value(form, '#te-activity'),
      activity_location: value(form, '#te-location'),
      due_date: value(form, '#te-due'),
      notes: value(form, '#te-notes'),
      pic_name: value(form, '#te-pic'),
      pic_phone: value(form, '#te-phone'),
    }),
    validate: (p) => validateUpdateTransaction(p, d.transaction_date),
    send: (p) => transaksiService.update(p),
  });
}

export function openCancelDialog(d) {
  const body = `<p class="text-sm leading-relaxed text-slate-700">Transaksi <strong>${escapeHtml(d.transaction_number)}</strong> akan dibatalkan. Seluruh stok/unit (${formatNumber(d.unit_count)}) kembali <strong>Tersedia</strong> di lokasi asal. Tindakan ini tidak dapat diurungkan.</p>
    ${field({ id: 'tx-reason', name: 'reason', label: 'Alasan Pembatalan', required: true, maxLength: NOTES_MAX, control: textarea({ id: 'tx-reason', rows: 3, maxLength: NOTES_MAX, placeholder: 'Contoh: Salah input / kegiatan batal' }) })}`;
  return formModal({
    title: 'Batalkan Transaksi?',
    body,
    tone: 'danger',
    submitLabel: 'Ya, Batalkan',
    successTitle: 'Transaksi dibatalkan',
    collect: (form) => ({ id: d.id, updated_at: d.updated_at, reason: value(form, '#tx-reason') }),
    validate: validateCancelTransaction,
    send: (p) => transaksiService.cancel(p),
  });
}

/* ---------- Cetak Surat (D-075): template A4 sederhana, dicetak via print browser ---------- */

function letterHtml(d) {
  const rows = d.lines
    .map((l, i) => {
      const detail = l.tracking_type === 'SERIALIZED' ? l.units.map((u) => u.inventory_code).join(', ') : `Dari ${l.location?.name ?? '-'}`;
      return `<tr><td>${i + 1}</td><td>${escapeHtml(l.variant.variant_code)}</td><td>${escapeHtml(l.variant.name)}</td><td>${escapeHtml(variantSpecText(l.variant))}</td><td class="num">${formatNumber(l.quantity)} ${escapeHtml(uomOf(l.variant))}</td><td>${escapeHtml(detail)}</td></tr>`;
    })
    .join('');
  const title = d.type === 'USAGE' ? 'SURAT PENGGUNAAN INVENTARIS' : 'SURAT PEMINJAMAN INVENTARIS';
  const duration = durationText(d.transaction_date, d.due_date);
  return `<article class="ydp-letter">
    <header class="ydp-letter-head">
      <div class="ydp-letter-logo" aria-hidden="true">▲</div>
      <div><p class="ydp-letter-org">YAPALA</p><p class="ydp-letter-sub">Pecinta Alam · Divisi Logistik</p></div>
    </header>
    <h1>${title}</h1>
    <p class="ydp-letter-number">Nomor: ${escapeHtml(d.transaction_number)}</p>
    <table class="ydp-letter-info">
      <tr><th>Nama Peminjam</th><td>${escapeHtml(d.borrower_name)} (${escapeHtml(BORROWER_TYPE_LABEL[d.borrower_type])})</td></tr>
      <tr><th>Kegiatan / Keperluan</th><td>${escapeHtml(d.activity)}${d.activity_location ? ` – ${escapeHtml(d.activity_location)}` : ''}</td></tr>
      <tr><th>Jenis</th><td>${escapeHtml(TYPE_LABEL[d.type])}</td></tr>
      <tr><th>Tanggal</th><td>${formatDate(d.transaction_date)} s.d. ${formatDate(d.due_date)}${duration ? ` (${escapeHtml(duration)})` : ''}</td></tr>
      ${d.pic_name || d.pic_phone ? `<tr><th>Penanggung Jawab</th><td>${escapeHtml([d.pic_name, d.pic_phone].filter(Boolean).join(' · '))}</td></tr>` : ''}
      ${d.notes ? `<tr><th>Catatan</th><td>${escapeHtml(d.notes)}</td></tr>` : ''}
    </table>
    <p>Dengan ini menerangkan bahwa inventaris berikut ${d.type === 'USAGE' ? 'digunakan' : 'dipinjam'} oleh pihak di atas dan wajib dikembalikan paling lambat tanggal <strong>${formatDate(d.due_date)}</strong> dalam keadaan baik:</p>
    <table class="ydp-letter-items">
      <thead><tr><th>No.</th><th>Kode</th><th>Inventaris</th><th>Varian / Spesifikasi</th><th class="num">Jumlah</th><th>Unit / Lokasi</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr><td colspan="4">Total</td><td class="num">${formatNumber(d.unit_count)}</td><td>${formatNumber(d.item_count)} jenis</td></tr></tfoot>
    </table>
    <p class="ydp-letter-note">Kerusakan atau kehilangan dicatat saat pengembalian sesuai ketentuan YAPALA.</p>
    <div class="ydp-letter-sign">
      <div><p>Peminjam,</p><div class="ydp-sign-space"></div><p class="ydp-sign-name">${escapeHtml(d.borrower_name)}</p></div>
      <div><p>Petugas Logistik,</p><div class="ydp-sign-space"></div><p class="ydp-sign-name">(................................)</p></div>
    </div>
    <p class="ydp-letter-foot">Dicetak dari YAPALA Digital Platform · ${formatDateTime(new Date().toISOString())}</p>
  </article>`;
}

/** Cetak lewat dialog print browser (bisa "Save as PDF"). Elemen lain disembunyikan oleh CSS print. */
export function printLetter(d) {
  document.getElementById('ydp-print-root')?.remove();
  const rootEl = document.createElement('div');
  rootEl.id = 'ydp-print-root';
  rootEl.innerHTML = letterHtml(d);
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
