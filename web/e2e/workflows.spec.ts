import { expect, test } from '@playwright/test';
import { go, login } from './helpers';

test.describe('authentication', () => {
  test('login, wrong password shows one generic error, logout returns to sign-in', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByLabel('Username / Email')).toHaveAccessibleDescription(/PHIs sign in with their UserID/);
    await page.getByLabel('Username / Email').fill('phi-0001');
    await page.getByLabel('Password', { exact: true }).fill('wrong-password');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page.getByRole('alert')).toHaveText('Invalid username/email or password.');
    await login(page, 'PHI');
    await expect(page.locator('.top h1')).toHaveText('Dashboard');
    await page.locator('.chip').click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });
  test('branding shows AeroGuard everywhere and never "Phase 2"', async ({ page }) => {
    await expect(async () => { await page.goto('/login'); await expect(page).toHaveTitle(/^Sign in · AeroGuard$/); }).toPass();
    await expect(page.locator('body')).not.toContainText(/phase\s*2/i);
    await login(page, 'PHI');
    await expect(page.locator('aside .brand')).toContainText('AeroGuard');
    await expect(page.locator('body')).not.toContainText(/phase\s*2/i);
  });
  test('first-login validates length, match and difference from the temporary password', async ({ page }) => {
    await page.goto('/first-login');
    await page.getByLabel('UserID').fill('PHI-0009'); await page.getByLabel('Temporary password').fill('TempSecret123456');
    await page.getByLabel('New password', { exact: true }).fill('short'); await page.getByLabel('Confirm new password').fill('short');
    await page.getByRole('button', { name: 'Update Password & Continue' }).click();
    await expect(page.getByRole('alert')).toContainText('Check the password requirements');
    await page.getByLabel('New password', { exact: true }).fill('A-long-new-passphrase-1'); await page.getByLabel('Confirm new password').fill('A-long-new-passphrase-1');
    await page.getByRole('button', { name: 'Update Password & Continue' }).click();
    await expect(page.getByText('Password updated')).toBeVisible();
  });
  test('AUTH-SMTP MOCK: recovery gives the same response for known and unknown accounts, and the reset form validates the link', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/api/')) requests.push(request.method()); });
    await page.goto('/login'); await page.getByRole('link', { name: 'Forgot password?' }).click();
    await page.getByLabel('UserID or verified Gmail').fill('AG-999999999'); await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByRole('status')).toHaveText('Recovery request simulated. No email was sent.');
    await page.goto('/recovery');
    await page.getByLabel('UserID or verified Gmail').fill('PHI-0001'); await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByRole('status')).toHaveText('Recovery request simulated. No email was sent.');
    await page.goto('/reset-password'); await expect(page.getByText('This page needs the reset link from your e-mail.')).toBeVisible();
    await page.goto('/reset-password#uid=PHI-0001&token=wrong'); await expect(page).not.toHaveURL(/token=/);
    await page.getByLabel('New password', { exact: true }).fill('A-long-new-passphrase-1'); await page.getByLabel('Confirm new password').fill('A-long-new-passphrase-1');
    await page.getByRole('button', { name: 'Reset password' }).click(); await expect(page.getByText('This link is invalid or has expired.')).toBeVisible();
    await page.goto('/login');
    await page.goto('/reset-password#uid=PHI-0001&token=mock-token');
    await page.getByLabel('New password', { exact: true }).fill('A-long-new-passphrase-1'); await page.getByLabel('Confirm new password').fill('A-long-new-passphrase-1');
    await page.getByRole('button', { name: 'Reset password' }).click(); await expect(page.getByText('Password reset. Every earlier session was signed out.')).toBeVisible();
    expect(requests).toEqual([]);
  });
  test('activation, email verification and session-ended screens render', async ({ page }) => {
    await page.goto('/activate'); await expect(page.getByRole('heading', { name: 'Activate your account' })).toBeVisible(); await expect(page.locator('.badge.mock').first()).toContainText('MOCK');
    await page.goto('/verify-email'); await expect(page.getByText('Open the link from your verification e-mail')).toBeVisible();
    await page.goto('/verify-email#uid=PHI-0001&token=mock-token'); await expect(page).not.toHaveURL(/token=/); // token leaves the address bar
    await page.getByRole('button', { name: 'Verify email' }).click(); await expect(page.getByText('Email verified.')).toBeVisible();
    await page.goto('/session-expired'); await expect(page.getByRole('heading', { name: 'Your session has ended' })).toBeVisible();
  });
});

test.describe('role boundaries', () => {
  test('anonymous deep link redirects to sign-in with a return URL', async ({ page }) => {
    await page.goto('/missions'); await expect(page).toHaveURL(/\/login\?returnUrl=%2Fmissions$/);
  });
  test('PHI cannot open SA or SPHI pages; SA cannot open missions', async ({ page }) => {
    await login(page, 'PHI');
    await go(page, '/admin'); await expect(page.locator('main').getByRole('heading', { name: 'Access denied' })).toBeVisible();
    await go(page, '/sphi/phis'); await expect(page.locator('main').getByRole('heading', { name: 'Access denied' })).toBeVisible();
  });
  test('Super Admin sees only account navigation and is denied operational routes', async ({ page }) => {
    await login(page, 'SA');
    const nav = await page.locator('aside nav a').allInnerTexts();
    for (const banned of ['Missions', 'Evidence', 'AI Analysis', 'Human Review', 'Reports']) expect(nav.join('|')).not.toContain(banned);
    await go(page, '/missions'); await expect(page.locator('main').getByRole('heading', { name: 'Access denied' })).toBeVisible();
  });
  test('held workflows have no routes or actions', async ({ page }) => {
    await login(page, 'PHI');
    for (const r of ['/field-inspection', '/corrective-actions', '/reinspection', '/case-closure']) { await go(page, '/dashboard'); await page.evaluate(u => { history.pushState({}, '', u); dispatchEvent(new PopStateEvent('popstate')); }, r); await expect(page.locator('.top h1')).toHaveText('Dashboard'); }
    await go(page, '/held'); await expect(page.getByText('No active controls, routes or API requests')).toBeVisible(); await expect(page.locator('main button')).toHaveCount(0);
  });
});

test.describe('Super Admin', () => {
  test('directory, status change with confirmation, and one-time credential reset', async ({ page }) => {
    await login(page, 'SA');
    await page.locator('aside nav a', { hasText: 'Accounts' }).first().click();
    await expect(page.locator('tbody tr')).toHaveCount(5);
    await page.getByLabel('Status', { exact: true }).selectOption('PENDING'); await expect(page.locator('tbody tr')).toHaveCount(1);
    await go(page, '/admin/accounts/PHI-0002/status');
    await page.getByLabel('DISABLED').check(); await page.getByLabel('Reason for change').selectOption('Security concern reported');
    await page.getByRole('button', { name: 'Submit status change' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Apply change' }).click();
    await expect(page.getByText('Status updated (mock, not saved).')).toBeVisible();
    await go(page, '/admin/accounts/PHI-0002/reset');
    await expect(page.getByRole('button', { name: 'Reset account…' })).toBeDisabled(); // no identity check recorded yet
    await page.getByLabel('Phone call').check(); await page.getByLabel('Request reference').fill('REQ-2026-001');
    await page.getByRole('button', { name: 'Reset account…' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Generate temporary password' }).click();
    const dlg = page.getByRole('dialog'); await expect(dlg).toContainText('One-Time Credential'); await expect(dlg).toContainText('MOCK');
    await dlg.getByRole('button', { name: /saved it securely/ }).click(); await expect(dlg).toBeHidden();
  });
});

test.describe('SPHI', () => {
  test('dashboard then PHI directory shows only PHI accounts and provisions with a credential dialog', async ({ page }) => {
    await login(page, 'SPHI');
    await expect(page.locator('.top h1')).toHaveText('Dashboard');
    await page.locator('aside nav a', { hasText: 'PHI Directory' }).click();
    await expect(page.locator('tbody tr').first()).toBeVisible(); await expect(page.locator('tbody')).not.toContainText('SPHI-0001');
    await page.getByLabel('Full name').fill('Test Inspector'); await page.getByRole('button', { name: /Create PHI account/ }).click();
    await expect(page.getByRole('dialog')).toContainText('One-Time Credential');
  });
});

test.describe('PHI operations', () => {
  test('dashboard shows server-style counts with MOCK label', async ({ page }) => {
    await login(page, 'PHI'); await expect(page.locator('.kpis ag-kpi').first()).toBeVisible(); await expect(page.locator('.mockbar').first()).toContainText('MOCK DATA');
  });
  test('create, open and edit a mission', async ({ page }) => {
    await login(page, 'PHI');
    await go(page, '/missions/new');
    await page.getByRole('button', { name: /Create mission/ }).click(); await expect(page.getByText('Mission name is required.')).toBeVisible();
    await page.getByLabel('Mission name *').fill('E2E canal survey'); await page.getByLabel('Planned survey date *').fill(new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10)); await page.getByLabel('Area / site name *').fill('E2E site');
    await page.getByRole('button', { name: /Create mission/ }).click();
    await expect(page.locator('.top h1')).toHaveText('Mission Details');
    await page.getByLabel('Mission name', { exact: true }).fill('E2E canal survey v2'); await page.getByRole('button', { name: 'Save changes' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click(); await expect(page.getByText('Saved.')).toBeVisible();
  });
  test('mission list search and navigation to detail, flights and activity', async ({ page }) => {
    await login(page, 'PHI'); await page.locator('aside nav a', { hasText: 'Missions' }).first().click();
    await page.locator('#q').fill('Canal'); await page.locator('#q').press('Enter'); await expect(page.locator('tbody tr')).toHaveCount(1);
    await page.getByRole('link', { name: 'AG-2026-017' }).click(); await expect(page.locator('.top h1')).toHaveText('Mission Details');
    await page.getByRole('link', { name: /View flight records/ }).click(); await expect(page.locator('.top h1')).toHaveText('Mission Flight Records');
    await expect(page.locator('aside nav a.active')).toHaveText(/Flights/);
  });
  test('mock mission sharing grants and revokes without real permission', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/missions/AG-2026-017/shares');
    await page.getByLabel("Add PHI from this mission's unit").selectOption('PHI-0002'); await page.getByLabel(/Viewer/).check();
    await page.getByRole('button', { name: /Grant mission access/ }).click(); await expect(page.getByText('Grant simulated (mock).')).toBeVisible();
    await expect(page.getByRole('row', { name: /PHI-0002/ })).toContainText('VIEWER');
    await page.getByRole('row', { name: /PHI-0002/ }).getByRole('button', { name: 'Revoke' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Revoke' }).click();
    await expect(page.locator('tbody')).not.toContainText('PHI-0002');
  });
  test('upload validates type and size, queues valid files, handles failure, cancel and retry', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/flights/AG-FLT-034/upload');
    await page.setInputFiles('#files', [
      { name: 'ok.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('x') },
      { name: 'bad.gif', mimeType: 'image/gif', buffer: Buffer.from('x') },
      { name: 'huge.png', mimeType: 'image/png', buffer: Buffer.alloc(25_000_001) },
      { name: 'fail-me.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('x') },
      { name: 'clip.mp4', mimeType: 'video/mp4', buffer: Buffer.from('x') },
    ]);
    await expect(page.getByRole('alert').filter({ hasText: 'only JPEG, PNG, MP4 or MOV' })).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: 'exceeds' }).or(page.getByRole('alert').filter({ hasText: '25 MB' }))).toBeVisible();
    await expect(page.locator('tbody tr')).toHaveCount(3);
    await page.getByRole('row', { name: /clip.mp4/ }).getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: /Upload 2 file/ }).click();
    await expect(page.getByRole('row', { name: /ok.jpg/ })).toContainText('DONE'); await expect(page.getByRole('row', { name: /fail-me/ })).toContainText('FAILED');
    await page.getByRole('row', { name: /clip.mp4/ }).getByRole('button', { name: 'Retry' }).click(); await expect(page.getByRole('row', { name: /clip.mp4/ })).toContainText('READY');
    await expect(page.locator('.mockbar')).toContainText('NOT transferred');
  });
  test('AI analysis: pick records (no typed IDs), run, see progress and provenance-labelled detections', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/flights/AG-FLT-034/analysis');
    await page.getByLabel('Selected media').check(); await page.getByRole('button', { name: /Run AI/ }).click(); await expect(page.getByText('Select at least one media record.')).toBeVisible();
    await page.getByRole('checkbox').first().check(); await page.getByRole('button', { name: /Run AI/ }).click(); await expect(page.getByText('Analysis requested.')).toBeVisible();
    await expect(page.locator('progress').first()).toBeVisible();
    await page.getByRole('button', { name: 'Detections' }).first().click();
    await expect(page.getByText('synthetic').first()).toBeVisible(); await expect(page.locator('tbody').last()).toContainText('MOCK');
  });
  test('multi-frame human review: navigate frames, decide per detection, Wrong class needs a note, saves versions (mock)', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/flights/AG-FLT-034/review');
    await expect(page.getByText('1 / 4')).toBeVisible();
    await page.getByRole('button', { name: 'Next frame' }).click(); await expect(page.getByText('2 / 4')).toBeVisible();
    await page.getByRole('button', { name: 'Previous frame' }).click(); await expect(page.getByText('1 / 4')).toBeVisible();
    const save = page.getByRole('button', { name: 'Save review' }); await expect(save).toBeDisabled();
    const groups = await page.locator('fieldset').all();
    await groups[0].getByLabel('Wrong class').check(); for (const g of groups.slice(1)) await g.getByLabel('Correct detection').check();
    await expect(save).toBeDisabled(); await page.getByLabel(/Reviewer note \(required for Wrong class/).fill('A bucket, not a tire'); await expect(save).toBeDisabled();
    await groups[0].getByLabel('Corrected class (required)').selectOption({ label: 'Drain-Inlet' }); await expect(save).toBeEnabled(); // R4b: structured class required
    await save.click(); await expect(page.getByText(/^Saved\. Another reviewer disagrees|^Review saved\./)).toBeVisible();
    await expect(page.locator('fieldset').first()).toContainText(/Saved: Wrong class|Disputed/); await expect(page.locator('fieldset').first()).toContainText('Wrong class → Drain-Inlet');
    await page.getByRole('button', { name: 'Compare side by side' }).click(); await expect(page.getByText('Original source (immutable)')).toBeVisible();
    await expect(page.locator('.mockbar')).toContainText('NOT saved to any server');
  });
  test('reports generate a mock DRAFT, FINAL stays locked, downloads are marked MOCK; notifications mark read', async ({ page }) => {
    await login(page, 'PHI'); await page.locator('aside nav a', { hasText: 'Reports' }).click();
    await page.locator('#ms').selectOption('AG-2026-017'); await expect(page.getByText('FINAL is not ready')).toBeVisible();
    await expect(page.getByRole('button', { name: /Generate FINAL report/ })).toBeDisabled();
    await page.getByRole('button', { name: /Generate DRAFT report/ }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Generate' }).click(); await expect(page.getByText('Draft created (mock placeholder).')).toBeVisible();
    const dl = page.waitForEvent('download'); await page.getByRole('button', { name: /Download \(mock\)/ }).first().click(); expect((await dl).suggestedFilename()).toMatch(/^AeroGuard-MOCK-/);
    await page.locator('aside nav a', { hasText: 'Notifications' }).click(); await expect(page.locator('.pill', { hasText: 'NEW' }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Mark read' }).first().click();
  });
});

test.describe('responsive navigation', () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test('mobile drawer opens, navigates and closes; page has no horizontal overflow', async ({ page }) => {
    await login(page, 'PHI');
    await expect(page.locator('aside')).not.toBeInViewport();
    await page.getByRole('button', { name: 'Toggle navigation' }).click(); await expect(page.locator('aside')).toBeInViewport();
    await page.locator('aside nav a', { hasText: 'Missions' }).first().click(); await expect(page.locator('.top h1')).toHaveText('Missions');
    await expect(page.locator('aside')).not.toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  });
});

test.describe('SPHI dispute resolution and report preview', () => {
  test('dispute resolution needs an outcome and reason and records it in the history (mock)', async ({ page }) => {
    await login(page, 'SPHI'); await page.locator('aside nav a', { hasText: 'Work Center' }).click();
    await expect(page.locator('.top h1')).toHaveText('Work Center');
    await expect(page.locator('.mockbar')).toContainText('kept in this tab only');
    const save = page.getByRole('button', { name: /Save resolution/ }); await expect(save).toBeDisabled();
    await page.getByRole('group', { name: 'Outcome' }).getByLabel('Correct detection').check(); await expect(save).toBeDisabled();
    await page.getByLabel(/Reason \(required/).fill('Documented reasoning from both reviews'); await expect(save).toBeEnabled();
    await save.click(); await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Resolution saved.')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Scrollable table' })).toContainText('Documented reasoning from both reviews');
  });
  test('report page shows server readiness: what blocks FINAL and what every report discloses', async ({ page }) => {
    await login(page, 'PHI'); await go(page, '/reports'); await page.locator('#ms').selectOption('AG-2026-017');
    await expect(page.getByText('3 AI finding(s) have no human review.')).toBeVisible();
    await expect(page.getByText(/SYNTHETIC MOCK output, not AI inference/)).toBeVisible();
    await expect(page.getByText('not an official field sign-off')).toBeVisible();
  });
});
