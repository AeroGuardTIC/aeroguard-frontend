import { Page, expect, test } from '@playwright/test';
import { join } from 'node:path';
import { MEDIA_DIR, api, bearer, code, futureDate, run, token, uiLogin, uniq, until } from './fixtures';

/** Browser journeys against the real backend. No route interception; every call reaches ASP.NET Core. */
test.describe('UI · sign-in, roles and session', () => {
  test('sign in, reload keeps the session, sign out ends it @smoke', async ({ page, browserName }) => {
    const r = run();
    await uiLogin(page, r.phi2);
    await expect(page.locator('.top h1')).toHaveText('Dashboard');
    // The app reads the Secure CSRF cookie from document.cookie before refreshing. Chrome/Firefox expose Secure cookies
    // on http://localhost; WebKit stores them but hides them from scripts on a non-HTTPS page (diagnosed 2026-11-20).
    const csrfVisible = await page.evaluate(() => document.cookie.includes('__Secure-ag_csrf='));
    if (browserName !== 'webkit') expect(csrfVisible, 'CSRF cookie readable by the app').toBe(true);
    if (csrfVisible) {
      await page.reload();
      await expect(page.locator('.top h1')).toHaveText('Dashboard'); // refresh cookie restores the session
    } else {
      test.info().annotations.push({ type: 'limitation', description: 'WebKit hides Secure cookies from scripts on http://localhost, so reload-restore cannot be checked here; verify on HTTPS' });
    }
    await page.getByRole('button', { name: /Account menu/ }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto('/missions');
    await expect(page).toHaveURL(/\/login/);
  });

  test('wrong password shows a generic message and no session', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Username / Email').fill(run().phi2.uid);
    await page.getByLabel('Password', { exact: true }).fill('definitely-wrong-password');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test('direct URLs outside the role are refused (Super Admin → missions, PHI → admin)', async ({ page }) => {
    const r = run();
    await uiLogin(page, r.sa);
    await page.goto('/missions');
    await expect(page).toHaveURL(/\/forbidden/);
    await page.getByRole('button', { name: /Account menu/ }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await uiLogin(page, r.phi2);
    await page.goto('/admin/sphi');
    await expect(page).toHaveURL(/\/forbidden/);
  });

  test('a new PHI must change the temporary password before using the app', async ({ page }) => {
    const r = run(); const ctx = await api();
    const created = await (await ctx.post('/api/v1/accounts/phi', { headers: bearer(await token(ctx, r.sphi2)), data: { fullName: 'E2E popup PHI', email: null } })).json();
    await page.goto('/login');
    await page.getByLabel('Username / Email').fill(created.publicUid);
    await page.getByLabel('Password', { exact: true }).fill(created.temporaryPassword);
    await page.getByRole('button', { name: 'Sign In' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible(); // cannot be dismissed
    await dialog.getByLabel('Temporary password').fill(created.temporaryPassword);
    await dialog.getByLabel('New password', { exact: true }).fill(`e2e-${r.runId}-popup-passphrase`);
    await dialog.getByLabel('Confirm new password').fill(`e2e-${r.runId}-popup-passphrase`);
    await dialog.getByLabel('Gmail address').fill(`e2e.${r.runId}.popup@gmail.com`);
    await dialog.getByRole('button', { name: /Save & continue/ }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('.top h1')).toHaveText('Dashboard');
  });
});

test.describe('UI · dashboard scope picker', () => {
  test('All / one mission scope every panel; a duplicate name is refused, so there is no same-name group (Abi, 24 Nov)', async ({ page }) => {
    const r = run(); const ctx = await api(); const t = await token(ctx, r.phi2);
    const name = uniq(`E2E twin ${r.runId}`);
    const create = (n: string) => ctx.post('/api/v1/missions', { headers: bearer(t), data: { name: n, locationName: 'W', missionDate: futureDate() } });
    const first = await create(name); expect(first.status()).toBe(201);
    const b = (await first.json()).code as string;
    const twin = await create(`  ${name.toUpperCase()} `); // other case and extra spaces: still the same name
    expect(twin.status()).toBe(409); expect(await code(twin)).toBe('CONFLICT');

    await uiLogin(page, r.phi2);
    await expect(page.locator('ag-hero')).toHaveCount(0);
    await expect(page.locator('.scope')).toContainText(/All \d+ missions you own/);

    await expect(page.locator('optgroup[label="Missions with the same name"]')).toHaveCount(0);

    await page.getByLabel('Showing').selectOption({ label: `${b} · ${name}` });
    await expect(page.locator('.scope')).toContainText(`Mission ${b} · ${name}`);
    await expect(page.locator('.scope .pill')).toHaveText(/Draft/i);
    const activity = page.locator('ag-panel', { hasText: 'Recent activity' });
    await expect(activity).toContainText('Mission created');
  });
});

test.describe('UI · mission names are shown as text (XSS)', () => {
  test('script-like mission names are rendered inert', async ({ page }) => {
    const r = run(); const ctx = await api();
    const name = `<img src=x onerror="window.__xss=1">E2E xss ${r.runId}`;
    expect((await ctx.post('/api/v1/missions', { headers: bearer(await token(ctx, r.phi2)), data: { name, locationName: '<b>bold</b>', missionDate: futureDate() } })).status()).toBe(201);
    await uiLogin(page, r.phi2);
    await page.goto('/missions');
    await expect(page.getByText(name)).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
    expect(await page.locator('main img[src="x"]').count()).toBe(0);
  });
});

/** One PHI journey through the UI, then the SPHI side of the same finding. Serial: later steps use earlier results. */
test.describe.serial('UI · PHI video journey and SPHI dispute', () => {
  const state: { mission?: string; flight?: string; videoUrl?: string } = {};
  const signOut = async (page: Page) => { await page.getByRole('button', { name: /Account menu/ }).click(); await page.getByRole('menuitem', { name: 'Sign out' }).click(); };

  test('PHI creates a mission, activates it, adds a flight and uploads a video', async ({ page }) => {
    const r = run();
    await uiLogin(page, r.phiUi);
    await page.goto('/missions/new');
    await page.getByLabel('Mission name *').fill(`E2E UI mission ${r.runId}`);
    await page.getByLabel('Planned survey date *').fill(futureDate());
    await page.getByLabel('Area / site name *').fill('Synthetic canal bank');
    await page.getByRole('button', { name: 'Create mission' }).click();
    await expect(page).toHaveURL(/\/missions\/AG-M-\d+$/);
    state.mission = page.url().split('/').pop();

    // Only the allowed next step is offered for a Draft mission.
    await expect(page.getByRole('button', { name: 'Mark mission completed' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Activate mission' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Apply' }).click();
    await expect(page.getByText('State updated.')).toBeVisible();

    await page.goto(`/missions/${state.mission}/flights`);
    await page.getByRole('button', { name: 'Add flight record' }).first().click();
    await page.getByRole('dialog').getByLabel('Flight name (optional)').fill('E2E morning canal run'); // optional, may repeat (24 Nov)
    await page.getByRole('dialog').getByRole('button', { name: /Add flight record/ }).click();
    await expect(page.getByText(`${state.mission}-F01`).first()).toBeVisible();
    await expect(page.getByRole('table').getByText('E2E morning canal run')).toBeVisible();
    state.flight = `${state.mission}-F01`;

    await page.goto(`/flights/${state.flight}/upload`);
    await page.locator('input[type=file]').setInputFiles(join(MEDIA_DIR, 'e2e-12s.mp4'));
    await page.getByRole('button', { name: /Upload 1 file/ }).click();
    await expect(page.getByText(/Upload completed|Accepted/i).first()).toBeVisible();
  });

  test('PHI analyses the video, plays it and reviews a finding', async ({ page }) => {
    const r = run();
    await uiLogin(page, r.phiUi);
    await page.goto(`/flights/${state.flight}/media`);
    await page.getByRole('button', { name: /flight|\.mp4/i }).first().click();
    await page.getByRole('link', { name: /Open video analysis/ }).click();
    await expect(page).toHaveURL(/\/media\/[0-9a-f-]+\/analysis$/);
    state.videoUrl = new URL(page.url()).pathname;

    await expect(page.getByText('Frames: Completed')).toBeVisible({ timeout: 90_000 }); // real ffmpeg, polled by the page
    await page.getByRole('button', { name: 'Analyze video' }).click();
    await expect(page.getByText(/Analysis started/)).toBeVisible();
    await expect(page.locator('.list .row').first()).toBeVisible({ timeout: 90_000 });

    // The browser plays the protected video through the short-lived playback URL.
    const video = page.locator('video');
    await expect(video).toHaveAttribute('src', /\/api\/v1\/media\/.+\/stream\?token=/);
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState), { timeout: 20_000 }).toBeGreaterThanOrEqual(1);

    await page.locator('.list .row').first().click();
    await page.getByLabel('Correct detection').check();
    await page.getByRole('button', { name: 'Save review' }).click();
    await expect(page.getByText('Review saved.')).toBeVisible();
    await expect(page.locator('.list .row').first()).toContainText('You: Correct detection');
  });

  test('PHI reviews a whole frame on the Human Review page; it stays reviewed after reload', async ({ page }) => {
    const r = run();
    await uiLogin(page, r.phiUi);
    await page.goto(`/flights/${state.flight}/review`);
    await expect(page.getByText(/\d+ \/ \d+/).first()).toBeVisible({ timeout: 30_000 });
    // Move to the first frame with no saved review at all (the video page already reviewed one finding as CORRECT).
    for (let i = 0; i < 6 && (await page.locator('.film .th.cur .pill').innerText()).trim() !== 'PENDING'; i++)
      await page.getByRole('button', { name: 'Next frame' }).click();
    await expect(page.locator('.film .th.cur .pill')).toHaveText('PENDING');
    const groups = await page.locator('fieldset').all();
    expect(groups.length).toBeGreaterThan(0);
    for (const g of groups) await g.getByLabel('False positive').check();
    await page.getByRole('button', { name: 'Save review' }).click();
    await expect(page.getByText(/Review saved\.|Saved\. Another reviewer/)).toBeVisible();
    const current = page.locator('.film .th.cur');
    await expect(current.locator('.pill')).toHaveText('REVIEWED');
    const label = await current.getAttribute('aria-label');
    await page.reload(); // server truth, not tab memory
    await expect(page.locator(`.film .th[aria-label*=", ${label!.split(', ')[1]}, "]`).first().locator('.pill')).toHaveText('REVIEWED', { timeout: 30_000 }); // name read from the card's label (no title since 24 Nov)
  });

  test('a conflicting SPHI review opens a dispute; the involved SPHI cannot resolve; another SPHI does', async ({ page }) => {
    const r = run(); const ctx = await api();
    // Owner's first finding = detection the PHI reviewed in the UI.
    const owner = await token(ctx, r.phiUi);
    const media = await (await ctx.get(`/api/v1/flights/${state.flight}/media`, { headers: bearer(owner) })).json();
    const jobs = await (await ctx.get(`/api/v1/media/${media[0].id}/ai-jobs`, { headers: bearer(owner) })).json();
    const reviews = await (await ctx.get(`/api/v1/ai-jobs/${jobs[0].id}/reviews`, { headers: bearer(owner) })).json();
    const reviewed = reviews.find((x: { versions: { isMine: boolean; isCurrent: boolean; verdict: string }[] }) =>
      x.versions.some(v => v.isMine && v.isCurrent && v.verdict === 'CORRECT'));
    expect(reviewed, 'the UI review was persisted').toBeTruthy();

    await uiLogin(page, r.sphi);
    await page.goto(state.videoUrl!);
    await page.locator('.list .row').first().click();
    await page.getByLabel('False positive').check();
    await page.getByRole('button', { name: 'Save review' }).click();
    await expect(page.getByText(/now a dispute for an SPHI/)).toBeVisible();
    await expect(page.locator('.list .row').first()).toContainText('Disputed');

    await page.goto('/sphi/work-center');
    await page.getByRole('button', { name: new RegExp(`${state.flight}.*Open`) }).click();
    await expect(page.getByText('another SPHI must resolve it')).toBeVisible();
    await expect(page.locator('#rr')).toHaveCount(0);
    await signOut(page);

    await uiLogin(page, r.sphi2);
    await page.goto('/sphi/work-center');
    await page.getByRole('button', { name: new RegExp(`${state.flight}.*Open`) }).click();
    await page.getByRole('group', { name: 'Outcome' }).getByLabel('Correct detection').check();
    await page.getByLabel(/Reason \(required/).fill('E2E: evidence checked');
    await page.getByRole('button', { name: 'Save resolution' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Resolution saved.')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Scrollable table' })).toContainText('E2E: evidence checked');

    await page.getByRole('link', { name: /Open video analysis/ }).click();
    await expect(page).toHaveURL(new RegExp(state.videoUrl!.replace(/[/]/g, '\\/') + '$'));

    // Persisted: the API agrees with what the UI showed.
    const after = await until(async () => {
      const list = await (await ctx.get(`/api/v1/ai-jobs/${jobs[0].id}/reviews`, { headers: bearer(owner) })).json();
      return list.find((x: { detectionId: number; dispute: { state: string } | null }) => x.detectionId === reviewed.detectionId && x.dispute?.state === 'Resolved');
    }, 10_000);
    expect(after.dispute.effectiveVerdict).toBe('CORRECT');
  });
});
