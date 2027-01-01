/**
 * Aksi Detail Stock Opname: Batalkan (D-111), Penyesuaian Stok (D-102), Finalisasi (D-098, D-101),
 * cek unit Serialized, dan Cetak Berita Acara (D-106).
 */
import { escapeHtml, on, qs, qsa } from '../../../core/dom.js';
import { formatDate, formatDateTime, formatNumber } from '../../../core/utils.js';
import { button, setButtonLoading } from '../../../components/button.js';
import { applyFieldErrors, checkbox, field, textarea } from '../../../components/form.js';
import { openModal } from '../../../components/overlay.js';
import { toast } from '../../../components/toast.js';
import { stockOpnameService } from '../../../services/logistik/stock-opname.service.js';
import { NOTES_MAX, validateFinalize, validateReason } from '../../../services/logistik/stock-opname.validation.js';
import { variantSpecText } from '../inventaris/inventaris-ui.js';
import { uomOf } from '../transaksi/transaksi-ui.js';
import { diffText, locationsText, STATE_LABEL, STATUS_LABEL } from './stock-opname-ui.js';

/**
 * Dialog formulir satu aksi (keterangan wajib / opsional) → panggil service.
 * Mengembalikan detail terbaru | 'reload' (konflik) | null (ditutup).
 */
function actionDialog({ title, intro, fieldId, fieldName, label, required, placeholder, confirmLabel, tone = 'primary', confirmIcon, validate, send, successTitle }) {
  return new Promise((resolve) => {
    let result = null;
    const modal = openModal({
      title,
      size: 'lg',
      body: `<form data-action-form novalidate class="space-y-4">
        <div class="text-sm leading-relaxed text-slate-700">${intro}</div>
        ${field({ id: fieldId, name: fieldName, label, required, optionalHint: !required, maxLength: NOTES_MAX, control: textarea({ id: fieldId, rows: 3, maxLength: NOTES_MAX, placeholder }) })}
      </form>`,
      footer: `${button({ label: 'Batal', variant: 'secondary', attributes: { 'data-overlay-close': '' } })}${button({ label: confirmLabel, variant: tone === 'danger' ? 'danger-solid' : 'primary', icon: confirmIcon, attributes: { 'data-submit': '' } })}`,
      onClose: () => {
        off();
        resolve(result);
      },
    });
    const form = qs('[data-action-form]', modal.el);
    const off = on(modal.el, 'click', '[data-submit]', async (_e, btn) => {
      const value = qs(`#${fieldId}`, form).value;
      const errors = validate(value);
      if (errors.length) {
        applyFieldErrors(form, errors);
        return;
      }
      setButtonLoading(btn, true, 'Menyimpan…');
      const res = await send(value);
      setButtonLoading(btn, false);
      if (res.success) {
        toast.success(res.message, successTitle);
        result = res.data;
        modal.close();
      } else if (res.code === 'VALIDATION_ERROR' && (res.errors ?? []).some((e) => e.field === fieldName)) applyFieldErrors(form, res.errors);
      else {
        toast.error(`${res.message} ${(res.errors ?? []).map((e) => e.message).join(' ')}`.trim(), res.code === 'CONFLICT' ? 'Data berubah' : 'Gagal menyimpan');
        if (res.code === 'CONFLICT') {
          result = 'reload';
          modal.close();
        }
      }
    });
  });
}

export function openCancelDialog(d) {
  const active = d.status === 'COUNTING' || d.status === 'REVIEW';
  return actionDialog({
    title: 'Batalkan Stock Opname?',
    intro: `Stock opname <strong>${escapeHtml(d.opname_number)}</strong> akan dibatalkan. ${active ? 'Hasil hitung tidak dipakai dan barang tidak lagi dikunci.' : 'Stok tidak berubah.'} Tindakan ini tidak dapat diurungkan.`,
    fieldId: 'sox-reason',
    fieldName: 'reason',
    label: 'Alasan Pembatalan',
    required: true,
    placeholder: 'Contoh: Dijadwalkan ulang',
    confirmLabel: 'Ya, Batalkan',
    tone: 'danger',
    confirmIcon: 'circle-slash',
    validate: (reason) => validateReason({ reason }, 'Alasan pembatalan'),
    send: (reason) => stockOpnameService.cancel({ id: d.id, updated_at: d.updated_at, reason }),
    successTitle: 'Stock opname dibatalkan',
  });
}

export function openAdjustDialog(d, line) {
  const qty = line.system_quantity - line.physical_quantity;
  const missing = line.tracking_type === 'SERIALIZED' ? line.units.filter((u) => u.found === false).map((u) => u.inventory_code) : [];
  const effect =
    line.tracking_type === 'SERIALIZED'
      ? `Unit <strong>${escapeHtml(missing.join(', '))}</strong> ditandai <strong>Hilang</strong> (tidak dihitung di stok, tetap tampil di daftar unit).`
      : `Stok berkurang <strong>${formatNumber(qty)} ${escapeHtml(uomOf(line.variant))}</strong> (diambil dari Tersedia, lalu Karantina, lalu Perawatan).`;
  return actionDialog({
    title: 'Penyesuaian Stok',
    intro: `<p><strong>${escapeHtml(line.variant.name)}</strong> · ${escapeHtml(line.variant.variant_code)} di ${escapeHtml(line.location.name)}: sistem ${formatNumber(line.system_quantity)}, fisik ${formatNumber(line.physical_quantity)} (selisih ${diffText(-qty)}).</p>
      <p class="mt-2">${effect} Tercatat di Riwayat Stok dan <strong>tidak dapat dibatalkan</strong>. Bila barang ditemukan belakangan, gunakan "Ditemukan Kembali" di Detail Inventaris.</p>`,
    fieldId: 'sox-adjust',
    fieldName: 'reason',
    label: 'Keterangan (kenapa stok berubah)',
    required: true,
    placeholder: 'Contoh: Tidak ditemukan setelah dicari di gudang dan sekretariat',
    confirmLabel: 'Ya, Sesuaikan Stok',
    tone: 'danger',
    confirmIcon: 'check',
    validate: (reason) => validateReason({ reason }),
    send: (reason) => stockOpnameService.adjust({ id: d.id, updated_at: d.updated_at, line_id: line.id, reason }),
    successTitle: 'Stok disesuaikan',
  });
}

export function openFinalizeDialog(d) {
  const s = d.summary;
  return actionDialog({
    title: 'Finalisasi Stock Opname?',
    intro: `<p>Hasil stock opname <strong>${escapeHtml(d.opname_number)}</strong> akan dikunci dan barang tidak lagi dikunci untuk transaksi.</p>
      <ul class="mt-2 list-disc pl-5"><li>${formatNumber(s.match)} barang sesuai</li><li>${formatNumber(s.adjusted)} barang disesuaikan</li><li>${formatNumber(s.over)} barang lebih (hanya dicatat; tambahkan lewat Tambah Stok bila perlu)</li></ul>`,
    fieldId: 'sox-final',
    fieldName: 'summary_notes',
    label: 'Catatan Akhir',
    required: false,
    placeholder: 'Contoh: Semua barang sudah dicek bersama pengurus',
    confirmLabel: 'Ya, Finalisasi',
    confirmIcon: 'circle-check',
    validate: (notes) => validateFinalize({ summary_notes: notes }),
    send: (notes) => stockOpnameService.finalize({ id: d.id, updated_at: d.updated_at, summary_notes: notes.trim() || null }),
    successTitle: 'Stock opname selesai',
  });
}

/** Cek unit Serialized: centang unit yang ditemukan. Mengembalikan id unit ditemukan | null. */
export function openUnitCheck(line, foundIds) {
  return new Promise((resolve) => {
    let result = null;
    const modal = openModal({
      title: 'Cek Unit',
      size: 'md',
      body: `<p class="mb-3 text-sm text-slate-600">${escapeHtml(line.variant.name)} · ${escapeHtml(line.variant.variant_code)} di ${escapeHtml(line.location.name)} — centang unit yang <strong>ditemukan</strong> secara fisik.</p>
        <div class="mb-2 flex items-center justify-between text-sm"><span data-unit-count></span>${button({ label: 'Centang semua', size: 'sm', variant: 'ghost', attributes: { 'data-all-units': '' } })}</div>
        <ul class="divide-y divide-slate-100 rounded-lg border border-slate-200">${line.units
          .map((u) => `<li class="px-3 py-1.5">${checkbox({ name: 'unit_found', value: u.id, label: `${u.inventory_code}${u.serial_number ? ` · SN ${u.serial_number}` : ''}`, checked: foundIds.includes(u.id) })}</li>`)
          .join('')}</ul>`,
      footer: `${button({ label: 'Batal', variant: 'secondary', attributes: { 'data-overlay-close': '' } })}${button({ label: 'Simpan Pilihan', variant: 'primary', icon: 'check', attributes: { 'data-save-units': '' } })}`,
      onClose: () => resolve(result),
    });
    const boxes = () => qsa('input[name="unit_found"]', modal.el);
    const refresh = () => (qs('[data-unit-count]', modal.el).textContent = `${boxes().filter((b) => b.checked).length} dari ${line.units.length} unit ditemukan`);
    refresh();
    modal.el.addEventListener('change', refresh);
    qs('[data-all-units]', modal.el).addEventListener('click', () => {
      boxes().forEach((b) => (b.checked = true));
      refresh();
    });
    qs('[data-save-units]', modal.el).addEventListener('click', () => {
      result = boxes().filter((b) => b.checked).map((b) => b.value);
      modal.close();
    });
  });
}

/* ---------- Cetak Berita Acara (D-106): A4 via print browser ---------- */

function reportHtml(d) {
  const draft = d.status === 'DRAFT';
  const rows = d.lines
    .map((l, i) => {
      const missing = l.tracking_type === 'SERIALIZED' ? l.units.filter((u) => u.found === false).map((u) => u.inventory_code) : [];
      const note = [l.notes, missing.length ? `Tidak ditemukan: ${missing.join(', ')}` : '', l.adjustment ? `Disesuaikan −${l.adjustment.quantity}: ${l.adjustment.reason}` : ''].filter(Boolean).join(' · ');
      return `<tr><td>${i + 1}</td><td>${escapeHtml(l.variant.variant_code)}</td><td>${escapeHtml(l.variant.name)}<br><small>${escapeHtml(variantSpecText(l.variant))}</small></td><td>${escapeHtml(l.location.name)}</td><td class="num">${formatNumber(l.system_quantity)}</td><td class="num">${draft || l.physical_quantity === null ? '' : formatNumber(l.physical_quantity)}</td><td class="num">${draft ? '' : diffText(l.difference)}</td><td>${draft ? '' : escapeHtml(STATE_LABEL[l.state])}${note ? `<br><small>${escapeHtml(note)}</small>` : ''}</td></tr>`;
    })
    .join('');
  const s = d.summary;
  const info = [
    ['Nama Stock Opname', d.name],
    ['Status', STATUS_LABEL[d.status]],
    ['Periode', `${formatDate(d.period_start)} – ${formatDate(d.period_end)}`],
    ['Lokasi', locationsText(d.locations)],
    ['Penyelenggara', d.organizer_name],
    ['Tanggal Mulai Hitung', d.started_date ? formatDate(d.started_date) : null],
    ['Tanggal Finalisasi', d.completed_date ? formatDate(d.completed_date) : null],
    ['Deskripsi', d.description],
    ['Catatan Akhir', d.completion_info?.summary_notes],
  ].filter(([, v]) => v);
  return `<article class="ydp-letter">
    <header class="ydp-letter-head">
      <div class="ydp-letter-logo" aria-hidden="true">▲</div>
      <div><p class="ydp-letter-org">YAPALA</p><p class="ydp-letter-sub">Pecinta Alam · Divisi Logistik</p></div>
    </header>
    <h1>BERITA ACARA STOCK OPNAME</h1>
    <p class="ydp-letter-number">Nomor: ${escapeHtml(d.opname_number)}</p>
    <table class="ydp-letter-info">${info.map(([k, v]) => `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`).join('')}</table>
    <table class="ydp-letter-items">
      <thead><tr><th>No.</th><th>Kode</th><th>Barang</th><th>Lokasi</th><th class="num">Sistem</th><th class="num">Fisik</th><th class="num">Selisih</th><th>Keterangan</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr><td colspan="4">Total</td><td class="num">${s.system === null ? '' : formatNumber(s.system)}</td><td class="num">${s.physical === null ? '' : formatNumber(s.physical)}</td><td class="num">${draft ? '' : diffText(s.difference)}</td><td>${draft ? `${formatNumber(s.item_count)} jenis` : `Sesuai ${s.match} · Disesuaikan ${s.adjusted} · Lebih ${s.over} · Kurang ${s.short}`}</td></tr></tfoot>
    </table>
    <div class="ydp-letter-sign">
      <div><p>Penyelenggara,</p><div class="ydp-sign-space"></div><p class="ydp-sign-name">${escapeHtml(d.organizer_name)}</p></div>
      <div><p>Mengetahui,</p><div class="ydp-sign-space"></div><p class="ydp-sign-name">(..............................)</p></div>
    </div>
    <p class="ydp-letter-foot">Dicetak dari YAPALA Digital Platform · ${formatDateTime(new Date().toISOString())}</p>
  </article>`;
}

/** Cetak lewat dialog print browser (bisa "Save as PDF"); pola sama dengan Cetak Laporan Perawatan. */
export function printBeritaAcara(d) {
  document.getElementById('ydp-print-root')?.remove();
  const rootEl = document.createElement('div');
  rootEl.id = 'ydp-print-root';
  rootEl.innerHTML = reportHtml(d);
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
