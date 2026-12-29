/**
 * Service pengguna aktif. Pada tahap frontend mengembalikan user simulasi (D-008).
 * Kontrak: api-contract.md §5.7 – operasi current_user.get.
 */
import { api } from '../api.js';

export const currentUserService = {
  /** @returns {Promise<{success:boolean, data:{id:string,name:string,role_name:string,is_simulated:boolean}|null}>} */
  get() {
    return api.request('current_user.get');
  },
};
