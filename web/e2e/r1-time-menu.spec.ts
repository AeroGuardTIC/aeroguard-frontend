import { expect, test } from '@playwright/test';
import { go, login } from './helpers';

// R1 / D6 (a): Sri Lanka time whatever the browser's time zone. Each block runs the browser in another zone (MOCK build, no backend).
for (const tz of ['America/New_York', 'Pacific/Kiritimati', 'Asia/Colombo']) {
  test.describe(`R1 time display, browser zone ${tz}`, () => {
    test.use({ timezoneId: tz, viewport: { width: 1440, height: 900 } });

    // 2026-12-03T18:30Z = 04 Dec 00:00 in Colombo; 3 Dec 13:30 in New York; 4 Dec 08:30 in Kiritimati.
    test('the login clock shows Sri Lanka time across the midnight rollover', async ({ page }) => {
      await page.clock.setFixedTime(new Date('2026-12-03T18:30:00Z'));
      await page.goto('/login');
      await expect(page.locator('.ver').filter({ hasText: '2026' })).toHaveText('04 Dec 2026, 00:00');
    });
    test('the header clock shows Sri Lanka time across the midnight rollover', async ({ page }) => {
      await page.clock.setFixedTime(new Date('2026-12-03T18:30:00Z'));
      await login(page, 'PHI');
      await expect(page.locator('.top .dt')).toHaveText('04 Dec 2026, 00:00');
    });

    test('a table time is Sri Lanka time, keeps the UTC value and shows UTC in a hover and keyboard tooltip', async ({ page }) => {
      await login(page, 'PHI'); await go(page, '/missions/AG-2026-017/activity');
      await expect(page.locator('main th').first()).toHaveText('When (Sri Lanka)');
      const t = page.locator('main td time').first(), tip = page.getByRole('tooltip');
      await expect(t).toHaveText('12 Nov 2026, 13:44');
      await expect(t).toHaveAttribute('datetime', '2026-11-12T08:14:00Z');
      await t.focus();
      await expect(tip).toHaveText('Sri Lanka 12 Nov 2026, 13:44 · UTC 12 Nov 2026, 08:14');
      await expect(t).toHaveAttribute('aria-describedby', await tip.getAttribute('id') ?? 'missing');
      await page.keyboard.press('Escape'); await expect(tip).toHaveCount(0);
      await page.locator('.top h1').hover(); await t.hover(); await expect(tip).toHaveText(/UTC 12 Nov 2026, 08:14$/);
    });

    test('the Last login KPI shows Sri Lanka time with UTC only in a hover and keyboard tooltip, and invents nothing', async ({ page }) => {
      await login(page, 'SA'); await go(page, '/admin/accounts/PHI-0002/status');
      const kpi = page.locator('ag-kpi', { hasText: 'Last login (Sri Lanka)' }), v = kpi.locator('strong'), tip = page.getByRole('tooltip');
      const setLastLogin = (x: string | null) => page.evaluate(x => { const c = (window as any).ng.getComponent(document.querySelector('app-account-status')); c.local.set({ ...c.acc(), lastLogin: x }); }, x);
      await expect(v, 'the mock fixture is date-only: shown as given, no tooltip').toHaveText('2026-11-11'); await expect(v).not.toHaveAttribute('tabindex');
      await setLastLogin('2026-12-03T18:30:00Z'); // controlled synthetic UTC instant; the shared mock fixtures are unchanged
      await expect(v).toHaveText('04 Dec 2026, 00:00'); await expect(kpi).not.toContainText('UTC');
      await v.focus();
      await expect(tip).toHaveText('Sri Lanka 04 Dec 2026, 00:00 · UTC 03 Dec 2026, 18:30');
      await expect(v).toHaveAttribute('aria-describedby', await tip.getAttribute('id') ?? 'missing');
      await page.keyboard.press('Escape'); await expect(tip).toHaveCount(0);
      await page.locator('.top h1').hover(); await v.hover(); await expect(tip).toHaveText(/UTC 03 Dec 2026, 18:30$/);
      await setLastLogin(null);
      await expect(v).toHaveText('Never'); await expect(v).not.toHaveAttribute('tabindex');
    });
  });
}

test.describe('R1 account menu', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test('keyboard: Enter opens, Tab reaches the items, Escape closes and returns focus, Tab moves on', async ({ page }) => {
    await login(page, 'PHI');
    const chip = page.locator('.chip'), menu = page.getByRole('menu', { name: 'Account' });
    await chip.focus(); await page.keyboard.press('Enter');
    await expect(menu).toBeVisible(); await expect(chip).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Tab'); await expect(page.getByRole('menuitem', { name: 'Profile & Security' })).toBeFocused();
    await page.keyboard.press('Tab'); await expect(page.getByRole('menuitem', { name: 'Sign out' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden(); await expect(chip).toBeFocused(); await expect(chip).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.closest('.usr') === null), 'Tab leaves the account area').toBe(true);
  });
  test('an outside click closes it; clicks inside the menu still work', async ({ page }) => {
    await login(page, 'PHI');
    const chip = page.locator('.chip'), menu = page.getByRole('menu', { name: 'Account' });
    await chip.click(); await expect(menu).toBeVisible();
    await page.locator('.drop .me').click(); await expect(menu, 'click on the identity card').toBeVisible();
    await page.locator('.top h1').click(); await expect(menu, 'click on the header title').toBeHidden();
    await chip.click(); await expect(menu).toBeVisible();
    await page.mouse.click(800, 700); await expect(menu, 'click on the page content').toBeHidden();
    await chip.click(); await chip.click(); await expect(menu, 'the chip still toggles').toBeHidden();
    await chip.click(); await page.getByRole('menuitem', { name: 'Profile & Security' }).click();
    await expect(page).toHaveURL(/\/profile$/); await expect(menu).toBeHidden();
  });
});
