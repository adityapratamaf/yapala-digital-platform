/**
 * Mock data user simulasi (D-008).
 * Hanya untuk tampilan navbar. Bukan authentication/authorization; role di sini
 * tidak dipakai sebagai kontrol akses (RBAC belum diputuskan).
 */
import { ok } from '../../core/response.js';

const currentUser = {
  id: 'USR-001',
  name: 'Aditya P. F.',
  role_name: 'Administrator',
  is_simulated: true,
};

export const currentUserHandlers = {
  'current_user.get': () => ok(currentUser, 'Data pengguna berhasil diambil.'),
};
