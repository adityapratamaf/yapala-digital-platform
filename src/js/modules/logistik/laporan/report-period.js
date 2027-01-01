/**
 * Preset periode laporan (D-119) → { date_from, date_to }. Dipakai Laporan & Dashboard (D-125 #7).
 * Tanggal dihitung dari jam perangkat (komponen tanggal lokal).
 */
import { toIsoDate } from '../../../core/utils.js';

export const PERIOD_LABEL = {
  '6m': '6 Bulan Terakhir',
  '12m': '12 Bulan Terakhir',
  year: 'Tahun Ini',
  last_year: 'Tahun Lalu',
  custom: 'Pilih Tanggal',
};
export const PERIODS = Object.keys(PERIOD_LABEL);
export const DASHBOARD_PERIODS = ['6m', '12m', 'year'];

/** @returns {{ date_from: string, date_to: string }} */
export function periodRange(period, { from, to } = {}, now = new Date()) {
  const y = now.getFullYear();
  const m = now.getMonth();
  const today = toIsoDate(now);
  switch (period) {
    case '12m':
      return { date_from: toIsoDate(new Date(y, m - 11, 1)), date_to: today };
    case 'year':
      return { date_from: `${y}-01-01`, date_to: today };
    case 'last_year':
      return { date_from: `${y - 1}-01-01`, date_to: `${y - 1}-12-31` };
    case 'custom':
      return { date_from: from || toIsoDate(new Date(y, m - 5, 1)), date_to: to || today };
    case '6m':
    default:
      return { date_from: toIsoDate(new Date(y, m - 5, 1)), date_to: today };
  }
}
