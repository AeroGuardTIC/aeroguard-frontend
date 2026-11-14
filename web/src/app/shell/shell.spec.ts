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
  it('every nav link targets an existing route for its role', () => {
    for (const role of ['SA', 'SPHI', 'PHI'] as const) for (const n of navFor(role)) expect(routes.flatMap(r => r.children ?? []).some(c => '/' + c.path === n.link), n.link).toBe(true);
  });
});

import { navActive } from './shell';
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
