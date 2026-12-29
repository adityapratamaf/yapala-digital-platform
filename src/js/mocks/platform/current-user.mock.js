/**
 * Mock data user simulasi (D-008).
 * Hanya untuk tampilan navbar dan pencatatan "diubah oleh" di mock. Bukan
 * authentication/authorization; role tidak dipakai sebagai kontrol akses (RBAC belum diputuskan).
 */
import { ok } from '../../core/response.js';

export const simulatedUser = Object.freeze({
  id: 'USR-001',
  name: 'Aditya P. F.',
  role_name: 'Administrator',
  is_simulated: true,
});

export const currentUserHandlers = {
  'current_user.get': () => ok({ ...simulatedUser }, 'Data pengguna berhasil diambil.'),
};
