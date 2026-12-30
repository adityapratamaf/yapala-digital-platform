/**
 * Tabel route aplikasi (D-004). Breadcrumb mengikuti hierarki menu (PRD §5).
 * Route detail/form ditambahkan per menu pada fasenya, mis.
 *   /logistik/inventaris/detail?id=EQP-001
 */
import dashboardPage from './modules/dashboard/dashboard.page.js';
import inventarisListPage from './modules/logistik/inventaris/inventaris-list.page.js';
import inventarisCreatePage from './modules/logistik/inventaris/inventaris-create.page.js';
import inventarisDetailPage from './modules/logistik/inventaris/inventaris-detail.page.js';
import inventarisEditPage from './modules/logistik/inventaris/inventaris-edit.page.js';
import transaksiListPage from './modules/logistik/transaksi/transaksi-list.page.js';
import transaksiCreatePage from './modules/logistik/transaksi/transaksi-create.page.js';
import transaksiDetailPage from './modules/logistik/transaksi/transaksi-detail.page.js';
import transaksiReturnPage from './modules/logistik/transaksi/transaksi-return.page.js';
import stockOpnamePage from './modules/logistik/stock-opname/stock-opname.page.js';
import perawatanPage from './modules/logistik/perawatan/perawatan.page.js';
import katalogListPage from './modules/logistik/katalog/katalog-list.page.js';
import katalogDetailPage from './modules/logistik/katalog/katalog-detail.page.js';
import laporanPage from './modules/logistik/laporan/laporan.page.js';
import notFoundPage from './modules/system/not-found.page.js';

const LOGISTIK = { label: 'Logistik' };

function logistikRoute(path, label, navKey, page) {
  return { path, title: label, navKey, breadcrumb: [LOGISTIK, { label, path }], page };
}

/** Halaman turunan submenu, mis. Logistik / Inventaris / Detail Inventaris (PRD §5). */
function subRoute(path, parentLabel, parentPath, label, navKey, page) {
  return { path, title: label, navKey, breadcrumb: [LOGISTIK, { label: parentLabel, path: parentPath }, { label, path }], page };
}

export const routes = [
  { path: '/dashboard', title: 'Dashboard', navKey: 'dashboard', breadcrumb: [{ label: 'Dashboard' }], page: dashboardPage },
  logistikRoute('/logistik/inventaris', 'Inventaris', 'logistik.inventaris', inventarisListPage),
  subRoute('/logistik/inventaris/tambah', 'Inventaris', '/logistik/inventaris', 'Tambah Inventaris', 'logistik.inventaris', inventarisCreatePage),
  subRoute('/logistik/inventaris/detail', 'Inventaris', '/logistik/inventaris', 'Detail Inventaris', 'logistik.inventaris', inventarisDetailPage),
  subRoute('/logistik/inventaris/edit', 'Inventaris', '/logistik/inventaris', 'Edit Inventaris', 'logistik.inventaris', inventarisEditPage),
  logistikRoute('/logistik/transaksi', 'Transaksi', 'logistik.transaksi', transaksiListPage),
  subRoute('/logistik/transaksi/tambah', 'Transaksi', '/logistik/transaksi', 'Tambah Transaksi', 'logistik.transaksi', transaksiCreatePage),
  subRoute('/logistik/transaksi/detail', 'Transaksi', '/logistik/transaksi', 'Detail Transaksi', 'logistik.transaksi', transaksiDetailPage),
  subRoute('/logistik/transaksi/kembali', 'Transaksi', '/logistik/transaksi', 'Pengembalian', 'logistik.transaksi', transaksiReturnPage),
  logistikRoute('/logistik/stock-opname', 'Stock Opname', 'logistik.stock-opname', stockOpnamePage),
  logistikRoute('/logistik/perawatan', 'Perawatan', 'logistik.perawatan', perawatanPage),
  logistikRoute('/logistik/katalog', 'Katalog', 'logistik.katalog', katalogListPage),
  subRoute('/logistik/katalog/detail', 'Katalog', '/logistik/katalog', 'Detail Katalog', 'logistik.katalog', katalogDetailPage),
  logistikRoute('/logistik/laporan', 'Laporan', 'logistik.laporan', laporanPage),
];

// D-027: halaman demo komponen hanya didaftarkan di mode development.
// `import.meta.env.DEV` bernilai false saat build, sehingga blok ini (beserta modulnya)
// dihapus dari bundle produksi/GAS.
if (import.meta.env.DEV) {
  routes.push({
    path: '/dev/components',
    title: 'Demo Komponen',
    navKey: null,
    breadcrumb: [{ label: 'Development' }, { label: 'Demo Komponen' }],
    load: () => import('./modules/dev/components.page.js'),
  });
}

export const notFoundRoute = {
  path: null,
  title: 'Halaman tidak ditemukan',
  navKey: null,
  breadcrumb: [{ label: 'Halaman tidak ditemukan' }],
  page: notFoundPage,
};

export const redirects = {
  '/': '/dashboard',
};
