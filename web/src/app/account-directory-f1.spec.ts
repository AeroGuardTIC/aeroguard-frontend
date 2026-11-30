import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import axe from 'axe-core';
import { of } from 'rxjs';
import { routes } from './app.routes';
import { AuthApi } from './core/auth.api';
import { DataApi } from './core/data.api';
import { AccountRow } from './core/models';
import { Directory } from './features/admin/directory';
import { MockAuthApi } from './mock/mock-auth';
import { MockDataApi } from './mock/mock-data';

/** F1 (Phase 02): test-local fixture with SA, SPHI and PHI rows. The shared mock data has no SA row and
 *  workflows.spec.ts expects its 5 rows unchanged, so the shared fixtures are not touched. Synthetic data only. */
const ROWS: AccountRow[] = [
  { uid: 'AG-000001', name: 'Synthetic Super Admin', email: 'sa@example.invalid', role: 'SA', status: 'ACTIVE', lastLogin: '2026-11-26', unit: null },
  { uid: 'AG-000002', name: 'Synthetic SPHI Active', email: 'sphi.a@example.invalid', role: 'SPHI', status: 'ACTIVE', lastLogin: '2026-11-25', unit: 'U1' },
  { uid: 'AG-000003', name: 'Synthetic SPHI Pending', email: 'sphi.p@example.invalid', role: 'SPHI', status: 'PENDING', lastLogin: null, unit: 'U2' },
  { uid: 'AG-000004', name: 'Synthetic PHI Active', email: 'phi.a@example.invalid', role: 'PHI', status: 'ACTIVE', lastLogin: '2026-11-24', unit: 'U1' },
  { uid: 'AG-000005', name: 'Synthetic PHI Pending', email: 'phi.p@example.invalid', role: 'PHI', status: 'PENDING', lastLogin: null, unit: 'U1' },
  { uid: 'AG-000006', name: 'Synthetic PHI Disabled', email: 'phi.d@example.invalid', role: 'PHI', status: 'DISABLED', lastLogin: '2026-10-01', unit: 'U2' },
];
class FixtureApi extends MockDataApi { override accountDirectory() { return of(ROWS); } }

async function render() {
  TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: AuthApi, useClass: MockAuthApi }, { provide: DataApi, useClass: FixtureApi }] });
  const f = TestBed.createComponent(Directory); f.detectChanges(); await f.whenStable(); f.detectChanges();
  const el = f.nativeElement as HTMLElement;
  return {
    f, c: f.componentInstance, el,
    chips: () => [...el.querySelectorAll<HTMLButtonElement>('[role="group"][aria-label="Filter by role"] button')],
    rows: () => [...el.querySelectorAll<HTMLTableRowElement>('tbody tr')].map(r => r.cells[0].textContent!.trim()),
    tag: () => el.querySelector('ag-panel .ptag')?.textContent?.trim(),
  };
}

describe('F1 account directory role filters', () => {
  it('AC1: exactly three chips (no SA chip), All Accounts pressed by default', async () => {
    const { chips } = await render();
    expect(chips().map(b => b.textContent!.trim())).toEqual(['All Accounts (6)', 'SPHI (2)', 'PHI (3)']);
    expect(chips().map(b => b.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false']);
    expect(chips().every(b => b.type === 'button')).toBe(true);
  });

  it('AC2: All shows every row including SA; SPHI and PHI show only their role; one chip pressed at a time', async () => {
    const { f, chips, rows } = await render();
    expect(rows()).toEqual(ROWS.map(r => r.uid));
    chips()[1].click(); f.detectChanges();
    expect(rows()).toEqual(['AG-000002', 'AG-000003']);
    expect(chips().map(b => b.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false']);
    chips()[2].click(); f.detectChanges();
    expect(rows()).toEqual(['AG-000004', 'AG-000005', 'AG-000006']);
    expect(chips().map(b => b.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'true']);
    chips()[0].click(); f.detectChanges();
    expect(rows()).toContain('AG-000001');
  });

  it('AC3 + AC4: role AND status AND search (case-insensitive), counts equal the rows each chip shows', async () => {
    const { f, c, chips, rows, tag } = await render();
    const matches = (r: AccountRow, role: string, status: string, q: string) =>
      (!role || r.role === role) && (!status || r.status === status) && [r.uid, r.name, r.email].some(x => x.toLowerCase().includes(q.toLowerCase()));
    let checked = 0;
    for (const status of ['', 'ACTIVE', 'PENDING', 'DISABLED'])
      for (const q of ['', 'PENDING', 'ag-000004', 'EXAMPLE.INVALID', 'sphi', 'no-such-account']) {
        c.status.set(status); c.query.set(q);
        const counts = ['', 'SPHI', 'PHI'].map(role => ROWS.filter(r => matches(r, role, status, q)).length);
        for (const role of ['', 'SPHI', 'PHI'] as const) {
          c.role.set(role); f.detectChanges();
          const want = ROWS.filter(r => matches(r, role, status, q)).map(r => r.uid);
          expect(c.shown().map(r => r.uid), `${role}/${status}/${q}`).toEqual(want);
          expect(rows(), `${role}/${status}/${q} rendered`).toEqual(want);
          expect(tag()).toBe(`${want.length} shown`);
          expect(chips().map(b => b.textContent!.trim())).toEqual([`All Accounts (${counts[0]})`, `SPHI (${counts[1]})`, `PHI (${counts[2]})`]);
          expect(c.count(role)).toBe(want.length);
          checked++;
        }
      }
    expect(checked).toBe(72);
  });

  it('AC5: SA rows show no Status or Reset link; PHI and SPHI rows keep both', async () => {
    const { el } = await render();
    const cells = [...el.querySelectorAll<HTMLTableRowElement>('tbody tr')].map(r => r.cells[6]);
    const sa = cells[0];
    expect(sa.querySelectorAll('a').length).toBe(0);
    // the label sits on the visible dash (role="img"): a .sr-only span here is absolutely positioned and widened the page at 375 px
    const dash = sa.querySelector('[role="img"]')!;
    expect(dash.textContent).toBe('—');
    expect(dash.getAttribute('aria-label')).toBe('No actions for Super Admin accounts');
    expect(sa.querySelector('.sr-only')).toBeNull();
    for (const [i, cell] of cells.slice(1).entries()) {
      const uid = ROWS[i + 1].uid;
      expect([...cell.querySelectorAll('a')].map(a => `${a.textContent} ${a.getAttribute('href')}`)).toEqual([`Status /admin/accounts/${uid}/status`, `Reset /admin/accounts/${uid}/reset`]);
    }
  });

  it('AC6: the directory with an SA row has no axe violations (jsdom; contrast is covered by the browser suite)', async () => {
    const { el } = await render();
    const r = await axe.run(el, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(r.violations.filter(v => ['serious', 'critical', 'moderate'].includes(v.impact ?? '')).map(v => v.id)).toEqual([]);
  });
});
