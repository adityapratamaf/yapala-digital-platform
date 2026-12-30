/**
 * Dialog "Tambah Stok/Unit" (D-032, D-047).
 * - Tanggal dan keterangan wajib.
 * - Tahun pengadaan & sumber pendanaan wajib (D-063), dicatat per penerimaan.
 * - Non-Serialized: jumlah per lokasi.
 * - Serialized: daftar unit baru (kode unit dibuat sistem, D-030).
 * Mengembalikan Promise<detail varian terbaru | null>.
 */
import { escapeHtml, on, qs } from '../../../core/dom.js';
import { toIsoDate } from '../../../core/utils.js';
import { fieldErrorMap } from '../../../core/response.js';
import { button, setButtonLoading } from '../../../components/button.js';
import { applyFieldErrors, dateInput, field, select, textarea, textInput } from '../../../components/form.js';
import { openModal } from '../../../components/overlay.js';
import { toast } from '../../../components/toast.js';
import { masterDataService } from '../../../services/logistik/master-data.service.js';
import { inventarisService } from '../../../services/logistik/inventaris.service.js';
import { validateStockInPayload, NOTES_MAX } from '../../../services/logistik/inventaris.validation.js';
import { parseMoney, parseInteger } from './inventaris-form-utils.js';
import { uomLabel } from './inventaris-ui.js';

export async function openStockInDialog(variant) {
  const [locRes, fundRes] = await Promise.all([masterDataService.locations(), masterDataService.fundingSources()]);
  const failed = [locRes, fundRes].find((r) => !r.success);
  if (failed) {
    toast.error(failed.message, 'Gagal memuat data pendukung');
    return null;
  }
  const locations = locRes.data.map((l) => ({ value: l.id, label: l.name }));
  const fundingSources = fundRes.data.map((f) => ({ value: f.id, label: f.name }));
  const thisYear = new Date().getFullYear();
  const serialized = variant.tracking_type === 'SERIALIZED';
  const uom = uomLabel(variant);
  let rows = [serialized ? { location_id: locations[0]?.value ?? '' } : { location_id: locations[0]?.value ?? '', quantity: '' }];

  const rowHtml = (r, i) =>
    serialized
      ? `<div class="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-2" data-row="${i}">
          <p class="text-xs font-semibold text-slate-500 sm:col-span-2">Unit baru #${i + 1} <span class="font-normal">(kode unit dibuat otomatis)</span></p>
          ${field({ id: `si-u${i}-loc`, name: `units[${i}].location_id`, label: 'Lokasi', required: true, control: select({ id: `si-u${i}-loc`, options: locations, value: r.location_id, attributes: { 'data-bind': `${i}.location_id` } }) })}
          ${field({ id: `si-u${i}-sn`, name: `units[${i}].serial_number`, label: 'Nomor Seri', optionalHint: true, control: textInput({ id: `si-u${i}-sn`, value: r.serial_number ?? '', attributes: { 'data-bind': `${i}.serial_number` } }) })}
          ${field({ id: `si-u${i}-date`, name: `units[${i}].acquisition_date`, label: 'Tanggal Perolehan', optionalHint: true, control: dateInput({ id: `si-u${i}-date`, value: r.acquisition_date ?? '', attributes: { 'data-bind': `${i}.acquisition_date` } }) })}
          ${field({ id: `si-u${i}-price`, name: `units[${i}].acquisition_price`, label: 'Harga Perolehan (Rp)', optionalHint: true, control: textInput({ id: `si-u${i}-price`, inputMode: 'numeric', value: r.acquisition_price ?? '', placeholder: '0', attributes: { 'data-bind': `${i}.acquisition_price` } }) })}
          ${rows.length > 1 ? `<div class="sm:col-span-2">${button({ label: 'Hapus unit', size: 'sm', variant: 'ghost', icon: 'trash-2', attributes: { 'data-remove-row': i } })}</div>` : ''}
        </div>`
      : `<div class="grid grid-cols-[minmax(0,1fr)_7rem_auto] items-start gap-2" data-row="${i}">
          ${field({ id: `si-q${i}-loc`, name: `quantities[${i}].location_id`, label: i === 0 ? 'Lokasi' : '', required: i === 0, control: select({ id: `si-q${i}-loc`, options: locations, value: r.location_id, attributes: { 'data-bind': `${i}.location_id`, 'aria-label': 'Lokasi' } }) })}
          ${field({ id: `si-q${i}-qty`, name: `quantities[${i}].quantity`, label: i === 0 ? `Jumlah (${uom})` : '', required: i === 0, control: textInput({ id: `si-q${i}-qty`, type: 'number', inputMode: 'numeric', value: r.quantity ?? '', placeholder: '0', attributes: { min: '1', step: '1', 'data-bind': `${i}.quantity`, 'aria-label': 'Jumlah' } }) })}
          <div class="${i === 0 ? 'pt-7' : ''}">${button({ variant: 'ghost', icon: 'trash-2', ariaLabel: 'Hapus baris', disabled: rows.length === 1, attributes: { 'data-remove-row': i } })}</div>
        </div>`;

  const body = `<form data-stock-in-form novalidate class="space-y-4">
    <div class="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700"><span class="font-semibold">${escapeHtml(variant.variant_code)}</span> · ${escapeHtml(variant.name)}</div>
    ${field({ id: 'si-date', name: 'date', label: 'Tanggal', required: true, control: dateInput({ id: 'si-date', value: toIsoDate(new Date()), max: toIsoDate(new Date()) }) })}
    <div class="grid gap-4 sm:grid-cols-2">
      ${field({ id: 'si-year', name: 'procurement_year', label: 'Tahun Pengadaan', required: true, control: textInput({ id: 'si-year', type: 'number', inputMode: 'numeric', value: String(thisYear), placeholder: String(thisYear), attributes: { min: '1000', max: String(thisYear), step: '1' } }) })}
      ${field({ id: 'si-funding', name: 'funding_source_id', label: 'Sumber Pendanaan', required: true, control: select({ id: 'si-funding', placeholder: 'Pilih Sumber Pendanaan', options: fundingSources, value: '' }) })}
    </div>
    <div>
      <p class="mb-2 text-sm font-medium text-slate-700">${serialized ? 'Unit yang ditambahkan' : 'Stok yang ditambahkan'}</p>
      <div class="space-y-2" data-rows></div>
      <p class="mt-1 hidden text-xs text-red-600" data-error-for="${serialized ? 'units' : 'quantities'}"></p>
      <div class="mt-2">${button({ label: serialized ? 'Tambah unit' : 'Tambah lokasi', size: 'sm', variant: 'outline', icon: 'plus', attributes: { 'data-add-row': '' } })}</div>
    </div>
    ${field({ id: 'si-notes', name: 'notes', label: 'Keterangan', required: true, maxLength: NOTES_MAX, hint: 'Contoh: Pembelian Desember 2026', control: textarea({ id: 'si-notes', rows: 2, maxLength: NOTES_MAX, placeholder: 'Jelaskan asal stok/unit' }) })}
  </form>`;

  return new Promise((resolve) => {
    let result = null;
    const modal = openModal({
      title: serialized ? 'Tambah Unit' : 'Tambah Stok',
      size: 'lg',
      body,
      footer: `${button({ label: 'Batal', variant: 'secondary', attributes: { 'data-overlay-close': '' } })}${button({ label: 'Simpan', variant: 'primary', icon: 'save', attributes: { 'data-submit': '' } })}`,
      onClose: () => {
        offs.forEach((off) => off());
        resolve(result);
      },
    });
    const form = qs('[data-stock-in-form]', modal.el);
    const rowsEl = qs('[data-rows]', form);
    const renderRows = () => {
      rowsEl.innerHTML = rows.map(rowHtml).join('');
    };
    renderRows();

    const offs = [
      on(form, 'input', '[data-bind]', (_e, el) => {
        const [i, key] = el.dataset.bind.split('.');
        rows[Number(i)][key] = el.value;
      }),
      on(form, 'change', '[data-bind]', (_e, el) => {
        const [i, key] = el.dataset.bind.split('.');
        rows[Number(i)][key] = el.value;
      }),
      on(form, 'click', '[data-add-row]', () => {
        const used = new Set(rows.map((r) => r.location_id));
        const nextLoc = serialized ? rows.at(-1)?.location_id : locations.find((l) => !used.has(l.value))?.value ?? '';
        rows.push(serialized ? { location_id: nextLoc ?? '' } : { location_id: nextLoc, quantity: '' });
        renderRows();
      }),
      on(form, 'click', '[data-remove-row]', (_e, btn) => {
        rows.splice(Number(btn.dataset.removeRow), 1);
        renderRows();
      }),
      on(modal.el, 'click', '[data-submit]', async (_e, btn) => {
        const payload = {
          id: variant.id,
          updated_at: variant.updated_at,
          date: qs('#si-date', form).value,
          procurement_year: parseInteger(qs('#si-year', form).value),
          funding_source_id: qs('#si-funding', form).value || null,
          notes: qs('#si-notes', form).value,
        };
        if (serialized) {
          payload.units = rows.map((r) => ({
            location_id: r.location_id,
            serial_number: r.serial_number?.trim() || null,
            acquisition_date: r.acquisition_date || null,
            acquisition_price: parseMoney(r.acquisition_price),
          }));
        } else {
          payload.quantities = rows.map((r) => ({ location_id: r.location_id, quantity: parseInteger(r.quantity) }));
        }
        const errors = validateStockInPayload(payload, variant.tracking_type);
        if (errors.length) {
          showErrors(errors);
          return;
        }
        setButtonLoading(btn, true, 'Menyimpan…');
        const res = await inventarisService.stockIn(payload);
        setButtonLoading(btn, false);
        if (res.success) {
          toast.success(res.message, 'Stok ditambahkan');
          result = res.data;
          modal.close();
        } else if (res.code === 'VALIDATION_ERROR') {
          showErrors(res.errors);
        } else {
          toast.error(res.message, res.code === 'CONFLICT' ? 'Data berubah' : 'Gagal menyimpan');
          if (res.code === 'CONFLICT') {
            result = 'reload';
            modal.close();
          }
        }
      }),
    ];

    function showErrors(errors) {
      const unmatched = applyFieldErrors(form, errors);
      const map = fieldErrorMap({ errors });
      const listKey = serialized ? 'units' : 'quantities';
      const listError = qs(`[data-error-for="${listKey}"]`, form);
      listError.textContent = map[listKey] ?? '';
      listError.classList.toggle('hidden', !map[listKey]);
      if (unmatched.length && !map[listKey]) toast.error(unmatched.map((u) => u.message).join(' '));
    }
  });
}
