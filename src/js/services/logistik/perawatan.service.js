/**
 * Service Perawatan (api-contract.md §5.4).
 * Seluruh operasi data halaman Perawatan WAJIB melalui service ini.
 */
import { api } from '../api.js';

export const perawatanService = {
  /** params: { page, page_size, search, sort_by, sort_order, filters } */
  list(params) {
    return api.request('maintenance.list', params);
  },

  /** Kartu statistik. params: { search, filters } */
  summary(params) {
    return api.request('maintenance.summary', params);
  },

  /** Data export CSV. params: { search, sort_by, sort_order, filters, ids? } */
  exportRows(params) {
    return api.request('maintenance.export', params);
  },

  get(id) {
    return api.request('maintenance.get', { id });
  },

  /** Pratinjau nomor perawatan (D-087). */
  nextNumber(scheduledDate) {
    return api.request('maintenance.next_number', { scheduled_date: scheduledDate });
  },

  /** Langkah 2 – barang yang bisa dirawat (D-080). params.all = true → tanpa pagination (D-089). */
  availableItems(params) {
    return api.request('maintenance.available_items', params);
  },

  create(payload) {
    return api.request('maintenance.create', payload);
  },

  update(payload) {
    return api.request('maintenance.update', payload);
  },

  /** { id, updated_at } – Terjadwal → Berjalan (D-092). */
  start(payload) {
    return api.request('maintenance.start', payload);
  },

  /** { id, updated_at, completed_date, ..., lines } – hasil seluruh barang (D-082). */
  complete(payload) {
    return api.request('maintenance.complete', payload);
  },

  /** { id, updated_at, reason } */
  cancel(payload) {
    return api.request('maintenance.cancel', payload);
  },

  /** Riwayat Perawatan di Detail Inventaris (varian) / Detail Katalog (equipment). */
  historyFor({ variantId, equipmentId }) {
    const filters = variantId ? { variant_id: variantId } : { equipment_id: equipmentId };
    return api.request('maintenance.list', { page: 1, page_size: 50, sort_by: 'scheduled_date', sort_order: 'desc', filters });
  },
};
