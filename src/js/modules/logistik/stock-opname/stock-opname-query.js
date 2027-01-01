/**
 * State daftar Stock Opname di query hash (D-004, D-013).
 * #/logistik/stock-opname?status=REVIEW&location=LOC-001&from=2026-12-01&to=2026-12-31&search=so&page=2
 * status (D-110, pola D-077): satu sumber untuk tab segmented DAN checkbox filter.
 */
import { DEFAULT_PAGE_SIZES } from '../../../components/pagination.js';

export const STATUSES = ['DRAFT', 'COUNTING', 'REVIEW', 'COMPLETED', 'CANCELLED'];
const SORTS = ['period_start', 'opname_number', 'name', 'completed_date'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const arr = (v) => [].concat(v ?? []).filter(Boolean);
const str = (v) => (typeof v === 'string' ? v : '');

export function readListQuery(query = {}) {
  const pageSize = Number(query.page_size);
  return {
    page: Math.max(1, Number(query.page) || 1),
    page_size: DEFAULT_PAGE_SIZES.includes(pageSize) ? pageSize : 10,
    search: str(query.search),
    sort_by: SORTS.includes(query.sort_by) ? query.sort_by : 'period_start',
    sort_order: query.sort_order === 'asc' ? 'asc' : 'desc',
    status: arr(query.status).filter((s) => STATUSES.includes(s)),
    location: str(query.location),
    from: DATE.test(str(query.from)) ? query.from : '',
    to: DATE.test(str(query.to)) ? query.to : '',
  };
}

/** Filter tanpa status – dipakai kartu statistik. */
export function baseFilters(q) {
  const filters = {};
  if (q.location) filters.location_id = q.location;
  if (q.from) filters.date_from = q.from;
  if (q.to) filters.date_to = q.to;
  return filters;
}

export function toServiceParams(q) {
  const filters = baseFilters(q);
  if (q.status.length) filters.status = q.status;
  return { page: q.page, page_size: q.page_size, search: q.search.trim(), sort_by: q.sort_by, sort_order: q.sort_order, filters };
}

export function activeFilterCount(q) {
  return q.status.length + (q.location ? 1 : 0) + (q.from ? 1 : 0) + (q.to ? 1 : 0);
}
