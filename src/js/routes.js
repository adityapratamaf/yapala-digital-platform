/**
 * Tabel route aplikasi (D-004). Breadcrumb mengikuti hierarki menu (PRD §5).
 * Route detail/form ditambahkan per menu pada fasenya, mis.
 *   /logistik/peralatan/detail?id=EQP-001
 */
import dashboardPage from './modules/dashboard/dashboard.page.js';
import peralatanListPage from './modules/logistik/peralatan/peralatan-list.page.js';
import peralatanCreatePage from './modules/logistik/peralatan/peralatan-create.page.js';
import peralatanDetailPage from './modules/logistik/peralatan/peralatan-detail.page.js';
import peralatanEditPage from './modules/logistik/peralatan/peralatan-edit.page.js';
import transaksiPage from './modules/logistik/transaksi/transaksi.page.js';
import stockOpnamePage from './modules/logistik/stock-opname/stock-opname.page.js';
import perawatanPage from './modules/logistik/perawatan/perawatan.page.js';
import katalogPage from './modules/logistik/katalog/katalog.page.js';
import laporanPage from './modules/logistik/laporan/laporan.page.js';
import notFoundPage from './modules/system/not-found.page.js';

const LOGISTIK = { label: 'Logistik' };

function logistikRoute(path, label, navKey, page) {
  return { path, title: label, navKey, breadcrumb: [LOGISTIK, { label, path }], page };
}

/** Halaman turunan submenu, mis. Logistik / Peralatan / Detail Peralatan (PRD §5). */
function subRoute(path, parentLabel, parentPath, label, navKey, page) {
  return { path, title: label, navKey, breadcrumb: [LOGISTIK, { label: parentLabel, path: parentPath }, { label, path }], page };
}

export const routes = [
  { path: '/dashboard', title: 'Dashboard', navKey: 'dashboard', breadcrumb: [{ label: 'Dashboard' }], page: dashboardPage },
  logistikRoute('/logistik/peralatan', 'Peralatan', 'logistik.peralatan', peralatanListPage),
  subRoute('/logistik/peralatan/tambah', 'Peralatan', '/logistik/peralatan', 'Tambah Peralatan', 'logistik.peralatan', peralatanCreatePage),
  subRoute('/logistik/peralatan/detail', 'Peralatan', '/logistik/peralatan', 'Detail Peralatan', 'logistik.peralatan', peralatanDetailPage),
  subRoute('/logistik/peralatan/edit', 'Peralatan', '/logistik/peralatan', 'Edit Peralatan', 'logistik.peralatan', peralatanEditPage),
  logistikRoute('/logistik/transaksi', 'Transaksi', 'logistik.transaksi', transaksiPage),
  logistikRoute('/logistik/stock-opname', 'Stock Opname', 'logistik.stock-opname', stockOpnamePage),
  logistikRoute('/logistik/perawatan', 'Perawatan', 'logistik.perawatan', perawatanPage),
  logistikRoute('/logistik/katalog', 'Katalog', 'logistik.katalog', katalogPage),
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
