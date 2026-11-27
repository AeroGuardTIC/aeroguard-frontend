import { expect, test } from '@playwright/test';
import { go, login } from './helpers';

/** In-place path-parameter changes must recreate the screen: no record from the previous mission/flight may remain. */
test.describe('in-place route parameter changes', () => {
  test('Mission Flight Records: switching mission in place reloads flights and resets the selected context', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/missions/AG-2026-017/flights');
    const ids = () => page.locator('tbody tr td:first-child b').allTextContents(); const ctx = page.locator('dl dd').first();
    await expect.poll(ids).toEqual(['AG-FLT-034', 'AG-FLT-035']);
    await page.getByRole('button', { name: 'Select flight AG-FLT-035' }).click(); await expect(ctx).toHaveText('AG-FLT-035');
    await go(page, '/missions/AG-2026-016/flights');                                          // same component, no screen in between
    await expect.poll(ids).toEqual(['AG-FLT-033']); await expect(ctx).toHaveText('AG-FLT-033');
    await expect(page.getByText('Mission AG-2026-016').first()).toBeVisible(); await expect(page.locator('.kpi-card strong').first()).toHaveText('1');
    await expect(page.getByRole('button', { name: /Add flight record/ })).toBeDisabled();       // shared mission: owner-only state re-evaluated
    await go(page, '/missions/AG-2026-015/flights'); await expect.poll(ids).toEqual(['AG-FLT-032']); await expect(ctx).toHaveText('AG-FLT-032');
    await expect(page.getByRole('button', { name: /Add flight record/ })).toBeEnabled();
  });

  test('a flight added in mission A and a search typed there do not leak into mission B (in place), and history back restores A', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/missions/AG-2026-017/flights');
    await page.getByRole('button', { name: /Add flight record/ }).click(); await page.getByRole('dialog').getByRole('button', { name: /Add flight record/ }).click();
    await expect(page.locator('tbody tr')).toHaveCount(3); await page.locator('#fq').fill('M001'); await expect(page.locator('tbody tr')).toHaveCount(1);
    await go(page, '/missions/AG-2026-015/flights');
    await expect(page.locator('tbody tr')).toHaveCount(1); await expect(page.locator('#fq')).toHaveValue(''); await expect(page.locator('tbody')).not.toContainText('M001');
    await expect(page.locator('.note-box[role=status]')).toHaveCount(0);                      // success banner of mission A is gone
    await page.goBack(); await expect(page.locator('tbody tr')).toHaveCount(3);                // A shows its own records again
  });

  test('Mission Details, Upload and AI Analysis also follow the new parameter', async ({ page }) => {
    await login(page, 'PHI');
    await go(page, '/missions/AG-2026-017'); await expect(page.locator('#name')).toHaveValue('Canal bank survey');
    await go(page, '/missions/AG-2026-015'); await expect(page.locator('#name')).toHaveValue('School perimeter');
    await go(page, '/flights/AG-FLT-034/upload'); await expect(page.locator('.kpi-card strong').first()).toHaveText('AG-FLT-034');
    await page.getByRole('button', { name: 'Select files' }).waitFor();
    await go(page, '/flights/AG-FLT-035/upload'); await expect(page.locator('.kpi-card strong').first()).toHaveText('AG-FLT-035'); await expect(page.locator('h1, .top h1').first()).toBeVisible();
    await go(page, '/flights/AG-FLT-034/analysis'); await expect(page.locator('.subject')).toHaveText('Flight AG-FLT-034');
    await go(page, '/flights/AG-FLT-035/analysis'); await expect(page.locator('.subject')).toHaveText('Flight AG-FLT-035');
  });

  test('query-only changes (mission search) keep the screen instead of recreating it', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/missions?q=canal'); // header search removed (Abi, 24 Nov); a ?q= link still opens a filtered list
    await expect(page.locator('tbody tr')).toHaveCount(1);
  });
});
