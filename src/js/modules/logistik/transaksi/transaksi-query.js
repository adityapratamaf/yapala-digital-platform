/**
 * State daftar Transaksi di query hash (D-004, D-013).
 * #/logistik/transaksi?tab=ongoing&type=LOAN&status=CANCELLED&borrower=MEMBER&from=2026-12-01&to=2026-12-31&search=ln&page=2
 * tab: all | ongoing | completed | overdue (segmented); status: filter tambahan di panel (termasuk Dibatalkan).
 */
import { DEFAULT_PAGE_SIZES } from '../../../components/pagination.js';

const TABS = ['all', 'ongoing', 'completed', 'overdue'];
const TYPES = ['LOAN', 'USAGE'];
const STATUSES = ['ONGOING', 'COMPLETED', 'CANCELLED'];
const BORROWERS = ['MEMBER', 'GROUP', 'ORGANIZATION'];
const SORTS = ['transaction_date', 'transaction_number', 'due_date', 'borrower_name'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const arr = (v) => [].concat(v ?? []).filter(Boolean);

export function readListQuery(query = {}) {
  const pageSize = Number(query.page_size);
  return {
    page: Math.max(1, Number(query.page) || 1),
    page_size: DEFAULT_PAGE_SIZES.includes(pageSize) ? pageSize : 10,
    search: typeof query.search === 'string' ? query.search : '',
    sort_by: SORTS.includes(query.sort_by) ? query.sort_by : 'transaction_date',
    sort_order: query.sort_order === 'asc' ? 'asc' : 'desc',
    tab: TABS.includes(query.tab) ? query.tab : 'all',
    type: arr(query.type).filter((t) => TYPES.includes(t)),
    status: arr(query.status).filter((s) => STATUSES.includes(s)),
    borrower: arr(query.borrower).filter((b) => BORROWERS.includes(b)),
    from: typeof query.from === 'string' && DATE.test(query.from) ? query.from : '',
    to: typeof query.to === 'string' && DATE.test(query.to) ? query.to : '',
  };
}

/** Filter tanpa tab/status – dipakai kartu statistik (D-076 poin 5). */
export function baseFilters(q) {
  const filters = {};
  if (q.type.length) filters.type = q.type;
  if (q.borrower.length) filters.borrower_type = q.borrower;
  if (q.from) filters.date_from = q.from;
  if (q.to) filters.date_to = q.to;
  return filters;
}

/** Tab segmented + checkbox status → filter status/is_overdue. */
export function toServiceParams(q) {
  const filters = baseFilters(q);
  if (q.tab === 'ongoing') filters.status = ['ONGOING'];
  else if (q.tab === 'completed') filters.status = ['COMPLETED'];
  else if (q.tab === 'overdue') filters.is_overdue = true;
  if (q.status.length) filters.status = filters.status ? filters.status.filter((s) => q.status.includes(s)) : q.status;
  if (filters.status && filters.status.length === 0) filters.status = ['__none__'];
  return { page: q.page, page_size: q.page_size, search: q.search.trim(), sort_by: q.sort_by, sort_order: q.sort_order, filters };
}

export function activeFilterCount(q) {
  return q.type.length + q.status.length + q.borrower.length + (q.from ? 1 : 0) + (q.to ? 1 : 0);
}
