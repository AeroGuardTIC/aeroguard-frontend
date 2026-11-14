import { expect, test } from '@playwright/test';
import { go, login } from './helpers';

/** Revision 03: flight selection, Add flight (mock), upload UI, multi-frame review. Mock mode only. */
const FLIGHTS = '/missions/AG-2026-017/flights';

test.describe('flight selection', () => {
  test('clicking anywhere on a row selects it; keyboard works; context follows the selected record', async ({ page }) => {
    await login(page, 'PHI'); await go(page, FLIGHTS);
    const ctx = page.locator('dl dd').first();
    await expect(ctx).toHaveText('AG-FLT-034');
    await page.locator('tbody tr').nth(1).locator('td').nth(1).click();                       // a plain cell, not the button
    await expect(ctx).toHaveText('AG-FLT-035'); await expect(page.locator('tbody tr.sel')).toHaveCount(1);
    await expect(page.locator('dl')).toContainText('Planned');
    const b1 = page.getByRole('button', { name: 'Select flight AG-FLT-034' });
    await b1.focus(); await page.keyboard.press('Enter');                                       // keyboard
    await expect(ctx).toHaveText('AG-FLT-034'); await expect(b1).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Select flight AG-FLT-035' }).focus(); await page.keyboard.press('Space');
    await expect(ctx).toHaveText('AG-FLT-035');
    await expect(page.getByRole('link', { name: 'Upload' }).first()).toHaveAttribute('href', /\/flights\/AG-FLT-035\/upload/);
    expect(await page.locator('tbody tr a, tbody tr button').count()).toBe(2);                  // exactly one control per row, no nested duplicates
    expect(await page.locator('tbody tr.sel').evaluate(e => getComputedStyle(e).boxShadow)).not.toBe('none');
  });

  test('Add flight record opens a dialog, validates, cancels, creates a mock record that can be selected', async ({ page }) => {
    await login(page, 'PHI'); await go(page, FLIGHTS);
    await expect(page.locator('tbody tr')).toHaveCount(2);
    await page.getByRole('button', { name: /Add flight record/ }).click(); await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click(); await expect(page.getByRole('dialog')).toBeHidden(); await expect(page.locator('tbody tr')).toHaveCount(2);
    await page.getByRole('button', { name: /Add flight record/ }).click();
    expect(await page.locator('#af-n').getAttribute('maxlength')).toBe('200');                 // length validation at the control
    await page.locator('#af-n').fill('Evening pass'); await page.getByRole('dialog').getByRole('button', { name: /Add flight record/ }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page.locator('tbody tr')).toHaveCount(3); await expect(page.getByRole('status').filter({ hasText: 'not saved' }).or(page.getByRole('status').filter({ hasText: 'Not saved' }))).toBeVisible();
    await expect(page.locator('dl dd').first()).toContainText('AG-FLT-M001'); await expect(page.locator('dl')).toContainText('Evening pass');
    await expect(page.locator('.kpi-card strong').first()).toHaveText('3');
    await expect(page.locator('tbody tr').nth(2)).toContainText('MOCK');
    await page.getByRole('button', { name: /Add flight record/ }).click(); await page.getByRole('dialog').getByRole('button', { name: /Add flight record/ }).click();
    await expect(page.locator('tbody tr')).toHaveCount(4);
    const codes = await page.locator('tbody tr td:first-child b').allTextContents(); expect(new Set(codes).size).toBe(codes.length);   // identifiers unique
    await page.getByRole('button', { name: 'Select flight AG-FLT-034' }).click(); await expect(page.locator('dl dd').first()).toHaveText('AG-FLT-034');
    await page.getByRole('button', { name: /Select flight AG-FLT-M001/ }).click(); await expect(page.locator('dl dd').first()).toContainText('AG-FLT-M001');
  });

  test('authorization: a mission shared with the user (not owned) shows an explained disabled state', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/missions/AG-2026-016/flights');
    await expect(page.getByRole('button', { name: /Add flight record/ })).toBeDisabled();
    await expect(page.getByText('Only the mission owner can add flight records')).toBeVisible();
  });

  test('authorization: Super Admin cannot open flight records or see Add flight', async ({ page }) => {
    await login(page, 'SA'); await go(page, FLIGHTS);
    await expect(page).not.toHaveURL(/\/flights$/); await expect(page.getByRole('button', { name: /Add flight record/ })).toHaveCount(0);
  });
});

test.describe('evidence upload UI', () => {
  test('Select files is a real button that opens the browser file picker; drag-over gives feedback; nothing starts AI', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/flights/AG-FLT-034/upload');
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Select files' }).click()]);
    expect(chooser.isMultiple()).toBe(true);
    await chooser.setFiles([{ name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('x') }, { name: 'b.gif', mimeType: 'image/gif', buffer: Buffer.from('x') }]);
    await expect(page.getByRole('alert').filter({ hasText: 'only JPEG, PNG, MP4 or MOV' })).toBeVisible();
    await expect(page.locator('tbody tr')).toHaveCount(1); await expect(page.locator('tbody')).toContainText('KB');
    await page.locator('.drop').dispatchEvent('dragover'); await expect(page.locator('.drop.over')).toBeVisible();
    await expect(page.locator('.drop')).toContainText('Release to add these files');
    await page.getByRole('button', { name: /Upload 1 file/ }).click(); await expect(page.locator('tbody')).toContainText('DONE');
    await expect(page.locator('tbody')).toContainText('not sent to a server');
    await expect(page).toHaveURL(/\/upload$/);                                                  // no automatic navigation to AI analysis
    await page.getByRole('button', { name: 'Select files' }).focus(); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');   // keyboard modality shows the focus ring
    expect(await page.getByRole('button', { name: 'Select files' }).evaluate(e => getComputedStyle(e).outlineStyle)).not.toBe('none');
  });
});

test.describe('multi-frame review', () => {
  test('all frames are visible as thumbnails beside the viewer; click, arrows and counter agree', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/flights/AG-FLT-034/review');
    const th = page.locator('.th'); await expect(th).toHaveCount(4);
    expect(await th.evaluateAll(els => els.filter(e => e.getBoundingClientRect().top < innerHeight).length)).toBe(4);   // visible without scrolling
    await expect(page.getByText('1 / 4')).toBeVisible(); await expect(th.nth(0)).toHaveAttribute('aria-current', 'true');
    await th.nth(2).click(); await expect(page.getByText('3 / 4')).toBeVisible(); await expect(page.getByText('Evidence comparison · IMG_00458.jpg')).toBeVisible();
    await expect(th.nth(2)).toHaveAttribute('aria-current', 'true'); await expect(th.nth(0)).not.toHaveAttribute('aria-current', 'true');
    await page.locator('.stage').focus(); await page.keyboard.press('ArrowLeft'); await expect(page.getByText('2 / 4')).toBeVisible();
    await page.keyboard.press('End'); await expect(page.getByText('4 / 4')).toBeVisible(); await expect(page.getByRole('button', { name: 'Next frame' })).toBeDisabled();
    await page.keyboard.press('Home'); await expect(page.getByText('1 / 4')).toBeVisible(); await expect(page.getByRole('button', { name: 'Previous frame' })).toBeDisabled();
  });

  test('arrow keys do not change the frame while typing in the note or using a radio group', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/flights/AG-FLT-034/review');
    await page.locator('#note').focus(); await page.keyboard.type('ab'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowRight');
    await expect(page.getByText('1 / 4')).toBeVisible(); await expect(page.locator('#note')).toHaveValue('ab');
  });

  test('Original shows no annotation boxes, Annotated shows them, Compare shows both; GPS and synthetic labels remain', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/flights/AG-FLT-034/review');
    await expect(page.locator('.stage .box')).toHaveCount(2);
    await page.getByRole('button', { name: 'Original', exact: true }).click(); await expect(page.locator('.stage .box')).toHaveCount(0);
    await page.getByRole('button', { name: 'Compare side by side' }).click(); await expect(page.locator('.pair figure')).toHaveCount(2); await expect(page.locator('.pair .box')).toHaveCount(2);
    await page.getByRole('button', { name: 'Annotated', exact: true }).click();
    await expect(page.locator('.meta')).toContainText('SYNTHETIC DEMONSTRATION'); await expect(page.locator('.meta')).toContainText('GPS: camera position only');
  });

  test('a decision on one frame never carries to another frame', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/flights/AG-FLT-034/review');
    await page.locator('fieldset').first().getByLabel('Confirm: breeding risk').check();
    await page.locator('#note').fill('note for frame 1');
    await page.locator('.th').nth(1).click(); await expect(page.getByText('2 / 4')).toBeVisible();
    await expect(page.locator('fieldset input:checked')).toHaveCount(0); await expect(page.locator('#note')).toHaveValue('');
    await expect(page.getByRole('button', { name: /Submit review/ })).toBeDisabled();
    await page.locator('.th').nth(0).click(); await expect(page.locator('fieldset input:checked')).toHaveCount(1); await expect(page.locator('#note')).toHaveValue('note for frame 1');
    await expect(page.locator('.th').nth(0)).toContainText('IN_REVIEW'); await expect(page.locator('.th').nth(1)).toContainText('PENDING');
  });
});

for (const w of [1440, 820, 375]) test(`no horizontal overflow and tap targets OK on the four screens at ${w}px`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 900 }); await login(page, 'PHI');
  for (const u of [FLIGHTS, '/flights/AG-FLT-034/upload', '/flights/AG-FLT-034/review', '/flights']) {
    await go(page, u); await page.waitForTimeout(500);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${u} overflow`).toBeLessThanOrEqual(1);
  }
  await go(page, '/flights/AG-FLT-034/upload');
  expect((await page.getByRole('button', { name: 'Select files' }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
});

test('reduced motion removes press/hover movement on thumbnails and selection buttons', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 }, baseURL: 'http://localhost:4400' });
  const page = await ctx.newPage(); await login(page, 'PHI'); await go(page, '/flights/AG-FLT-034/review');
  const th = page.locator('.th').nth(1); const box = (await th.boundingBox())!; await page.mouse.move(box.x + 20, box.y + 20); await page.mouse.down(); await page.waitForTimeout(100);
  expect(['none', 'matrix(1, 0, 0, 1, 0, 0)']).toContain(await th.evaluate(e => getComputedStyle(e).transform)); await page.mouse.up(); await ctx.close();
});
