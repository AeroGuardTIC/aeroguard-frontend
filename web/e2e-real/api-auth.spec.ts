import { expect, test } from '@playwright/test';
import { activeFlight, api, bearer, code, run, token, upload } from './fixtures';

/** API-level authentication and authorization against the real backend (Playwright APIRequestContext). */
test.describe('API · authentication', () => {
  test('wrong password and unknown user get the same generic 401 @smoke', async () => {
    const ctx = await api(); const r = run();
    const wrong = await ctx.post('/api/v1/auth/login', { data: { identifier: r.phi.uid, password: 'not-the-password-123' } });
    const unknown = await ctx.post('/api/v1/auth/login', { data: { identifier: 'AG-999999', password: 'not-the-password-123' } });
    expect([wrong.status(), unknown.status()]).toEqual([401, 401]);
    expect([await code(wrong), await code(unknown)]).toEqual(['LOGIN_INVALID', 'LOGIN_INVALID']);
    expect(await wrong.text()).not.toMatch(/locked|not found|exist/i);
  });

  test('protected endpoints refuse missing, malformed and forged tokens with 401', async () => {
    const ctx = await api();
    for (const h of [{}, { Authorization: 'Bearer not-a-jwt' }, { Authorization: 'Bearer eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4In0.' }]) {
      const res = await ctx.get('/api/v1/missions', { headers: h });
      expect(res.status()).toBe(401);
      expect(await code(res)).toBe('AUTHENTICATION_REQUIRED');
    }
  });

  test('a second sign-in ends the first session (single active session)', async () => {
    const ctx = await api(); const r = run();
    const first = await token(ctx, r.phi2);
    expect((await ctx.get('/api/v1/missions', { headers: bearer(first) })).status()).toBe(200);
    const second = await token(ctx, r.phi2);
    expect((await ctx.get('/api/v1/missions', { headers: bearer(first) })).status()).toBe(401);
    expect((await ctx.get('/api/v1/missions', { headers: bearer(second) })).status()).toBe(200);
  });

  test('refresh and logout without the CSRF header are refused', async () => {
    const ctx = await api();
    expect((await ctx.post('/api/v1/auth/refresh')).status()).toBeGreaterThanOrEqual(400);
    expect([401, 403]).toContain((await ctx.post('/api/v1/auth/refresh', { headers: { 'X-CSRF-Token': 'forged' } })).status());
  });

  test('a temporary-password session can only change the password', async () => {
    const ctx = await api(); const r = run();
    const sphi = await token(ctx, r.sphi);
    const created = await (await ctx.post('/api/v1/accounts/phi', { headers: bearer(sphi), data: { fullName: 'E2E pending PHI', email: null } })).json();
    const login = await ctx.post('/api/v1/auth/login', { data: { identifier: created.publicUid, password: created.temporaryPassword } });
    expect(login.status()).toBe(200);
    const body = await login.json();
    expect(body.user.mustChangePassword).toBe(true);
    const missions = await ctx.get('/api/v1/missions', { headers: bearer(body.accessToken) });
    expect(missions.status()).toBe(403);
    expect(await code(missions)).toBe('PASSWORD_CHANGE_REQUIRED');
    const weak = await ctx.post('/api/v1/auth/change-password', { headers: bearer(body.accessToken),
      data: { currentPassword: created.temporaryPassword, newPassword: 'short', email: `e2e.${r.runId}.pending@gmail.com` } });
    expect(weak.status()).toBe(400);
    const notGmail = await ctx.post('/api/v1/auth/change-password', { headers: bearer(body.accessToken),
      data: { currentPassword: created.temporaryPassword, newPassword: 'A-long-enough-passphrase-42', email: 'someone@example.com' } });
    expect(notGmail.status()).toBe(400);
  });
});

test.describe('API · role and data authorization', () => {
  test('Super Admin sees no operational data and PHIs cannot administer accounts @smoke', async () => {
    const ctx = await api(); const r = run();
    const sa = await token(ctx, r.sa);
    for (const path of ['/api/v1/missions', '/api/v1/dashboard', '/api/v1/review-disputes'])
      expect((await ctx.get(path, { headers: bearer(sa) })).status(), path).toBe(403);
    const phi = await token(ctx, r.phi2);
    expect((await ctx.post('/api/v1/accounts/sphi', { headers: bearer(phi), data: { fullName: 'x', email: 'x@gmail.com', organizationUnitCode: r.unit } })).status()).toBe(403);
    expect((await ctx.post('/api/v1/accounts/phi', { headers: bearer(phi), data: { fullName: 'x', email: null } })).status()).toBe(403);
  });

  test('another PHI, and an SPHI of another unit, cannot see or touch a PHI\'s mission data (404, no leak)', async () => {
    const ctx = await api(); const r = run();
    const owner = await token(ctx, r.phi);
    const { mission, flight } = await activeFlight(ctx, owner, 'E2E IDOR mission');
    const img = await (await upload(ctx, owner, flight.code, 'e2e-image.jpg', 'probe.jpg', 'image/jpeg')).json();

    for (const intruder of [r.phi2, r.sphiOther]) {
      const t = await token(ctx, intruder);
      const probes = [
        ctx.get(`/api/v1/missions/${mission.code}`, { headers: bearer(t) }),
        ctx.get(`/api/v1/missions/${mission.code}/flights`, { headers: bearer(t) }),
        ctx.get(`/api/v1/flights/${flight.code}`, { headers: bearer(t) }),
        ctx.get(`/api/v1/flights/${flight.code}/media`, { headers: bearer(t) }),
        ctx.get(`/api/v1/media/${img.id}`, { headers: bearer(t) }),
        ctx.get(`/api/v1/media/${img.id}/content`, { headers: bearer(t) }),
        ctx.post(`/api/v1/media/${img.id}/playback-url`, { headers: bearer(t) }),
        ctx.post(`/api/v1/flights/${flight.code}/ai-jobs`, { headers: bearer(t), data: { selectionMode: 'ALL' } }),
        ctx.patch(`/api/v1/missions/${mission.code}`, { headers: bearer(t), data: { name: 'hijack', locationName: 'x', missionDate: '2026-11-20', expectedVersion: mission.version } }),
      ];
      for (const p of await Promise.all(probes)) expect(p.status(), `${intruder.uid} ${p.url()}`).toBe(404);
      const list = await (await ctx.get(`/api/v1/missions?search=${encodeURIComponent('E2E IDOR')}`, { headers: bearer(t) })).json();
      expect(list.items.map((m: { code: string }) => m.code)).not.toContain(mission.code);
    }

    // The supervising SPHI of the same unit sees it read-only (supervision), the owner still owns it.
    const sphi = await token(ctx, r.sphi);
    const seen = await ctx.get(`/api/v1/missions/${mission.code}`, { headers: bearer(sphi) });
    expect(seen.status()).toBe(200);
    expect((await seen.json()).isOwner).toBe(false);
  });

  // C-01 (Abi, 26 Nov; backend PR #12): SPHIs now create top-level missions, so the old PERM-G01 403 expectation is gone.
  // A past date is refused by validation (400), not by role; api-sphi-operations.spec.ts covers creation, ownership and scope.
  test('SPHIs pass the mission-creation role check (C-01); the date rule still applies', async () => {
    const ctx = await api(); const r = run();
    const sphi = await token(ctx, r.sphi2);
    const res = await ctx.post('/api/v1/missions', { headers: bearer(sphi), data: { name: 'x', locationName: 'y', missionDate: '2026-11-20' } });
    expect(res.status()).toBe(400);
    expect(await code(res)).toBe('VALIDATION_FAILED');
  });
});
