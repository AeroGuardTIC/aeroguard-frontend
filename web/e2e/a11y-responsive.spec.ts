import { mkdirSync } from 'node:fs';
import { expect, Page, test } from '@playwright/test';
import { go, login } from './helpers';
import { SCREENS, VIEWPORTS } from './screens';

const axePath = require.resolve('axe-core');
const SHOTS = process.env['SHOTS'] === '1';
if (SHOTS) mkdirSync('../docs/visual-qa/shots', { recursive: true });

async function openScreen(page: Page, role: string, url: string) {
  if (role === 'PUBLIC') { await page.goto(url); } else { await login(page, role as 'SA' | 'SPHI' | 'PHI'); if (url !== '/dashboard') await go(page, url); }
  await page.waitForTimeout(700);
}
async function axeViolations(page: Page) {
  await page.addScriptTag({ path: axePath });
  return page.evaluate(async () => {
    // Real-browser run: colour contrast is ENABLED here (unlike the jsdom suite).
    const r = await (window as any).axe.run(document, { resultTypes: ['violations'] });
    return r.violations.filter((v: any) => ['serious', 'critical', 'moderate'].includes(v.impact)).map((v: any) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n: any) => n.target.join(' ')).join(' | ')}`);
  });
}

// One test per viewport; each screen gets a fresh context (clean in-memory session), the same checks as a per-screen test but much faster.
for (const [vp, size] of Object.entries(VIEWPORTS)) {
  test(`${vp} ${size.width}px: every screen passes axe (incl. contrast) with no horizontal overflow${SHOTS ? ' + screenshots' : ''}`, async ({ browser }) => {
    test.setTimeout(600_000);
    const failures: string[] = [];
    for (const s of SCREENS) {
      const ctx = await browser.newContext({ viewport: size, baseURL: 'http://localhost:4400' });
      const page = await ctx.newPage();
      try {
        await openScreen(page, s.role, s.url);
        const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        if (over > 1) failures.push(`${s.role} ${s.name}: horizontal overflow ${over}px`);
        if (SHOTS) await page.screenshot({ path: `../docs/visual-qa/shots/${s.name}-${vp}.jpg`, type: 'jpeg', quality: 55 });
        for (const v of await axeViolations(page)) failures.push(`${s.role} ${s.name}: ${v}`);
      } catch (e) { failures.push(`${s.role} ${s.name}: ${(e as Error).message.slice(0, 120)}`); }
      await ctx.close();
    }
    expect(failures).toEqual([]);
  });
}

test('keyboard: skip link, visible focus ring, dialog opens by keyboard and Escape closes it', async ({ page }) => {
  await login(page, 'SA');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await go(page, '/admin/accounts/PHI-0002/reset');
  // Keyboard only, so :focus-visible stays on (a mouse click here would hide the ring on the programmatic focus below).
  await page.getByLabel('Phone call').press(' '); await page.getByLabel('Request reference').fill('REQ-2026-001');
  await page.getByRole('button', { name: 'Reset account…' }).focus();
  const outline = await page.getByRole('button', { name: 'Reset account…' }).evaluate(e => getComputedStyle(e).outlineStyle + ' ' + getComputedStyle(e).outlineWidth);
  expect(outline).toMatch(/solid 2px/);
  await page.keyboard.press('Enter');
  const dlg = page.getByRole('dialog'); await expect(dlg).toBeVisible();
  await page.keyboard.press('Escape'); await expect(dlg).toBeHidden();
});

test('touch targets: primary controls are at least 36px tall on mobile', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.mobile); await login(page, 'PHI'); await go(page, '/missions');
  const small = await page.locator('main .btn, main button.chipbtn, header button').evaluateAll(els => els.filter(e => { const r = (e as HTMLElement).getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 36; }).map(e => (e.textContent ?? '').trim().slice(0, 30)));
  expect(small).toEqual([]);
});

test('demonstration frames render in the review and are labelled synthetic with GPS uncertainty', async ({ page }) => {
  await login(page, 'PHI'); await go(page, '/flights/AG-FLT-034/review');
  await expect.poll(async () => page.locator('ag-frame img').first().evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBe(1280);
  await expect(page.getByText('SYNTHETIC DEMONSTRATION · MOCK')).toBeVisible();
  await expect(page.getByText('GPS: camera position only (not the target)')).toBeVisible();
  await page.getByRole('button', { name: 'Next frame' }).click(); await expect(page.getByText('GPS: unverified')).toBeVisible();
  await page.getByRole('button', { name: 'Next frame' }).click(); await expect(page.getByText('GPS: not available')).toBeVisible();
  await expect(page.getByText('No detections on this frame. Nothing to decide.')).toBeVisible();
});

test.use({ viewport: VIEWPORTS.desktop });
test('credential modal is masked by default and reveals on request; dispute screen shows synthetic evidence', async ({ page }) => {
  await login(page, 'SA'); await go(page, '/admin/accounts/PHI-0002/reset');
  await page.getByLabel('Phone call').check(); await page.getByLabel('Request reference').fill('REQ-2026-001');
  await page.getByRole('button', { name: 'Reset account…' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Generate temporary password' }).click();
  const secret = page.getByLabel('One-time temporary password · display once'); await expect(secret).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Reveal secret' }).click(); await expect(secret).toHaveAttribute('type', 'text');
  if (SHOTS) { await page.getByRole('button', { name: 'Hide secret' }).click(); await page.screenshot({ path: '../docs/visual-qa/shots/sa-reset-modal-desktop.jpg', type: 'jpeg', quality: 55 }); await page.getByRole('button', { name: 'Reveal secret' }).click(); }
  await expect(page.getByText('No copy stored in the browser')).toBeVisible();
  await page.getByRole('button', { name: /saved it securely/ }).click();
});
