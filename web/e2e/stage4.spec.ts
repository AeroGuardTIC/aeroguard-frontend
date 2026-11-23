import { expect, test } from '@playwright/test';
import { go, login } from './helpers';

/** Stage 4: mission-scoped mock flights and shared-system polish on the remaining screens. Mock mode only. */
test.describe('stage 4', () => {
  test('mock flights are scoped to their mission (no mission shows another mission\'s flights)', async ({ page }) => {
    await login(page, 'PHI');
    const codes = async (m: string) => { await go(page, '/dashboard'); await go(page, `/missions/${m}/flights`); await page.waitForSelector('tbody tr'); return page.locator('tbody tr td:first-child b').allTextContents(); };
    expect(await codes('AG-2026-017')).toEqual(['AG-FLT-034', 'AG-FLT-035']);
    expect(await codes('AG-2026-016')).toEqual(['AG-FLT-033']);
    expect(await codes('AG-2026-015')).toEqual(['AG-FLT-032']);
    await go(page, '/flights'); await page.locator('.mcard', { hasText: 'AG-2026-016' }).click();
    await expect(page.locator('.pick-row')).toHaveCount(1); await expect(page.locator('.pick-row').first()).toContainText('AG-FLT-033');
  });

  test('a flight added in one mission never appears in another', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/missions/AG-2026-017/flights');
    await page.getByRole('button', { name: /Add flight record/ }).click(); await page.getByRole('dialog').getByRole('button', { name: /Add flight record/ }).click();
    await expect(page.locator('tbody tr')).toHaveCount(3);
    await go(page, '/dashboard'); await go(page, '/missions/AG-2026-015/flights'); await expect(page.locator('tbody tr')).toHaveCount(1);
  });

  test('fieldset legends and row actions are styled; SA directory search has an icon and placeholder', async ({ page }) => {
    await login(page, 'SA'); await go(page, '/admin/accounts');
    await expect(page.locator('.ico-input input')).toHaveAttribute('placeholder', /UID/);
    expect(await page.locator('td > a').first().evaluate(e => getComputedStyle(e).color)).not.toBe('rgb(0, 0, 238)');
    await page.locator('#q').fill('PHI-0002'); await expect(page.locator('tbody tr')).toHaveCount(1);
  });

  test('notifications keep Open and Mark read working with the new action layout', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/notifications');
    const n = await page.getByRole('button', { name: 'Mark read' }).count(); expect(n).toBeGreaterThan(0);
    await page.getByRole('button', { name: 'Mark read' }).first().click(); await expect(page.getByRole('button', { name: 'Mark read' })).toHaveCount(n - 1);
    await page.getByRole('link', { name: 'Open', exact: true }).first().click(); await expect(page).not.toHaveURL(/\/notifications$/); await expect(page).not.toHaveURL(/forbidden/);
  });

  test('gallery shows a designed empty detail state until a media item is chosen', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/flights/AG-FLT-034/media');
    await expect(page.locator('.empty-state')).toContainText('No media selected');
    await page.getByRole('button', { name: /flight1\.mp4/ }).click(); await expect(page.locator('dl')).toContainText('flight1.mp4');
  });

  test('mobile KPI cards use two compact columns without clipping', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 }); await login(page, 'PHI'); await go(page, '/flights/AG-FLT-034/analysis');
    const xs = await page.locator('.kpi-card').evaluateAll(e => e.map(c => Math.round(c.getBoundingClientRect().left))); expect(new Set(xs).size).toBe(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  });
});
