import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow, isDesktop } from './helpers.js';

/* Data mock di-reset setiap kali halaman dimuat ulang (state in-memory). Seed berisi 6 perawatan contoh (perawatan.data.js). */

const summary = (page) => page.locator('[data-list-summary]');
const visibleRows = (page) => page.locator('[data-list-body] tr[data-row-id]:visible, [data-list-body] li[data-row-id]:visible');

/** Wizard Tambah Perawatan (status Berjalan): Webbing Biru 2 dari Gudang (Tersedia) + 2 unit Carabiner. */
async function createMaintenance(page, { status = 'IN_PROGRESS' } = {}) {
  await page.goto('/#/logistik/perawatan/tambah');
  await expect(page.getByRole('heading', { name: 'Tambah Perawatan', level: 1 })).toBeVisible();
  await page.locator(`input[name="mnt_status"][value="${status}"]`).check();
  await page.locator('#mf-type').selectOption('INSPECTION');
  await page.locator('#mf-name').fill('Pemeriksaan Rutin Uji');
  await page.locator('#mf-executor').fill('Tim Logistik');
  await page.locator('#mf-pic').fill('Dimas Pratama');
  await page.getByRole('button', { name: 'Lanjutkan' }).click();

  await expect(page.getByRole('heading', { name: 'Pilih Peralatan' })).toBeVisible();
  await page.locator('#mf-picker-search').fill('CLB-001-0002');
  await page.locator('[data-picker-row="VAR-0002"]').getByRole('button', { name: 'Tambah' }).click();
  await page.locator('[data-cart-qty]').fill('2');
  await page.locator('#mf-picker-search').fill('CLB-002-0001');
  await page.locator('[data-picker-row="VAR-0004"]').getByRole('button', { name: 'Pilih Unit' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('input[name="unit_pick"]').nth(0).check();
  await dialog.locator('input[name="unit_pick"]').nth(1).check();
  await dialog.getByRole('button', { name: 'Simpan Pilihan' }).click();
  await expect(page.locator('[data-cart-total]')).toHaveText('2 jenis / 4 unit');
  await page.getByRole('button', { name: 'Lanjutkan' }).click();

  await expect(page.getByRole('heading', { name: 'Rencana Tindakan' })).toBeVisible();
  await page.getByRole('button', { name: 'Simpan Perawatan' }).click();
  await expect(page).toHaveURL(/#\/logistik\/perawatan\/detail\?id=MNT-/);
}

test.describe('Perawatan (Fase 5, D-080 s.d. D-097)', () => {
  test('daftar menampilkan data contoh, statistik, dan tab Perlu Tindakan', async ({ page }, testInfo) => {
    await page.goto('/#/logistik/perawatan');
    await expect(summary(page)).toHaveText('Menampilkan 1 – 6 dari 6 perawatan');
    await expect(page.locator('[data-stats]')).toContainText('Perlu Tindakan');
    await expectNoHorizontalOverflow(page);
    await page.screenshot({ path: testInfo.outputPath('perawatan-list.png'), fullPage: true });
    await page.getByRole('button', { name: 'Perlu Tindakan', exact: true }).click();
    await expect(page).toHaveURL(/status=NEEDS_ACTION/);
    if (isDesktop(testInfo)) await expect(page.locator('input[name="pf-status"][value="NEEDS_ACTION"]')).toBeChecked(); // D-093
    await expect(visibleRows(page).filter({ hasText: 'PR-2026-001' })).toHaveCount(1);
    await page.goto('/#/logistik/perawatan?search=tenda');
    await expect(summary(page)).toHaveText('Menampilkan 1 – 1 dari 1 perawatan');
  });

  test('validasi langkah 1 dan 2', async ({ page }) => {
    await page.goto('/#/logistik/perawatan/tambah');
    await page.getByRole('button', { name: 'Lanjutkan' }).click();
    await expect(page.locator('[data-error-for="maintenance_type"]')).toHaveText('Jenis perawatan wajib dipilih.');
    await expect(page.locator('[data-error-for="name"]')).toBeVisible();
    await expect(page.locator('[data-error-for="executor_name"]')).toBeVisible();
    await page.locator('#mf-type').selectOption('CLEANING');
    await page.locator('#mf-name').fill('Pembersihan');
    await page.locator('#mf-executor').fill('Tim');
    await page.locator('#mf-pic').fill('Dimas');
    await page.getByRole('button', { name: 'Lanjutkan' }).click();
    await page.getByRole('button', { name: 'Lanjutkan' }).click();
    await expect(page.locator('[data-error-for="items"]')).toHaveText('Pilih minimal satu barang.');
  });

  test('buat (Berjalan) → stok pindah ke Perawatan → selesaikan dengan Dihapuskan', async ({ page }, testInfo) => {
    await createMaintenance(page);
    await expect(page.locator('[data-maintenance-number]')).toHaveText(/^PR-\d{4}-\d{3}$/);
    await expect(page.locator('[data-status]')).toContainText('Berjalan');
    await expect(page.locator('[data-line-id]')).toHaveCount(2);
    await expectNoHorizontalOverflow(page);
    await page.screenshot({ path: testInfo.outputPath('perawatan-detail.png'), fullPage: true });

    await page.getByRole('link', { name: 'Selesaikan' }).click();
    await expect(page).toHaveURL(/perawatan\/selesai\?id=MNT-/);
    await page.locator('#mc-0-FIT').fill('1');
    await page.locator('#mc-0-DISPOSED').fill('1');
    await page.getByRole('button', { name: 'Simpan Hasil' }).click();
    await expect(page.locator('[data-error-for="lines[0].DISPOSED.notes"]')).toBeVisible();
    await page.locator('#mc-0-DISPOSED-notes').fill('Putus di ujung');
    await page.getByRole('button', { name: 'Simpan Hasil' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Ya, Simpan' }).click();
    await expect(page).toHaveURL(/perawatan\/detail\?id=MNT-/);
    await expect(page.locator('[data-status]')).toContainText('Selesai');
    await expect(page.locator('[data-result-summary]')).toContainText('Dihapuskan');

    await page.goto('/#/logistik/inventaris/detail?id=VAR-0002&tab=perawatan');
    await expect(page.locator('[data-mnt-row]')).toHaveCount(1);
    await expect(page.getByText('Total Stok').locator('..')).toContainText('2 unit');
  });

  test('Terjadwal → Mulai → Batalkan (alasan wajib)', async ({ page }) => {
    await createMaintenance(page, { status: 'SCHEDULED' });
    await expect(page.locator('[data-status]')).toContainText('Terjadwal');
    await page.getByRole('button', { name: 'Mulai', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Ya, Mulai' }).click();
    await expect(page.locator('[data-status]')).toContainText('Berjalan');
    await page.getByRole('button', { name: 'Aksi lain' }).click();
    await page.getByRole('menuitem', { name: 'Batalkan Perawatan' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Ya, Batalkan' }).click();
    await expect(dialog.locator('[data-error-for="reason"]')).toBeVisible();
    await dialog.locator('#mx-reason').fill('Dijadwalkan ulang');
    await dialog.getByRole('button', { name: 'Ya, Batalkan' }).click();
    await expect(page.locator('[data-status]')).toContainText('Batal');
  });

  test('pintasan Buat Perawatan dari Detail Transaksi (barang kembali rusak, D-090)', async ({ page }) => {
    await page.goto('/#/logistik/transaksi?search=US-2026-001');
    await visibleRows(page).first().getByRole('link').first().click();
    await page.getByRole('link', { name: 'Buat Perawatan' }).click();
    await expect(page).toHaveURL(/perawatan\/tambah\?from_transaction=TRX-/);
    await expect(page.locator('#mf-name')).toHaveValue(/US-2026-001/);
    await page.locator('#mf-executor').fill('Tim Logistik');
    await page.locator('#mf-pic').fill('Dimas Pratama');
    await page.getByRole('button', { name: 'Lanjutkan' }).click();
    await expect(page.locator('[data-cart-total]')).toHaveText('1 jenis / 1 unit');
  });
});
