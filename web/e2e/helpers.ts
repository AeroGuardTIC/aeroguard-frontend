import { Page, expect } from '@playwright/test';

export const ACCOUNTS = { SA: 'sa-0001', SPHI: 'sphi@demo.mock', PHI: 'phi-0001' } as const;
export const MOCK_PASSWORD = 'Demo#12345-mock'; // dev-only mock credential; absent from production bundles

export async function login(page: Page, who: keyof typeof ACCOUNTS) {
  await page.goto('/login');
  await page.getByLabel('Username / Email').fill(ACCOUNTS[who]);
  await page.getByLabel('Password', { exact: true }).fill(MOCK_PASSWORD);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page.locator('.top h1')).toBeVisible({ timeout: 20_000 });
}

/** In-app navigation: keeps the in-memory session (a full page load signs the user out by design). */
export async function go(page: Page, url: string) {
  await page.evaluate(u => { history.pushState({}, '', u); dispatchEvent(new PopStateEvent('popstate')); }, url);
  await page.waitForTimeout(700); // router may redirect (e.g. to /forbidden), so the final path is asserted by each test
}
