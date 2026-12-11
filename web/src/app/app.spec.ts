import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../environments/environment';
import { environment as prod } from '../environments/environment.production';
import { App } from './app';
import { routes } from './app.routes';
import { adapterProviders } from './core/adapters';
import { adapterProviders as prodProviders } from './core/adapters.prod';
import { AuthApi, HttpAuthApi, readCsrf, toSession } from './core/auth.api';
import { AuthService, safeReturnUrl } from './core/auth.service';
import { DataApi, HttpDataApi } from './core/data.api';
import { authGuard, roleGuard } from './core/guards';
import { problemText } from './core/load';
import { roleFromKey } from './core/models';
import { FirstLogin, passwordsMatch } from './features/auth/first-login';
import { LoginPage } from './features/auth/login';
import { fmtMs } from './features/evidence/gallery';
import { validateFile, validateFiles } from './features/evidence/validate';
import { MissionNew } from './features/missions/mission-new';
import { boxStyle } from './features/review/analysis';
import { Review } from './features/review/review';
import { Upload } from './features/evidence/upload';
import { MockAuthApi } from './mock/mock-auth';
import { MockDataApi } from './mock/mock-data';

function setup() {
  TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: AuthApi, useClass: MockAuthApi }, { provide: DataApi, useClass: MockDataApi }] });
  return { auth: TestBed.inject(AuthService), router: TestBed.inject(Router) };
}
const PW = 'Demo#12345-mock';
const run = (g: any, url = '/x') => TestBed.runInInjectionContext(() => g({} as never, { url } as never));

describe('App', () => {
  it('creates', () => { TestBed.configureTestingModule({ providers: [provideRouter([])] }); expect(TestBed.createComponent(App)).toBeTruthy(); });
});

describe('auth + routing (mock adapter)', () => {
  it('logs in, keeps role, never touches browser storage', async () => {
    const { auth } = setup(); await auth.login('phi-0001', PW);
    expect(auth.role()).toBe('PHI'); expect(localStorage.length + sessionStorage.length).toBe(0);
    auth.clear(); expect(auth.isAuthenticated()).toBe(false);
  });
  it('same generic error for unknown user and wrong password', async () => {
    const { auth } = setup();
    const a = await auth.login('nobody', 'x').catch(e => e); const b = await auth.login('phi-0001', 'wrong').catch(e => e);
    expect(a).toEqual(b); expect(a.status).toBe(401);
  });
  it('guard redirects anonymous users to /login with returnUrl', () => {
    const { router } = setup(); expect(router.serializeUrl(run(authGuard, '/missions'))).toBe('/login?returnUrl=%2Fmissions');
  });
  it('role guard: SA cannot open missions; PHI cannot open admin or SPHI pages', async () => {
    const { auth, router } = setup();
    await auth.login('sa-0001', PW);
    expect(router.serializeUrl(run(roleGuard('SPHI', 'PHI')))).toBe('/forbidden'); expect(run(roleGuard('SA'))).toBe(true);
    await auth.login('phi-0001', PW);
    expect(router.serializeUrl(run(roleGuard('SA')))).toBe('/forbidden'); expect(router.serializeUrl(run(roleGuard('SPHI')))).toBe('/forbidden');
    await auth.login('sphi@demo.mock', PW); expect(run(roleGuard('SPHI'))).toBe(true);
  });
  it('rejects open-redirect return URLs', () => {
    for (const u of ['//evil.com', 'https://evil.com', '/\\evil', '/a/../b', null]) expect(safeReturnUrl(u)).toBe('/dashboard');
    expect(safeReturnUrl('/missions?x=1')).toBe('/missions?x=1');
  });
  it('maps backend role keys (SUPER_ADMIN, SPH, PHI) and rejects unknown roles', () => {
    expect([roleFromKey('SUPER_ADMIN'), roleFromKey('SPH'), roleFromKey('PHI'), roleFromKey('X')]).toEqual(['SA', 'SPHI', 'PHI', null]);
    expect(() => toSession({ accessToken: 't', accessTokenExpiresAtUtc: '', tokenType: 'Bearer', user: { publicUid: 'U', roleKey: 'X', displayName: 'n', accountStatus: 'Active' } })).toThrow();
  });
});

describe('login form', () => {
  it('validates required fields and shows one generic error', async () => {
    setup(); const f = TestBed.createComponent(LoginPage); f.detectChanges(); const c = f.componentInstance;
    await c.submit(); f.detectChanges(); expect(f.nativeElement.textContent).toContain('Enter your username/email and password.');
    c.form.setValue({ identifier: 'phi-0001', password: 'bad' }); await c.submit(); f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Invalid username/email or password.');
  });
});

describe('first-login form', () => {
  it('enforces the D56-A1 policy, matching confirmation and difference from the temporary password', async () => {
    setup(); const f = TestBed.createComponent(FirstLogin); f.detectChanges(); const c = f.componentInstance;
    c.form.setValue({ identifier: 'PHI-1', temp: 'TempSecret123456', next: 'short', confirm: 'short' }); expect(c.form.controls.next.valid).toBe(false);
    c.form.setValue({ identifier: 'PHI-1', temp: 'TempSecret123456', next: 'A-long-new-passphrase-1', confirm: 'Different-passphrase-1' }); expect(c.form.hasError('mismatch')).toBe(true);
    c.form.setValue({ identifier: 'PHI-1', temp: 'A-long-new-passphrase-1', next: 'A-long-new-passphrase-1', confirm: 'A-long-new-passphrase-1' }); expect(c.differs()).toBe(false);
    c.form.setValue({ identifier: 'PHI-1', temp: 'TempSecret123456', next: 'A-long-new-passphrase-1', confirm: 'A-long-new-passphrase-1' });
    expect(c.form.valid && c.differs() && c.len() && c.match()).toBe(true);
    await c.submit(); expect(c.done()).toBe(true);
  });
  it('passwordsMatch validator', () => expect(passwordsMatch({ get: (k: string) => ({ value: k === 'next' ? 'a' : 'b' }) } as never)).toEqual({ mismatch: true }));
});

describe('real HTTP adapters (contract from backend source)', () => {
  function http() {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), HttpAuthApi, HttpDataApi] });
    return { auth: TestBed.inject(HttpAuthApi), data: TestBed.inject(HttpDataApi), ctl: TestBed.inject(HttpTestingController) };
  }
  it('login posts identifier/password with credentials and maps the profile', () => {
    const { auth, ctl } = http(); let uid = '';
    auth.login('PHI-1', 'pw').subscribe(s => (uid = s.user.uid + s.user.role));
    const r = ctl.expectOne('/api/v1/auth/login'); expect(r.request.method).toBe('POST'); expect(r.request.withCredentials).toBe(true); expect(r.request.body).toEqual({ identifier: 'PHI-1', password: 'pw' });
    r.flush({ accessToken: 't', accessTokenExpiresAtUtc: '', tokenType: 'Bearer', user: { publicUid: 'PHI-1', roleKey: 'PHI', displayName: 'n', accountStatus: 'Active' } });
    expect(uid).toBe('PHI-1PHI');
  });
  it('refresh/logout send the CSRF double-submit header and credentials', () => {
    const { auth, ctl } = http(); document.cookie = '__Secure-ag_csrf=abc123';
    expect(readCsrf('x=1; __Secure-ag_csrf=abc123')).toBe('abc123');
    auth.logout().subscribe(); const r = ctl.expectOne('/api/v1/auth/logout'); expect(r.request.withCredentials).toBe(true); expect(r.request.headers.has('X-CSRF-Token')).toBe(true); r.flush(null);
  });
  it('refresh makes no request when there is no CSRF cookie (signed out)', () => {
    const { auth, ctl } = http(); document.cookie = '__Secure-ag_csrf=; Max-Age=0';
    let status = 0; auth.refresh().subscribe({ error: e => (status = e.status) });
    ctl.expectNone('/api/v1/auth/refresh'); expect(status).toBe(401);
  });
  it('change-password posts current/new password with credentials and maps the unrestricted session', () => {
    const { auth, ctl } = http(); let pending: boolean | undefined = true;
    auth.changePassword('temp', 'a-new-long-password', 'me@gmail.com').subscribe(s => (pending = s.user.mustChangePassword));
    const r = ctl.expectOne('/api/v1/auth/change-password'); expect(r.request.method).toBe('POST'); expect(r.request.withCredentials).toBe(true);
    expect(r.request.body).toEqual({ currentPassword: 'temp', newPassword: 'a-new-long-password', email: 'me@gmail.com' });
    r.flush({ accessToken: 't2', accessTokenExpiresAtUtc: '', tokenType: 'Bearer', user: { publicUid: 'AG-000003', roleKey: 'PHI', displayName: 'n', accountStatus: 'ACTIVE', mustChangePassword: false } });
    expect(pending).toBe(false);
  });
  it('a temporary-password login is mapped as mustChangePassword', () => {
    const { auth, ctl } = http(); let pending: boolean | undefined;
    auth.login('AG-000003', 'temp').subscribe(s => (pending = s.user.mustChangePassword));
    ctl.expectOne('/api/v1/auth/login').flush({ accessToken: 't', accessTokenExpiresAtUtc: '', tokenType: 'Bearer', user: { publicUid: 'AG-000003', roleKey: 'PHI', displayName: 'n', accountStatus: 'ACTIVE', mustChangePassword: true } });
    expect(pending).toBe(true);
  });
  it('first-login uses temporaryPassword/newPassword fields', () => {
    const { auth, ctl } = http(); auth.firstLogin('U', 't', 'n').subscribe();
    expect(ctl.expectOne('/api/v1/auth/first-login').request.body).toEqual({ identifier: 'U', temporaryPassword: 't', newPassword: 'n' });
  });
  it('mission create sends an Idempotency-Key; update sends expectedVersion', () => {
    const { data, ctl } = http();
    data.createMission({ name: 'n', locationName: 'l', missionDate: '2026-01-01' }).subscribe();
    const c = ctl.expectOne('/api/v1/missions'); expect(c.request.headers.get('Idempotency-Key')).toBeTruthy(); c.flush({});
    data.updateMission('M1', { name: 'n', locationName: 'l', missionDate: '2026-01-01' }, 'v9').subscribe();
    const u = ctl.expectOne('/api/v1/missions/M1'); expect(u.request.method).toBe('PATCH'); expect(u.request.body.expectedVersion).toBe('v9');
  });
  it('upload is multipart with a "file" part and sends the caller\'s Idempotency-Key', () => {
    const { data, ctl } = http(); data.uploadMedia('F1', new File(['x'], 'a.jpg', { type: 'image/jpeg' }), 'key-12345678').subscribe();
    const r = ctl.expectOne('/api/v1/flights/F1/media'); expect((r.request.body as FormData).get('file')).toBeInstanceOf(File); expect(r.request.headers.get('Idempotency-Key')).toBe('key-12345678');
  });
  it('AI job create/list/detections use the flight and job routes', () => {
    const { data, ctl } = http();
    data.createJob('F1', 'ALL', [], []).subscribe(); expect(ctl.expectOne('/api/v1/flights/F1/ai-jobs').request.body.selectionMode).toBe('ALL');
    data.detections('J1').subscribe(); ctl.expectOne('/api/v1/ai-jobs/J1/detections');
  });
  it('a feature without a backend endpoint reports BLOCKED instead of fake data', () => {
    expect(problemText({ status: 501 })).toContain('BLOCKED');
  });
  it('problemText maps status codes and version conflicts', () => {
    expect(problemText({ status: 403 })).toContain('permission'); expect(problemText({ status: 404 })).toContain('Not found');
    expect(problemText({ status: 409, error: { code: 'VERSION_CONFLICT' } })).toContain('changed by someone else');
  });
});

describe('mock vs real adapter selection', () => {
  it('production environment is http, non-mock and carries no demo hint', () => { expect(prod.apiMode).toBe('http'); expect(prod.production).toBe(true); expect(prod.devHint).toBe(''); });
  it('dev default uses mock adapters', () => { TestBed.configureTestingModule({ providers: adapterProviders() }); expect(TestBed.inject(DataApi).isMock).toBe(true); expect(environment.apiMode).toBe('mock'); });
  it('production providers are real-only', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), ...prodProviders()] });
    expect(TestBed.inject(DataApi).isMock).toBe(false); expect(TestBed.inject(AuthApi)).toBeInstanceOf(HttpAuthApi);
  });
});

describe('human review safety', () => {
  it('real mode loads the review queue from the server (empty flight → empty state); mock mode labels data as unsaved', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: DataApi, useClass: HttpDataApi }] });
    let f = TestBed.createComponent(Review); f.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(r => r.url.endsWith('/media')).flush([]);
    // The queue, the C-04 4.1 no-box panel and the R3 required-count check each list the flight's jobs.
    const jobs = http.match(r => r.url.endsWith('/ai-jobs')); expect(jobs.length).toBe(3); jobs.forEach(q => q.flush([]));
    await new Promise(r => setTimeout(r, 0)); f.detectChanges();
    expect(f.nativeElement.textContent).toContain('No AI findings to review'); expect(f.nativeElement.querySelector('input[type=radio]')).toBeNull();
    expect(f.nativeElement.textContent).not.toContain('BLOCKED');
    TestBed.resetTestingModule(); setup(); f = TestBed.createComponent(Review); f.detectChanges();
    expect(f.nativeElement.textContent).toContain('NOT saved'); expect(f.nativeElement.textContent).toContain('MOCK');
  });
});

describe('mission form + upload queue', () => {
  it('requires name, location and date', () => {
    setup(); const f = TestBed.createComponent(MissionNew); f.detectChanges(); const c = f.componentInstance;
    c.save(); expect(c.f.invalid).toBe(true);
    c.f.patchValue({ name: 'a', locationName: 'b', missionDate: c.today, notes: '' }); expect(c.f.valid).toBe(true); // today is allowed
    c.f.controls.missionDate.setValue('2026-01-01'); expect(c.f.controls.missionDate.hasError('past')).toBe(true); // a past date is not
  });
  it('queues only valid files and uploads them one at a time through the adapter', async () => {
    setup(); const f = TestBed.createComponent(Upload); f.detectChanges(); const c = f.componentInstance;
    const ok = new File(['x'], 'a.jpg', { type: 'image/jpeg' }), bad = new File(['x'], 'b.gif', { type: 'image/gif' });
    c.pick({ target: { files: [ok, bad] } } as never);
    expect(c.items().length).toBe(1); expect(c.errors().length).toBe(1);
    await c.start(); expect(c.items()[0].status).toBe('DONE');
  });
});

describe('upload validation (backend limits)', () => {
  const f = (name: string, size: number, type: string) => ({ name, size, type });
  it('accepts JPEG/PNG/MP4/MOV within limits', () => { for (const t of ['image/jpeg', 'image/png', 'video/mp4', 'video/quicktime']) expect(validateFile(f('a', 10, t))).toBeNull(); });
  it('rejects type, empty, oversize image (>25,000,000) and oversize video (>2e9)', () => {
    expect(validateFile(f('a', 10, 'image/gif'))).toContain('only'); expect(validateFile(f('a', 0, 'image/png'))).toContain('empty');
    expect(validateFile(f('a', 12 * 1024 * 1024 + 1, 'image/png'))).toContain('12 MiB'); expect(validateFile(f('a', 12 * 1024 * 1024, 'image/png'))).toBeNull();
    expect(validateFile(f('a', 2_000_000_001, 'video/mp4'))).toContain('2 GB');
    expect(validateFiles([f('a', 1, 'image/png'), f('b', 1, 'text/plain')])).toEqual({ valid: [0], errors: ['b: only JPEG, PNG, MP4 or MOV files are accepted.'] });
  });
});

describe('presentation helpers', () => {
  it('formats frame timestamps', () => { expect(fmtMs(0)).toBe('00:00:00'); expect(fmtMs(3_725_000)).toBe('01:02:05'); });
  it('scales detection pixels to percent of the image', () => {
    const d: any = { xMin: 128, yMin: 72, xMax: 640, yMax: 360, imageWidth: 1280, imageHeight: 720 };
    expect(boxStyle(d)).toEqual({ left: 10, top: 10, width: 40, height: 40 });
  });
});
