/**
 * Data demo KHUSUS halaman demo komponen (D-027, hanya mode development).
 * Bukan data domain Logistik dan tidak membawa business rule apa pun.
 * Operasi demo_item.* bukan bagian kontrak API backend.
 */
import { ERROR_CODES, fail, ok, paginationMeta } from '../../core/response.js';

const GROUPS = ['Grup A', 'Grup B', 'Grup C'];

const items = Array.from({ length: 47 }, (_, i) => {
  const n = i + 1;
  return {
    id: `DEMO-${String(n).padStart(3, '0')}`,
    name: `Item Demo ${n}`,
    group: GROUPS[i % GROUPS.length],
    quantity: (n * 7) % 23,
    created_at: `2026-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 27) + 1).padStart(2, '0')}`,
  };
});

const SORTABLE = ['name', 'quantity', 'created_at'];

function list({ page = 1, page_size: pageSize = 10, search = '', sort_by: sortBy, sort_order: sortOrder = 'asc', filters = {} } = {}) {
  let result = items;
  const term = String(search).trim().toLowerCase();
  if (term) result = result.filter((it) => it.name.toLowerCase().includes(term) || it.id.toLowerCase().includes(term));
  const groups = [].concat(filters.group ?? []).filter(Boolean);
  if (groups.length) result = result.filter((it) => groups.includes(it.group));

  if (sortBy) {
    if (!SORTABLE.includes(sortBy)) {
      return fail(ERROR_CODES.VALIDATION_ERROR, 'Parameter tidak valid.', [{ field: 'sort_by', message: 'Kolom tidak dapat diurutkan.' }]);
    }
    const dir = sortOrder === 'desc' ? -1 : 1;
    result = [...result].sort((a, b) => (a[sortBy] > b[sortBy] ? dir : a[sortBy] < b[sortBy] ? -dir : 0));
  }

  const size = Number(pageSize) || 10;
  const meta = paginationMeta({ page: 1, pageSize: size, totalItems: result.length });
  const current = Math.min(Math.max(1, Number(page) || 1), meta.total_pages);
  meta.page = current;
  return ok(result.slice((current - 1) * size, current * size), 'Data berhasil diambil.', meta);
}

function validate(payload = {}) {
  const errors = [];
  if (!String(payload.name ?? '').trim()) errors.push({ field: 'name', message: 'Nama wajib diisi dan tidak boleh hanya spasi.' });
  if (!payload.group) errors.push({ field: 'group', message: 'Grup wajib dipilih.' });
  if (payload.quantity !== undefined && payload.quantity !== '' && Number(payload.quantity) < 0)
    errors.push({ field: 'quantity', message: 'Jumlah tidak boleh negatif.' });
  if (errors.length) return fail(ERROR_CODES.VALIDATION_ERROR, 'Periksa kembali isian formulir.', errors);
  return ok(payload, 'Data demo valid (tidak disimpan).');
}

export const demoItemHandlers = {
  'demo_item.list': list,
  'demo_item.validate': validate,
};
