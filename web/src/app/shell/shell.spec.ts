import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { App } from '../app';
import { routes } from '../app.routes';
import { AuthApi } from '../core/auth.api';
import { AuthService } from '../core/auth.service';
import { DataApi } from '../core/data.api';
import { MockAuthApi } from '../mock/mock-auth';
import { MockDataApi } from '../mock/mock-data';
import { navFor } from './shell';

async function open(login: string, url: string) {
  TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: AuthApi, useClass: MockAuthApi }, { provide: DataApi, useClass: MockDataApi }] });
  await TestBed.inject(AuthService).login(login, 'Demo#12345-mock');
  const f = TestBed.createComponent(App); f.detectChanges();
  const ok = await TestBed.inject(Router).navigateByUrl(url);
  await f.whenStable(); f.detectChanges();
  return { f, ok, el: f.nativeElement as HTMLElement, router: TestBed.inject(Router) };
}
const links = (el: HTMLElement) => Array.from(el.querySelectorAll('aside nav a')).map(a => a.textContent!.replace(/\s+/g, ' ').trim());

describe('shell and role navigation', () => {
  it('SA sees only account-administration navigation', async () => {
    const { el } = await open('sa-0001', '/admin');
    const l = links(el);
    expect(l.some(x => x.startsWith('Account Home'))).toBe(true);
    for (const banned of ['Missions', 'Evidence', 'AI Analysis', 'Human Review', 'Reports', 'Dashboard']) expect(l.some(x => x.startsWith(banned))).toBe(false);
  });
  it('PHI sees operational navigation but no administration or PHI directory', async () => {
    const { el } = await open('phi-0001', '/dashboard');
    const l = links(el);
    for (const want of ['Dashboard', 'Missions', 'Flights', 'Evidence', 'AI Analysis', 'Human Review', 'Reports', 'Analytics']) expect(l.some(x => x.startsWith(want))).toBe(true);
    for (const banned of ['Account Home', 'Accounts', 'PHI Directory', 'Work Center']) expect(l.some(x => x.startsWith(banned))).toBe(false);
  });
  it('SPHI additionally sees PHI Directory and Work Center', async () => {
    const { el } = await open('sphi@demo.mock', '/dashboard');
    const l = links(el); expect(l.some(x => x.startsWith('PHI Directory'))).toBe(true); expect(l.some(x => x.startsWith('Work Center'))).toBe(true);
  });
  it('topbar shows the page title, breadcrumb, the permanent UserID chip and role label', async () => {
    const { el } = await open('phi-0001', '/missions');
    expect(el.querySelector('.top h1')!.textContent).toBe('Missions');
    expect(el.querySelector('.crumbs')!.textContent).toContain('AeroGuard');
    expect(el.querySelector('.chip')!.textContent).toContain('Public Health Inspector');
  });
  it('blocks cross-role URLs: PHI to /admin, SA to /missions, PHI to /sphi/phis', async () => {
    let r = await open('phi-0001', '/admin'); expect(r.router.url).toBe('/forbidden');
    TestBed.resetTestingModule(); r = await open('sa-0001', '/missions'); expect(r.router.url).toBe('/forbidden');
    TestBed.resetTestingModule(); r = await open('phi-0001', '/sphi/phis'); expect(r.router.url).toBe('/forbidden');
  });
  it('UI-04: the sidebar footer keeps the logo and tagline but no "Frontend build" label, for every role', async () => {
    for (const [login, url] of [['sa-0001', '/admin'], ['sphi@demo.mock', '/dashboard'], ['phi-0001', '/dashboard']] as const) {
      TestBed.resetTestingModule();
      const { el } = await open(login, url);
      const foot = el.querySelector('aside .foot')!;
      expect(foot.querySelector('img')).not.toBeNull();
      expect(foot.textContent).toContain('DRONE · AI · PUBLIC HEALTH');
      expect(el.textContent).not.toContain('Frontend build');
    }
  });
  it('every nav link targets an existing route for its role', () => {
    for (const role of ['SA', 'SPHI', 'PHI'] as const) for (const n of navFor(role)) expect(routes.flatMap(r => r.children ?? []).some(c => '/' + c.path === n.link), n.link).toBe(true);
  });
});

import { Observable, of } from 'rxjs';
import { Session } from '../core/models';
describe('temporary password: password-change dialog', () => {
  const pending: Session = { accessToken: 'restricted', user: { uid: 'AG-000003', displayName: 'Test PHI', role: 'PHI', mustChangePassword: true, email: 'phi@aeroguard.test' } };
  class PendingAuth extends MockAuthApi {
    changed: string[] = [];
    override login(): Observable<Session> { return of(pending); }
    override refresh(): Observable<Session> { return of(pending); } // a reload restores the same restricted session
    override changePassword(current: string, next: string, email: string): Observable<Session> { this.changed.push(`${current}>${next}>${email}`); return of({ accessToken: 'normal', user: { ...pending.user, mustChangePassword: false, email } }); }
  }
  async function start(how: 'login' | 'reload') {
    const api = new PendingAuth();
    TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: AuthApi, useValue: api }, { provide: DataApi, useClass: MockDataApi }] });
    const auth = TestBed.inject(AuthService);
    if (how === 'login') await auth.login('AG-000003', 'temp'); else await auth.restore();
    const f = TestBed.createComponent(App); f.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/dashboard'); await f.whenStable(); f.detectChanges();
    return { f, api, el: f.nativeElement as HTMLElement };
  }
  const type = (el: HTMLElement, id: string, v: string) => { const i = el.querySelector<HTMLInputElement>('#' + id)!; i.value = v; i.dispatchEvent(new Event('input')); };

  for (const how of ['login', 'reload'] as const) {
    it(`after ${how}, the dialog replaces the page and no screen is mounted`, async () => {
      const { el } = await start(how);
      expect(el.querySelector('ag-change-password dialog')).not.toBeNull();
      expect(el.querySelector('main router-outlet')).toBeNull();
      expect(el.querySelector('main app-dashboard')).toBeNull();
    });
  }
  const submit = async (f: { whenStable(): Promise<unknown>; detectChanges(): void }, el: HTMLElement) => {
    el.querySelector<HTMLButtonElement>('ag-change-password button[type=submit]')!.click(); await f.whenStable(); f.detectChanges();
    return Array.from(el.querySelectorAll('ag-change-password [role=alert]')).map(a => a.textContent).join(' | ');
  };
  it('prefills the Gmail field and flags a non-Gmail address at once', async () => {
    const { f, el } = await start('login'); f.detectChanges();
    expect(el.querySelector<HTMLInputElement>('#cp-gmail')!.value).toBe('phi@aeroguard.test');
    expect(el.querySelector('#cp-gmail')!.getAttribute('aria-invalid')).toBe('true');
  });
  it('enforces every password rule and the Gmail rule before sending, then continues after a valid change', async () => {
    const { f, api, el } = await start('login');
    type(el, 'cp-current', 'Temp-password-1xyz');
    for (const [pw, why] of [['Sh0rt!x', 'under 8'], ['no-uppercase-1', 'no uppercase'], ['NO-LOWERCASE-1', 'no lowercase'], ['No-number-here', 'no number'],
      ['NoSpecial123', 'no special character'], ['Temp-password-1xyz', 'same as temporary'], ['Vq7!' + 'x'.repeat(126), 'over 128']]) {
      type(el, 'cp-next', pw); type(el, 'cp-confirm', pw);
      expect(await submit(f, el), why).toContain('password requirements');
    }
    type(el, 'cp-next', 'My-own-long-password-1'); type(el, 'cp-confirm', 'My-own-long-password-2');
    expect(await submit(f, el), 'mismatch').toContain('password requirements');
    type(el, 'cp-confirm', 'My-own-long-password-1');
    const gmailOnly = await submit(f, el);
    expect(gmailOnly, 'non-Gmail').toContain('Gmail'); expect(gmailOnly).not.toContain('password requirements');
    expect(el.querySelectorAll('ag-change-password [role=alert]').length, 'one message, not two').toBe(1);
    type(el, 'cp-gmail', 'test.phi@gmail.com');
    await submit(f, el);
    expect(api.changed).toEqual(['Temp-password-1xyz>My-own-long-password-1>test.phi@gmail.com']);
    expect(el.querySelector('ag-change-password')).toBeNull(); expect(el.querySelector('main router-outlet')).not.toBeNull();
  });
});

import { navActive } from './shell';
describe('collapsible sidebar (desktop icon rail)', () => {
  it('the toggle collapses to icons with tooltips and expands again', async () => {
    const { f, el } = await open('phi-0001', '/dashboard');
    const btn = el.querySelector('.rail-btn') as HTMLButtonElement;
    expect(btn.getAttribute('aria-label')).toBe('Collapse navigation'); expect(btn.getAttribute('aria-expanded')).toBe('true');
    btn.click(); f.detectChanges();
    expect(el.querySelector('.app')!.classList.contains('rail')).toBe(true);
    expect(btn.getAttribute('aria-label')).toBe('Expand navigation'); expect(btn.getAttribute('aria-expanded')).toBe('false');
    // Icon-only links keep a name through the styled tooltip (no browser title): hover or focus shows it, Esc closes it.
    const link = el.querySelector('aside nav a') as HTMLElement, tip = () => document.querySelector('.ag-tip[role=tooltip]');
    expect(link.hasAttribute('title')).toBe(false);
    link.dispatchEvent(new MouseEvent('mouseenter'));
    expect(tip()!.textContent).toBe('Dashboard'); expect(link.getAttribute('aria-describedby')).toBe(tip()!.id);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(tip()).toBeNull(); expect(link.hasAttribute('aria-describedby')).toBe(false);
    link.dispatchEvent(new FocusEvent('focusin', { bubbles: true })); expect(tip()!.textContent).toBe('Dashboard');
    link.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); expect(tip()).toBeNull();
    btn.click(); f.detectChanges();
    expect(el.querySelector('.app')!.classList.contains('rail')).toBe(false);
    link.dispatchEvent(new MouseEvent('mouseenter')); expect(tip()).toBeNull(); // labels are visible again, so no tooltip
  });
});

describe('sidebar active state', () => {
  it('assigns flight-scoped URLs to Evidence/AI/Review rather than Flights', () => {
    expect(navActive('/review', '/flights/AG-FLT-034/review')).toBe(true); expect(navActive('/flights', '/flights/AG-FLT-034/review')).toBe(false);
    expect(navActive('/evidence', '/flights/F1/upload')).toBe(true); expect(navActive('/analysis', '/flights/F1/analysis')).toBe(true);
    expect(navActive('/flights', '/missions/M1/flights')).toBe(true); expect(navActive('/missions', '/missions/M1/flights')).toBe(false); expect(navActive('/missions', '/missions/M1')).toBe(true);
  });
});

describe('sidebar active state (admin)', () => {
  it('Account Home is active only on /admin, not on child pages', () => {
    expect(navActive('/admin', '/admin')).toBe(true); expect(navActive('/admin', '/admin/accounts/PHI-1/status')).toBe(false); expect(navActive('/admin/accounts', '/admin/accounts/PHI-1/status')).toBe(true);
  });
});

import { vi } from 'vitest';
import { By } from '@angular/platform-browser';
import { Shell } from './shell';
describe('R1: account menu', () => {
  const click = (t: Element) => t.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  it('an outside click closes it without moving focus; clicks inside keep it open', async () => {
    const { f, el } = await open('phi-0001', '/dashboard');
    const chip = el.querySelector<HTMLButtonElement>('.chip')!, drop = () => el.querySelector('.drop');
    chip.click(); f.detectChanges();
    expect(drop()).not.toBeNull(); expect(chip.getAttribute('aria-expanded')).toBe('true'); // the chip's own click is not "outside"
    click(el.querySelector('.drop .me')!); f.detectChanges(); expect(drop(), 'inside the menu').not.toBeNull();
    const h1 = el.querySelector('.top h1')!; click(h1); f.detectChanges();
    expect(drop(), 'header title').toBeNull(); expect(chip.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).not.toBe(chip);
    chip.click(); f.detectChanges(); click(el.querySelector('main')!); f.detectChanges(); expect(drop(), 'page content').toBeNull();
    chip.click(); f.detectChanges(); click(document.body); f.detectChanges(); expect(drop(), 'document body').toBeNull();
    click(document.body); f.detectChanges(); expect(drop(), 'outside click while closed').toBeNull();
    chip.click(); f.detectChanges(); expect(drop(), 'reopens').not.toBeNull();
  });
  it('Escape from a menu item closes it and returns focus to the chip; the menu items stay reachable', async () => {
    const { f, el } = await open('phi-0001', '/dashboard');
    const chip = el.querySelector<HTMLButtonElement>('.chip')!;
    chip.click(); f.detectChanges();
    const items = Array.from(el.querySelectorAll<HTMLElement>('.drop [role=menuitem]'));
    expect(items.map(i => i.textContent!.trim())).toEqual(['Profile & Security', 'Sign out']);
    items[1].focus(); items[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); f.detectChanges();
    expect(el.querySelector('.drop')).toBeNull(); expect(document.activeElement).toBe(chip);
  });
  it('the document listener goes away with the shell', async () => {
    const { f, el } = await open('phi-0001', '/dashboard');
    el.querySelector<HTMLButtonElement>('.chip')!.click(); f.detectChanges();
    const shell = f.debugElement.query(By.directive(Shell)).componentInstance as Shell;
    const spy = vi.spyOn(shell, 'outside');
    f.destroy(); click(document.body);
    expect(spy).not.toHaveBeenCalled();
  });
});
