import { Page, expect, test } from '@playwright/test';
import { Account, activeFlight, api, bearer, run, token, uiLogin, until, upload } from './fixtures';

/** Real pages with real data at the five required viewports: axe (WCAG 2.x A/AA rules) + no horizontal overflow. */
const VIEWPORTS = { desktop: [1440, 900], laptop: [1366, 768], tablet: [768, 1024], mobile: [390, 844], small: [375, 667] } as const;
const axePath = require.resolve('axe-core');

async function axe(page: Page): Promise<string[]> {
  await page.addScriptTag({ path: axePath });
  return page.evaluate(async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const r = await (window as any).axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }, resultTypes: ['violations'] });
    return r.violations.filter((v: { impact: string }) => v.impact === 'serious' || v.impact === 'critical')
      .map((v: { id: string; nodes: { target: string[] }[] }) => `${v.id} @ ${v.nodes.slice(0, 2).map(n => n.target.join(' ')).join(', ')}`);
  });
}

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test.describe('UI · responsive + accessibility on real data', () => {
  let screens: { who: Account; url: string; name: string }[] = [];

  test.beforeAll(async () => {
    test.setTimeout(240_000);
    const r = run(); const ctx = await api(); const t = await token(ctx, r.phi);
    const { mission, flight } = await activeFlight(ctx, t, `E2E layout ${r.runId}`);
    const video = await (await upload(ctx, t, flight.code, 'e2e-12s.mp4', 'layout.mp4', 'video/mp4')).json();
    await until(async () => (await (await ctx.get(`/api/v1/media/${video.id}`, { headers: bearer(t) })).json()).processingState === 'Completed', 90_000);
    const frames = await (await ctx.get(`/api/v1/media/${video.id}/frames`, { headers: bearer(t) })).json();
    const job = await (await ctx.post(`/api/v1/flights/${flight.code}/ai-jobs`, { headers: bearer(t), data: { selectionMode: 'SELECTED', mediaIds: [], frameIds: frames.map((f: { id: string }) => f.id) } })).json();
    await until(async () => (await (await ctx.get(`/api/v1/ai-jobs/${job.id}`, { headers: bearer(t) })).json()).state === 'Complete', 90_000);
    screens = [
      { who: r.phi, url: '/dashboard', name: 'dashboard' },
      { who: r.phi, url: '/missions', name: 'missions' },
      { who: r.phi, url: `/missions/${mission.code}`, name: 'mission detail' },
      { who: r.phi, url: `/missions/${mission.code}/flights`, name: 'flights' },
      { who: r.phi, url: `/flights/${flight.code}/upload`, name: 'upload' },
      { who: r.phi, url: `/flights/${flight.code}/media`, name: 'evidence' },
      { who: r.phi, url: `/flights/${flight.code}/media/${video.id}/analysis`, name: 'video analysis' },
      { who: r.phi, url: `/missions/${mission.code}/shares`, name: 'sharing' },
      { who: r.phi, url: `/missions/${mission.code}/activity`, name: 'activity' },
      { who: r.phi, url: '/analytics', name: 'analytics' },
      { who: r.phi, url: '/reports', name: 'reports' },
      { who: r.phi, url: '/notifications', name: 'notifications' },
      { who: r.phi, url: '/profile', name: 'profile' },
      { who: r.sphi, url: '/sphi/work-center', name: 'work center' },
      { who: r.sphi, url: '/sphi/phis', name: 'PHI directory' },
      { who: r.sa, url: '/admin/sphi', name: 'SPHI management' },
      { who: r.sa, url: '/admin/accounts', name: 'account directory' },
      { who: r.sa, url: '/admin/audit', name: 'account audit' },
    ];
  });

  for (const [vp, [width, height]] of Object.entries(VIEWPORTS)) {
    test(`${vp} ${width}×${height}: no horizontal overflow and no serious/critical axe violations`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width, height });
      const failures: string[] = [];
      let current: Account | null = null;
      for (const s of screens) {
        if (current?.uid !== s.who.uid) {
          if (current) { await page.context().clearCookies(); }
          await uiLogin(page, s.who); current = s.who;
        }
        await page.goto(s.url);
        await expect(page.locator('.top h1')).toBeVisible();
        await page.waitForLoadState('networkidle');
        const extra = await overflow(page);
        if (extra > 1) failures.push(`${s.name}: horizontal overflow ${extra}px`);
        for (const v of await axe(page)) failures.push(`${s.name}: ${v}`);
      }
      expect(failures, failures.join('\n')).toEqual([]);
    });
  }

  test('keyboard: skip link, focus ring and the video page controls are reachable by Tab', async ({ page }) => {
    await uiLogin(page, run().phi);
    await page.goto(screens.find(s => s.name === 'video analysis')!.url);
    await expect(page.locator('.list .row').first()).toBeVisible({ timeout: 30_000 });
    await page.keyboard.press('Tab');
    const first = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? '');
    expect(first.toLowerCase()).toContain('skip');
    let reachedFinding = false;
    for (let i = 0; i < 80 && !reachedFinding; i++) {
      await page.keyboard.press('Tab');
      reachedFinding = await page.evaluate(() => !!document.activeElement?.closest('.list .row, .mark'));
    }
    expect(reachedFinding, 'a finding can be reached with the keyboard').toBe(true);
    const outline = await page.evaluate(() => getComputedStyle(document.activeElement as Element).outlineStyle);
    expect(outline).not.toBe('none');
  });
});
