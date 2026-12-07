import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { DataApi } from './core/data.api';
import { OrgUnit } from './core/models';
import { SaAccounts, singleUnit } from './features/admin/accounts';

/** R7 (DEC-B2): the SA's Create SPHI form offers the server's organization units instead of a free-text code. */
function open(units: () => ReturnType<DataApi['orgUnits']>) {
  const created: string[] = [];
  const api = { isMock: false, orgUnits: units, createSphi: (_n: string, _e: string, unit: string) => { created.push(unit); return of({ publicUid: 'AG-1', roleKey: 'SPH', temporaryPassword: 'x' }); } };
  TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: DataApi, useValue: api }] });
  const f = TestBed.createComponent(SaAccounts);
  f.detectChanges();
  return { f, el: f.nativeElement as HTMLElement, created };
}
const fill = (f: ReturnType<typeof open>['f']) => { const c = f.componentInstance.sphi.controls; c.fullName.setValue('New SPHI'); c.email.setValue('new@example.org'); };
const two: OrgUnit[] = [{ code: 'MOH-A', name: 'Unit A' }, { code: 'MOH-B', name: 'Unit B' }];

describe('R7 organization unit selection (SA Create SPHI)', () => {
  it('singleUnit pre-fills only when exactly one unit exists', () => {
    expect(singleUnit([])).toBe('');
    expect(singleUnit([two[0]])).toBe('MOH-A');
    expect(singleUnit(two)).toBe('');
    expect(singleUnit(null)).toBe('');
  });

  it('zero units: the form is blocked with the maintainer message', () => {
    const { el } = open(() => of([]));
    expect(el.textContent).toContain('No organization unit is configured; contact the system maintainer.');
    expect(el.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true);
    expect(el.querySelector('#ou')).toBeNull();
  });

  it('one unit: shown read-only, pre-filled, and sent on create (and again after the form resets)', () => {
    const { f, el, created } = open(() => of([two[0]]));
    expect(el.querySelector('.unit')?.textContent).toContain('MOH-A');
    expect(el.querySelector('#ou')).toBeNull(); // nothing to choose
    fill(f); f.componentInstance.create();
    expect(created).toEqual(['MOH-A']);
    expect(f.componentInstance.sphi.controls.unit.value).toBe('MOH-A');
  });

  it('several units: a select with every unit and no pre-selection; the chosen code is sent', () => {
    const { f, el, created } = open(() => of(two));
    const sel = el.querySelector<HTMLSelectElement>('select#ou')!;
    expect([...sel.options].map(o => o.value)).toEqual(['', 'MOH-A', 'MOH-B']);
    expect(f.componentInstance.sphi.controls.unit.value).toBe('');
    fill(f); f.componentInstance.create();
    expect(created).toEqual([]); // unit required
    f.componentInstance.sphi.controls.unit.setValue('MOH-B'); f.componentInstance.create();
    expect(created).toEqual(['MOH-B']);
  });

  it('list unavailable (e.g. an older backend): no free-text field, Create disabled, Retry re-fetches', () => {
    let calls = 0;
    const { f, el } = open(() => (++calls === 1 ? throwError(() => ({ status: 404 })) : of(two)));
    expect(el.querySelector('#ou')).toBeNull();
    expect(el.textContent).toContain('The organization unit list could not be loaded');
    expect(el.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true);
    [...el.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent?.trim() === 'Retry')!.click();
    f.detectChanges();
    expect(calls).toBe(2);
    expect(el.querySelector('select#ou')).not.toBeNull();
    expect(el.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(false);
  });

  it('stale units from an earlier load do not enable Create while a reload runs or after it fails; recovery works', () => {
    let calls = 0; const reload = new Subject<OrgUnit[]>();
    const { f, el, created } = open(() => (++calls === 1 || calls === 3 ? of(two) : reload));
    const c = f.componentInstance; const submit = () => el.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    fill(f); c.sphi.controls.unit.setValue('MOH-A'); f.detectChanges();
    expect(submit().disabled).toBe(false);

    c.units.retry(); f.detectChanges(); // reloading; old data still in memory
    expect(c.units.data()).toEqual(two);
    expect(submit().disabled).toBe(true);
    c.create();
    expect(created).toEqual([]);

    reload.error({ status: 500 }); f.detectChanges(); // failed; old data still in memory
    expect(c.units.data()).toEqual(two);
    expect(submit().disabled).toBe(true);
    c.create();
    expect(created).toEqual([]);

    c.units.retry(); f.detectChanges(); // successful reload
    expect(submit().disabled).toBe(false);
    fill(f); c.sphi.controls.unit.setValue('MOH-B'); c.create();
    expect(created).toEqual(['MOH-B']);
  });

  it('while loading, Create is disabled', () => {
    const { el } = open(() => new Subject<OrgUnit[]>());
    expect(el.textContent).toContain('Loading organization units');
    expect(el.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true);
  });
});
