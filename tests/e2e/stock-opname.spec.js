import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow, isDesktop } from './helpers.js';

/* Data mock di-reset setiap kali halaman dimuat ulang (state in-memory). Seed berisi 5 stock opname contoh (stock-opname.data.js). */

const summary = (page) => page.locator('[data-list-summary]');
const visibleRows = (page) => page.locator('[data-list-body] tr[data-row-id]:visible, [data-list-body] li[data-row-id]:visible');

/** Wizard Buat Stock Opname: Gudang, Webbing Biru (VAR-0002, 3) + Carabiner (VAR-0004, 4 unit). */
async function createOpname(page) {
  await page.goto('/#/logistik/stock-opname/tambah');
  await expect(page.getByRole('heading', { name: 'Buat Stock Opname', level: 1 })).toBeVisible();
  await page.locator('#sof-name').fill('Opname Uji');
  await page.locator('#sof-organizer').fill('Dimas Pratama');
  await page.locator('input[name="so_location"][value="LOC-001"]').check();
  await page.getByRole('button', { name: 'Lanjutkan' }).click();

  await expect(page.getByRole('heading', { name: 'Pilih Peralatan' })).toBeVisible();
  await page.locator('#sof-picker-search').fill('CLB-001-0002');
  await page.locator('[data-pick="VAR-0002"]').check();
  await page.locator('#sof-picker-search').fill('CLB-002-0001');
  await page.locator('[data-pick="VAR-0004"]').check();
  await expect(page.locator('[data-picked-count]')).toHaveText('2 peralatan dipilih');
  await page.getByRole('button', { name: 'Lanjutkan' }).click();

  await expect(page.getByRole('heading', { name: 'Konfirmasi Data Stock Opname' })).toBeVisible();
  await page.getByRole('button', { name: 'Buat Stock Opname' }).click();
  await expect(page).toHaveURL(/#\/logistik\/stock-opname\/detail\?id=SOP-/);
  await expect(page.locator('[data-status]')).toContainText('Draf');
}

async function startCounting(page) {
  await page.getByRole('button', { name: 'Mulai Hitung' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Ya, Mulai Hitung' }).click();
  await expect(page.locator('[data-status]')).toContainText('Penghitungan');
}

test.describe('Stock Opname (Fase 6, D-098 s.d. D-114)', () => {
  test('daftar menampilkan data contoh, statistik, dan tab Review', async ({ page }, testInfo) => {
    await page.goto('/#/logistik/stock-opname');
    await expect(summary(page)).toHaveText('Menampilkan 1 – 5 dari 5 stock opname');
    await expect(page.locator('[data-stats]')).toContainText('Berjalan');
    await expectNoHorizontalOverflow(page);
    await page.screenshot({ path: testInfo.outputPath('stock-opname-list.png'), fullPage: true });
    await page.getByRole('button', { name: 'Review', exact: true }).click();
    await expect(page).toHaveURL(/status=REVIEW/);
    if (isDesktop(testInfo)) await expect(page.locator('input[name="sf-status"][value="REVIEW"]')).toBeChecked(); // D-110
    await expect(visibleRows(page).filter({ hasText: 'SO-2026-003' })).toHaveCount(1);
    await page.goto('/#/logistik/stock-opname?search=climbing');
    await expect(summary(page)).toHaveText('Menampilkan 1 – 1 dari 1 stock opname');
  });

  test('validasi langkah 1 dan 2', async ({ page }) => {
    await page.goto('/#/logistik/stock-opname/tambah');
    await page.getByRole('button', { name: 'Lanjutkan' }).click();
    await expect(page.locator('[data-error-for="name"]')).toBeVisible();
    await expect(page.locator('[data-error-for="organizer_name"]')).toBeVisible();
    await expect(page.locator('[data-error-for="location_ids"]')).toHaveText('Pilih minimal satu lokasi.');
    await page.locator('#sof-name').fill('Uji');
    await page.locator('#sof-organizer').fill('Dimas');
    await page.locator('input[name="so_location"][value="LOC-001"]').check();
    await page.getByRole('button', { name: 'Lanjutkan' }).click();
    await expect(page.getByRole('heading', { name: 'Pilih Peralatan' })).toBeVisible();
    await page.getByRole('button', { name: 'Lanjutkan' }).click();
    await expect(page.locator('[data-error-for="variant_ids"]')).toHaveText('Pilih minimal satu peralatan.');
  });

  test('buat → mulai hitung → kurang → sesuaikan stok → finalisasi → stok berkurang', async ({ page }, testInfo) => {
    await createOpname(page);
    await expect(page.locator('[data-opname-number]')).toHaveText(/^SO-\d{4}-\d{3}$/);
    await expect(page.locator('[data-line-id]')).toHaveCount(2);
    await startCounting(page);
    await expectNoHorizontalOverflow(page);

    const webbing = page.locator('tr[data-line-id]').filter({ hasText: 'CLB-001-0002' });
    await webbing.locator('[data-count-input]').fill('2');
    await webbing.locator('[data-note-input]').fill('1 dibawa Budi');
    await page.getByRole('button', { name: 'Cek Unit' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Simpan Pilihan' }).click();
    await page.getByRole('button', { name: /Simpan Sementara/ }).click();
    // Tunggu simpan selesai (penanda "•" perubahan belum disimpan hilang) sebelum aksi berikutnya.
    await expect(page.getByRole('button', { name: 'Simpan Sementara', exact: true })).toBeVisible();
    await expect(page.locator('[data-result-summary]')).toContainText('−1');

    await page.getByRole('button', { name: 'Selesai Hitung' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Ya, Selesai Hitung' }).click();
    await expect(page.locator('[data-status]')).toContainText('Review');
    await page.screenshot({ path: testInfo.outputPath('stock-opname-review.png'), fullPage: true });

    await page.getByRole('button', { name: 'Sesuaikan Stok' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Ya, Sesuaikan Stok' }).click();
    await expect(dialog.locator('[data-error-for="reason"]')).toBeVisible();
    await dialog.locator('#sox-adjust').fill('Tidak ditemukan');
    await dialog.getByRole('button', { name: 'Ya, Sesuaikan Stok' }).click();
    await expect(page.locator('tr[data-line-id]').filter({ hasText: 'CLB-001-0002' })).toContainText('Disesuaikan');

    await page.getByRole('button', { name: 'Finalisasi' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Ya, Finalisasi' }).click();
    await expect(page.locator('[data-status]')).toContainText('Selesai');

    await page.goto('/#/logistik/inventaris/detail?id=VAR-0002&tab=opname');
    await expect(page.locator('[data-so-row]')).toHaveCount(1);
    await expect(page.getByText('Total Stok').locator('..')).toContainText('2 unit');
  });

  test('Mulai Hitung ditolak bila barang masih dipinjam (D-099)', async ({ page }) => {
    await page.goto('/#/logistik/stock-opname');
    await visibleRows(page).filter({ hasText: 'SO-2027-001' }).getByRole('link').first().click();
    await expect(page.locator('[data-status]')).toContainText('Draf');
    await page.getByRole('button', { name: 'Mulai Hitung' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Ya, Mulai Hitung' }).click();
    await expect(page.locator('[data-blockers]')).toContainText('US-2026-002');
    await expect(page.locator('[data-status]')).toContainText('Draf');
  });

  test('Batalkan opname Draf (alasan wajib)', async ({ page }) => {
    await createOpname(page);
    await page.getByRole('button', { name: 'Aksi lain' }).click();
    await page.getByRole('menuitem', { name: 'Batalkan Stock Opname' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Ya, Batalkan' }).click();
    await expect(dialog.locator('[data-error-for="reason"]')).toBeVisible();
    await dialog.locator('#sox-reason').fill('Dijadwalkan ulang');
    await dialog.getByRole('button', { name: 'Ya, Batalkan' }).click();
    await expect(page.locator('[data-status]')).toContainText('Batal');
  });
});
