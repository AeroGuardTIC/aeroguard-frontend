import { Page, expect, test } from '@playwright/test';
import { go, login } from './helpers';
import { VIEWPORTS } from './screens';

/** Phase 02 UI polish on the Account Directory and the auth step indicator (mock build; synthetic data only). */
const axePath = require.resolve('axe-core');
const rowAnimations = (page: Page) => page.locator('tbody tr').evaluateAll(trs => trs.flatMap(tr => tr.getAnimations().filter(a => a instanceof CSSAnimation).map(a => `${(a as CSSAnimation).animationName} ${a.effect!.getTiming().duration}`)));
/** Runs an action inside the page, waits two frames (Angular renders, styles recalc) and samples the running row
 *  animations, all well within the 200 ms animation, so the check cannot miss it. */
const actThenSample = (page: Page, action: 'chip-1' | 'chip-2' | 'status-ACTIVE' | 'type-phi') => page.evaluate(async act => {
  if (act.startsWith('chip-')) (document.querySelectorAll('[aria-label="Filter by role"] button')[Number(act.slice(5))] as HTMLButtonElement).click();
  if (act === 'status-ACTIVE') { const s = document.querySelector('#s') as HTMLSelectElement; s.value = 'ACTIVE'; s.dispatchEvent(new Event('change')); }
  if (act === 'type-phi') { const q = document.querySelector('#q') as HTMLInputElement; for (const v of ['p', 'ph', 'phi', 'ph', 'p', '']) { q.value = v; q.dispatchEvent(new Event('input')); await new Promise(r => requestAnimationFrame(r)); } }
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  return [...document.querySelectorAll('tbody tr')].flatMap(tr => tr.getAnimations().filter(a => a instanceof CSSAnimation).map(a => `${(a as CSSAnimation).animationName} ${a.effect!.getTiming().duration}`));
}, action);
const chips = (page: Page) => page.getByRole('group', { name: 'Filter by role' }).getByRole('button');
const injectSa = (page: Page) => page.evaluate(() => { const c = (window as any).ng.getComponent(document.querySelector('app-directory')); c.a.data.set([{ uid: 'AG-SA-MOCK', name: 'Synthetic Super Admin', email: 'sa@example.invalid', role: 'SA', status: 'ACTIVE', lastLogin: null, unit: null }, ...c.a.data()]); });

test.describe('Account Directory polish (mock)', () => {
  test.use({ viewport: VIEWPORTS.desktop });

  test('chip hover and selection feedback use the motion tokens; focus ring unchanged', async ({ page }) => {
    await login(page, 'SA'); await go(page, '/admin/accounts');
    const sphi = chips(page).nth(1);
    expect(await sphi.evaluate(e => getComputedStyle(e).backgroundColor)).toBe('rgb(255, 255, 255)');
    await sphi.hover();
    await expect.poll(() => sphi.evaluate(e => getComputedStyle(e).backgroundColor)).toBe('rgb(231, 244, 236)');
    expect(await sphi.evaluate(e => getComputedStyle(e).transitionDuration)).toBe('0.16s, 0.16s, 0.16s, 0.16s, 0.14s');
    await page.locator('#s').focus(); await page.keyboard.press('Tab');
    const all = chips(page).nth(0); await expect(all).toBeFocused();
    expect(await all.evaluate(e => `${getComputedStyle(e).outlineStyle} ${getComputedStyle(e).outlineWidth}`)).toBe('solid 2px');
    expect(await all.evaluate(e => getComputedStyle(e).boxShadow)).not.toBe('none'); // selected chip is gently raised
  });

  test('rows animate in (200 ms) after a chip or status change, but not on first load or while typing', async ({ page }) => {
    await login(page, 'SA'); await go(page, '/admin/accounts');
    expect(await rowAnimations(page)).toEqual([]); // first load: no entry animation
    const anims = await actThenSample(page, 'chip-2'); // PHI: 4 rows
    expect(anims.length).toBe(4); expect(anims.every(a => /row-in 200$/.test(a))).toBe(true);
    expect(await actThenSample(page, 'type-phi')).toEqual([]); // rapid search typing: no motion per keystroke
    expect((await actThenSample(page, 'status-ACTIVE')).length).toBeGreaterThan(0);
    await expect(page.locator('tbody tr')).toHaveCount(2); // content is never delayed or hidden by the animation
  });

  test('"Role" caption lines up with the Status label; live count and empty state text', async ({ page }) => {
    await login(page, 'SA'); await go(page, '/admin/accounts');
    const top = (sel: string) => page.locator(sel).evaluate(e => e.getBoundingClientRect().top);
    expect(Math.abs((await top('app-directory .cap')) - (await top('label[for="s"]')))).toBeLessThanOrEqual(2);
    const live = page.locator('app-directory [aria-live="polite"]');
    await expect(live).toHaveText('5 accounts shown');
    await chips(page).nth(1).click(); await expect(live).toHaveText('1 account shown');
    await page.selectOption('#s', 'PENDING');
    await expect(page.locator('.empty-state')).toContainText('No accounts match the selected role, status or search.');
    await expect(live).toHaveText('0 accounts shown');
  });

  test('axe (with colour contrast) stays clean with an SA row, a hovered and a selected chip', async ({ page }) => {
    await login(page, 'SA'); await go(page, '/admin/accounts'); await injectSa(page);
    await expect(page.locator('.na')).toHaveCSS('color', 'rgb(82, 97, 88)');
    await chips(page).nth(2).click(); await chips(page).nth(1).hover(); await page.waitForTimeout(400);
    await page.addScriptTag({ path: axePath });
    const v = await page.evaluate(async () => (await (window as any).axe.run(document, { resultTypes: ['violations'] })).violations.filter((x: any) => ['serious', 'critical', 'moderate'].includes(x.impact)).map((x: any) => x.id));
    expect(v).toEqual([]);
  });
});

test.describe('reduced motion', () => {
  test.use({ viewport: VIEWPORTS.desktop, contextOptions: { reducedMotion: 'reduce' } });
  test('no row-entry animation and no press movement', async ({ page }) => {
    await login(page, 'SA'); await go(page, '/admin/accounts');
    expect(await actThenSample(page, 'chip-2')).toEqual([]);
    expect(await page.locator('tbody tr').first().evaluate(e => `${getComputedStyle(e).animationName} ${getComputedStyle(e).opacity}`)).toBe('none 1');
    expect(await chips(page).nth(1).evaluate(e => getComputedStyle(e).transitionDuration.split(', ').pop())).toBe('0s'); // press movement off (--ag-t-press: 0ms)
  });
});

test('375px: caption and chips with an SA row cause no horizontal scroll', async ({ page }) => {
  await page.setViewportSize(VIEWPORTS.mobile); await login(page, 'SA'); await go(page, '/admin/accounts'); await injectSa(page);
  await expect(page.locator('app-directory .cap')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
});

test('auth steps: completed marker is filled, and a step change transitions in 200 ms', async ({ page }) => {
  await page.goto('/first-login');
  const items = page.getByRole('list', { name: 'Progress' }).locator('li');
  await expect(items).toHaveCount(3);
  await expect(items.nth(0).locator('span')).toHaveCSS('background-color', 'rgb(22, 101, 52)');
  await expect(items.nth(0).locator('span')).toHaveCSS('color', 'rgb(255, 255, 255)');
  expect(await items.nth(1).evaluate(e => getComputedStyle(e, '::before').content)).toBe('none'); // N-11 still fixed
  const running = await page.evaluate(async () => {
    (window as any).ng.getComponent(document.querySelector('app-first-login')).done.set(true);
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    return [...document.querySelectorAll('ol[aria-label="Progress"] li, ol[aria-label="Progress"] li span')].flatMap(l => l.getAnimations().map(a => `${(a as CSSTransition).transitionProperty} ${a.effect!.getTiming().duration}`));
  });
  expect(running.length).toBeGreaterThan(0); expect(running.every(r => / 200$/.test(r))).toBe(true);
  await expect(items.nth(1).locator('span')).toHaveText('✓');
});
