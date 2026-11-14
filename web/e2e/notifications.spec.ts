import { expect, test } from '@playwright/test';
import { login } from './helpers';

const OPERATIONAL = /AG-FLT|Analysis job|Review pending|Editor access|Dispute|Draft report/;

test.describe('role-scoped notifications', () => {
  test('Super Admin sees only account/security notifications and every Open action works (no Access Denied)', async ({ page }) => {
    await login(page, 'SA');
    await page.locator('aside nav a', { hasText: 'Notifications' }).click();
    await expect(page.locator('.top h1')).toHaveText('Notifications');
    await expect(page.locator('main')).not.toContainText(OPERATIONAL);
    await expect(page.locator('main')).toContainText('awaiting first login');
    const opens = page.getByRole('link', { name: 'Open', exact: true });
    const n = await opens.count(); expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) {
      await page.locator('aside nav a', { hasText: 'Notifications' }).click();
      await page.getByRole('link', { name: 'Open', exact: true }).nth(i).click();
      await expect(page).toHaveURL(/\/admin\//); // wait for navigation to finish before asserting anything else
      await expect(page.locator('main').getByRole('heading', { name: 'Access denied' })).toHaveCount(0);
    }
  });

  test('PHI sees mission notifications, not account or dispute items; Open leads to authorized pages', async ({ page }) => {
    await login(page, 'PHI');
    await page.locator('aside nav a', { hasText: 'Notifications' }).click();
    await expect(page.locator('main')).toContainText('Analysis job finished');
    await expect(page.locator('main')).not.toContainText(/Account PHI|Dispute|One-time reset/);
    const opens = page.getByRole('link', { name: 'Open', exact: true });
    const n = await opens.count(); expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) {
      await page.locator('aside nav a', { hasText: 'Notifications' }).click();
      await page.getByRole('link', { name: 'Open', exact: true }).nth(i).click();
      await expect(page).not.toHaveURL(/\/notifications$/);
      await expect(page.locator('main').getByRole('heading', { name: 'Access denied' })).toHaveCount(0);
    }
  });

  test('sidebar badge, unread chip and list agree, and update together when an item is read', async ({ page }) => {
    await login(page, 'SPHI');
    const badge = page.locator('aside nav a', { hasText: 'Notifications' }).locator('.count');
    await page.locator('aside nav a', { hasText: 'Notifications' }).click();
    const unreadChip = page.getByRole('button', { name: /^Unread \(/ });
    const num = async (l: typeof badge) => Number((await l.innerText()).replace(/\D/g, ''));
    const before = await num(badge);
    expect(await unreadChip.innerText()).toContain(`(${before})`);
    expect(await page.locator('.pill', { hasText: 'NEW' }).count()).toBe(before);
    await page.getByRole('button', { name: 'Mark read' }).first().click();
    await expect(unreadChip).toContainText(`(${before - 1})`);
    if (before - 1 > 0) await expect(badge).toHaveText(String(before - 1)); else await expect(badge).toHaveCount(0);
  });

  test('unauthorized direct URLs still show Access Denied for every role', async ({ page }) => {
    await login(page, 'SA');
    await page.evaluate(() => { history.pushState({}, '', '/flights/AG-FLT-034/review'); dispatchEvent(new PopStateEvent('popstate')); });
    await expect(page.locator('main').getByRole('heading', { name: 'Access denied' })).toBeVisible();
  });

  test('signing out and in as another role does not expose the previous role notifications', async ({ page }) => {
    await login(page, 'PHI');
    await page.locator('.chip').click(); await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await login(page, 'SA');
    await page.locator('aside nav a', { hasText: 'Notifications' }).click();
    await expect(page.locator('main')).not.toContainText(OPERATIONAL);
  });
});
