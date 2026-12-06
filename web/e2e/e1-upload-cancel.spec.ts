import { expect, Page, test } from '@playwright/test';
import { go, login } from './helpers';

// E1: upload cancellation (MOCK build, no backend; MOCK uploads never go through HttpClient). This proves the UI state,
// wording, focus and queue behaviour only. The HTTP abort itself is proven by unit tests; REAL server effects are not tested here.
// MOCK convention: a file name with "slow" takes 4 s to upload, so it can be cancelled while running.
const axePath = require.resolve('axe-core');
async function axeViolations(page: Page) {
  await page.addScriptTag({ path: axePath });
  return page.evaluate(async () => {
    const r = await (window as any).axe.run(document, { resultTypes: ['violations'] });
    return r.violations.filter((v: any) => ['serious', 'critical', 'moderate'].includes(v.impact)).map((v: any) => `${v.id} (${v.impact})`);
  });
}
const jpg = (name: string) => ({ name, mimeType: 'image/jpeg', buffer: Buffer.from('x') });
const STOPPED = 'Stopped in the browser. The server may already have stored this file.';
const CHECK = "Check this flight's evidence, or press Retry: Retry sends this upload's original key, so the server adds this file to the flight's evidence at most once. Adding the file again as a new upload may create a second copy flagged as a duplicate."; // E2 wording

test.describe('E1 upload cancellation', () => {
  for (const who of ['PHI', 'SPHI'] as const) {
    test(`${who}: cancel a queued file and a running upload by keyboard; the queue continues; a late reply changes nothing`, async ({ page }) => {
      const api: string[] = []; page.on('request', r => { if (r.url().includes('/api/')) api.push(r.url()); });
      await login(page, who); await go(page, '/flights/AG-FLT-034/upload');
      await page.setInputFiles('#files', [jpg('ok.jpg'), jpg('slow-clip.jpg'), jpg('queued.jpg'), jpg('scan-duplicate.jpg')]);
      const row = (n: RegExp) => page.getByRole('row', { name: n });

      // queued: not sent
      await row(/queued\.jpg/).getByRole('button', { name: 'Cancel' }).focus(); await page.keyboard.press('Enter');
      await expect(row(/queued\.jpg/)).toContainText('CANCELLED'); await expect(row(/queued\.jpg/)).toContainText('Not sent.');
      await expect(page.locator('#st-2')).toBeFocused();

      // running: stopped in the browser, outcome unknown
      await page.getByRole('button', { name: /Upload 3 file/ }).click();
      await expect(row(/ok\.jpg/)).toContainText('DONE');
      await expect(row(/slow-clip/)).toContainText('UPLOADING');
      await row(/slow-clip/).getByRole('button', { name: 'Cancel' }).focus(); await page.keyboard.press('Enter');
      const slow = row(/slow-clip/);
      await expect(slow).toContainText('UNCONFIRMED'); await expect(slow).toContainText(STOPPED); await expect(slow).toContainText(CHECK);
      await expect(slow).not.toContainText(/cancelled|not stored|deleted/i);
      await expect(slow.getByRole('link', { name: 'Check evidence' })).toHaveAttribute('href', '/flights/AG-FLT-034/media');
      await expect(slow.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
      await expect(slow.getByRole('button', { name: 'Retry' })).toBeVisible();
      await expect(page.locator('#st-1')).toBeFocused();
      await expect(page.locator('p.sr-only[role="status"]')).toHaveText(/slow-clip\.jpg: Stopped in the browser|scan-duplicate\.jpg uploaded/);

      // the queue went on: the duplicate still gets its R6a warning and Keep both
      const dup = row(/scan-duplicate\.jpg/);
      await expect(dup).toContainText('DONE'); await expect(dup).toContainText('Duplicate of "AG_00456.jpg"');
      await expect(dup.getByRole('button', { name: 'Keep both' })).toBeVisible();
      await expect(row(/ok\.jpg/)).toContainText('DONE'); await expect(row(/queued\.jpg/)).toContainText('CANCELLED');
      await expect(page.getByRole('button', { name: /Upload 0 file/ })).toBeDisabled(); // not stuck on "Uploading…"
      await expect(page.locator('ag-kpi', { hasText: 'Needs attention' })).toContainText('1');

      // the 4 s MOCK reply would have arrived by now: it must not flip the row
      await page.waitForTimeout(4500);
      await expect(slow).toContainText('UNCONFIRMED'); await expect(slow).not.toContainText('DONE');

      await slow.getByRole('button', { name: 'Retry' }).click(); await expect(slow).toContainText('READY');
      expect(await axeViolations(page)).toEqual([]);
      expect(api).toEqual([]);
    });
  }
});

test.describe('E1 responsive layout', () => {
  for (const width of [390, 768, 1440]) {
    test(`${width}px: the unconfirmed row causes no page overflow and passes axe`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await login(page, 'PHI'); await go(page, '/flights/AG-FLT-034/upload');
      await page.setInputFiles('#files', [jpg('a-very-long-drone-file-name-from-the-dvr-export-slow.jpg')]);
      await page.getByRole('button', { name: /Upload 1 file/ }).click();
      await page.getByRole('button', { name: 'Cancel' }).click();
      await expect(page.getByText(CHECK)).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
      expect(await axeViolations(page)).toEqual([]);
    });
  }
});
