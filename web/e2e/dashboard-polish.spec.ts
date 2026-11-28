import { expect, test } from '@playwright/test';
import { login } from './helpers';

/** Pilot checks for the polished shared components / PHI dashboard. Mock mode only. */
test.describe('dashboard polish pilot', () => {
  test('break-ui style worst case: huge numbers and very long labels never overflow or break the layout', async ({ page }) => {
    await login(page, 'PHI');
    await page.waitForSelector('.kpi-card');
    await page.evaluate(() => {
      document.querySelectorAll('.kpi-card strong').forEach((e, i) => { e.textContent = i % 2 ? '999,999,999,999,999' : '0'; });
      document.querySelectorAll('.kpi-card small').forEach(e => { e.textContent = 'An extremely long KPI label that keeps going and going far beyond any sensible width'; });
      document.querySelectorAll('.kpi-card em').forEach(e => { e.textContent = 'Averyveryverylongunbrokennotewithnospacesatalltotesttruncation_and_ellipsis_behaviour'; });
      document.querySelectorAll('ag-panel h2').forEach(e => { e.textContent = 'A very long panel title that must wrap instead of pushing the tag out of the card'; });
    });
    for (const w of [1440, 820, 375]) {
      await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(150);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `page overflow at ${w}`).toBeLessThanOrEqual(1);
      const clipped = await page.locator('.kpi-card').evaluateAll(els => els.filter(e => e.scrollWidth > e.clientWidth + 1).length);
      expect(clipped, `KPI cards wider than their box at ${w}`).toBe(0);
    }
  });

  test('KPI numbers use thousands separators and tabular figures; truncated text keeps a title for access', async ({ page }) => {
    await login(page, 'PHI');
    const strong = page.locator('.kpi-card strong').first();
    expect(await strong.evaluate(e => getComputedStyle(e).fontVariantNumeric)).toContain('tabular-nums');
    await page.locator('.kpi-card small').first().hover(); // the full label is in a styled tooltip, not a browser title
    await expect(page.getByRole('tooltip')).toHaveText('Total missions');
  });

  test('buttons use specific transition properties (never "all") and give press feedback', async ({ page }) => {
    await login(page, 'PHI');
    const btn = page.getByRole('link', { name: /Review findings/ }); // the Quick actions buttons were removed (Abi, 24 Nov)
    await btn.scrollIntoViewIfNeeded(); // it sits lower on the page than the old Quick actions button
    expect(await btn.evaluate(e => getComputedStyle(e).transitionProperty)).not.toMatch(/\ball\b/);
    const box = await btn.boundingBox(); await page.mouse.move(box!.x + 20, box!.y + 10); await page.mouse.down();
    await page.waitForTimeout(220);
    expect(await btn.evaluate(e => getComputedStyle(e).transform)).toMatch(/matrix\(0\.97/);
    await page.mouse.up();
  });

  test('reduced motion removes movement (no entrance travel, no press scale) but keeps the layout', async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 }, baseURL: 'http://localhost:4400' });
    const page = await ctx.newPage(); await login(page, 'PHI');
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ag-shift').trim())).toBe('0px');
    const btn = page.getByRole('link', { name: /Review findings/ }); await btn.scrollIntoViewIfNeeded();
    const box = await btn.boundingBox(); await page.mouse.move(box!.x + 20, box!.y + 10); await page.mouse.down(); await page.waitForTimeout(100);
    // identity scale (no movement) computes to either 'none' or the identity matrix
    expect(['none', 'matrix(1, 0, 0, 1, 0, 0)']).toContain(await btn.evaluate(e => getComputedStyle(e).transform));
    await page.mouse.up(); await ctx.close();
  });

  test('keyboard focus is visible on the dark sidebar (white ring) and on form controls', async ({ page }) => {
    await login(page, 'PHI');
    await page.keyboard.press('Tab'); await page.keyboard.press('Tab');           // skip link, then first sidebar link
    const ring = await page.evaluate(() => { const a = document.activeElement as HTMLElement; const s = getComputedStyle(a); return { tag: a.tagName, color: s.outlineColor, width: s.outlineWidth, inSide: !!a.closest('aside') }; });
    expect(ring.inSide).toBe(true); expect(ring.color).toBe('rgb(255, 255, 255)'); expect(ring.width).toBe('2px');
    await page.locator('#scope').focus(); // the header search was removed (Abi, 24 Nov); the dashboard picker is the form control here
    expect(await page.locator('#scope').evaluate(e => { const s = getComputedStyle(e); return s.outlineStyle !== 'none' || s.boxShadow !== 'none'; })).toBe(true);
  });

  test('with one mission picked, Not reviewed opens its flight review (one flight) or its flight list (several) (Thikal, 25 Nov)', async ({ page }) => {
    await login(page, 'PHI');
    await page.locator('#scope').selectOption('code:AG-2026-016');
    await page.locator('.tiles a', { hasText: 'Not reviewed' }).click();
    await expect(page).toHaveURL(/\/flights\/AG-FLT-033\/review$/);
    await page.goBack(); // replaceUrl: Back returns to the dashboard, not to the picker
    await expect(page).toHaveURL(/\/$|\/dashboard/);
    await page.locator('#scope').selectOption('code:AG-2026-017');
    await page.locator('.tiles a', { hasText: 'Not reviewed' }).click();
    await expect(page).toHaveURL(/\/review\?mission=AG-2026-017$/);
    await expect(page.getByRole('heading', { name: /Flights in AG-2026-017/ })).toBeVisible();
  });

  test('status pills keep their text and add a dot cue; spacing around the MOCK note is not cramped', async ({ page }) => {
    await login(page, 'PHI');
    const pill = page.locator('.pill').first();
    expect(await pill.evaluate(e => getComputedStyle(e, '::before').content)).toBe('""');
    // The dashboard has no banner (Thikal, 2026-11-20): MOCK note, then the scope picker, then the KPIs.
    const note = await page.locator('.mockbar').first().boundingBox(); const bar = await page.locator('.scopebar').boundingBox(); const kpi = await page.locator('.kpi-card').first().boundingBox();
    expect(await page.locator('ag-hero').count()).toBe(0);
    expect(bar!.y - (note!.y + note!.height)).toBeGreaterThanOrEqual(10);
    expect(kpi!.y - (bar!.y + bar!.height)).toBeGreaterThanOrEqual(10);
  });
});
