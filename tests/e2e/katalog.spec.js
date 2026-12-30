import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow } from './helpers.js';

const summary = (page) => page.locator('[data-list-summary]');

test.describe('Katalog read-only (D-059)', () => {
  test('daftar per equipment tanpa tombol tambah/edit/hapus', async ({ page }, testInfo) => {
    await page.goto('/#/logistik/katalog');
    await expect(summary(page)).toHaveText('Menampilkan 1 – 10 dari 10 katalog');
    await expect(page.locator('[data-stats]')).toContainText('15');
    await expect(page.getByRole('button', { name: /Tambah/ })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /Tambah/ })).toHaveCount(0);
    await expect(page.locator('[data-page-root] [aria-label^="Edit"]')).toHaveCount(0);
    await expect(page.getByText('Katalog bersifat')).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await page.screenshot({ path: testInfo.outputPath('katalog-list.png'), fullPage: true });
  });

  test('filter kategori lewat URL dan search', async ({ page }) => {
    await page.goto('/#/logistik/katalog?category=CAT-001');
    await expect(summary(page)).toHaveText('Menampilkan 1 – 4 dari 4 katalog');
    await page.goto('/#/logistik/katalog?search=petzl');
    await expect(summary(page)).toHaveText('Menampilkan 1 – 2 dari 2 katalog');
  });

  test('tab Kategori menampilkan jumlah pemakaian dan tautan ke daftar terfilter', async ({ page }) => {
    await page.goto('/#/logistik/katalog');
    await page.getByRole('button', { name: 'Kategori', exact: true }).click();
    await expect(page).toHaveURL(/tab=kategori/);
    const row = page.locator('[data-row-id="CAT-001"]:visible');
    await expect(row).toContainText('Climbing');
    await row.getByRole('link', { name: /Lihat/ }).click();
    await expect(page).toHaveURL(/category=CAT-001/);
    await expect(summary(page)).toHaveText('Menampilkan 1 – 4 dari 4 katalog');
  });

  test('tab Sumber Pendanaan: daftar baca dengan tautan ke Inventaris terfilter (D-063)', async ({ page }) => {
    await page.goto('/#/logistik/katalog?tab=pendanaan');
    const row = page.locator('[data-row-id="FND-005"]:visible');
    await expect(row).toContainText('Sumbangan');
    await expect(page.getByRole('button', { name: /Tambah/ })).toHaveCount(0);
    await row.getByRole('link', { name: /Lihat/ }).click();
    await expect(page).toHaveURL(/logistik\/inventaris\?funding=FND-005/);
    await expect(page.locator('[data-list-summary]')).toHaveText('Menampilkan 1 – 2 dari 2 inventaris');
  });

  test('detail: varian, riwayat stok & perubahan gabungan, tanpa aksi ubah', async ({ page }, testInfo) => {
    await page.goto('/#/logistik/katalog/detail?id=EQP-001');
    await expect(page.locator('[data-catalog-code]')).toHaveText('CLB-001');
    await expect(page.locator('[data-tab-panel] [data-row-id]:visible').filter({ hasText: 'CLB-001-0' })).toHaveCount(3);
    await expect(page.getByRole('button', { name: /Edit|Hapus|Nonaktifkan|Tambah/ })).toHaveCount(0);
    await page.getByRole('tab', { name: 'Riwayat Stok' }).click();
    await expect(page.locator('[data-ledger]')).toContainText('CLB-001-0003');
    await page.getByRole('tab', { name: 'Riwayat Perubahan' }).click();
    await expect(page.locator('[data-logs]')).toContainText('Penambahan data');
    await page.getByRole('tab', { name: 'Riwayat Transaksi' }).click();
    // Riwayat gabungan seluruh varian Webbing (data contoh).
    await expect(page.locator('[data-trx-row]')).toHaveCount(2);
    await expectNoHorizontalOverflow(page);
    await page.screenshot({ path: testInfo.outputPath('katalog-detail.png'), fullPage: true });
  });

  test('tautan varian menuju Detail Inventaris', async ({ page }) => {
    await page.goto('/#/logistik/katalog/detail?id=EQP-002');
    // Tabel (≥ 768 px) dan kartu (< 768 px) sama-sama ada di DOM → klik yang terlihat saja
    await page.locator('[data-tab-panel] a:visible', { hasText: 'CLB-002-0001' }).first().click();
    await expect(page).toHaveURL(/#\/logistik\/inventaris\/detail\?id=VAR-0004/);
  });

  test('ID tidak ditemukan', async ({ page }) => {
    await page.goto('/#/logistik/katalog/detail?id=EQP-999');
    await expect(page.getByRole('heading', { name: 'Katalog tidak ditemukan' })).toBeVisible();
  });
});
