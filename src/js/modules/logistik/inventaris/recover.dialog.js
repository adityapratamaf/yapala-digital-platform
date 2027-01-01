/**
 * Dialog "Ditemukan Kembali" (D-104, D-113): mengembalikan barang Hilang ke Tersedia.
 * - Serialized: pilih unit berstatus Hilang.
 * - Non-Serialized: jumlah per lokasi, maksimal sisa hilang di lokasi tsb.
 * Tanggal dan keterangan wajib. Mengembalikan Promise<detail varian terbaru | null>.
 */
import { escapeHtml, on, qs, qsa } from '../../../core/dom.js';
import { formatNumber, toIsoDate } from '../../../core/utils.js';
import { button, setButtonLoading } from '../../../components/button.js';
import { applyFieldErrors, checkbox, dateInput, field, textarea } from '../../../components/form.js';
import { openModal } from '../../../components/overlay.js';
import { toast } from '../../../components/toast.js';
import { inventarisService } from '../../../services/logistik/inventaris.service.js';
import { NOTES_MAX, validateRecover } from '../../../services/logistik/stock-opname.validation.js';
import { parseInteger } from './inventaris-form-utils.js';
import { uomLabel } from './inventaris-ui.js';

/** Ada barang yang bisa dikembalikan? */
export function hasLost(variant) {
  return variant.tracking_type === 'SERIALIZED' ? variant.units.some((u) => u.availability === 'LOST') : (variant.lost ?? []).length > 0;
}

export function openRecoverDialog(variant) {
  return new Promise((resolve) => {
    let result = null;
    const serialized = variant.tracking_type === 'SERIALIZED';
    const uom = uomLabel(variant);
    const today = toIsoDate(new Date());
    const items = serialized
      ? `<div data-field="unit_ids"><p class="mb-1.5 text-sm font-medium text-slate-700">Unit yang ditemukan<span class="ml-0.5 text-red-500">*</span></p>
          <ul class="divide-y divide-slate-100 rounded-lg border border-slate-200">${variant.units
            .filter((u) => u.availability === 'LOST')
            .map((u) => `<li class="px-3 py-1.5">${checkbox({ name: 'recover_unit', value: u.id, label: `${u.inventory_code} · ${u.location?.name ?? '-'}` })}</li>`)
            .join('')}</ul><p class="mt-1 hidden text-xs text-red-600" data-error-for="unit_ids"></p></div>`
      : `<div data-field="quantities"><p class="mb-1.5 text-sm font-medium text-slate-700">Jumlah yang ditemukan per lokasi<span class="ml-0.5 text-red-500">*</span></p>
          <div class="space-y-2">${variant.lost
            .map(
              (l, i) => `<div class="grid grid-cols-[minmax(0,1fr)_8rem] items-center gap-2">
                <label for="rc-q${i}" class="text-sm text-slate-700">${escapeHtml(l.location.name)} <span class="text-xs text-slate-500">(hilang ${formatNumber(l.quantity)} ${escapeHtml(uom)})</span></label>
                <input id="rc-q${i}" type="number" min="0" max="${l.quantity}" step="1" inputmode="numeric" class="h-10 rounded-lg border border-slate-200 px-2 text-right text-sm focus:border-primary-400 focus:outline-none" data-recover-loc="${escapeHtml(l.location.id)}" aria-label="Jumlah ditemukan di ${escapeHtml(l.location.name)}">
              </div><p class="hidden text-xs text-red-600" data-error-for="quantities[${i}].quantity"></p>`,
            )
            .join('')}</div><p class="mt-1 hidden text-xs text-red-600" data-error-for="quantities"></p></div>`;
    const modal = openModal({
      title: 'Ditemukan Kembali',
      size: 'lg',
      body: `<form data-recover-form novalidate class="space-y-4">
        <p class="text-sm leading-relaxed text-slate-700">Barang <strong>${escapeHtml(variant.variant_code)}</strong> yang tercatat <strong>Hilang</strong> dikembalikan ke <strong>Tersedia</strong> di lokasinya. Tercatat di Riwayat Stok sebagai "Ditemukan Kembali".</p>
        ${items}
        <div class="grid gap-4 sm:grid-cols-[12rem_minmax(0,1fr)]">
          ${field({ id: 'rc-date', name: 'date', label: 'Tanggal Ditemukan', required: true, control: dateInput({ id: 'rc-date', value: today, max: today }) })}
          ${field({ id: 'rc-notes', name: 'notes', label: 'Keterangan', required: true, maxLength: NOTES_MAX, control: textarea({ id: 'rc-notes', rows: 2, maxLength: NOTES_MAX, placeholder: 'Contoh: Ternyata dibawa pengurus, sudah dikembalikan' }) })}
        </div>
      </form>`,
      footer: `${button({ label: 'Batal', variant: 'secondary', attributes: { 'data-overlay-close': '' } })}${button({ label: 'Simpan', variant: 'primary', icon: 'package-check', attributes: { 'data-submit': '' } })}`,
      onClose: () => {
        off();
        resolve(result);
      },
    });
    const form = qs('[data-recover-form]', modal.el);
    const off = on(modal.el, 'click', '[data-submit]', async (_e, btn) => {
      const payload = { id: variant.id, updated_at: variant.updated_at, date: qs('#rc-date', form).value, notes: qs('#rc-notes', form).value.trim() };
      if (serialized) payload.unit_ids = qsa('input[name="recover_unit"]:checked', form).map((i) => i.value);
      else
        payload.quantities = qsa('[data-recover-loc]', form)
          .filter((i) => i.value.trim() !== '' && i.value.trim() !== '0')
          .map((i) => ({ location_id: i.dataset.recoverLoc, quantity: parseInteger(i.value) ?? Number(i.value) }));
      const errors = validateRecover(payload, variant.tracking_type, { today });
      if (errors.length) {
        applyFieldErrors(form, errors);
        errors.forEach((e) => {
          const target = form.querySelector(`[data-error-for="${CSS.escape(e.field)}"]`);
          if (target) {
            target.textContent = e.message;
            target.classList.remove('hidden');
          }
        });
        return;
      }
      setButtonLoading(btn, true, 'Menyimpan…');
      const res = await inventarisService.recover(payload);
      setButtonLoading(btn, false);
      if (res.success) {
        toast.success(res.message, 'Ditemukan kembali');
        result = res.data;
        modal.close();
      } else if (res.code === 'VALIDATION_ERROR') {
        applyFieldErrors(form, res.errors);
        toast.error(res.errors.map((e) => e.message).join(' '), 'Periksa kembali');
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
