import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow, isDesktop } from './helpers.js';

/* Data mock di-reset setiap kali halaman dimuat ulang (state in-memory). */

// Baris tabel (≥ 768 px) atau kartu (< 768 px) – bukan checkbox/tombol yang juga ber-data-row-id.
const rows = (page) => page.locator('[data-list-body] tr[data-row-id]:visible, [data-list-body] li[data-row-id]:visible');
const summary = (page) => page.locator('[data-list-summary]');

async function openList(page, query = '') {
  await page.goto(`/#/logistik/inventaris${query}`);
  await expect(summary(page)).toContainText('inventaris');
}

test.describe('Daftar Inventaris (D-028, D-035, D-046)', () => {
  test('memuat statistik, daftar per varian, tanpa overflow', async ({ page }, testInfo) => {
    await openList(page);
    await expect(summary(page)).toHaveText('Menampilkan 1 – 10 dari 15 inventaris');
    await expect(page.locator('[data-stats]')).toContainText('156');
    await expect(rows(page)).toHaveCount(10);
    await expectNoHorizontalOverflow(page);
    await page.screenshot({ path: testInfo.outputPath('inventaris-list.png'), fullPage: true });
  });

  test('search, segmented tracking, filter nonaktif, dan pagination tercermin di URL', async ({ page }, testInfo) => {
    await openList(page);
    await page.locator('#inventaris-search').fill('CLB-001');
    await expect(page).toHaveURL(/search=CLB-001/);
    await expect(summary(page)).toHaveText('Menampilkan 1 – 3 dari 3 inventaris');

    await page.goto('/#/logistik/inventaris');
    await page.getByRole('button', { name: 'Serialized', exact: true }).click();
    await expect(page).toHaveURL(/tracking=SERIALIZED/);
    await expect(summary(page)).toContainText('dari 7 inventaris');

    await page.goto('/#/logistik/inventaris?active=false');
    await expect(summary(page)).toHaveText('Menampilkan 1 – 1 dari 1 inventaris');
    await expect(rows(page).first()).toContainText('CLB-002-0003');
    if (!isDesktop(testInfo)) await expect(page.locator('[data-filter-open="inventaris-filter"] [data-filter-count]')).toHaveText('1');

    await page.goto('/#/logistik/inventaris');
    await page.getByRole('button', { name: 'Selanjutnya' }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(summary(page)).toHaveText('Menampilkan 11 – 15 dari 15 inventaris');
  });

  test('empty state hasil pencarian dengan reset filter', async ({ page }) => {
    await openList(page, '?search=tidak-ada-alat');
    await expect(page.getByRole('heading', { name: 'Inventaris tidak ditemukan' })).toBeVisible();
    await page.locator('[data-list-body]').getByRole('button', { name: 'Reset Filter' }).click();
    await expect(summary(page)).toHaveText('Menampilkan 1 – 10 dari 15 inventaris');
  });

  test('export CSV sesuai filter (D-043)', async ({ page }) => {
    await openList(page, '?search=CLB-001');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export', exact: true }).click()]);
    expect(download.suggestedFilename()).toMatch(/^inventaris-\d{4}-\d{2}-\d{2}\.csv$/);
    const content = await (await download.createReadStream()).toArray();
    const text = Buffer.concat(content).toString('utf8');
    expect(text).toContain('Kode Varian;Kode Katalog;Nama');
    expect(text.match(/CLB-001-000\d/g)).toHaveLength(3);
  });

  test('aksi massal nonaktifkan dengan konfirmasi (D-044)', async ({ page }) => {
    await openList(page, '?search=CLB-001');
    const checks = page.locator('[data-list-body] [data-action="select-row"]:visible');
    await checks.nth(0).check();
    await checks.nth(1).check();
    await expect(page.locator('[data-selection-bar]')).toContainText('2 dipilih');
    await page.locator('[data-selection-bar]').getByRole('button', { name: 'Nonaktifkan' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Ya, Nonaktifkan' }).click();
    await expect(page.locator('[data-toast="success"]')).toContainText('2 inventaris berhasil dinonaktifkan');
    await expect(rows(page).filter({ has: page.getByText('Nonaktif', { exact: true }) })).toHaveCount(2);
  });

  test('menu "…" per baris tampil penuh (tidak terpotong tabel)', async ({ page }) => {
    await openList(page);
    await rows(page).first().getByRole('button', { name: /Aksi lain untuk/ }).click();
    // D-062: urutan default kode varian A–Z → baris pertama CKG-001-0001 (Kompor)
    const menu = page.getByRole('menu', { name: /Aksi CKG-001-0001/ }).first();
    await expect(menu).toBeVisible();
    await expect(menu).toBeInViewport({ ratio: 1 });
    await expect(menu.getByRole('menuitem')).toHaveText(['Lihat Detail', 'Edit', 'Tambah Stok', 'Duplikasi', 'Nonaktifkan']);
  });

  test('filter Tahun Pengadaan & Sumber Pendanaan lewat URL (D-063)', async ({ page }) => {
    await openList(page, '?funding=FND-005');
    await expect(summary(page)).toHaveText('Menampilkan 1 – 2 dari 2 inventaris');
    await openList(page, '?year=2024');
    await expect(summary(page)).toHaveText('Menampilkan 1 – 3 dari 3 inventaris');
    await openList(page, '?year=2024&funding=FND-003');
    await expect(summary(page)).toHaveText('Menampilkan 1 – 1 dari 1 inventaris');
  });
});

test.describe('Detail Inventaris (D-041)', () => {
  test('menampilkan data varian, stok per lokasi, dan riwayat', async ({ page }, testInfo) => {
    await page.goto('/#/logistik/inventaris/detail?id=VAR-0003');
    await expect(page.locator('[data-variant-code]')).toHaveText('CLB-001-0003');
    await expect(page.getByRole('heading', { name: 'Webbing', level: 2 })).toBeVisible();
    await page.getByRole('tab', { name: 'Stok & Lokasi' }).click();
    await expect(page).toHaveURL(/tab=stok/);
    await expect(page.locator('[data-location-id]')).toHaveCount(2);
    await expect(page.locator('[data-ledger]')).toContainText('Stok Awal');
    await page.getByRole('tab', { name: 'Riwayat Transaksi' }).click();
    // Data contoh: CLB-001-0003 dipinjam (LN-2026-004) dan dipakai (US-2026-002).
    await expect(page.locator('[data-trx-row]')).toHaveCount(2);
    await expect(page.locator('[data-trx-row]').first()).toContainText('US-2026-002');
    await page.getByRole('tab', { name: 'Riwayat Perubahan' }).click();
    await expect(page.locator('[data-logs]')).toContainText('Penambahan data');
    await expectNoHorizontalOverflow(page);
    await page.screenshot({ path: testInfo.outputPath('inventaris-detail.png'), fullPage: true });
  });

  test('Serialized menampilkan unit dengan kode otomatis', async ({ page }) => {
    await page.goto('/#/logistik/inventaris/detail?id=VAR-0004&tab=stok');
    await expect(page.locator('[data-unit-code]')).toHaveCount(4);
    await expect(page.locator('[data-unit-code="CLB-002-0001-01"]')).toBeVisible();
  });

  test('ID tidak ditemukan / kosong menampilkan not-found state', async ({ page }) => {
    await page.goto('/#/logistik/inventaris/detail?id=VAR-9999');
    await expect(page.getByRole('heading', { name: 'Inventaris tidak ditemukan' })).toBeVisible();
    await page.goto('/#/logistik/inventaris/detail');
    await expect(page.getByText('ID inventaris tidak ada pada alamat halaman.')).toBeVisible();
  });

  test('Tambah Stok: keterangan wajib, lalu stok bertambah (D-032, D-047)', async ({ page }) => {
    await page.goto('/#/logistik/inventaris/detail?id=VAR-0001');
    await expect(page.locator('[data-variant-code]')).toHaveText('CLB-001-0001');
    await page.getByRole('button', { name: 'Aksi lain' }).click();
    await page.getByRole('menuitem', { name: 'Tambah Stok' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.locator('#si-q0-qty').fill('3');
    await dialog.getByRole('button', { name: 'Simpan' }).click();
    await expect(dialog.locator('[data-error-for="notes"]')).toHaveText('Keterangan wajib diisi.');
    // D-063: tahun default tahun ini, sumber pendanaan wajib
    await expect(dialog.locator('[data-error-for="funding_source_id"]')).toHaveText('Sumber pendanaan wajib dipilih.');
    await expect(dialog.locator('#si-year')).toHaveValue(String(new Date().getFullYear()));
    await dialog.locator('#si-funding').selectOption('FND-005');
    await dialog.locator('#si-q0-loc').selectOption('LOC-002');
    await dialog.locator('#si-notes').fill('Pembelian Desember 2026');
    await dialog.getByRole('button', { name: 'Simpan' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('Total Stok').locator('..')).toContainText('10 unit');
    // Riwayat Stok berada di tab "Stok & Lokasi"
    await page.getByRole('tab', { name: 'Stok & Lokasi' }).click();
    await expect(page.locator('[data-ledger]')).toContainText(`Pengadaan: ${new Date().getFullYear()} · Sumbangan`);
  });

  test('Nonaktifkan lalu Aktifkan kembali (D-037)', async ({ page }) => {
    await page.goto('/#/logistik/inventaris/detail?id=VAR-0002');
    await expect(page.locator('[data-variant-code]')).toHaveText('CLB-001-0002');
    await page.getByRole('button', { name: 'Aksi lain' }).click();
    await page.getByRole('menuitem', { name: 'Nonaktifkan' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Ya, Nonaktifkan' }).click();
    await expect(page.getByText(/Varian ini\s+nonaktif/)).toBeVisible();
    await page.getByRole('button', { name: 'Aksi lain' }).click();
    await expect(page.getByRole('menuitem', { name: 'Tambah Stok' })).toHaveCount(0);
    await page.getByRole('menuitem', { name: 'Aktifkan Kembali' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Ya, Aktifkan' }).click();
    await expect(page.getByText(/Varian ini\s+nonaktif/)).toHaveCount(0);
  });
});

test.describe('Tambah Inventaris (D-029, D-030)', () => {
  test('validasi langkah 1, lalu simpan equipment baru Non-Serialized', async ({ page }, testInfo) => {
    await page.goto('/#/logistik/inventaris/tambah');
    await expect(page.getByRole('heading', { name: 'Tambah Inventaris', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Lanjutkan' }).click();
    await expect(page.locator('[data-error-for="equipment.name"]')).toBeVisible();
    await expect(page.locator('[data-error-for="equipment.tracking_type"]')).toBeVisible();

    await page.locator('#pc-category').selectOption('CAT-003');
    await page.locator('#pc-name').fill('Matras');
    // D-062: kode katalog terisi otomatis dari kategori (Camping = CMP; sudah ada CMP-001, CMP-002)
    await expect(page.locator('#pc-code')).toHaveValue('CMP-003');
    await expect(page.locator('#pc-code')).toHaveAttribute('readonly', '');
    await page.locator('input[name="tracking_type"][value="NON_SERIALIZED"]').check();
    await page.locator('#pc-uom').selectOption('UOM-001');
    await page.locator('#pc-price').fill('120000');
    await page.getByRole('button', { name: 'Lanjutkan' }).click();

    await expect(page.getByRole('heading', { name: 'Varian #1' })).toBeVisible();
    await page.locator('#pc-v0-color').fill('Biru');
    await page.getByRole('button', { name: 'Tambah lokasi stok' }).click();
    await page.locator('#pc-v0-s0-qty').fill('0');
    await page.getByRole('button', { name: 'Lanjutkan' }).click();
    await expect(page.locator('[data-error-for="variants[0].initial_stock[0].quantity"]')).toHaveText('Jumlah harus lebih dari 0.');
    await page.locator('#pc-v0-s0-qty').fill('8');
    // D-063: sumber pendanaan wajib bila ada stok awal
    await page.getByRole('button', { name: 'Lanjutkan' }).click();
    await expect(page.locator('[data-error-for="variants[0].funding_source_id"]')).toHaveText('Sumber pendanaan wajib dipilih.');
    await page.locator('#pc-v0-funding').selectOption('FND-002');
    await page.getByRole('button', { name: 'Tambah Varian' }).click();
    await page.locator('#pc-v1-color').fill('Hijau');
    await page.getByRole('button', { name: 'Lanjutkan' }).click();

    await expect(page.getByRole('heading', { name: 'Daftar Varian (2)' })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('inventaris-create-confirm.png'), fullPage: true });
    await page.getByRole('button', { name: 'Simpan Inventaris' }).click();
    await expect(page).toHaveURL(/#\/logistik\/inventaris\/detail\?id=VAR-/);
    await expect(page.locator('[data-variant-code]')).toHaveText('CMP-003-0001');
    await expect(page.getByText('Total Stok').locator('..')).toContainText('8 unit');
  });

  test('kode katalog otomatis mengikuti kategori dan tidak bisa diketik (D-062)', async ({ page }) => {
    await page.goto('/#/logistik/inventaris/tambah');
    await expect(page.locator('#pc-code')).toHaveValue('');
    await page.locator('#pc-category').selectOption('CAT-001');
    await expect(page.locator('#pc-code')).toHaveValue('CLB-005');
    await page.locator('#pc-category').selectOption('CAT-002');
    await expect(page.locator('#pc-code')).toHaveValue('SFT-002');
    await expect(page.locator('#pc-code')).toHaveAttribute('readonly', '');
    await expect(page.locator('#pc-category-btn')).toContainText('Safety (SFT)');
  });

  test('tambah varian Serialized ke equipment yang ada (kode lanjutan)', async ({ page }) => {
    await page.goto('/#/logistik/inventaris/tambah');
    await page.locator('input[name="create_mode"][value="existing"]').check();
    await page.locator('#pc-equipment').selectOption('EQP-004');
    await expect(page.getByText('Helm', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Lanjutkan' }).click();
    await page.locator('#pc-v0-brand').selectOption('BRD-001');
    await page.locator('#pc-v0-size').fill('L');
    await page.locator('[data-bulk-count="0"]').fill('3');
    await page.getByRole('button', { name: 'Tambah sekaligus' }).click();
    await expect(page.getByText('3 unit · kode unit dibuat otomatis saat disimpan')).toBeVisible();
    await page.locator('#pc-v0-year').fill('2025');
    await page.locator('#pc-v0-funding').selectOption('FND-003');
    await page.getByRole('button', { name: 'Lanjutkan' }).click();
    await page.getByRole('button', { name: 'Simpan Inventaris' }).click();
    await expect(page.locator('[data-variant-code]')).toHaveText('SFT-001-0002');
    await page.getByRole('tab', { name: 'Stok & Lokasi' }).click();
    await expect(page.locator('[data-unit-code] td:first-child')).toHaveText(['SFT-001-0002-01', 'SFT-001-0002-02', 'SFT-001-0002-03']);
    await expect(page.locator('[data-unit-code]').first()).toContainText('2025');
    await expect(page.locator('[data-unit-code]').first()).toContainText('Alumni');
  });

  test('duplikasi mengisi equipment dan atribut tanpa stok (D-044)', async ({ page }) => {
    await page.goto('/#/logistik/inventaris/tambah?duplicate_from=VAR-0004');
    await expect(page.getByText('Duplikasi dari CLB-002-0001')).toBeVisible();
    await expect(page.locator('input[name="create_mode"][value="existing"]')).toBeChecked();
    await expect(page.locator('#pc-equipment')).toHaveValue('EQP-002');
    await page.getByRole('button', { name: 'Lanjutkan' }).click();
    await expect(page.locator('#pc-v0-brand')).toHaveValue('BRD-001');
    await expect(page.locator('#pc-v0-model')).toHaveValue('Screw Lock');
    await expect(page.getByText('Belum ada unit awal.')).toBeVisible();
  });

  test('Batal dengan data terisi meminta konfirmasi', async ({ page }) => {
    await page.goto('/#/logistik/inventaris/tambah');
    await page.locator('#pc-name').fill('Sesuatu');
    await page.getByRole('button', { name: 'Batal' }).click();
    await expect(page.getByRole('dialog')).toContainText('Batalkan penambahan?');
    await page.getByRole('dialog').getByRole('button', { name: 'Ya, Batalkan' }).click();
    await expect(page).toHaveURL(/#\/logistik\/inventaris$/);
  });
});

test.describe('Edit Inventaris (D-038, D-040)', () => {
  test('ubah atribut varian, tipe tracking & kode terkunci, riwayat tercatat', async ({ page }, testInfo) => {
    await page.goto('/#/logistik/inventaris/edit?id=VAR-0002');
    await expect(page.locator('#pe-color')).toHaveValue('Biru');
    await expect(page.locator('#pe-catalog')).toHaveAttribute('readonly', '');
    await expect(page.locator('input[name="tracking_type_locked"]').first()).toBeDisabled();
    await expect(page.getByText(/berlaku untuk seluruh\s+3 varian/)).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('inventaris-edit.png'), fullPage: true });

    await page.locator('#pe-color').fill('Biru Tua');
    await page.locator('#pe-unit-price').fill('-5');
    await page.locator('[data-action="save"]:visible').click();
    await expect(page.locator('[data-error-for="variant.unit_price"]')).toHaveText('Harga tidak boleh negatif.');
    await page.locator('#pe-unit-price').fill('');
    await page.locator('[data-action="save"]:visible').click();
    await expect(page).toHaveURL(/detail\?id=VAR-0002/);
    await page.getByRole('tab', { name: 'Riwayat Perubahan' }).click();
    await expect(page.locator('[data-logs]')).toContainText('Perubahan: Warna');
  });

  test('kategori terkunci di halaman Edit (D-062)', async ({ page }) => {
    await page.goto('/#/logistik/inventaris/edit?id=VAR-0001');
    await expect(page.locator('#pe-category-btn')).toBeDisabled();
    await expect(page.locator('#pe-category-btn')).toContainText('Climbing (CLB)');
  });

  test('tab Stok & Lokasi read-only', async ({ page }) => {
    await page.goto('/#/logistik/inventaris/edit?id=VAR-0001');
    await page.getByRole('tab', { name: 'Stok & Lokasi' }).click();
    await expect(page.getByText('Stok tidak dapat diubah di sini.')).toBeVisible();
    await expect(page.locator('[data-panel="stok"] input')).toHaveCount(0);
  });
});
