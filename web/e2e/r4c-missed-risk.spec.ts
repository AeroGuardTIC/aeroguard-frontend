import { expect, Page, test } from '@playwright/test';
import { go, login } from './helpers';

// R4c (D12): "+ Mark missed risk" on a boxed MOCK frame (AG-FLT-036). Records live in this tab only in MOCK; not REAL AI evidence.
const axePath = require.resolve('axe-core');
async function axeViolations(page: Page) {
  await page.addScriptTag({ path: axePath });
  return page.evaluate(async () => {
    const r = await (window as any).axe.run(document, { resultTypes: ['violations'] });
    return r.violations.filter((v: any) => ['serious', 'critical', 'moderate'].includes(v.impact)).map((v: any) => `${v.id} (${v.impact})`);
  });
}

test.describe('R4c missed risk on a boxed frame (MOCK)', () => {
  test('M opens the form; a record needs what and where, is human-marked, versioned and withdrawable', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/flights/AG-FLT-036/review');
    const section = page.getByRole('region', { name: /Human-marked missed risks/ });
    await expect(section).toContainText('does not block FINAL');
    await page.locator('body').press('m');
    const form = page.getByRole('form', { name: 'Mark missed risk' });
    await expect(form).toBeVisible();
    await expect(form.getByLabel(/What and where/)).toBeFocused();
    expect(await axeViolations(page)).toEqual([]);
    const save = form.getByRole('button', { name: 'Save record' });
    await form.getByLabel(/What and where/).fill('ab');
    await expect(save).toBeDisabled();
    await form.getByLabel('Class (optional)').selectOption('Tire');
    await form.getByLabel(/What and where/).fill('water in a tyre near the left fence');
    await save.click();
    await expect(section).toContainText('You · Tire · v1');
    await expect(section).toContainText('human-marked, not AI');
    await expect(page.getByText('Reviewed by you: 0 / 5 findings')).toBeVisible(); // no detection verdict was set

    await section.getByRole('button', { name: 'Edit' }).click();
    await page.getByRole('form', { name: 'Edit missed risk' }).getByLabel(/What and where/).fill('water in a tyre near the left fence, partly hidden');
    await page.getByRole('form', { name: 'Edit missed risk' }).getByRole('button', { name: 'Save record' }).click();
    await expect(section).toContainText('v2');
    await section.getByRole('button', { name: 'Withdraw' }).click();
    await expect(section).toContainText('Withdrawn');
    await expect(section.getByText('History (3 versions)')).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
  });
});
