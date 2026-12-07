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

  test('review hiding path (consistent synthetic data): counts reconcile, boxes below 0.50 hidden, next required reaches 0.05 / 0.80 / 0.30', async ({ page }) => {
    // AG-FLT-032: boxes 0.05 + 0.80 (R3_A) and 0.30 + 0.20 (R3_B); 0.20 already has an agreed verdict. Server-side M = 3.
    await login(page, 'PHI'); await go(page, '/flights/AG-FLT-032/review');
    const stageBoxes = page.locator('.stage .box');
    await expect(page.getByText('Mission total: 3 items need review')).toBeVisible();
    await expect(page.getByText('Counts are updating')).toHaveCount(0);
    await expect(page.getByText('3 AI boxes hidden by display filter')).toBeVisible();
    await expect(page.getByText('3 AI boxes need review on this flight (2 below your display minimum)')).toBeVisible();
    await expect(stageBoxes).toHaveCount(1); // only 0.80 is drawn on R3_A
    await expect(page.getByText('Below display minimum (0.50) — review required').first()).toBeVisible(); // still in the decision list

    const next = page.getByRole('button', { name: 'Review next required item ▶' });
    const selected = page.locator('fieldset.on legend .rowbtn');
    await next.click(); await expect(selected).toHaveText('Container · 0.05');
    await expect(stageBoxes).toHaveCount(2); await expect(page.locator('.stage .box.below')).toContainText('review required');
    await next.click(); await expect(selected).toHaveText('Tire · 0.80');
    await expect(stageBoxes).toHaveCount(1); // 0.05 hidden again once it is not selected
    await next.click(); await expect(selected).toHaveText('Container · 0.30');
    await expect(page.getByText('Evidence comparison · R3_B.jpg')).toBeVisible();
    await expect(stageBoxes).toHaveCount(1); // 0.30 drawn while selected; the reviewed 0.20 stays hidden
    expect(await axeViolations(page)).toEqual([]);

    await page.getByLabel(/Show all raw detections/).check();
    await expect(page.getByText('0 AI boxes hidden by display filter')).toBeVisible();
    await expect(stageBoxes).toHaveCount(2);
    await page.getByLabel(/Show all raw detections/).uncheck();

    // Save R3_B: 0.30 Correct, 0.20 False positive (agrees with the other reviewer). The total drops to 2 and still reconciles.
    await page.locator('input[name="d13"]').nth(0).check(); await page.locator('input[name="d14"]').nth(1).check();
    await page.getByRole('button', { name: 'Save review' }).click();
    await expect(page.getByText('Review saved.')).toBeVisible();
    await expect(page.getByText('Mission total: 2 items need review')).toBeVisible();
    await expect(page.getByText('2 AI boxes need review on this flight (1 below your display minimum)')).toBeVisible();
    await expect(page.getByText('Counts are updating')).toHaveCount(0);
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
