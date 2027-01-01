import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow } from './helpers.js';

/* Dashboard & Laporan – Fase 7 (D-115 s.d. D-125). Data mock dari seed. */

test.describe('Dashboard (D-116)', () => {
  test('kartu, chart Statistik Peralatan, perlu perhatian, aktivitas', async ({ page }, testInfo) => {
    await page.goto('/#/dashboard');
    await expect(page.locator('[data-stats]')).toContainText('156');
    await expect(page.locator('[data-statistic] svg')).toBeVisible();
    await expect(page.locator('[data-attention]')).toContainText('Transaksi terlambat');
    await expect(page.locator('[data-activity] li')).toHaveCount(10);
    await expectNoHorizontalOverflow(page);
    await page.screenshot({ path: testInfo.outputPath('dashboard.png'), fullPage: true });
    await page.locator('#dash-period').selectOption('12m');
    await expect(page).toHaveURL(/period=12m/);
    await expect(page.locator('[data-statistic] circle[data-tip]')).toHaveCount(12);
  });

  test('tap titik chart menampilkan angka (D-124)', async ({ page }) => {
    await page.goto('/#/dashboard');
    await page.locator('[data-statistic] circle[data-tip]').last().click();
    await expect(page.locator('[data-chart-tooltip]')).toBeVisible();
    await expect(page.locator('[data-chart-tooltip]')).toContainText(/\d/);
  });
});

test.describe('Laporan (D-117 s.d. D-122)', () => {
  test('tab Inventaris: kartu, chart, tabel; ganti tab lewat URL', async ({ page }, testInfo) => {
    await page.goto('/#/logistik/laporan');
    await expect(page.locator('[data-report-cards]')).toContainText('156');
    await expect(page.locator('[data-report-chart]')).toHaveCount(3);
    await expect(page.locator('[data-insight-state="LOCAL"]')).toHaveText('Hanya tersedia di web app'); // D-129
    await expect(page.locator('[data-report-count]')).toHaveText('15 varian');
    await expectNoHorizontalOverflow(page);
    await page.screenshot({ path: testInfo.outputPath('laporan-inventaris.png'), fullPage: true });

    await page.getByRole('tab', { name: 'Transaksi' }).click();
    await expect(page).toHaveURL(/tab=transaksi/);
    await expect(page.locator('[data-report-chart]')).toHaveCount(3);
    await expect(page.locator('[data-report-body]')).toContainText('5 Barang Paling Sering Keluar');

    await page.getByRole('tab', { name: 'Stock Opname' }).click();
    await expect(page.locator('[data-report-chart]')).toHaveCount(2);
    await page.getByRole('tab', { name: 'Perawatan' }).click();
    await expect(page.locator('[data-report-chart]')).toHaveCount(3);
  });

  test('filter lokasi & periode custom tercermin di URL dan data', async ({ page }) => {
    await page.goto('/#/logistik/laporan');
    await page.locator('#rp-location').selectOption('LOC-002');
    await expect(page).toHaveURL(/location=LOC-002/);
    await expect(page.locator('[data-report-cards]')).toContainText('6');
    await page.locator('#rp-period').selectOption('custom');
    await expect(page).toHaveURL(/period=custom/);
    await expect(page.locator('#rp-from')).toBeVisible();
  });

  test('Download CSV menghasilkan file', async ({ page }) => {
    await page.goto('/#/logistik/laporan?tab=perawatan');
    await expect(page.locator('[data-report-table]')).toBeVisible();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download CSV' }).click();
    expect((await download).suggestedFilename()).toMatch(/^laporan-perawatan.*\.csv$/);
  });
});
