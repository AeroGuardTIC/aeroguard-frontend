import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { routes } from './app.routes';
import { AuthApi } from './core/auth.api';
import { DataApi } from './core/data.api';
import { AccountRow } from './core/models';
import { Directory } from './features/admin/directory';
import { MockAuthApi } from './mock/mock-auth';
import { MockDataApi } from './mock/mock-data';

/** Phase 02 UI polish (P1-1, P1-2, P1-4, P1-5, P2-7). Test-local synthetic fixture; shared mock data untouched.
 *  The F1 behaviour tests (account-directory-f1.spec.ts) stay unchanged and must keep passing. */
const ROWS: AccountRow[] = [
  { uid: 'AG-000001', name: 'Synthetic Super Admin', email: 'sa@example.invalid', role: 'SA', status: 'ACTIVE', lastLogin: '2026-11-26', unit: null },
  { uid: 'AG-000002', name: 'Synthetic SPHI Active', email: 'sphi.a@example.invalid', role: 'SPHI', status: 'ACTIVE', lastLogin: '2026-11-25', unit: 'U1' },
  { uid: 'AG-000004', name: 'Synthetic PHI Active', email: 'phi.a@example.invalid', role: 'PHI', status: 'ACTIVE', lastLogin: '2026-11-24', unit: 'U1' },
  { uid: 'AG-000005', name: 'Synthetic PHI Pending', email: 'phi.p@example.invalid', role: 'PHI', status: 'PENDING', lastLogin: null, unit: 'U1' },
];
let data: AccountRow[] = ROWS;
class FixtureApi extends MockDataApi { override accountDirectory() { return of(data); } }

async function render(rows = ROWS) {
  data = rows;
  TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: AuthApi, useClass: MockAuthApi }, { provide: DataApi, useClass: FixtureApi }] });
  const f = TestBed.createComponent(Directory); f.detectChanges(); await f.whenStable(); f.detectChanges();
  const el = f.nativeElement as HTMLElement;
  return { f, c: f.componentInstance, el, chips: () => [...el.querySelectorAll<HTMLButtonElement>('[aria-label="Filter by role"] button')], live: () => el.querySelector('[aria-live="polite"]')!.textContent!.trim() };
}

describe('Account Directory UI polish', () => {
  it('P1-4: a visible "Role" caption, hidden from screen readers; the group keeps its accessible name', async () => {
    const { el } = await render();
    const cap = el.querySelector('.toolbar .cap')!;
    expect(cap.textContent!.trim()).toBe('Role');
    expect(cap.getAttribute('aria-hidden')).toBe('true');
    expect(el.querySelector('[role="group"]')!.getAttribute('aria-label')).toBe('Filter by role');
  });

  it('P1-3: the count sits in its own span while the chip text stays "Label (n)"', async () => {
    const { chips } = await render();
    expect(chips().map(b => b.textContent!.trim())).toEqual(['All Accounts (4)', 'SPHI (1)', 'PHI (2)']);
    expect(chips().map(b => b.querySelector('.ct')!.textContent)).toEqual(['(4)', '(1)', '(2)']);
  });

  it('P2-7: the polite live region announces the shown count (singular and plural)', async () => {
    const { f, chips, live } = await render();
    expect(live()).toBe('4 accounts shown');
    chips()[1].click(); f.detectChanges(); expect(live()).toBe('1 account shown');
    chips()[2].click(); f.detectChanges(); expect(live()).toBe('2 accounts shown');
  });

  it('P1-1: the empty state names the filters when they cause it, and keeps the default text otherwise', async () => {
    const { f, c, el } = await render();
    c.role.set('SPHI'); c.status.set('PENDING'); f.detectChanges();
    expect(el.querySelector('.empty-state')!.textContent).toContain('No accounts match the selected role, status or search.');
    c.role.set(''); c.status.set(''); c.query.set('no-such-account'); f.detectChanges();
    expect(el.querySelector('.empty-state')!.textContent).toContain('No accounts match the selected role, status or search.');
    TestBed.resetTestingModule();
    const empty = await render([]);
    expect(empty.el.querySelector('.empty-state')!.textContent).toContain('No records are available in your scope.');
  });

  it('P1-2: row entry is switched on by chip and status changes and off while typing a search', async () => {
    const { f, c, el, chips } = await render();
    const table = () => el.querySelector('table')!;
    expect(table().classList.contains('fx')).toBe(false); // first load: no entry animation
    chips()[1].click(); f.detectChanges(); expect(table().classList.contains('fx')).toBe(true);
    const q = el.querySelector<HTMLInputElement>('#q')!; q.value = 'phi'; q.dispatchEvent(new Event('input')); f.detectChanges();
    expect(c.fx()).toBe(false); expect(table().classList.contains('fx')).toBe(false);
    const s = el.querySelector<HTMLSelectElement>('#s')!; s.value = 'ACTIVE'; s.dispatchEvent(new Event('change')); f.detectChanges();
    expect(c.fx()).toBe(true);
  });

  it('P1-5: the SA dash is muted and keeps its accessible label', async () => {
    const { el } = await render();
    const dash = el.querySelector<HTMLTableRowElement>('tbody tr')!.cells[6].querySelector('[role="img"]')!;
    expect(dash.classList.contains('na')).toBe(true);
    expect(dash.getAttribute('aria-label')).toBe('No actions for Super Admin accounts');
  });
});
