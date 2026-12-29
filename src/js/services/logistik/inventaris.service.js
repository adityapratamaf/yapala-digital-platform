/**
 * Service Inventaris (api-contract.md §5.1).
 * Seluruh operasi data halaman Inventaris WAJIB melalui service ini.
 */
import { api } from '../api.js';

export const inventarisService = {
  /** Daftar varian (D-028). params: { page, page_size, search, sort_by, sort_order, filters } */
  list(params) {
    return api.request('equipment_variant.list', params);
  },

  /** Kartu statistik (D-046). params: { search, filters } */
  summary(params) {
    return api.request('equipment_variant.summary', params);
  },

  /** Data untuk export CSV (D-043). params: { search, sort_by, sort_order, filters, ids? } */
  exportRows(params) {
    return api.request('equipment_variant.export', params);
  },

  get(id) {
    return api.request('equipment_variant.get', { id });
  },

  /** Daftar equipment (untuk "Tambah varian ke inventaris yang ada"). */
  listEquipment() {
    return api.request('equipment.list');
  },

  /** Buat equipment + varian (D-029). */
  create(payload) {
    return api.request('equipment.create', payload);
  },

  /** { id, updated_at, equipment: {...}, variant: {...} } (D-040) */
  update(payload) {
    return api.request('equipment_variant.update', payload);
  },

  /** items: [{ id, updated_at }] (D-037, D-044) */
  deactivate(items) {
    return api.request('equipment_variant.deactivate', { items });
  },
  activate(items) {
    return api.request('equipment_variant.activate', { items });
  },

  /** { id, updated_at, date, notes, quantities? | units? } (D-032, D-047) */
  stockIn(payload) {
    return api.request('equipment_variant.stock_in', payload);
  },

  stockTransactions(variantId) {
    return api.request('stock_transaction.list', { filters: { variant_id: variantId } });
  },

  /** Riwayat transaksi Peminjaman/Penggunaan per varian (simulasi sampai Fase 4, D-057). */
  loans(variantId) {
    return api.request('loan.list', { filters: { variant_id: variantId } });
  },

  changeLogs(variantId) {
    return api.request('change_log.list', { filters: { entity_id: variantId } });
  },
};
