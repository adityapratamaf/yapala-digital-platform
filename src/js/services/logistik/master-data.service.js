/**
 * Master data pendukung Logistik (kategori, merk, satuan, lokasi, sumber pendanaan – D-063).
 * Kontrak: api-contract.md §5.7. Hasil sukses di-cache selama sesi agar dropdown tidak
 * memanggil service berulang (PRD §10 Performance).
 */
import { api } from '../api.js';

const cache = new Map();

function cachedList(operation) {
  if (!cache.has(operation)) {
    const promise = api.request(operation).then((res) => {
      if (!res.success) cache.delete(operation);
      return res;
    });
    cache.set(operation, promise);
  }
  return cache.get(operation);
}

export const masterDataService = {
  categories: () => cachedList('category.list'),
  brands: () => cachedList('brand.list'),
  uoms: () => cachedList('uom.list'),
  locations: () => cachedList('location.list'),
  fundingSources: () => cachedList('funding_source.list'),
  /** Tahun pengadaan yang ada di data (filter). Tidak di-cache: bertambah saat ada penerimaan stok. */
  procurementYears: () => api.request('procurement_year.list'),

  /** Muat semua master data sekaligus. Gagal bila salah satu gagal. */
  async all() {
    const [categories, brands, uoms, locations, fundingSources] = await Promise.all([
      this.categories(),
      this.brands(),
      this.uoms(),
      this.locations(),
      this.fundingSources(),
    ]);
    const failed = [categories, brands, uoms, locations, fundingSources].find((r) => !r.success);
    if (failed) return failed;
    return {
      success: true,
      message: 'Data berhasil diambil.',
      data: { categories: categories.data, brands: brands.data, uoms: uoms.data, locations: locations.data, fundingSources: fundingSources.data },
      meta: null,
    };
  },

  clearCache() {
    cache.clear();
  },
};
