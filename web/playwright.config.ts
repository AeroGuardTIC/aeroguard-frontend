import { defineConfig } from '@playwright/test';

/** Browser E2E in MOCK mode only (development build). No backend is started or contacted. */
export default defineConfig({
  testDir: 'e2e',
  timeout: 45_000,
  retries: 0,
  workers: 2,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4400', channel: 'chrome', headless: true, trace: 'off' },
  webServer: { command: 'node e2e/serve.mjs dist-e2e/browser 4400', url: 'http://localhost:4400/login', reuseExistingServer: false, timeout: 30_000 },
});
