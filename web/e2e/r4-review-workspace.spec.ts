import { expect, Page, test } from '@playwright/test';
import { go, login } from './helpers';

// R4 (DEC-B2/B3, S4): review workspace core on synthetic MOCK flight AG-FLT-036 (one video: 4 Tire boxes within 2 s
// = one D19a "possibly the same object" group, plus one Container). MOCK only; not REAL AI evidence.
const axePath = require.resolve('axe-core');
async function axeViolations(page: Page) {
  await page.addScriptTag({ path: axePath });
  return page.evaluate(async () => {
    const r = await (window as any).axe.run(document, { resultTypes: ['violations'] });
    return r.violations.filter((v: any) => ['serious', 'critical', 'moderate'].includes(v.impact)).map((v: any) => `${v.id} (${v.impact})`);
  });
}

test.describe('R4 review workspace (MOCK)', () => {
  test('progress, finding navigation, D19a group reviewed one by one, history, shortcuts', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/flights/AG-FLT-036/review');
    await expect(page.getByText('Reviewed by you: 0 / 5 findings')).toBeVisible();
    await expect(page.getByText('Finding 1 of 5')).toBeVisible();
    const group = page.getByRole('region', { name: 'Possibly the same object' });
    await expect(group).toContainText('A viewing aid only: review each box separately.');
    await expect(group.getByRole('button')).toHaveCount(4);
    await expect(page.getByRole('button', { name: /^(Apply|Mark) .*all/i })).toHaveCount(0); // no group verdict

    await page.getByRole('button', { name: 'Next finding ▶' }).click();
    await expect(page.getByText('Finding 2 of 5')).toBeVisible();
    await page.getByRole('button', { name: '◀ Previous finding' }).click();
    await expect(page.getByText('Finding 1 of 5')).toBeVisible();

    // Keyboard: 1 = Correct on the current finding, Ctrl+Enter saves only that one box.
    await page.locator('.stage').focus();
    await page.keyboard.press('1');
    await expect(page.locator('fieldset').first().getByLabel('Correct detection')).toBeChecked();
    await page.keyboard.press('Control+Enter');
    await expect(page.getByText('Review saved.')).toBeVisible();
    await expect(page.getByText('Reviewed by you: 1 / 5 findings')).toBeVisible();
    await expect(page.getByText('History (1 version)')).toBeVisible();
    await expect(group.getByRole('button').filter({ hasText: 'not reviewed by you' })).toHaveCount(3); // the others still need their own review

    // Shortcuts can be switched off.
    await page.getByText('Keyboard shortcuts', { exact: true }).click();
    await page.getByLabel('Enable keyboard shortcuts').uncheck();
    await page.locator('.stage').focus(); await page.keyboard.press('2');
    await expect(page.locator('fieldset').first().getByLabel('False positive')).not.toBeChecked();
    expect(await axeViolations(page)).toEqual([]);
  });

  test('deep link ?detection= opens the finding; unknown ids show a notice', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/flights/AG-FLT-036/review?detection=24');
    await expect(page.getByText('Finding 5 of 5')).toBeVisible();
    await expect(page.locator('fieldset.on legend .rowbtn')).toHaveText('Tire · 0.73');
    await go(page, '/flights/AG-FLT-036/review?detection=999');
    await expect(page.getByText("Finding #999 is not in this flight's current review queue")).toBeVisible();
    await expect(page.getByText('Finding 1 of 5')).toBeVisible();
  });
});
