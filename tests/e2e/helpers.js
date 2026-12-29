import { expect } from '@playwright/test';

export const ROUTES = [
  { path: '/dashboard', heading: 'Dashboard', crumbs: ['Dashboard'], navKey: 'dashboard' },
  { path: '/logistik/peralatan', heading: 'Peralatan', crumbs: ['Logistik', 'Peralatan'], navKey: 'logistik.peralatan' },
  { path: '/logistik/peminjaman', heading: 'Peminjaman Peralatan', crumbs: ['Logistik', 'Peminjaman'], navKey: 'logistik.peminjaman' },
  { path: '/logistik/stock-opname', heading: 'Stock Opname', crumbs: ['Logistik', 'Stock Opname'], navKey: 'logistik.stock-opname' },
  { path: '/logistik/perawatan', heading: 'Perawatan Peralatan', crumbs: ['Logistik', 'Perawatan'], navKey: 'logistik.perawatan' },
  { path: '/logistik/katalog', heading: 'Katalog Peralatan', crumbs: ['Logistik', 'Katalog'], navKey: 'logistik.katalog' },
  { path: '/logistik/laporan', heading: 'Laporan', crumbs: ['Logistik', 'Laporan'], navKey: 'logistik.laporan' },
];

export function isDesktop(testInfo) {
  return testInfo.project.name === 'desktop';
}

/** Halaman tidak boleh overflow horizontal (README §8). */
export async function expectNoHorizontalOverflow(page) {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, `scrollWidth ${scrollWidth} > viewport ${innerWidth}`).toBeLessThanOrEqual(innerWidth);
}

/** Buka sidebar drawer bila layar < 1024 px. */
export async function openSidebarIfNeeded(page, testInfo) {
  if (isDesktop(testInfo)) return;
  await page.getByRole('button', { name: 'Buka menu' }).click();
  await expect(page.locator('#app-sidebar')).toBeInViewport();
}

export async function waitForApp(page) {
  await expect(page.locator('[data-page-root] h1')).toBeVisible();
}
