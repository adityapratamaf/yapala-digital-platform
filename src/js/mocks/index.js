/**
 * Kumpulan handler mock per module. Module baru menambahkan handler-nya di sini
 * (mis. ...logistikHandlers pada Fase 2 dan seterusnya).
 */
import { currentUserHandlers } from './platform/current-user.mock.js';

export const mockHandlers = {
  ...currentUserHandlers,
};
