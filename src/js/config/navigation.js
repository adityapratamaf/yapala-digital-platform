/**
 * Struktur navigasi platform (README §5, PRD §5, D-002).
 * - Logistik = parent menu dengan enam submenu.
 * - Module masa depan tampil disabled dengan badge "Segera" dan TIDAK memiliki route.
 * - Menu top-level "Laporan" dan "Pengaturan" dari mockup tidak ditampilkan.
 */
export const navigation = [
  { key: 'dashboard', label: 'Dashboard', icon: 'house', path: '/dashboard' },
  {
    key: 'logistik',
    label: 'Logistik',
    icon: 'boxes',
    children: [
      { key: 'logistik.inventaris', label: 'Inventaris', icon: 'package', path: '/logistik/inventaris' },
      // D-036: dulu "Peminjaman"; mencakup Peminjaman & Penggunaan.
      { key: 'logistik.transaksi', label: 'Transaksi', icon: 'arrow-left-right', path: '/logistik/transaksi' },
      { key: 'logistik.stock-opname', label: 'Stock Opname', icon: 'clipboard-check', path: '/logistik/stock-opname' },
      { key: 'logistik.perawatan', label: 'Perawatan', icon: 'wrench', path: '/logistik/perawatan' },
      { key: 'logistik.katalog', label: 'Katalog', icon: 'book-open', path: '/logistik/katalog' },
      { key: 'logistik.laporan', label: 'Laporan', icon: 'chart-column', path: '/logistik/laporan' },
    ],
  },
  { key: 'keanggotaan', label: 'Keanggotaan', icon: 'users', comingSoon: true },
  { key: 'pendidikan', label: 'Pendidikan', icon: 'graduation-cap', comingSoon: true },
  { key: 'kegiatan', label: 'Kegiatan', icon: 'calendar-days', comingSoon: true },
  { key: 'administrasi', label: 'Administrasi', icon: 'clipboard-list', comingSoon: true },
];

/** Cari parent dari navKey submenu, mis. 'logistik.inventaris' → item 'logistik'. */
export function findParentKey(navKey) {
  return navigation.find((item) => item.children?.some((child) => child.key === navKey))?.key ?? null;
}
