/**
 * Kumpulan handler mock per module dan konteks sesi simulasi.
 */
import { currentUserHandlers, simulatedUser } from './platform/current-user.mock.js';
import { createInventarisStore } from './logistik/inventaris.mock.js';

export function createMockHandlers() {
  return {
    ...currentUserHandlers,
    ...createInventarisStore().handlers,
  };
}

/** Handler default (satu store untuk seluruh sesi aplikasi). */
export const mockHandlers = createMockHandlers();

/** Konteks yang diteruskan ke setiap handler (meniru sesi login di backend). */
export const mockContext = { user: simulatedUser };
