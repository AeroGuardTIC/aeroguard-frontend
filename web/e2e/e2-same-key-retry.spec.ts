import { expect, Page, test } from '@playwright/test';
import { go, login } from './helpers';

// E2: same-key retry (MOCK build, no backend). The MOCK adapter honours the Idempotency-Key the way the server contract
// says (the body counts as received when the request starts; same key + same file = replay). This proves the UI flow only;
// REAL server idempotency is NOT proven here (that is Level 3 on the isolated E2E stack).
const axePath = require.resolve('axe-core');
async function axeViolations(page: Page) {
  await page.addScriptTag({ path: axePath });
  return page.evaluate(async () => {
    const r = await (window as any).axe.run(document, { resultTypes: ['violations'] });
    return r.violations.filter((v: any) => ['serious', 'critical', 'moderate'].includes(v.impact)).map((v: any) => `${v.id} (${v.impact})`);
  });
}
const jpg = (name: string) => ({ name, mimeType: 'image/jpeg', buffer: Buffer.from('x') });
const REPLAY = 'Already stored by an earlier attempt. No second copy was made.';

test.describe('E2 same-key retry', () => {
  for (const who of ['PHI', 'SPHI'] as const) {
    test(`${who}: Retry after a cancelled upload replays the earlier attempt; re-adding the file is a new upload`, async ({ page }) => {
      const api: string[] = []; page.on('request', r => { if (r.url().includes('/api/')) api.push(r.url()); });
      await login(page, who); await go(page, '/flights/AG-FLT-034/upload');
      await page.setInputFiles('#files', [jpg('slow-e2.jpg')]);
      const rows = page.getByRole('row', { name: /slow-e2\.jpg/ });
      const first = rows.nth(0);

      await page.getByRole('button', { name: /Upload 1 file/ }).click();
      await expect(first).toContainText('UPLOADING');
      await first.getByRole('button', { name: 'Cancel' }).focus(); await page.keyboard.press('Enter');
      await expect(first).toContainText('UNCONFIRMED');
      await expect(first).toContainText('Retry sends this upload\'s original key');

      // same logical upload: Retry (keyboard) -> the server replays the earlier stored attempt
      await first.getByRole('button', { name: 'Retry' }).focus(); await page.keyboard.press('Enter');
      await page.getByRole('button', { name: /Upload 1 file/ }).click();
      await expect(first).toContainText('DONE', { timeout: 10_000 }); await expect(first).toContainText(REPLAY);
      await expect(first.getByRole('button')).toHaveCount(0);

      // a deliberate re-add is a new logical upload with a new key: stored as new, not a replay
      await page.setInputFiles('#files', [jpg('slow-e2.jpg')]);
      await expect(rows).toHaveCount(2);
      await page.getByRole('button', { name: /Upload 1 file/ }).click();
      await expect(rows.nth(1)).toContainText('DONE', { timeout: 10_000 }); await expect(rows.nth(1)).not.toContainText(REPLAY);
      await expect(page.locator('ag-kpi', { hasText: 'Accepted' })).toContainText('2');
      await expect(page.locator('ag-kpi', { hasText: 'Needs attention' })).toContainText('0');
      expect(await axeViolations(page)).toEqual([]);
      expect(api).toEqual([]);
    });
  }
});
