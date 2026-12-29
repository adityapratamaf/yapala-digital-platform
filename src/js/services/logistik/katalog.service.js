/**
 * Service Katalog – READ-ONLY (module-logistik.md §7, D-059).
 * Tidak ada operasi tambah/ubah/hapus. Kontrak: api-contract.md §5.2.
 */
import { api } from '../api.js';

export const katalogService = {
  /** Daftar katalog per equipment. params: { page, page_size, search, sort_by, sort_order, filters } */
  list(params) {
    return api.request('catalog.list', params);
  },

  /** Kartu statistik. params: { search, filters } */
  summary(params) {
    return api.request('catalog.summary', params);
  },

  /** Data export CSV sesuai search/filter. */
  exportRows(params) {
    return api.request('catalog.export', params);
  },

  /** Detail katalog + daftar varian. */
  get(id) {
    return api.request('catalog.get', { id });
  },

  /** Tab Kategori / Merek / Satuan. type: 'category' | 'brand' | 'uom' */
  masterSummary(type) {
    return api.request('catalog.master_summary', { type });
  },

  /** Riwayat stok seluruh varian equipment. */
  stockTransactions(equipmentId) {
    return api.request('stock_transaction.list', { filters: { equipment_id: equipmentId } });
  },

  /** Riwayat perubahan seluruh varian equipment. */
  changeLogs(equipmentId) {
    return api.request('change_log.list', { filters: { equipment_id: equipmentId } });
  },
};
