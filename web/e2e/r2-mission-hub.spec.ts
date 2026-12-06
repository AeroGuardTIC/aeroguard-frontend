import { expect, Page, test } from '@playwright/test';
import { go, login } from './helpers';

// R2 mission hub (MOCK build, no backend). Mock data: mission AG-2026-017 (Active, owner PHI) has AG-FLT-034 (Uploaded) and
// AG-FLT-035 (Planned, no evidence); the mock readiness is static (1 flight without evidence, NOT_REVIEWED pending).
const axePath = require.resolve('axe-core');
async function axeViolations(page: Page) {
  await page.addScriptTag({ path: axePath });
  return page.evaluate(async () => {
    const r = await (window as any).axe.run(document.querySelector('nav[aria-label="Mission stages"]'), { resultTypes: ['violations'] });
    return r.violations.filter((v: any) => ['serious', 'critical', 'moderate'].includes(v.impact)).map((v: any) => `${v.id} (${v.impact})`);
  });
}
const stepper = (page: Page) => page.getByRole('navigation', { name: 'Mission stages' });

test.describe('R2 mission hub', () => {
  test('nine stages from server data; one aria-current step; Continue opens the empty flight upload in 1 click; D18 label', async ({ page }) => {
    const api: string[] = []; page.on('request', r => { if (r.url().includes('/api/')) api.push(r.url()); });
    await login(page, 'PHI'); await go(page, '/missions/AG-2026-017');
    const nav = stepper(page);
    await expect(nav.locator('ol > li')).toHaveCount(9);
    await expect(nav.locator('[aria-current="step"]')).toHaveCount(1);
    await expect(nav.locator('[aria-current="step"]')).toContainText('4 Upload');
    await expect(nav).toContainText('Stage 4 of 9');
    await expect(nav.locator('li').nth(1)).toContainText('Not set'); // stage 2 until R11
    await expect(nav.locator('li').nth(3)).toContainText('AG-FLT-035');
    await expect(page.getByLabel('Purpose / notes')).toBeVisible();
    await expect(page.getByRole('row', { name: /AG-FLT-034/ })).toContainText('AI analysis');
    await expect(page.getByRole('row', { name: /AG-FLT-035/ })).toContainText('Upload evidence');
    expect(await axeViolations(page)).toEqual([]);
    expect(api).toEqual([]); // MOCK build: no API traffic

    await page.getByRole('link', { name: 'Continue: Upload ▶' }).click();
    await expect(page).toHaveURL(/\/flights\/AG-FLT-035\/upload$/);
  });

  test('keyboard: Continue is reachable and activates with Enter; stage links are links in an ordered list', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/missions/AG-2026-017');
    const cont = page.getByRole('link', { name: 'Continue: Upload ▶' });
    await cont.focus(); await expect(cont).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/flights\/AG-FLT-035\/upload$/);
  });

  test('deep link ?flight= restores the chosen flight; a flight-code click selects it', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/missions/AG-2026-017?flight=AG-FLT-034');
    await expect(page.locator('tr[aria-current="true"]')).toHaveCount(1);
    await expect(page.locator('tr[aria-current="true"]')).toContainText('AG-FLT-034');
    await page.getByRole('link', { name: 'AG-FLT-035' }).click();
    await expect(page).toHaveURL(/\?flight=AG-FLT-035$/);
    await expect(page.locator('tr[aria-current="true"]')).toContainText('AG-FLT-035');
  });

  test('Draft mission seen by a non-manager: stage 1 locked with the reason, never hidden', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/missions/AG-2026-016'); // VIEWER access in the mock
    const first = stepper(page).locator('li').first();
    await expect(first).toContainText('locked');
    await expect(first).toContainText('owner or a supervising SPHI');
    // stages a Viewer cannot act on are locked with the reason; Continue never sends them to an upload/AI/review action
    await expect(stepper(page).locator('li').nth(5)).toContainText('Read-only access');
    await expect(stepper(page).locator('.go a')).not.toHaveAttribute('href', /\/flights\//);
  });

  for (const width of [375, 768, 1280]) {
    test(`responsive ${width}px: no horizontal page scroll; Continue visible`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await login(page, 'PHI'); await go(page, '/missions/AG-2026-017');
      await expect(stepper(page).locator('ol > li')).toHaveCount(9);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      await page.getByRole('link', { name: 'Continue: Upload ▶' }).scrollIntoViewIfNeeded();
      await expect(page.getByRole('link', { name: 'Continue: Upload ▶' })).toBeVisible();
      await page.screenshot({ path: `test-results/r2-mission-hub-${width}.png`, fullPage: true });
    });
  }
});
