/**
 * Service Stock Opname (api-contract.md §5.5).
 * Seluruh operasi data halaman Stock Opname WAJIB melalui service ini.
 */
import { api } from '../api.js';

export const stockOpnameService = {
  /** params: { page, page_size, search, sort_by, sort_order, filters } */
  list(params) {
    return api.request('stock_opname.list', params);
  },

  /** Kartu statistik. params: { search, filters } */
  summary(params) {
    return api.request('stock_opname.summary', params);
  },

  /** Data export CSV. params: { search, sort_by, sort_order, filters, ids? } */
  exportRows(params) {
    return api.request('stock_opname.export', params);
  },

  get(id) {
    return api.request('stock_opname.get', { id });
  },

  /** Pratinjau nomor (D-106). */
  nextNumber(periodStart) {
    return api.request('stock_opname.next_number', { period_start: periodStart });
  },

  /** Langkah 2 – barang di lokasi terpilih. params.filters.location_id wajib; params.all = true → tanpa pagination. */
  availableItems(params) {
    return api.request('stock_opname.available_items', params);
  },

  create(payload) {
    return api.request('stock_opname.create', payload);
  },

  update(payload) {
    return api.request('stock_opname.update', payload);
  },

  /** { id, updated_at } – Draf → Penghitungan (D-099). */
  start(payload) {
    return api.request('stock_opname.start', payload);
  },

  /** { id, updated_at, lines } – Simpan Sementara (D-101). */
  saveCount(payload) {
    return api.request('stock_opname.save_count', payload);
  },

  /** { id, updated_at } – Penghitungan → Review (D-109). */
  submitCount(payload) {
    return api.request('stock_opname.submit_count', payload);
  },

  /** { id, updated_at, line_id, reason } – Penyesuaian Stok (D-102). */
  adjust(payload) {
    return api.request('stock_opname.adjust', payload);
  },

  /** { id, updated_at, summary_notes } */
  finalize(payload) {
    return api.request('stock_opname.finalize', payload);
  },

  /** { id, updated_at, reason } */
  cancel(payload) {
    return api.request('stock_opname.cancel', payload);
  },

  /** Riwayat Stock Opname di Detail Inventaris (varian) / Detail Katalog (equipment). */
  historyFor({ variantId, equipmentId }) {
    const filters = variantId ? { variant_id: variantId } : { equipment_id: equipmentId };
    return api.request('stock_opname.list', { page: 1, page_size: 50, sort_by: 'period_start', sort_order: 'desc', filters });
  },
};
