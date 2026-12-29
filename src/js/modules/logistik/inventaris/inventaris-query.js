/**
 * State daftar Inventaris di query hash (D-004, D-013).
 * #/logistik/inventaris?page=2&search=web&category=CAT-001&tracking=SERIALIZED&availability=AVAILABLE&active=true&view=grid
 */
import { DEFAULT_PAGE_SIZES } from '../../../components/pagination.js';

const TRACKING = ['SERIALIZED', 'NON_SERIALIZED'];
const AVAIL = ['AVAILABLE', 'IN_USE', 'BORROWED', 'MAINTENANCE', 'QUARANTINE'];
const SORTS = ['variant_code', 'name', 'category', 'stock_available', 'stock_total'];

const arr = (v) => [].concat(v ?? []).filter(Boolean);

export function readListQuery(query = {}) {
  const pageSize = Number(query.page_size);
  return {
    page: Math.max(1, Number(query.page) || 1),
    page_size: DEFAULT_PAGE_SIZES.includes(pageSize) ? pageSize : 10,
    search: typeof query.search === 'string' ? query.search : '',
    sort_by: SORTS.includes(query.sort_by) ? query.sort_by : 'variant_code',
    sort_order: query.sort_order === 'desc' ? 'desc' : 'asc',
    category: typeof query.category === 'string' ? query.category : '',
    brand: typeof query.brand === 'string' ? query.brand : '',
    tracking: arr(query.tracking).filter((t) => TRACKING.includes(t)),
    availability: arr(query.availability).filter((a) => AVAIL.includes(a)),
    active: arr(query.active).filter((a) => a === 'true' || a === 'false'),
    view: query.view === 'grid' ? 'grid' : 'list',
  };
}

/** Ubah state query menjadi parameter service (api-contract §2.1). */
export function toServiceParams(q) {
  const filters = {};
  if (q.category) filters.category_id = q.category;
  if (q.brand) filters.brand_id = q.brand;
  if (q.tracking.length) filters.tracking_type = q.tracking;
  if (q.availability.length) filters.availability = q.availability;
  if (q.active.length) filters.is_active = q.active.map((a) => a === 'true');
  return { page: q.page, page_size: q.page_size, search: q.search.trim(), sort_by: q.sort_by, sort_order: q.sort_order, filters };
}

/** Jumlah filter aktif untuk badge tombol Filter (mobile). */
export function activeFilterCount(q) {
  return (q.category ? 1 : 0) + (q.brand ? 1 : 0) + q.tracking.length + q.availability.length + q.active.length;
}
