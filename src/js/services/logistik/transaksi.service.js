/**
 * Service Transaksi – Peminjaman & Penggunaan (api-contract.md §5.3).
 * Seluruh operasi data halaman Transaksi WAJIB melalui service ini.
 */
import { api } from '../api.js';

export const transaksiService = {
  /** params: { page, page_size, search, sort_by, sort_order, filters } */
  list(params) {
    return api.request('transaction.list', params);
  },

  /** Kartu statistik. params: { search, filters } */
  summary(params) {
    return api.request('transaction.summary', params);
  },

  /** Data export CSV. params: { search, sort_by, sort_order, filters, ids? } */
  exportRows(params) {
    return api.request('transaction.export', params);
  },

  get(id) {
    return api.request('transaction.get', { id });
  },

  /** Pratinjau nomor transaksi (D-070). */
  nextNumber(type, transactionDate) {
    return api.request('transaction.next_number', { type, transaction_date: transactionDate });
  },

  /** Langkah 2 – varian aktif dengan stok/unit Tersedia. */
  availableItems(params) {
    return api.request('transaction.available_items', params);
  },

  create(payload) {
    return api.request('transaction.create', payload);
  },

  /** Ubah data info saja (D-071). */
  update(payload) {
    return api.request('transaction.update', payload);
  },

  /** { id, updated_at, reason } */
  cancel(payload) {
    return api.request('transaction.cancel', payload);
  },

  /** { id, updated_at, return_date, notes, lines } – tanpa parsial (D-064). */
  returnItems(payload) {
    return api.request('transaction.return', payload);
  },

  /** Riwayat Transaksi di Detail Inventaris (varian) / Detail Katalog (equipment). */
  historyFor({ variantId, equipmentId }) {
    const filters = variantId ? { variant_id: variantId } : { equipment_id: equipmentId };
    return api.request('transaction.list', { page: 1, page_size: 50, sort_by: 'transaction_date', sort_order: 'desc', filters });
  },
};
