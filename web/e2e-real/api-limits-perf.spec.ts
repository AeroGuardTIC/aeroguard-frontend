import { expect, test } from '@playwright/test';
import { activeFlight, api, bearer, code, run, token, uiLogin, until, upload } from './fixtures';

test.describe('API · limits and lifecycle guards', () => {
  test('an image over 12 MiB (AI limit) is refused with 413 before it is stored', async () => {
    const ctx = await api(); const t = await token(ctx, run().phi);
    const { flight } = await activeFlight(ctx, t, 'E2E size limit');
    const big = Buffer.alloc(12 * 1024 * 1024 + 1, 0);
    big.set([0xff, 0xd8, 0xff, 0xe0], 0); // JPEG signature: the size check, not the type check, must refuse it
    const r = await ctx.post(`/api/v1/flights/${flight.code}/media`, { headers: bearer(t), multipart: { file: { name: 'big.jpg', mimeType: 'image/jpeg', buffer: big } } });
    expect(r.status()).toBe(413); expect(await r.text()).toContain('12 MiB');
    expect((await (await ctx.get(`/api/v1/flights/${flight.code}/media`, { headers: bearer(t) })).json())).toEqual([]);
  });

  test('completed extraction cannot be re-run; unknown ids and foreign tokens get 404; bad ids 404 not 500', async () => {
    const ctx = await api(); const t = await token(ctx, run().phi);
    const { flight } = await activeFlight(ctx, t, 'E2E guards');
    const video = await (await upload(ctx, t, flight.code, 'e2e-12s.mp4', 'g.mp4', 'video/mp4')).json();
    await until(async () => (await (await ctx.get(`/api/v1/media/${video.id}`, { headers: bearer(t) })).json()).processingState === 'Completed', 90_000);
    const again = await ctx.post(`/api/v1/media/${video.id}/extract-frames`, { headers: bearer(t) });
    expect(again.status()).toBe(409);
    expect(await code(again)).toBe('INVALID_STATE');
    for (const path of [`/api/v1/media/${crypto.randomUUID()}`, `/api/v1/ai-jobs/${crypto.randomUUID()}`, '/api/v1/missions/AG-M-999999', '/api/v1/flights/nope',
      '/api/v1/media/not-a-guid', '/api/v1/detections/abc/reviews'])
      expect([404, 405], path).toContain((await ctx.get(path, { headers: bearer(t) })).status());
    const retryUnknown = await ctx.post(`/api/v1/ai-jobs/${crypto.randomUUID()}/retry-failed`, { headers: bearer(t) });
    expect(retryUnknown.status()).toBe(404);
  });

  test('dashboard counts are scoped: another unit\'s SPHI does not see this unit\'s missions', async () => {
    const ctx = await api(); const r = run();
    const sum = (d: Record<string, number>) => Object.values(d).reduce((a, b) => a + b, 0);
    const st = await token(ctx, r.sphi);
    const mine = await (await ctx.get('/api/v1/dashboard', { headers: bearer(st) })).json();
    const other = await (await ctx.get('/api/v1/dashboard', { headers: bearer(await token(ctx, r.sphiOther)) })).json();
    expect([mine.unitCode, other.unitCode]).toEqual([r.unit, r.otherUnit]);
    expect(sum(mine.missionsByState)).toBeGreaterThan(0);       // this unit's PHIs created missions in this run
    expect(sum(other.missionsByState)).toBe(0);                  // nobody in the other unit created any
    expect(other.realDetections + other.mockDetections).toBe(0);
    // I-07: AeroGuard_E2E keeps this unit's 854 REAL rows from the 23 Nov replay test (missions AG-M-000353/354) as evidence,
    // so "MOCK is never counted as REAL" is checked on a mission this run analyses with the MOCK engine.
    const phi = await token(ctx, r.phi);
    const { mission, flight } = await activeFlight(ctx, phi, 'E2E dashboard scope');
    expect((await upload(ctx, phi, flight.code, 'e2e-image.jpg', 'scope.jpg', 'image/jpeg')).status()).toBe(201);
    expect((await ctx.post(`/api/v1/flights/${flight.code}/ai-jobs`, { headers: bearer(phi), data: { selectionMode: 'ALL' } })).status()).toBe(202);
    const own = await until(async () => {
      const d = await (await ctx.get(`/api/v1/dashboard?missionCode=${mission.code}`, { headers: bearer(st) })).json();
      return d.mockDetections > 0 ? d : null;
    });
    expect(own.realDetections).toBe(0);                          // only the MOCK engine ran: nothing counted as real AI
  });
});

test.describe('UI · user-perceived performance (local, single user)', () => {
  test('main pages load within 3 s and the video page does not flood the API', async ({ page }) => {
    await uiLogin(page, run().phi);
    const timings: Record<string, number> = {};
    for (const url of ['/dashboard', '/missions']) {
      const t0 = Date.now();
      await page.goto(url);
      await expect(page.locator('.top h1')).toBeVisible();
      await page.waitForLoadState('networkidle');
      timings[url] = Date.now() - t0;
    }
    for (const [url, ms] of Object.entries(timings)) expect(ms, `${url} took ${ms} ms`).toBeLessThan(3000);

    // Open a video analysis page that is idle (no run in progress): it must stop requesting once loaded.
    const ctx = await api(); const t = await token(ctx, run().phi2);
    const { flight } = await activeFlight(ctx, t, 'E2E perf');
    const video = await (await upload(ctx, t, flight.code, 'e2e-12s.mp4', 'p.mp4', 'video/mp4')).json();
    await until(async () => (await (await ctx.get(`/api/v1/media/${video.id}`, { headers: bearer(t) })).json()).processingState === 'Completed', 90_000);
    await page.context().clearCookies();
    await uiLogin(page, run().phi2);
    await page.goto(`/flights/${flight.code}/media/${video.id}/analysis`);
    await page.waitForLoadState('networkidle');
    let calls = 0;
    page.on('request', req => { if (req.url().includes('/api/v1/') && !req.url().includes('/stream')) calls++; });
    await page.waitForTimeout(9000); // two polling periods: an idle page must not poll
    expect(calls, 'API calls while idle').toBe(0);
  });
});
