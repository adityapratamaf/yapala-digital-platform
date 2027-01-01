/**
 * Service Laporan & Dashboard (api-contract.md §5.6). Read-only.
 * filter: { date_from, date_to, location_id?, category_id? }
 */
import { api } from '../api.js';

export const reportService = {
  dashboard({ date_from, date_to }) {
    return api.request('dashboard.summary', { date_from, date_to });
  },
  inventory(filter) {
    return api.request('report.inventory', filter);
  },
  transactions(filter) {
    return api.request('report.transactions', filter);
  },
  stockOpname(filter) {
    return api.request('report.stock_opname', filter);
  },
  maintenance(filter) {
    return api.request('report.maintenance', filter);
  },
  /** AI Insight hari ini (D-127): hanya membaca hasil job harian GAS. */
  insight() {
    return api.request('report.insight', {});
  },
};
