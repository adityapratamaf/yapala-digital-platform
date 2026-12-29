import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow, isDesktop } from './helpers.js';

const isBuildTarget = (testInfo) => testInfo.project.use.baseURL?.includes(':4173');

test.describe('halaman demo komponen (D-027)', () => {
  test('tidak tersedia di build produksi', async ({ page }, testInfo) => {
    test.skip(!isBuildTarget(testInfo), 'Hanya untuk target build.');
    await page.goto('/#/dev/components');
    await expect(page.getByRole('heading', { name: 'Halaman tidak ditemukan' })).toBeVisible();
  });

  test.describe('mode development', () => {
    test.beforeEach(async ({ page }, testInfo) => {
      test.skip(isBuildTarget(testInfo), 'Halaman demo tidak ada di build.');
      await page.goto('/#/dev/components');
      await expect(page.getByRole('heading', { name: 'Demo Komponen', level: 1 })).toBeVisible();
    });

    test('daftar data memuat dari mock service dan tanpa overflow', async ({ page }, testInfo) => {
      await expect(page.getByText('Menampilkan 1 – 10 dari 47 item demo')).toBeVisible();
      await expectNoHorizontalOverflow(page);
      await page.screenshot({ path: testInfo.outputPath('dev-components.png'), fullPage: true });
    });

    test('pagination memperbarui URL dan data', async ({ page }) => {
      await expect(page.getByText('Menampilkan 1 – 10 dari 47 item demo')).toBeVisible();
      await page.getByRole('button', { name: 'Selanjutnya' }).click();
      await expect(page).toHaveURL(/page=2/);
      await expect(page.getByText('Menampilkan 11 – 20 dari 47 item demo')).toBeVisible();
      await page.locator('[data-action="page-size"]').selectOption('25');
      await expect(page).toHaveURL(/page_size=25/);
      await expect(page.getByText('Menampilkan 1 – 25 dari 47 item demo')).toBeVisible();
    });

    test('search dengan empty state dan reset', async ({ page }) => {
      await page.locator('#demo-list-search').fill('tidak-ada-yang-cocok');
      await expect(page).toHaveURL(/search=tidak-ada-yang-cocok/);
      await expect(page.locator('[data-list-body]').getByRole('heading', { name: 'Data tidak ditemukan' })).toBeVisible();
      await page.locator('[data-list-body]').getByRole('button', { name: 'Reset Filter' }).click();
      await expect(page.getByText('Menampilkan 1 – 10 dari 47 item demo')).toBeVisible();
    });

    test('filter: panel kiri di desktop, drawer di bawah 1024 px (D-011)', async ({ page }, testInfo) => {
      const panel = page.locator('#demo-filter');
      if (isDesktop(testInfo)) {
        await expect(panel).toBeVisible();
      } else {
        await expect(panel).toBeHidden();
        await page.locator('[data-filter-open="demo-filter"]').click();
        await expect(panel).toBeVisible();
      }
      await panel.getByLabel('Grup A').check();
      await expect(page).toHaveURL(/group=Grup\+A|group=Grup%20A/);
      await expect(page.getByText('dari 16 item demo')).toBeVisible();
      if (!isDesktop(testInfo)) {
        await panel.getByRole('button', { name: 'Tutup filter' }).click();
        await expect(panel).toBeHidden();
        await expect(page.locator('[data-filter-open="demo-filter"] [data-filter-count]')).toHaveText('1');
      }
    });

    test('simulasi error server menampilkan error state dengan coba lagi', async ({ page }, testInfo) => {
      if (!isDesktop(testInfo)) await page.locator('[data-filter-open="demo-filter"]').click();
      await page.locator('#demo-scenario').selectOption('SERVER_ERROR');
      if (!isDesktop(testInfo)) await page.locator('#demo-filter').getByRole('button', { name: 'Tutup filter' }).click();
      await expect(page.locator('[data-list-body]').getByRole('heading', { name: 'Gagal memuat data' })).toBeVisible();
      await expect(page.locator('[data-list-body]').getByRole('button', { name: 'Coba Lagi' })).toBeVisible();
    });

    test('sorting kolom (tabel ≥ 768 px)', async ({ page }, testInfo) => {
      test.skip(testInfo.project.name === 'mobile', 'Mobile memakai tampilan kartu.');
      await page.locator('table [data-sort-key="quantity"]').click();
      await expect(page).toHaveURL(/sort_by=quantity/);
      await expect(page).toHaveURL(/sort_order=asc/);
      await page.locator('table [data-sort-key="quantity"]').click();
      await expect(page).toHaveURL(/sort_order=desc/);
      await expect(page.locator('table th[aria-sort="descending"]')).toBeVisible();
    });

    test('mobile memakai kartu, desktop memakai tabel (D-009)', async ({ page }, testInfo) => {
      await expect(page.getByText('Menampilkan 1 – 10 dari 47 item demo')).toBeVisible();
      const table = page.locator('[data-list-body] table');
      const cards = page.locator('[data-list-body] ul.md\\:hidden');
      if (testInfo.project.name === 'mobile') {
        await expect(table).toBeHidden();
        await expect(cards).toBeVisible();
      } else {
        await expect(table).toBeVisible();
        await expect(cards).toBeHidden();
      }
    });

    test('form menampilkan error per field dari mock (VALIDATION_ERROR)', async ({ page }) => {
      await page.getByRole('button', { name: 'Validasi via Mock Service' }).click();
      await expect(page.locator('[data-error-for="name"]')).toHaveText('Nama wajib diisi dan tidak boleh hanya spasi.');
      await expect(page.locator('[data-error-for="group"]')).toHaveText('Grup wajib dipilih.');
      await expect(page.locator('#demo-name')).toHaveAttribute('aria-invalid', 'true');
      await page.locator('#demo-name').fill('Item Baru');
      await page.locator('#demo-group').selectOption('Grup B');
      await page.getByRole('button', { name: 'Validasi via Mock Service' }).click();
      await expect(page.locator('[data-toast="success"]')).toBeVisible();
      await expect(page.locator('[data-error-for="name"]')).toBeHidden();
    });

    test('modal, confirm dialog, dan toast', async ({ page }) => {
      await page.getByRole('button', { name: 'Buka Modal' }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog).toBeInViewport();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();

      await page.getByRole('button', { name: 'Konfirmasi Hapus' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Ya, Hapus' }).click();
      await expect(page.locator('[data-toast="info"]').filter({ hasText: 'Dikonfirmasi.' })).toBeVisible();
    });

    test('counter karakter textarea', async ({ page }) => {
      await page.locator('#demo-notes').fill('Halo');
      await expect(page.locator('[data-counter-for="demo-notes"]')).toHaveText('4 / 250');
    });
  });
});
