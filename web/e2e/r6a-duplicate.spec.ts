import { expect, Page, test } from '@playwright/test';
import { go, login } from './helpers';

// R6a: duplicate upload warning + evidence identification (MOCK build, no backend). MOCK convention: a file name with
// "duplicate" is flagged as a copy of AG_00456.jpg; with "orphan", as a copy of an original the flight list does not show.
// Gallery scenario: flight AG-FLT-032 lists m4 (copy of AG_00456.jpg) and m5 (copy of an original that is not listed).
const axePath = require.resolve('axe-core');
async function axeViolations(page: Page) {
  await page.addScriptTag({ path: axePath });
  return page.evaluate(async () => {
    const r = await (window as any).axe.run(document, { resultTypes: ['violations'] });
    return r.violations.filter((v: any) => ['serious', 'critical', 'moderate'].includes(v.impact)).map((v: any) => `${v.id} (${v.impact})`);
  });
}
const jpg = (name: string) => ({ name, mimeType: 'image/jpeg', buffer: Buffer.from('x') });

test.describe('R6a upload page', () => {
  for (const who of ['PHI', 'SPHI'] as const) {
    test(`${who}: the duplicate warning names the original, Keep both works by keyboard, no removal control, no API traffic`, async ({ page }) => {
      const api: string[] = []; page.on('request', r => { if (r.url().includes('/api/')) api.push(r.url()); });
      await login(page, who); await go(page, '/flights/AG-FLT-034/upload');
      await page.setInputFiles('#files', [jpg('ok.jpg'), jpg('scan-duplicate.jpg'), jpg('scan-orphan.jpg')]);
      await page.getByRole('button', { name: /Upload 3 file/ }).click();
      const dup = page.getByRole('row', { name: /scan-duplicate\.jpg/ });
      await expect(dup).toContainText('DONE');
      await expect(dup).toContainText('Duplicate of "AG_00456.jpg": the same file is already in this flight.');
      await expect(dup).toContainText('The mission owner or a supervising SPHI can remove the copy on the Evidence page.');
      await expect(page.getByRole('row', { name: /scan-orphan\.jpg/ })).toContainText('Duplicate of an earlier upload in this flight (original not available)');
      await expect(page.getByRole('row', { name: /ok\.jpg/ })).toContainText('DONE');
      await expect(page.getByRole('row', { name: /ok\.jpg/ })).not.toContainText('Duplicate');
      await expect(page.locator('p.sr-only[role="status"]')).toHaveText(/scan-orphan\.jpg uploaded\. Duplicate of an earlier upload/);
      await expect(page.getByRole('button', { name: /remove|delete/i })).toHaveCount(0);
      expect(await axeViolations(page)).toEqual([]);

      const keep = dup.getByRole('button', { name: 'Keep both' });
      await keep.focus(); await page.keyboard.press('Enter');
      await expect(dup.getByRole('button', { name: 'Keep both' })).toHaveCount(0);
      await expect(dup).toContainText('Both copies kept.');
      await expect(page.locator('#dup-1')).toBeFocused();
      await expect(page.locator('p.sr-only[role="status"]')).toHaveText('Kept both copies of scan-duplicate.jpg.');
      await expect(page.getByRole('row', { name: /scan-orphan\.jpg/ }).getByRole('button', { name: 'Keep both' })).toHaveCount(1); // each warning is acknowledged on its own
      await expect(page.locator('tbody tr')).toHaveCount(3); // Keep both adds or removes nothing
      expect(api).toEqual([]);
    });
  }

  test('switching flight leaves no stale duplicate warning', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/flights/AG-FLT-034/upload');
    await page.setInputFiles('#files', [jpg('scan-duplicate.jpg')]);
    await page.getByRole('button', { name: /Upload 1 file/ }).click();
    await expect(page.getByRole('row', { name: /scan-duplicate/ })).toContainText('Duplicate of "AG_00456.jpg"');
    await go(page, '/flights/AG-FLT-035/upload');
    await expect(page.locator('.kpi-card strong').first()).toHaveText('AG-FLT-035');
    await expect(page.getByText('No files selected yet')).toBeVisible();
    await expect(page.getByText(/Duplicate of/)).toHaveCount(0);
  });
});

test.describe('R6a responsive layout', () => {
  for (const width of [390, 768, 1440]) {
    test(`${width}px: upload warning and gallery duplicate details cause no page overflow and pass axe`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await login(page, 'PHI'); await go(page, '/flights/AG-FLT-034/upload');
      await page.setInputFiles('#files', [jpg('a-very-long-drone-file-name-from-the-dvr-export-duplicate.jpg')]);
      await page.getByRole('button', { name: /Upload 1 file/ }).click();
      await expect(page.locator('#dup-0')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
      expect(await axeViolations(page)).toEqual([]);
      await go(page, '/flights/AG-FLT-032/media');
      await page.locator('[data-mid="m4"]').click();
      await expect(page.locator('.note-box.warn')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
      expect(await axeViolations(page)).toEqual([]);
    });
  }
});

test.describe('R6a evidence gallery', () => {
  test('duplicate badge, relationship both ways, keyboard navigation to the original, fallback, removal stays disabled until confirmed', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/flights/AG-FLT-032/media');
    await expect(page.locator('.mc')).toHaveCount(5);
    await expect(page.locator('.mc').filter({ hasText: 'Duplicate' })).toHaveCount(2);
    await page.locator('[data-mid="m4"]').click();
    await expect(page.locator('dl')).toContainText('Duplicate of');
    await expect(page.locator('.note-box.warn')).toContainText('The original is never removed.');
    const original = page.getByRole('button', { name: 'AG_00456.jpg', exact: true });
    await original.focus(); await page.keyboard.press('Enter');
    await expect(page.locator('[data-mid="m2"]')).toBeFocused();
    await expect(page.locator('dl')).toContainText('Duplicate copies');
    await expect(page.locator('dl')).not.toContainText('Duplicate of');
    await expect(page.getByRole('button', { name: 'AG_00456_resend.jpg', exact: true })).toBeVisible();
    await page.locator('[data-mid="m5"]').click();
    await expect(page.locator('dl')).toContainText('An earlier upload in this flight (original not available)');
    // R9 (DEC-B1): every duplicate offers permanent removal, disabled until a reason and REMOVE are typed.
    await expect(page.getByRole('button', { name: 'Remove duplicate permanently' })).toBeDisabled();
    expect(await axeViolations(page)).toEqual([]);
  });

  test('switching flight shows no stale duplicate information or selection', async ({ page }) => {
    await login(page, 'SPHI'); await go(page, '/flights/AG-FLT-032/media');
    await page.locator('[data-mid="m4"]').click();
    await expect(page.locator('dl')).toContainText('Duplicate of');
    await go(page, '/flights/AG-FLT-034/media');
    await expect(page.locator('.mc')).toHaveCount(3);
    await expect(page.getByText('Duplicate', { exact: false })).toHaveCount(0);
    await expect(page.getByText('No media selected')).toBeVisible();
  });
});
