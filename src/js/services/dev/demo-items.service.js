/**
 * Service demo (D-027, hanya mode development). Mendaftarkan handler mock demo ke adapter
 * saat modul ini dimuat, lalu memanggilnya lewat api client seperti service sungguhan.
 */
import { api, dataAdapter } from '../api.js';
import { demoItemHandlers } from '../../mocks/dev/demo-items.mock.js';

dataAdapter.register?.(demoItemHandlers);

export const demoItemsService = {
  list(params) {
    return api.request('demo_item.list', params);
  },
  validate(payload) {
    return api.request('demo_item.validate', payload);
  },
  /** Kontrol simulasi mock: null | { operation, code } */
  setScenario(scenario) {
    dataAdapter.setScenario?.(scenario);
  },
};
