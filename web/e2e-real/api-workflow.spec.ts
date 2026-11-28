import { expect, test } from '@playwright/test';
import { activeFlight, api, bearer, code, futureDate, run, token, uniq, until, upload } from './fixtures';

/** Business rules, validation, integrity and the video → AI → review workflow over the real API. */
test.describe('API · missions and flights', () => {
  test('validation rejects empty, oversized and out-of-range input without creating anything', async () => {
    const ctx = await api(); const t = await token(ctx, run().phi);
    const bad = [
      { name: '', locationName: 'x', missionDate: futureDate() },
      { name: 'x'.repeat(201), locationName: 'x', missionDate: futureDate() },
      { name: 'x', locationName: '   ', missionDate: futureDate() },
      { name: 'x', locationName: 'y', missionDate: '1999-01-01' },
      { name: 'x', locationName: 'y', missionDate: '2026-11-01' }, // a new mission cannot start in the past (24 Nov rule)
      { name: 'x', locationName: 'y', missionDate: futureDate(), notes: 'n'.repeat(2001) },
    ];
    for (const body of bad) {
      const r = await ctx.post('/api/v1/missions', { headers: bearer(t), data: body });
      expect(r.status(), JSON.stringify(body).slice(0, 60)).toBe(400);
      expect(await code(r)).toBe('VALIDATION_FAILED');
    }
    const garbage = await ctx.post('/api/v1/missions', { headers: { ...bearer(t), 'Content-Type': 'application/json' }, data: '{"name": 1, "missionDate": "not-a-date"' });
    expect(garbage.status()).toBe(400);
    expect(await garbage.text()).not.toMatch(/at AeroGuard|StackTrace|System\./);
  });

  test('idempotency key replays the same mission and refuses a different body', async () => {
    const ctx = await api(); const t = await token(ctx, run().phi);
    const key = crypto.randomUUID();
    const body = { name: uniq('E2E idempotent'), locationName: 'Ward 1', missionDate: futureDate() };
    const a = await ctx.post('/api/v1/missions', { headers: { ...bearer(t), 'Idempotency-Key': key }, data: body });
    const b = await ctx.post('/api/v1/missions', { headers: { ...bearer(t), 'Idempotency-Key': key }, data: body });
    expect([a.status(), b.status()]).toEqual([201, 200]);
    expect((await b.json()).code).toBe((await a.json()).code);
    const c = await ctx.post('/api/v1/missions', { headers: { ...bearer(t), 'Idempotency-Key': key }, data: { ...body, name: 'other' } });
    expect(c.status()).toBe(409);
    expect(await code(c)).toBe('IDEMPOTENCY_CONFLICT');
  });

  test('stale version is refused (no lost update) and invalid transitions are blocked', async () => {
    const ctx = await api(); const t = await token(ctx, run().phi);
    const m = await (await ctx.post('/api/v1/missions', { headers: bearer(t), data: { name: uniq('E2E concurrency'), locationName: 'W', missionDate: futureDate() } })).json();
    const firstName = uniq('first editor'); // renames must use a free name too
    const edit = (name: string) => ctx.patch(`/api/v1/missions/${m.code}`, { headers: bearer(t), data: { name, locationName: 'W', missionDate: '2026-11-20', expectedVersion: m.version } });
    expect((await edit(firstName)).status()).toBe(200);
    const second = await edit('second editor with old version');
    expect(second.status()).toBe(409);
    expect(await code(second)).toBe('VERSION_CONFLICT');
    expect((await (await ctx.get(`/api/v1/missions/${m.code}`, { headers: bearer(t) })).json()).name).toBe(firstName);

    const cur = await (await ctx.get(`/api/v1/missions/${m.code}`, { headers: bearer(t) })).json();
    const skip = await ctx.post(`/api/v1/missions/${m.code}/transitions`, { headers: bearer(t), data: { targetState: 'Completed', expectedVersion: cur.version } });
    expect(skip.status()).toBe(409);
    const flightOnDraft = await ctx.post(`/api/v1/missions/${m.code}/flights`, { headers: bearer(t), data: { notes: 'x' } });
    expect(flightOnDraft.status()).toBe(409);
    expect(await code(flightOnDraft)).toBe('INVALID_STATE');
  });

  test('search input is treated as data (no injection, no error)', async () => {
    const ctx = await api(); const t = await token(ctx, run().phi);
    for (const s of ["' OR 1=1 --", '%', '_', '<script>alert(1)</script>', '😀'.repeat(50)]) {
      const r = await ctx.get(`/api/v1/missions?search=${encodeURIComponent(s)}`, { headers: bearer(t) });
      expect(r.status(), s).toBe(200);
    }
    expect((await ctx.get('/api/v1/missions?pageSize=1000', { headers: bearer(t) })).status()).toBe(400);
    expect((await ctx.get('/api/v1/missions?state=Bogus', { headers: bearer(t) })).status()).toBe(400);
  });
});

test.describe('API · media, AI (MOCK engine) and human review', () => {
  test('uploads are checked by content, not by name or declared type @smoke', async () => {
    const ctx = await api(); const t = await token(ctx, run().phi);
    const { flight } = await activeFlight(ctx, t, 'E2E upload rules');
    const fake = await ctx.post(`/api/v1/flights/${flight.code}/media`, { headers: bearer(t),
      multipart: { file: { name: 'evil.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('<?php system($_GET[0]); ?>') } } });
    expect(fake.status()).toBe(415);
    const empty = await ctx.post(`/api/v1/flights/${flight.code}/media`, { headers: bearer(t), multipart: { file: { name: 'e.png', mimeType: 'image/png', buffer: Buffer.alloc(0) } } });
    expect(empty.status()).toBeGreaterThanOrEqual(400);
    const img = await upload(ctx, t, flight.code, 'e2e-image.jpg', '../../etc/passwd.jpg', 'application/octet-stream');
    expect(img.status()).toBe(201);
    const dto = await img.json();
    expect([dto.kind, dto.contentType, dto.originalFileName]).toEqual(['Image', 'image/jpeg', 'passwd.jpg']);
    const content = await ctx.get(`/api/v1/media/${dto.id}/content`, { headers: bearer(t) });
    expect(content.headers()['x-content-type-options']).toBe('nosniff');
    expect(content.headers()['cache-control']).toContain('no-store');
  });

  test('video → real ffmpeg frames → MOCK analysis → reviews → dispute → SPHI resolution', async () => {
    const ctx = await api(); const r = run();
    const owner = await token(ctx, r.phi);
    const { flight } = await activeFlight(ctx, owner, 'E2E video pipeline');
    const up = await upload(ctx, owner, flight.code, 'e2e-12s.mp4', 'flight.mp4', 'video/mp4');
    expect(up.status()).toBe(201);
    const video = await up.json();
    expect(video.frameIntervalMs).toBe(2000);

    const done = await until(async () => {
      const m = await (await ctx.get(`/api/v1/media/${video.id}`, { headers: bearer(owner) })).json();
      return ['Completed', 'Failed', 'Blocked'].includes(m.processingState) ? m : null;
    }, 90_000);
    expect(done.processingState, done.processingError ?? '').toBe('Completed');
    const frames = await (await ctx.get(`/api/v1/media/${video.id}/frames`, { headers: bearer(owner) })).json();
    expect(frames.map((f: { timestampMs: number }) => f.timestampMs)).toEqual([0, 2000, 4000, 6000, 8000, 10000]);

    // Playback token works without the Bearer header and supports seeking.
    const pb = await (await ctx.post(`/api/v1/media/${video.id}/playback-url`, { headers: bearer(owner) })).json();
    const ranged = await ctx.get(pb.url, { headers: { Range: 'bytes=0-99' } });
    expect(ranged.status()).toBe(206);

    const job = await (await ctx.post(`/api/v1/flights/${flight.code}/ai-jobs`, { headers: { ...bearer(owner), 'Idempotency-Key': crypto.randomUUID() },
      data: { selectionMode: 'SELECTED', mediaIds: [], frameIds: frames.map((f: { id: string }) => f.id) } })).json();
    const busy = await ctx.post(`/api/v1/flights/${flight.code}/ai-jobs`, { headers: bearer(owner), data: { selectionMode: 'SELECTED', mediaIds: [], frameIds: [frames[0].id] } });
    expect([202, 409]).toContain(busy.status()); // 409 while the first run still holds the frame
    const finished = await until(async () => {
      const j = await (await ctx.get(`/api/v1/ai-jobs/${job.id}`, { headers: bearer(owner) })).json();
      return ['Complete', 'Partial', 'Failed'].includes(j.state) ? j : null;
    }, 90_000);
    expect(finished.state).toBe('Complete');
    const dets = await (await ctx.get(`/api/v1/ai-jobs/${job.id}/detections`, { headers: bearer(owner) })).json();
    expect(dets.length).toBeGreaterThan(0);
    expect(new Set(dets.map((d: { provenance: string }) => d.provenance))).toEqual(new Set(['MOCK']));
    expect((await (await ctx.get(`/api/v1/media/${video.id}/ai-jobs`, { headers: bearer(owner) })).json()).map((j: { id: string }) => j.id)).toContain(job.id);

    // Review chain + dispute + COI + resolution.
    const det = dets[0].id;
    const review = (t: string, verdict: string, expectedVersion: number, comment?: string) =>
      ctx.post(`/api/v1/detections/${det}/reviews`, { headers: bearer(t), data: { verdict, comment, expectedVersion } });
    expect((await review(owner, 'CORRECT', 0)).status()).toBe(200);
    expect((await review(owner, 'CORRECT', 0)).status()).toBe(409); // double submit with the same version
    const sphi = await token(ctx, r.sphi);
    const disputed = await (await review(sphi, 'FALSE_POSITIVE', 0, 'shadow')).json();
    expect(disputed.dispute.state).toBe('Open');
    expect((await ctx.post(`/api/v1/review-disputes/${disputed.dispute.id}/resolution`, { headers: bearer(sphi),
      data: { effectiveVerdict: 'CORRECT', reason: 'self', expectedVersion: disputed.dispute.version } })).status()).toBe(403);
    expect((await ctx.post(`/api/v1/review-disputes/${disputed.dispute.id}/resolution`, { headers: bearer(owner),
      data: { effectiveVerdict: 'CORRECT', reason: 'owner', expectedVersion: disputed.dispute.version } })).status()).toBe(403);
    const sphi2 = await token(ctx, r.sphi2);
    const resolved = await ctx.post(`/api/v1/review-disputes/${disputed.dispute.id}/resolution`, { headers: bearer(sphi2),
      data: { effectiveVerdict: 'CORRECT', reason: 'Evidence reviewed', expectedVersion: disputed.dispute.version } });
    expect(resolved.status()).toBe(200);
    const d = await resolved.json();
    expect([d.state, d.videoMediaId]).toEqual(['Resolved', video.id]);
    const other = await token(ctx, r.sphiOther);
    expect((await ctx.get(`/api/v1/review-disputes/${d.id}`, { headers: bearer(other) })).status()).toBe(404);
  });
});
