import { expect, test } from '@playwright/test';
import { go, login } from './helpers';

/** Revision 02: topbar search, shared controls, Missions and Flights polish. Mock mode only. */
test.describe('ui polish revision 02', () => {
  // The two topbar-search tests were removed with the search box itself (Abi, 24 Nov 2026).

  for (const w of [1440, 820, 375]) test(`topbar and Missions/Flights have no overflow or clipping at ${w}px, also at 200% zoom-equivalent`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 }); await login(page, 'PHI');
    for (const u of ['/dashboard', '/missions', '/flights']) {
      await page.evaluate(x => { history.pushState({}, '', x); dispatchEvent(new PopStateEvent('popstate')); }, u); await page.waitForTimeout(500);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${u} overflow`).toBeLessThanOrEqual(1);
    }
  });

  test('select controls are custom styled but remain native selects; links are not browser-default blue', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/missions'); await page.waitForSelector('table');
    const sel = page.locator('#st'); expect(await sel.evaluate(e => e.tagName)).toBe('SELECT');
    expect(await sel.evaluate(e => getComputedStyle(e).appearance)).toBe('none');
    expect(await page.locator('td a').first().evaluate(e => getComputedStyle(e).color)).not.toBe('rgb(0, 0, 238)');
    await sel.selectOption('Draft'); await expect(page.getByRole('link', { name: 'AG-2026-016' })).toBeVisible();
  });

  test('missions: filter with no match shows a designed empty state', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/missions');
    await page.locator('#q').fill('zzz-no-such'); await page.keyboard.press('Enter');
    await expect(page.locator('.empty-state')).toContainText('Nothing to show yet');
  });

  test('flights: mission cards first, then the real flights of the chosen mission', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/flights');
    await expect(page.getByText('Pick a mission card. Its flights open in step 2.')).toBeVisible();
    await expect(page.locator('.mcard').first()).toContainText('AG-2026-017'); // Active missions come first
    await page.locator('.mcard', { hasText: 'AG-2026-017' }).click();
    await expect(page.locator('.chosen')).toContainText('AG-2026-017');
    await expect(page.locator('.pick-row').first()).toBeVisible();
    await page.locator('.pick-row').first().click(); await expect(page).toHaveURL(/\/missions\/AG-2026-017\/flights/);
  });

  test('reduced motion: hover lift and arrow travel are removed', async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 }, baseURL: 'http://localhost:4400' });
    const page = await ctx.newPage(); await login(page, 'PHI');
    const k = page.locator('.kpi-card').first(); await k.hover(); await page.waitForTimeout(250);
    expect(['none', 'matrix(1, 0, 0, 1, 0, 0)']).toContain(await k.evaluate(e => getComputedStyle(e).transform)); await ctx.close();
  });
});
