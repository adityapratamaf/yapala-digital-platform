import { defineConfig, devices } from '@playwright/test';

// D-006: test navigasi dan responsive pada 360 / 768 / 1280 px.
// Target default: Vite dev server. Untuk menguji hasil build single-file,
// gunakan `npm run test:e2e:build` (playwright.build.config.js).
export const viewports = {
  mobile: { width: 360, height: 780 },
  tablet: { width: 768, height: 1024 },
  desktop: { width: 1280, height: 800 },
};

export function createConfig({ baseURL, webServerCommand, port }) {
  return defineConfig({
    testDir: './tests/e2e',
    outputDir: './test-results',
    fullyParallel: true,
    workers: 1,
    // Peluncuran browser kadang gagal sesaat di environment Windows tertentu (spawn UNKNOWN).
    retries: 1,
    timeout: 60_000,
    expect: { timeout: 10_000 },
    reporter: [['list']],
    use: {
      baseURL,
      trace: 'retain-on-failure',
    },
    projects: Object.entries(viewports).map(([name, viewport]) => ({
      name,
      use: { ...devices['Desktop Chrome'], viewport, hasTouch: name !== 'desktop' },
    })),
    webServer: {
      command: webServerCommand,
      url: `http://127.0.0.1:${port}`,
      reuseExistingServer: true,
      timeout: 120_000,
    },
  });
}

export default createConfig({
  baseURL: 'http://127.0.0.1:5173',
  webServerCommand: 'npm run dev',
  port: 5173,
});
