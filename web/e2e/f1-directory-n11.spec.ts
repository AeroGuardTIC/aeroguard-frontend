import { expect, test } from '@playwright/test';
import { go, login } from './helpers';
import { VIEWPORTS } from './screens';

/** Phase 02 F1: Account Directory role chips (shared mock data: 1 SPHI + 4 PHI, no SA row) and N-11 auth step numbering. */
test.describe('F1 account directory role chips (mock)', () => {
  test('three chips, All Accounts pressed by default, faceted counts and combined filters', async ({ page }) => {
    await login(page, 'SA'); await go(page, '/admin/accounts');
    const chips = page.getByRole('group', { name: 'Filter by role' }).getByRole('button');
    const rows = page.locator('tbody tr'); const tag = page.locator('ag-panel .ptag');
    await expect(chips).toHaveText(['All Accounts (5)', 'SPHI (1)', 'PHI (4)']);
    await expect(chips.nth(0)).toHaveAttribute('aria-pressed', 'true'); await expect(chips.nth(1)).toHaveAttribute('aria-pressed', 'false'); await expect(chips.nth(2)).toHaveAttribute('aria-pressed', 'false');
    await expect(rows).toHaveCount(5); await expect(tag).toHaveText('5 shown');

    await chips.nth(1).click();
    await expect(chips.nth(1)).toHaveAttribute('aria-pressed', 'true'); await expect(chips.nth(0)).toHaveAttribute('aria-pressed', 'false');
    await expect(rows.locator('td:nth-child(4)')).toHaveText(['SPHI']); await expect(tag).toHaveText('1 shown');

    await chips.nth(2).click(); await page.selectOption('#s', 'PENDING');
    await expect(chips).toHaveText(['All Accounts (1)', 'SPHI (0)', 'PHI (1)']);
    await expect(rows.locator('td:first-child')).toHaveText(['PHI-0003']); await expect(tag).toHaveText('1 shown');

    await page.selectOption('#s', ''); await page.locator('#q').fill('demo phi t');
    await expect(chips).toHaveText(['All Accounts (2)', 'SPHI (0)', 'PHI (2)']);
    await expect(rows.locator('td:first-child')).toHaveText(['PHI-0002', 'PHI-0003']);
  });

  test('chips work by keyboard with a visible focus ring; PHI Status link still opens the status page', async ({ page }) => {
    await login(page, 'SA'); await go(page, '/admin/accounts');
    await page.locator('#s').focus(); await page.keyboard.press('Tab');
    const all = page.getByRole('button', { name: /^All Accounts/ }); await expect(all).toBeFocused();
    expect(await all.evaluate(e => `${getComputedStyle(e).outlineStyle} ${getComputedStyle(e).outlineWidth}`)).toMatch(/solid 2px/);
    await page.keyboard.press('Tab'); await page.keyboard.press('Space');
    await expect(page.getByRole('button', { name: /^SPHI/ })).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Tab'); await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: /^PHI/ })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('row', { name: /PHI-0002/ }).getByRole('link', { name: 'Status' }).click();
    await expect(page).toHaveURL(/\/admin\/accounts\/PHI-0002\/status$/);
  });

  test('375px: chips may wrap, stay inside the panel, and the page has no horizontal scroll', async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.mobile); await login(page, 'SA'); await go(page, '/admin/accounts');
    const group = page.getByRole('group', { name: 'Filter by role' });
    expect(await group.evaluate(e => getComputedStyle(e).flexWrap)).toBe('wrap');
    const inside = await group.evaluate(g => { const gr = g.getBoundingClientRect(); return [...g.children].every(c => { const r = c.getBoundingClientRect(); return r.left >= gr.left - 1 && r.right <= gr.right + 1 && r.height >= 36; }); });
    expect(inside).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    // a synthetic SA row (rendered component only; dev build) must not widen the page either: its Actions cell is off-screen at 375px
    await page.evaluate(() => { const c = (window as any).ng.getComponent(document.querySelector('app-directory')); c.a.data.set([{ uid: 'AG-SA-MOCK', name: 'Synthetic Super Admin', email: 'sa@example.invalid', role: 'SA', status: 'ACTIVE', lastLogin: null, unit: null }, ...c.a.data()]); });
    await expect(page.getByRole('img', { name: 'No actions for Super Admin accounts' })).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  });
});

/** N-11: the auth step list shows each number once (no global `.steps` counter in front of the component's own marker). */
const N11: Record<string, string[]> = { '/recovery': ['1', '2', '3'], '/first-login': ['✓', '2', '3'], '/verify-email': ['✓', '2', '3'], '/activate': ['1', '2', '3'] };
for (const [url, markers] of Object.entries(N11)) {
  test(`N-11: ${url} shows each step marker once`, async ({ page }) => {
    await page.goto(url);
    const items = page.getByRole('list', { name: 'Progress' }).locator('li');
    await expect(items).toHaveCount(3);
    const got = await items.evaluateAll(ls => ls.map(l => ({ before: getComputedStyle(l, '::before').content, marker: l.querySelector('span')!.textContent!.trim(), text: l.textContent!.trim() })));
    expect(got.map(g => g.before)).toEqual(['none', 'none', 'none']);
    expect(got.map(g => g.marker)).toEqual(markers);
    for (const [i, g] of got.entries()) expect(g.text.startsWith(markers[i] + markers[i])).toBe(false);
  });
}
