import { Page, expect, test } from '@playwright/test';
import { go, login } from './helpers';

/** Phase 02 responsive correction: with the real count widths (17 / 7 / 9, synthetic rows) the Status text and the search
 *  placeholder must not be cut. 768–959 px puts the Role chips on their own row; desktop (>= 960) and mobile (<= 767) unchanged. */
const ROWS = [{ uid: 'AG-000001', name: 'Synthetic Super Admin', email: 'sa@example.invalid', role: 'SA', status: 'ACTIVE', lastLogin: null, unit: null },
  ...Array.from({ length: 7 }, (_, i) => ({ uid: `AG-1${i}`, name: `Synthetic SPHI ${i}`, email: `sphi${i}@example.invalid`, role: 'SPHI', status: 'ACTIVE', lastLogin: null, unit: 'U1' })),
  ...Array.from({ length: 9 }, (_, i) => ({ uid: `AG-2${i}`, name: `Synthetic PHI ${i}`, email: `phi${i}@example.invalid`, role: 'PHI', status: 'ACTIVE', lastLogin: null, unit: 'U1' }))];

async function layout(page: Page, width: number) {
  await page.setViewportSize({ width, height: 900 }); await login(page, 'SA'); await go(page, '/admin/accounts');
  await page.evaluate(r => (window as any).ng.getComponent(document.querySelector('app-directory')).a.data.set(r), ROWS);
  await expect(page.getByRole('group', { name: 'Filter by role' }).getByRole('button')).toHaveText(['All Accounts (17)', 'SPHI (7)', 'PHI (9)']);
  return page.evaluate(() => {
    const cv = document.createElement('canvas').getContext('2d')!;
    const spare = (el: HTMLElement, text: string) => { const s = getComputedStyle(el); cv.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; return el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - cv.measureText(text).width; };
    const sel = document.querySelector('#s') as HTMLSelectElement, q = document.querySelector('#q') as HTMLInputElement, grp = document.querySelector('[aria-label="Filter by role"]')!;
    return {
      roleOwnRow: grp.getBoundingClientRect().top > sel.getBoundingClientRect().bottom,
      statusSpare: Math.min(...[...sel.options].map(o => spare(sel, o.text))), searchSpare: spare(q, q.placeholder),
      chipsClipped: [...grp.querySelectorAll('button')].filter(b => b.scrollWidth > b.clientWidth + 1).length,
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  });
}

for (const [width, ownRow] of [[375, true], [768, true], [820, true], [900, true], [960, false], [1024, false], [1440, false]] as const) {
  test(`${width}px: Status and search text fit, chips readable, Role ${ownRow ? 'on its own row' : 'beside Status'}`, async ({ page }) => {
    const r = await layout(page, width);
    expect(r.roleOwnRow).toBe(ownRow);
    expect(r.statusSpare).toBeGreaterThanOrEqual(0); expect(r.searchSpare).toBeGreaterThanOrEqual(0);
    expect(r.chipsClipped).toBe(0); expect(r.overflow).toBeLessThanOrEqual(1);
  });
}
