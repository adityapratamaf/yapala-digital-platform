import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow, isDesktop } from './helpers.js';

/* Data mock di-reset setiap kali halaman dimuat ulang (state in-memory). Seed berisi 6 transaksi contoh (transaksi.data.js). */

const summary = (page) => page.locator('[data-list-summary]');

/** Wizard Tambah Transaksi: 1 Non-Serialized (Webbing 3 dari Gudang) + 2 unit Carabiner. */
async function createTransaction(page, { type = 'LOAN', borrower = 'Rizki Maulana' } = {}) {
  await page.goto('/#/logistik/transaksi/tambah');
  await expect(page.getByRole('heading', { name: 'Tambah Transaksi', level: 1 })).toBeVisible();
  if (type === 'USAGE') await page.locator('input[name="trx_type"][value="USAGE"]').check();
  await page.locator('#tc-borrower').fill(borrower);
  await page.locator('#tc-borrower-type').selectOption('MEMBER');
  await page.locator('#tc-activity').fill('Latihan Panjat Tebing');
  await page.getByRole('button', { name: 'Lanjutkan' }).click();

  await expect(page.getByRole('heading', { name: 'Pilih Inventaris' })).toBeVisible();
  await page.locator('#tc-picker-search').fill('CLB-001-0001');
  await page.locator('[data-picker-row="VAR-0001"]').getByRole('button', { name: 'Tambah' }).click();
  await page.locator('[data-cart-qty]').fill('3');
  await page.locator('#tc-picker-search').fill('CLB-002-0001');
  await page.locator('[data-picker-row="VAR-0004"]').getByRole('button', { name: 'Pilih Unit' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('input[name="unit_pick"]').nth(0).check();
  await dialog.locator('input[name="unit_pick"]').nth(1).check();
  await dialog.getByRole('button', { name: 'Simpan Pilihan' }).click();
  await expect(page.locator('[data-cart-total]')).toHaveText('2 jenis / 5 unit');
  await page.getByRole('button', { name: 'Lanjutkan' }).click();

  await expect(page.getByRole('heading', { name: 'Ketersediaan Stok' })).toBeVisible();
  await page.getByRole('button', { name: 'Simpan Transaksi' }).click();
  await expect(page).toHaveURL(/#\/logistik\/transaksi\/detail\?id=TRX-/);
}

test.describe('Transaksi (Fase 4, D-064 s.d. D-076)', () => {
  test('daftar menampilkan data contoh, statistik, dan tab Terlambat', async ({ page }, testInfo) => {
    await page.goto('/#/logistik/transaksi');
    await expect(summary(page)).toHaveText('Menampilkan 1 – 6 dari 6 transaksi');
    await expect(page.locator('[data-stats]')).toContainText('6');
    await expectNoHorizontalOverflow(page);
    await page.screenshot({ path: testInfo.outputPath('transaksi-list.png'), fullPage: true });
    // exact: label ikon info "Berjalan: … terlambat …" juga mengandung kata "terlambat".
    await page.getByRole('button', { name: 'Terlambat', exact: true }).click();
    await expect(page).toHaveURL(/status=OVERDUE/);
    // D-077: tab dan checkbox filter Status sinkron.
    await expect(page.locator('input[name="tf-status"][value="OVERDUE"]')).toBeChecked();
    // Jatuh tempo 27 Des 2026 dan belum kembali → selalu terlambat (contoh lain bisa ikut terlambat seiring waktu).
    await expect(page.locator('[data-list-body] tr[data-row-id]:visible, [data-list-body] li[data-row-id]:visible').filter({ hasText: 'LN-2026-003' })).toHaveCount(1);
    await page.goto('/#/logistik/transaksi?search=ciremai');
    await expect(summary(page)).toHaveText('Menampilkan 1 – 1 dari 1 transaksi');
  });

  test('ikon info "Berjalan" di filter Status: tooltip saat hover, tidak mencentang (D-079)', async ({ page }, testInfo) => {
    test.skip(!isDesktop(testInfo), 'Panel filter statis hanya di desktop');
    await page.goto('/#/logistik/transaksi');
    const info = page.locator('[data-filter-body] button[data-tooltip]');
    await expect(info).toHaveCount(1);
    await info.hover();
    await expect(page.locator('#ydp-tooltip')).toBeVisible();
    await expect(page.locator('#ydp-tooltip')).toContainText('terlambat');
    await info.click();
    await expect(page.locator('input[name="tf-status"][value="ONGOING"]')).not.toBeChecked();
    await expect(page.getByText('Berjalan termasuk yang terlambat.')).toHaveCount(0);
  });

  test('validasi langkah 1 dan 2', async ({ page }) => {
    await page.goto('/#/logistik/transaksi/tambah');
    await page.getByRole('button', { name: 'Lanjutkan' }).click();
    await expect(page.locator('[data-error-for="borrower_name"]')).toBeVisible();
    await expect(page.locator('[data-error-for="borrower_type"]')).toHaveText('Tipe peminjam wajib dipilih.');
    await expect(page.locator('[data-error-for="activity"]')).toBeVisible();
    await page.locator('#tc-borrower').fill('Rizki');
    await page.locator('#tc-borrower-type').selectOption('GROUP');
    await page.locator('#tc-activity').fill('Diklat');
    await page.getByRole('button', { name: 'Lanjutkan' }).click();
    await page.getByRole('button', { name: 'Lanjutkan' }).click();
    await expect(page.locator('[data-error-for="items"]')).toHaveText('Pilih minimal satu inventaris.');
  });

  test('buat peminjaman → detail, stok Inventaris berpindah ke Peminjaman', async ({ page }, testInfo) => {
    await createTransaction(page);
    await expect(page.locator('[data-transaction-number]')).toHaveText(/^LN-\d{4}-\d{3}$/);
    const number = await page.locator('[data-transaction-number]').innerText();
    await expect(page.locator('[data-status]')).toContainText('Dipinjam');
    await expect(page.locator('[data-line-id]')).toHaveCount(2);
    await expectNoHorizontalOverflow(page);
    await page.screenshot({ path: testInfo.outputPath('transaksi-detail.png'), fullPage: true });

    await page.goto('/#/logistik/inventaris/detail?id=VAR-0001&tab=transaksi');
    await expect(page.locator('[data-trx-row]')).toContainText(number);
    await expect(page.getByText('Total Stok').locator('..')).toContainText('7 unit');
  });

  test('pengembalian: tanpa parsial, rusak wajib tujuan & keterangan, lalu Selesai', async ({ page }) => {
    await createTransaction(page);
    await page.getByRole('link', { name: 'Kembalikan' }).click();
    await expect(page).toHaveURL(/transaksi\/kembali\?id=TRX-/);
    await page.locator('#tr-0-GOOD').fill('2');
    await page.locator('#tr-0-DAMAGED').fill('1');
    await page.getByRole('button', { name: 'Simpan Pengembalian' }).click();
    await expect(page.locator('[data-error-for="lines[0].DAMAGED.destination"]')).toBeVisible();
    await page.locator('#tr-0-dest').selectOption('MAINTENANCE');
    await page.locator('#tr-0-dnotes').fill('Sobek di ujung');
    await page.getByRole('button', { name: 'Simpan Pengembalian' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Ya, Simpan' }).click();
    await expect(page).toHaveURL(/transaksi\/detail\?id=TRX-/);
    await expect(page.locator('[data-status]')).toContainText('Selesai');
    await expect(page.getByRole('link', { name: 'Kembalikan' })).toHaveCount(0);
  });

  test('edit data info dan batalkan transaksi (D-071)', async ({ page }) => {
    await createTransaction(page, { type: 'USAGE', borrower: 'Tim Ekspedisi' });
    await expect(page.locator('[data-status]')).toContainText('Digunakan');
    await page.getByRole('button', { name: 'Aksi lain' }).click();
    await page.getByRole('menuitem', { name: 'Edit Data' }).click();
    await page.getByRole('dialog').locator('#te-activity').fill('Ekspedisi Sungai');
    await page.getByRole('dialog').getByRole('button', { name: 'Simpan Perubahan' }).click();
    await expect(page.getByText('Ekspedisi Sungai')).toBeVisible();

    await page.getByRole('button', { name: 'Aksi lain' }).click();
    await page.getByRole('menuitem', { name: 'Batalkan Transaksi' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Ya, Batalkan' }).click();
    await expect(dialog.locator('[data-error-for="reason"]')).toBeVisible();
    await dialog.locator('#tx-reason').fill('Kegiatan batal');
    await dialog.getByRole('button', { name: 'Ya, Batalkan' }).click();
    await expect(page.locator('[data-status]')).toContainText('Batal'); // D-078

    // Navigasi hash (tanpa reload) → data mock in-memory tetap ada.
    await page.goto('/#/logistik/transaksi?status=CANCELLED');
    await expect(summary(page)).toHaveText('Menampilkan 1 – 2 dari 2 transaksi'); // + 1 data contoh dibatalkan
  });
});
