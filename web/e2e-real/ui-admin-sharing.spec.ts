import { Browser, Page, expect, test } from '@playwright/test';
import { join } from 'node:path';
import { Account, MEDIA_DIR, activeFlight, api, bearer, run, throwawayPhi, token, uiLogin, until, upload } from './fixtures';

/**
 * Account administration (B1A), mission sharing (S06), notifications (D49), activity (CR-AUDIT-01) and analytics (D66)
 * against the real backend. Accounts that get disabled, reset or re-passworded are throwaway PHIs, never the run accounts.
 */
const newUser = async (browser: Browser, a: Account): Promise<Page> => { const p = await (await browser.newContext()).newPage(); await uiLogin(p, a); return p; };

test.describe('UI · account administration', () => {
  test('SA disables a PHI: its open session ends at the next request and the audit records it', async ({ page }) => {
    const r = run(); const ctx = await api();
    const x = await throwawayPhi(ctx, r.sphi, 'disable');
    const t = await token(ctx, x);
    expect((await ctx.get('/api/v1/missions', { headers: bearer(t) })).status()).toBe(200);

    await uiLogin(page, r.sa);
    await page.goto('/admin/accounts');
    await page.getByLabel('Search UID, name or email').fill(x.uid);
    await expect(page.getByRole('cell', { name: x.uid })).toBeVisible();
    await page.getByRole('row', { name: new RegExp(x.uid) }).getByRole('link', { name: 'Status' }).click();
    await page.getByLabel('DISABLED').check();
    await page.getByLabel('Reason for change').selectOption('Security concern reported');
    await page.getByRole('button', { name: 'Submit status change' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Apply change' }).click();
    await expect(page.getByText('Status is now DISABLED. Their sessions ended.')).toBeVisible();

    expect((await ctx.get('/api/v1/missions', { headers: bearer(t) })).status()).toBe(401);
    await page.goto('/admin/audit');
    await expect(page.getByRole('row', { name: new RegExp(`${x.uid}.*ACCOUNT_DISABLED`) }).first()).toBeVisible();
  });

  test('SPHI resets a PHI from its own directory: the old password stops working, the temporary one opens the popup', async ({ page }) => {
    const r = run(); const ctx = await api();
    const x = await throwawayPhi(ctx, r.sphi, 'reset');
    await uiLogin(page, r.sphi);
    await page.goto('/sphi/phis');
    await expect(page.getByText(x.uid).first()).toBeVisible();
    await page.goto(`/sphi/phis/${x.uid}/security`);
    await page.getByRole('button', { name: 'Reset PHI password…' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Generate temporary password' }).click();
    const temporary = await page.locator('#ts-sec').inputValue();
    expect(temporary.length).toBeGreaterThan(10);

    expect((await ctx.post('/api/v1/auth/login', { data: { identifier: x.uid, password: x.password } })).status()).toBe(401);
    const popup = await ctx.post('/api/v1/auth/login', { data: { identifier: x.uid, password: temporary } });
    expect((await popup.json()).user.mustChangePassword).toBe(true);
  });

  test('a PHI changes its own password on Profile & Security', async ({ page }) => {
    const r = run(); const ctx = await api();
    const x = await throwawayPhi(ctx, r.sphi, 'profile');
    await uiLogin(page, x);
    await page.goto('/profile');
    const next = `E2e-${r.runId}-profile-new-password`;
    await page.getByLabel('Current password').fill(x.password);
    await page.getByLabel('New password', { exact: true }).fill(next);
    await page.getByLabel('Confirm new password').fill(next);
    await page.getByRole('button', { name: 'Update password' }).click();
    await expect(page.getByText(/Password changed\./)).toBeVisible();
    expect((await ctx.post('/api/v1/auth/login', { data: { identifier: x.uid, password: x.password } })).status()).toBe(401);
    expect((await ctx.post('/api/v1/auth/login', { data: { identifier: x.uid, password: next } })).status()).toBe(200);
  });
});

test.describe.serial('UI · mission sharing, notifications, activity and analytics', () => {
  const s: { mission?: string; flight?: string } = {};

  test('owner shares as Viewer: the Viewer reads but cannot add evidence; as Editor it can; a revoke hides the mission', async ({ page, browser }) => {
    const r = run(); const ctx = await api();
    const { mission, flight } = await activeFlight(ctx, await token(ctx, r.phi), 'E2E shared mission');
    s.mission = mission.code; s.flight = flight.code;

    await uiLogin(page, r.phi);
    await page.goto(`/missions/${mission.code}/shares`);
    await page.getByLabel("Add PHI from this mission's unit").selectOption(r.phi2.uid);
    await page.getByLabel(/^Viewer/).check();
    await page.getByRole('button', { name: 'Grant mission access' }).click();
    await expect(page.getByText(`${r.phi2.uid} is now VIEWER.`)).toBeVisible();

    const viewer = await newUser(browser, r.phi2);
    await viewer.goto('/missions');
    await expect(viewer.getByRole('row', { name: new RegExp(mission.code) }).getByText('VIEWER')).toBeVisible();
    await viewer.goto(`/missions/${mission.code}/flights`);
    await expect(viewer.getByText('You have read-only (Viewer) access to this mission.')).toBeVisible();
    await expect(viewer.getByRole('button', { name: 'Add flight record' }).first()).toBeDisabled();
    await viewer.goto('/reports');
    await viewer.locator('#ms').selectOption(mission.code);
    await expect(viewer.getByText('Only the mission owner or a supervising SPHI can generate Inspection reports.')).toBeVisible();
    await expect(viewer.getByRole('button', { name: /Generate DRAFT report/ })).toBeDisabled();
    const vt = await token(ctx, r.phi2); // ends the viewer's browser session: API checks from here
    expect((await upload(ctx, vt, flight.code, 'e2e-image.jpg', 'v.jpg', 'image/jpeg')).status()).toBe(403);

    // Upgrade to Editor: same picker, other option.
    await page.getByLabel("Add PHI from this mission's unit").selectOption(r.phi2.uid);
    await page.getByLabel(/^Editor/).check();
    await page.getByRole('button', { name: 'Grant mission access' }).click();
    await expect(page.getByText(`${r.phi2.uid} is now EDITOR.`)).toBeVisible();
    expect((await upload(ctx, vt, flight.code, 'e2e-image.jpg', 'e.jpg', 'image/jpeg')).status()).toBe(201);
    expect((await ctx.post(`/api/v1/missions/${mission.code}/reports`, { headers: bearer(vt), data: { kind: 'DRAFT' } })).status()).toBe(403);

    await page.reload();
    await page.getByRole('row', { name: new RegExp(r.phi2.uid) }).getByRole('button', { name: 'Revoke' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Revoke' }).click();
    await expect(page.getByText(`${r.phi2.uid} removed.`)).toBeVisible();
    expect((await ctx.get(`/api/v1/missions/${mission.code}`, { headers: bearer(vt) })).status()).toBe(404);
    const inbox = await (await ctx.get('/api/v1/notifications', { headers: bearer(vt) })).json();
    expect(inbox.map((n: { text: string }) => n.text)).toContain(`Your access to mission ${mission.code} was removed.`);
  });

  test('a reviewer dispute notifies the SPHI, who opens the Work Center from the notification', async ({ page }) => {
    const r = run(); const ctx = await api();
    const owner = await token(ctx, r.phi);
    const media = await (await upload(ctx, owner, s.flight!, 'e2e-image.jpg', 'dispute.jpg', 'image/jpeg')).json();
    const job = await (await ctx.post(`/api/v1/flights/${s.flight}/ai-jobs`, { headers: { ...bearer(owner), 'Idempotency-Key': crypto.randomUUID() },
      data: { selectionMode: 'SINGLE', mediaIds: [media.id], frameIds: [] } })).json();
    await until(async () => ['Complete', 'Partial', 'Failed'].includes((await (await ctx.get(`/api/v1/ai-jobs/${job.id}`, { headers: bearer(owner) })).json()).state), 90_000);
    const det = (await (await ctx.get(`/api/v1/ai-jobs/${job.id}/detections`, { headers: bearer(owner) })).json())[0].id;
    expect((await ctx.post(`/api/v1/detections/${det}/reviews`, { headers: bearer(owner), data: { verdict: 'CORRECT', expectedVersion: 0 } })).status()).toBe(200);
    const sphi2 = await token(ctx, r.sphi2);
    expect((await ctx.post(`/api/v1/detections/${det}/reviews`, { headers: bearer(sphi2), data: { verdict: 'FALSE_POSITIVE', expectedVersion: 0 } })).status()).toBe(200);

    await uiLogin(page, r.sphi);
    await page.goto('/notifications');
    const note = page.locator('.list-rows > div', { hasText: `Reviewers disagree on an AI finding on flight ${s.flight}` }).first();
    await expect(note).toBeVisible();
    await note.getByRole('link', { name: /Open/ }).click();
    await expect(page).toHaveURL(/\/sphi\/work-center$/);
  });

  test('mission activity and analytics show the mission\'s real, redacted data', async ({ page }) => {
    const r = run();
    await uiLogin(page, r.phi);
    await page.goto(`/missions/${s.mission}/activity`);
    const table = page.getByRole('region', { name: 'Scrollable table' });
    await expect(table).toContainText('Evidence uploaded');
    await expect(table).toContainText('Draft → Active');
    await expect(table).toContainText('Mission access revoked');
    await expect(table).not.toContainText('sha256');

    await page.goto('/analytics');
    await page.locator('#am').selectOption(s.mission!);
    await expect(page.getByText('MOCK: synthetic, not AI')).toBeVisible();
    await expect(page.locator('ag-kpi', { hasText: 'Disputed' })).toContainText('1');
  });
});
