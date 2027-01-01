import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow, isDesktop, openSidebarIfNeeded, ROUTES, waitForApp } from './helpers.js';

test.describe('routing & layout', () => {
  test('"/" diarahkan ke Dashboard', async ({ page }) => {
    await page.goto('/');
    await waitForApp(page);
    await expect(page).toHaveURL(/#\/dashboard$/);
    await expect(page.locator('[data-page-root] h1')).toHaveText('Dashboard');
  });

  for (const route of ROUTES) {
    test(`halaman ${route.path}: judul, breadcrumb, menu aktif, tanpa overflow`, async ({ page }, testInfo) => {
      await page.goto(`/#${route.path}`);
      await waitForApp(page);
      await expect(page.locator('[data-page-root] h1')).toHaveText(route.heading);

      const crumbRoot = isDesktop(testInfo) || testInfo.project.name === 'tablet' ? '[data-breadcrumb]' : '[data-breadcrumb-mobile]';
      await expect(page.locator(`${crumbRoot} li:not([data-crumb-home])`)).toHaveText(route.crumbs.map((c) => new RegExp(`${c}$`)));

      const activeLink = page.locator(`#app-sidebar a[data-nav-key="${route.navKey}"]`);
      await expect(activeLink).toHaveAttribute('aria-current', 'page');
      if (route.navKey.startsWith('logistik.')) {
        await expect(page.locator('[data-nav-toggle="logistik"]')).toHaveAttribute('aria-expanded', 'true');
      }

      await expectNoHorizontalOverflow(page);
      await page.screenshot({ path: testInfo.outputPath(`${route.path.replaceAll('/', '_')}.png`), fullPage: true });
    });
  }

  test('route tidak dikenal menampilkan 404', async ({ page }) => {
    await page.goto('/#/logistik/tidak-ada');
    await expect(page.getByRole('heading', { name: 'Halaman tidak ditemukan' })).toBeVisible();
    await page.getByRole('link', { name: 'Ke Dashboard', exact: true }).click();
    await expect(page).toHaveURL(/#\/dashboard$/);
  });

  test('navigasi lewat sidebar ke setiap submenu Logistik', async ({ page }, testInfo) => {
    await page.goto('/#/dashboard');
    await waitForApp(page);
    for (const route of ROUTES.slice(1)) {
      await openSidebarIfNeeded(page, testInfo);
      const toggle = page.locator('[data-nav-toggle="logistik"]');
      if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
      await page.locator(`#app-sidebar a[data-nav-key="${route.navKey}"]`).click();
      await expect(page).toHaveURL(new RegExp(`#${route.path}$`));
      await expect(page.locator('[data-page-root] h1')).toHaveText(route.heading);
      if (!isDesktop(testInfo)) await expect(page.locator('#app-sidebar')).not.toBeInViewport();
    }
  });

  test('parent Logistik dapat collapse/expand', async ({ page }, testInfo) => {
    await page.goto('/#/dashboard');
    await waitForApp(page);
    await openSidebarIfNeeded(page, testInfo);
    const toggle = page.locator('[data-nav-toggle="logistik"]');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(page.locator('[data-nav-toggle="logistik"]')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#submenu-logistik a')).toHaveCount(6);
    await page.locator('[data-nav-toggle="logistik"]').click();
    await expect(page.locator('#submenu-logistik')).toBeHidden();
  });

  test('module masa depan disabled dengan badge "Segera"', async ({ page }, testInfo) => {
    await page.goto('/#/dashboard');
    await waitForApp(page);
    await openSidebarIfNeeded(page, testInfo);
    for (const label of ['Keanggotaan', 'Pendidikan', 'Kegiatan', 'Administrasi']) {
      const item = page.locator('#app-sidebar [aria-disabled="true"]', { hasText: label });
      await expect(item).toBeVisible();
      await expect(item).toContainText('Segera');
      await expect(item.locator('a')).toHaveCount(0);
    }
    await expect(page.locator('#app-sidebar')).not.toContainText('Pengaturan');
  });

  test('kaki sidebar: Terakhir Pembaharuan + hak cipta (D-130)', async ({ page }, testInfo) => {
    await page.goto('/#/dashboard');
    if (testInfo.project.name !== 'desktop') await page.getByRole('button', { name: 'Buka menu' }).click();
    const footer = page.locator('[data-sidebar-footer]');
    await expect(footer.locator('[data-last-updated-value]')).toHaveText(/\d{4}/);
    await expect(footer).toContainText('YAPERA PECINTA ALAM © 2026');
    await expect(footer).toContainText('Digital Experience in Partnership with Mediaine');
  });

  test('user simulasi tampil di navbar (D-008)', async ({ page }) => {
    await page.goto('/#/dashboard');
    const trigger = page.getByRole('button', { name: /Menu pengguna Aditya/ });
    await expect(trigger).toBeVisible();
    await trigger.click();
    await expect(page.getByText('Pengguna simulasi')).toBeVisible();
    await expect(page.getByRole('menu', { name: 'Menu pengguna' })).not.toContainText(/Keluar|Logout/);
  });

  test('panel notifikasi menampilkan keadaan kosong', async ({ page }) => {
    await page.goto('/#/dashboard');
    await waitForApp(page);
    await page.getByRole('button', { name: 'Notifikasi' }).click();
    await expect(page.getByText('Belum ada notifikasi')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByText('Belum ada notifikasi')).toBeHidden();
  });
});

test.describe('sidebar collapse desktop (D-050)', () => {
  test('collapse jadi ikon saja, flyout submenu, dan diingat setelah reload', async ({ page }, testInfo) => {
    test.skip(!isDesktop(testInfo), 'Collapse hanya di ≥ 1024 px.');
    await page.goto('/#/dashboard');
    await waitForApp(page);
    const sidebar = page.locator('#app-sidebar');
    await expect(sidebar).toHaveAttribute('data-collapsed', 'false');
    await page.getByRole('button', { name: 'Ciutkan menu' }).click();
    await expect(sidebar).toHaveAttribute('data-collapsed', 'true');
    await expect.poll(async () => (await sidebar.boundingBox()).width).toBeLessThan(100);
    await expect(sidebar.getByText('Dashboard', { exact: true })).toHaveCount(0);
    await expectNoHorizontalOverflow(page);

    await sidebar.getByRole('button', { name: 'Logistik' }).click();
    const flyout = page.getByRole('menu', { name: 'Logistik' });
    await expect(flyout).toBeVisible();
    await expect(flyout.getByRole('menuitem')).toHaveCount(6);
    await flyout.getByRole('menuitem', { name: 'Inventaris' }).click();
    await expect(page).toHaveURL(/#\/logistik\/inventaris$/);
    await expect(sidebar.getByRole('button', { name: 'Logistik' })).toHaveClass(/bg-primary-500/);

    await page.reload();
    await waitForApp(page);
    await expect(sidebar).toHaveAttribute('data-collapsed', 'true');
    await page.getByRole('button', { name: 'Lebarkan menu' }).click();
    await expect(sidebar).toHaveAttribute('data-collapsed', 'false');
    await expect(sidebar.getByRole('link', { name: 'Inventaris' })).toBeVisible();
  });
});

test.describe('sidebar responsive (D-010)', () => {
  test('fixed di desktop, drawer di bawah 1024 px', async ({ page }, testInfo) => {
    await page.goto('/#/dashboard');
    await waitForApp(page);
    const sidebar = page.locator('#app-sidebar');
    const hamburger = page.getByRole('button', { name: 'Buka menu' });
    if (isDesktop(testInfo)) {
      await expect(sidebar).toBeInViewport();
      await expect(page.getByRole('button', { name: 'Ciutkan menu' })).toBeVisible();
      return;
    }
    await expect(sidebar).not.toBeInViewport();
    await hamburger.click();
    await expect(sidebar).toBeInViewport();
    await page.keyboard.press('Escape');
    await expect(sidebar).not.toBeInViewport();
    await hamburger.click();
    await expect(sidebar).toBeInViewport({ ratio: 1 }); // tunggu animasi buka selesai
    // Klik area backdrop di kanan sidebar (bagian kiri tertutup sidebar itu sendiri).
    const { width } = page.viewportSize();
    await page.mouse.click(width - 20, 300);
    await expect(sidebar).not.toBeInViewport();
  });
});
