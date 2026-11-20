import { defineConfig, devices } from '@playwright/test';

/**
 * REAL-STACK E2E: real-mode Angular build + real ASP.NET Core backend on the isolated AeroGuard_E2E catalog
 * (port 5281, MOCK AI engine, real ffmpeg). Nothing is mocked in the browser or the API.
 * One-time: D:\AeroGuard-Workspace\setup-e2e-db.ps1. Run: npm run e2e:real
 * Chromium runs everything; Firefox and WebKit run the @smoke subset.
 */
export default defineConfig({
  testDir: 'e2e-real',
  globalSetup: './e2e-real/global-setup.ts',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  retries: 0,
  // One worker: accounts are shared and the backend allows one active session per account.
  workers: 1,
  outputDir: 'test-results-real',
  reporter: [['list'], ['html', { outputFolder: 'playwright-report-real', open: 'never' }]],
  use: { baseURL: 'http://localhost:4501', trace: 'retain-on-failure', screenshot: 'only-on-failure', video: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1440, height: 900 } } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 } }, grep: /@smoke/ },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } }, grep: /@smoke/ },
  ],
  webServer: [
    { command: 'powershell -NoProfile -ExecutionPolicy Bypass -File ../../start-e2e-backend.ps1', url: 'http://localhost:5281/health', reuseExistingServer: true, timeout: 240_000 },
    { command: 'node e2e-real/serve-proxy.mjs dist-e2e-real/browser 4501 http://localhost:5281', url: 'http://localhost:4501/login', reuseExistingServer: true, timeout: 30_000 },
  ],
});
