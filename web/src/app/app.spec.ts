import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { App } from './app';
import { MockAuthApi, AuthApi } from './core/auth.api';
import { AuthService, safeReturnUrl } from './core/auth.service';
import { authGuard, roleGuard } from './core/guards';
import { MockDataApi, UnavailableDataApi } from './core/data.api';
import { validateImages } from './features/evidence/validate';
import { LoginPage } from './features/auth/login';
import { routes } from './app.routes';
import { environment } from '../environments/environment';
import { environment as prod } from '../environments/environment.production';
import { firstValueFrom } from 'rxjs';

function setup() {
  TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: AuthApi, useClass: MockAuthApi }] });
  return { auth: TestBed.inject(AuthService), router: TestBed.inject(Router) };
}
const run = (g: any, url = '/x') => TestBed.runInInjectionContext(() => g({} as never, { url } as never));

describe('App', () => {
  it('creates', () => { TestBed.configureTestingModule({ providers: [provideRouter([])] }); expect(TestBed.createComponent(App)).toBeTruthy(); });
});

describe('auth + routing', () => {
  it('logs in, keeps role, and logs out in memory', async () => {
    const { auth } = setup();
    await auth.login('phi-0001', 'Demo#12345');
    expect(auth.role()).toBe('PHI');
    expect(localStorage.length + sessionStorage.length).toBe(0);
    auth.clear(); expect(auth.isAuthenticated()).toBe(false);
  });
  it('gives the same generic error for unknown user and wrong password', async () => {
    const { auth } = setup();
    const a = await auth.login('nobody', 'x').catch(e => e); const b = await auth.login('phi-0001', 'wrong').catch(e => e);
    expect(a).toEqual(b); expect(a.status).toBe(401);
  });
  it('guards redirect anonymous users to /login with returnUrl', () => {
    const { router } = setup();
    expect(router.serializeUrl(run(authGuard, '/missions'))).toBe('/login?returnUrl=%2Fmissions');
  });
  it('role guard blocks SA from missions and PHI from admin', async () => {
    const { auth, router } = setup();
    await auth.login('sa-0001', 'Demo#12345');
    expect(router.serializeUrl(run(roleGuard('SPHI', 'PHI')))).toBe('/forbidden');
    expect(run(roleGuard('SA'))).toBe(true);
    await auth.login('phi-0001', 'Demo#12345');
    expect(router.serializeUrl(run(roleGuard('SA')))).toBe('/forbidden');
  });
  it('rejects open-redirect return URLs', () => {
    for (const u of ['//evil.com', 'https://evil.com', '/\\evil', '/a/../b', null]) expect(safeReturnUrl(u)).toBe('/dashboard');
    expect(safeReturnUrl('/missions?x=1')).toBe('/missions?x=1');
  });
});

describe('login form', () => {
  it('validates required fields and shows a generic error', async () => {
    setup();
    const f = TestBed.createComponent(LoginPage); f.detectChanges();
    const c = f.componentInstance;
    await c.submit(); f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Enter your username/email and password.');
    c.form.setValue({ identifier: 'phi-0001', password: 'bad' }); await c.submit(); f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Invalid username/email or password.');
  });
});

describe('mock vs real adapters', () => {
  it('production environment is http and non-mock', () => { expect(prod.apiMode).toBe('http'); expect(prod.production).toBe(true); });
  it('dev environment uses mock', () => expect(environment.apiMode).toBe('mock'));
  it('real data adapter reports unavailable instead of mock data', async () => {
    await expect(firstValueFrom(new UnavailableDataApi().missions())).rejects.toMatchObject({ status: 501 });
    expect(new UnavailableDataApi().isMock).toBe(false); expect(new MockDataApi().isMock).toBe(true);
  });
});

describe('upload validation', () => {
  const f = (name: string, size: number, type = 'image/jpeg') => ({ name, size, type });
  it('accepts valid images and flags bad type, size and empty', () => {
    const r = validateImages([f('a.jpg', 10), f('b.gif', 10, 'image/gif'), f('c.jpg', 26 * 1024 * 1024), f('d.jpg', 0)]);
    expect(r.valid).toEqual(['a.jpg']); expect(r.errors.length).toBe(3);
  });
  it('limits to 100 files', () => expect(validateImages(Array.from({ length: 101 }, (_, i) => f(i + '.jpg', 1))).errors[0]).toContain('at most 100'));
});
