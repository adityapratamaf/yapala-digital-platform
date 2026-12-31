/**
 * Aksi Detail Perawatan: Mulai (D-092), Batalkan (D-090), Cetak Laporan (D-090).
 * Edit memakai halaman form (#/logistik/perawatan/edit?id=…).
 */
import { escapeHtml, on, qs } from '../../../core/dom.js';
import { formatDate, formatDateTime, formatNumber } from '../../../core/utils.js';
import { button, setButtonLoading } from '../../../components/button.js';
import { applyFieldErrors, field, textarea } from '../../../components/form.js';
import { confirmDialog, openModal } from '../../../components/overlay.js';
import { toast } from '../../../components/toast.js';
import { perawatanService } from '../../../services/logistik/perawatan.service.js';
import { NOTES_MAX, validateCancelMaintenance } from '../../../services/logistik/perawatan.validation.js';
import { variantSpecText } from '../inventaris/inventaris-ui.js';
import { uomOf } from '../transaksi/transaksi-ui.js';
import { ACTION_LABEL, costText, PRIORITY_LABEL, RESULT_LABEL, SOURCE_LABEL, STATUS_LABEL, TYPE_LABEL } from './perawatan-ui.js';

/** Mulai perawatan Terjadwal. Mengembalikan detail terbaru | 'reload' | null. */
export async function startMaintenance(d) {
  const ok = await confirmDialog({
    title: 'Mulai perawatan?',
    message: `${d.maintenance_number} akan berstatus Berjalan mulai hari ini. Stok/unit Tersedia (${formatNumber(d.unit_count)}) dipindahkan ke kelompok Perawatan dan tidak dapat dipinjam sampai selesai.`,
    confirmLabel: 'Ya, Mulai',
  });
  if (!ok) return null;
  const res = await perawatanService.start({ id: d.id, updated_at: d.updated_at });
  if (res.success) {
    toast.success(res.message, 'Perawatan dimulai');
    return res.data;
  }
  if (res.code === 'VALIDATION_ERROR') toast.error(`${res.message} ${(res.errors ?? []).map((e) => e.message).join(' ')}`, 'Tidak dapat dimulai');
  else toast.error(res.message, res.code === 'CONFLICT' ? 'Data berubah' : 'Gagal memulai');
  return res.code === 'CONFLICT' ? 'reload' : null;
}

export function openCancelDialog(d) {
  return new Promise((resolve) => {
    let result = null;
    const running = d.status === 'IN_PROGRESS';
    const modal = openModal({
      title: 'Batalkan Perawatan?',
      size: 'lg',
      body: `<form data-action-form novalidate class="space-y-4">
        <p class="text-sm leading-relaxed text-slate-700">Perawatan <strong>${escapeHtml(d.maintenance_number)}</strong> akan dibatalkan. ${running ? 'Stok/unit yang tadinya <strong>Tersedia</strong> dikembalikan ke Tersedia; yang dari Perawatan/Karantina tetap di kelompoknya.' : 'Stok tidak berubah karena perawatan belum dimulai.'} Tindakan ini tidak dapat diurungkan.</p>
        ${field({ id: 'mx-reason', name: 'reason', label: 'Alasan Pembatalan', required: true, maxLength: NOTES_MAX, control: textarea({ id: 'mx-reason', rows: 3, maxLength: NOTES_MAX, placeholder: 'Contoh: Salah input / dijadwalkan ulang' }) })}
      </form>`,
      footer: `${button({ label: 'Batal', variant: 'secondary', attributes: { 'data-overlay-close': '' } })}${button({ label: 'Ya, Batalkan', variant: 'danger-solid', icon: 'circle-slash', attributes: { 'data-submit': '' } })}`,
      onClose: () => {
        off();
        resolve(result);
      },
    });
    const form = qs('[data-action-form]', modal.el);
    const off = on(modal.el, 'click', '[data-submit]', async (_e, btn) => {
      const payload = { id: d.id, updated_at: d.updated_at, reason: qs('#mx-reason', form).value };
      const errors = validateCancelMaintenance(payload);
      if (errors.length) {
        applyFieldErrors(form, errors);
        return;
      }
      setButtonLoading(btn, true, 'Menyimpan…');
      const res = await perawatanService.cancel(payload);
      setButtonLoading(btn, false);
      if (res.success) {
        toast.success(res.message, 'Perawatan dibatalkan');
        result = res.data;
        modal.close();
      } else if (res.code === 'VALIDATION_ERROR') applyFieldErrors(form, res.errors);
      else {
        toast.error(res.message, res.code === 'CONFLICT' ? 'Data berubah' : 'Gagal menyimpan');
        if (res.code === 'CONFLICT') {
          result = 'reload';
          modal.close();
        }
      }
    });
  });
}

/* ---------- Cetak Laporan (D-090): A4 sederhana via print browser ---------- */

function resultCell(l) {
  if (!l.result) return '-';
  if (l.result.units) return l.result.units.map((u) => `${escapeHtml(u.inventory_code)}: ${escapeHtml(RESULT_LABEL[u.result])} (${escapeHtml(ACTION_LABEL[u.action])})${u.notes ? ` – ${escapeHtml(u.notes)}` : ''}`).join('<br>');
  return l.result.outcomes.map((o) => `${formatNumber(o.quantity)} ${escapeHtml(RESULT_LABEL[o.result])} (${escapeHtml(ACTION_LABEL[o.action])})${o.notes ? ` – ${escapeHtml(o.notes)}` : ''}`).join('<br>');
}

function reportHtml(d) {
  const rows = d.lines
    .map((l, i) => {
      const where = l.tracking_type === 'SERIALIZED' ? l.units.map((u) => u.inventory_code).join(', ') : `${l.location?.name ?? '-'} · ${SOURCE_LABEL[l.source] ?? '-'}`;
      return `<tr><td>${i + 1}</td><td>${escapeHtml(l.variant.variant_code)}</td><td>${escapeHtml(l.variant.name)}<br><small>${escapeHtml(variantSpecText(l.variant))}</small></td><td class="num">${formatNumber(l.quantity)} ${escapeHtml(uomOf(l.variant))}</td><td>${escapeHtml(where)}</td><td>${resultCell(l)}</td></tr>`;
    })
    .join('');
  const c = d.summary;
  const info = [
    ['Nama Perawatan', d.name],
    ['Jenis / Prioritas', `${TYPE_LABEL[d.maintenance_type]} · ${PRIORITY_LABEL[d.priority]}`],
    ['Status', STATUS_LABEL[d.status]],
    ['Tanggal', `${formatDate(d.scheduled_date)}${d.completed_date ? ` – selesai ${formatDate(d.completed_date)}` : ''}`],
    ['Pelaksana', d.executor_name],
    ['Penanggung Jawab', [d.pic_name, d.pic_phone].filter(Boolean).join(' · ')],
    ['Lokasi Pelaksanaan', d.work_location],
    ['Biaya', d.cost === null ? null : costText(d.cost)],
    ['Deskripsi', d.description],
    ['Ringkasan Hasil', d.completion_info?.result_summary],
    ['Rencana Tindak Lanjut', d.completion_info?.follow_up],
    ['Perawatan Berikutnya', d.next_maintenance_date ? formatDate(d.next_maintenance_date) : null],
  ].filter(([, v]) => v);
  return `<article class="ydp-letter">
    <header class="ydp-letter-head">
      <div class="ydp-letter-logo" aria-hidden="true">▲</div>
      <div><p class="ydp-letter-org">YAPALA</p><p class="ydp-letter-sub">Pecinta Alam · Divisi Logistik</p></div>
    </header>
    <h1>LAPORAN PERAWATAN INVENTARIS</h1>
    <p class="ydp-letter-number">Nomor: ${escapeHtml(d.maintenance_number)}</p>
    <table class="ydp-letter-info">${info.map(([k, v]) => `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`).join('')}</table>
    <table class="ydp-letter-items">
      <thead><tr><th>No.</th><th>Kode</th><th>Barang</th><th class="num">Jumlah</th><th>Unit / Lokasi</th><th>Hasil (Tindakan)</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr><td colspan="3">Total</td><td class="num">${formatNumber(d.unit_count)}</td><td colspan="2">${d.status === 'COMPLETED' ? `Layak ${c.fit} · Perlu Perbaikan ${c.needs_repair} · Tidak Layak ${c.unfit} · Dihapuskan ${c.disposed}` : `${formatNumber(d.item_count)} jenis`}</td></tr></tfoot>
    </table>
    <div class="ydp-letter-sign">
      <div><p>Pelaksana,</p><div class="ydp-sign-space"></div><p class="ydp-sign-name">${escapeHtml(d.executor_name)}</p></div>
      <div><p>Penanggung Jawab,</p><div class="ydp-sign-space"></div><p class="ydp-sign-name">${escapeHtml(d.pic_name)}</p></div>
    </div>
    <p class="ydp-letter-foot">Dicetak dari YAPALA Digital Platform · ${formatDateTime(new Date().toISOString())}</p>
  </article>`;
}

/** Cetak lewat dialog print browser (bisa "Save as PDF"); pola sama dengan Cetak Surat Transaksi. */
export function printReport(d) {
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
