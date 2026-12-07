import { expect, Page, test } from '@playwright/test';
import { go, login } from './helpers';

// R3 (D1): display filter 0.50 + Show all raw, MOCK build. The MOCK readiness is static and does not match the MOCK
// review lists, so the review page must fail visible (notice + nothing hidden) instead of hiding required items.
const axePath = require.resolve('axe-core');
async function axeViolations(page: Page) {
  await page.addScriptTag({ path: axePath });
  return page.evaluate(async () => {
    const r = await (window as any).axe.run(document, { resultTypes: ['violations'] });
    return r.violations.filter((v: any) => ['serious', 'critical', 'moderate'].includes(v.impact)).map((v: any) => `${v.id} (${v.impact})`);
  });
}

test.describe('R3 confidence display filter (MOCK)', () => {
  test('review: default 0.50, unreconciled counts show everything with a notice, next required walks the queue', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/flights/AG-FLT-034/review');
    await expect(page.getByText('Minimum confidence: 0.50')).toBeVisible();
    await expect(page.getByText('Counts are updating — showing all required items')).toBeVisible();
    await expect(page.getByText('0 AI boxes hidden by display filter')).toBeVisible();
    await page.getByRole('button', { name: 'Review next required item ▶' }).click();
    await expect(page.locator('fieldset.on')).toHaveCount(1);
    expect(await axeViolations(page)).toEqual([]);
  });

  test('video analysis: Show all raw disables the slider; raising the minimum hides boxes', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/flights/AG-FLT-034/media/m1/analysis');
    const slider = page.getByLabel(/Minimum confidence/);
    await expect(slider).toHaveAttribute('min', '0.5');
    await slider.fill('0.9');
    await expect(page.getByText(/[1-9]\d* AI boxes? hidden by display filter/)).toBeVisible();
    await page.getByLabel(/Show all raw detections/).check();
    await expect(slider).toBeDisabled();
    await expect(page.getByText('0 AI boxes hidden by display filter')).toBeVisible();
  });
});
