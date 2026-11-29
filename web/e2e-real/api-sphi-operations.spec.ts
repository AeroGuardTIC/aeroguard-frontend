import { expect, test } from '@playwright/test';
import { activeFlight, api, bearer, run, token, upload } from './fixtures';

/**
 * Abi 29 Nov item 3 (C-01, PR #12) on the real API: an SPHI creates and owns a top-level mission in its unit, adds a flight,
 * uploads evidence and runs AI; the unit's other SPHI supervises; other units, unshared PHIs and the SA see nothing;
 * a Viewer share reads but cannot add flights or evidence.
 */
test('SPHI creates and owns a mission, adds a flight, uploads evidence and runs AI; scope and roles hold (real API)', async () => {
  test.setTimeout(120_000);
  const r = run(); const ctx = await api();
  const sphi = await token(ctx, r.sphi);

  const { mission, flight } = await activeFlight(ctx, sphi, 'E2E SPHI mission');
  expect(mission.isOwner).toBe(true);
  expect(mission.createdByPublicUid).toBe(r.sphi.uid);
  expect(mission.organizationUnitCode).toBe(r.unit);

  const up = await upload(ctx, sphi, flight.code, 'e2e-image.jpg', 'sphi-evidence.jpg', 'image/jpeg');
  expect(up.status()).toBe(201);
  const media = await up.json();
  expect(media.processingState).toBe('NotRequired'); // images need no frame extraction, so AI can start at once
  const job = await ctx.post(`/api/v1/flights/${flight.code}/ai-jobs`, { headers: { ...bearer(sphi), 'Idempotency-Key': crypto.randomUUID() }, data: { selectionMode: 'ALL' } });
  expect(job.status()).toBe(202);

  // The unit's other SPHI supervises: sees the mission (not as owner) and may add a flight.
  const sphi2 = await token(ctx, r.sphi2);
  const seen = await (await ctx.get(`/api/v1/missions/${mission.code}`, { headers: bearer(sphi2) })).json();
  expect([seen.isOwner, seen.access]).toEqual([false, 'SUPERVISOR']);
  expect((await ctx.post(`/api/v1/missions/${mission.code}/flights`, { headers: bearer(sphi2), data: { notes: 'supervisor flight' } })).status()).toBe(201);

  // Other unit, an unshared PHI of the same unit: not found. SA: no operational access at all.
  const other = await token(ctx, r.sphiOther), phi = await token(ctx, r.phi2), sa = await token(ctx, r.sa);
  expect((await ctx.get(`/api/v1/missions/${mission.code}`, { headers: bearer(other) })).status()).toBe(404);
  expect((await ctx.get(`/api/v1/missions/${mission.code}`, { headers: bearer(phi) })).status()).toBe(404);
  expect((await ctx.get(`/api/v1/missions/${mission.code}`, { headers: bearer(sa) })).status()).toBe(403);
  expect((await upload(ctx, other, flight.code, 'e2e-image.jpg', 'x.jpg', 'image/jpeg')).status()).toBe(404);
  expect((await ctx.post('/api/v1/missions', { headers: bearer(sa), data: { name: 'SA mission', locationName: 'x', missionDate: mission.missionDate } })).status()).toBe(403);

  // The SPHI owner shares as Viewer: the PHI reads, but cannot add a flight or evidence; a revoke hides the mission again.
  const share = await ctx.post(`/api/v1/missions/${mission.code}/shares`, { headers: bearer(sphi), data: { uid: r.phi2.uid, grant: 'VIEWER' } });
  expect(share.ok(), `share ${share.status()}`).toBe(true);
  const asViewer = await (await ctx.get(`/api/v1/missions/${mission.code}`, { headers: bearer(phi) })).json();
  expect(asViewer.access).toBe('VIEWER');
  expect((await ctx.post(`/api/v1/missions/${mission.code}/flights`, { headers: bearer(phi), data: { notes: 'viewer' } })).status()).toBe(403);
  expect((await upload(ctx, phi, flight.code, 'e2e-image.jpg', 'v.jpg', 'image/jpeg')).status()).toBe(403);
  expect((await ctx.delete(`/api/v1/missions/${mission.code}/shares/${r.phi2.uid}`, { headers: bearer(sphi) })).ok()).toBe(true);
  expect((await ctx.get(`/api/v1/missions/${mission.code}`, { headers: bearer(phi) })).status()).toBe(404);
});
