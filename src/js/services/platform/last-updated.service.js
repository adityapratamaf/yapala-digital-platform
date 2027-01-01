/**
 * Waktu perubahan data terakhir (api-contract.md §5.7 – system.last_updated, D-130).
 */
import { api } from '../api.js';

export const lastUpdatedService = {
  get() {
    return api.request('system.last_updated');
  },
};
