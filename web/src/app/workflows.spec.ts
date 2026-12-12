import { vi } from 'vitest';
import { Recovery } from './features/auth/recovery';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, NavigationEnd, Router, provideRouter } from '@angular/router';
import { Observable, filter, firstValueFrom, of, throwError } from 'rxjs';
import { routes } from './app.routes';
import { AuthApi, HttpAuthApi } from './core/auth.api';
import { authInterceptor } from './core/auth.interceptor';
import { AuthService } from './core/auth.service';
import { DataApi, HttpDataApi } from './core/data.api';
import { FlightDto, MissionDto, Session, asUtc, classLabel } from './core/models';
import { slStamp } from './core/format-time';
import { Directory } from './features/admin/directory';
import { AccountStatusPage } from './features/admin/account-status';
import { PhiDirectory } from './features/admin/phi-directory';
import { Upload } from './features/evidence/upload';
import { FIRST_CARDS, PickFlight, orderMissions } from './features/evidence/pick-flight';
import { Missions } from './features/missions/missions';
import { MissionFlights } from './features/missions/mission-flights';
import { MissionShares } from './features/missions/mission-shares';
import { Reports } from './features/reports/reports';
import { Analytics, pct } from './features/reports/analytics';
import { Analysis, selectionError } from './features/review/analysis';
import { Review, canSubmit } from './features/review/review';
import { MockAuthApi } from './mock/mock-auth';
import { MockDataApi } from './mock/mock-data';
import { App } from './app';

const mockProviders = () => [provideRouter(routes), { provide: AuthApi, useClass: MockAuthApi }, { provide: DataApi, useClass: MockDataApi }];
const withRoute = (params: Record<string, string>) => ({ provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: (k: string) => params[k] ?? null }, queryParamMap: { get: () => null }, data: {} } } });
const pickRoute = (to: string, mission: string | null = null) => ({ provide: ActivatedRoute, useValue: { snapshot: { data: { t: 'Picker', to }, queryParamMap: { get: () => mission } } } });
const settle = async (f: { detectChanges(): void }) => { f.detectChanges(); await new Promise(r => setTimeout(r, 450)); f.detectChanges(); };
const text = (f: { nativeElement: HTMLElement }) => f.nativeElement.textContent!.replace(/\s+/g, ' ');

describe('multi-frame human review', () => {
  it('canSubmit needs a decision for every detection; the note is optional except for Wrong class', () => {
    const fr = { id: 'f', name: 'x', timestampMs: 0, detections: [{ id: 1 }, { id: 2 }] } as never;
    expect(canSubmit(fr, { 1: 'CORRECT' }, 'note')).toBe(false);
    expect(canSubmit(fr, { 1: 'CORRECT', 2: 'UNSURE' }, '')).toBe(true);
    expect(canSubmit(fr, { 1: 'CORRECT', 2: 'WRONG_CLASS' }, '  ')).toBe(false);
    expect(canSubmit(fr, { 1: 'CORRECT', 2: 'WRONG_CLASS' }, 'a bucket')).toBe(false); // R4b: the corrected class is required too
    expect(canSubmit(fr, { 1: 'CORRECT', 2: 'WRONG_CLASS' }, 'a bucket', { 2: 3 })).toBe(true);
    expect(canSubmit(fr, { 1: 'CORRECT', 2: 'UNSURE' }, 'a'.repeat(501))).toBe(false);
  });
  it('navigates frames, saves a review as versions and shows the saved state (mock)', async () => {
    TestBed.configureTestingModule({ providers: [...mockProviders(), withRoute({ code: 'AG-FLT-034' })] });
    const f = TestBed.createComponent(Review); await settle(f); const c = f.componentInstance;
    expect(c.frames().length).toBeGreaterThan(1); expect(c.idx()).toBe(0);
    expect(text(f)).toContain('1 / 4');
    c.go(1); await settle(f); expect(c.idx()).toBe(1); expect(text(f)).toContain('2 / 4');
    c.go(-1); await settle(f);
    const fr = c.cur()!; expect(c.ready()).toBe(false);
    for (const d of fr.detections) c.pick(fr.id, d.id, 'CORRECT');
    expect(c.status(fr)).toBe('IN_REVIEW'); expect(c.ready()).toBe(true);
    c.submit(fr); await settle(f);
    const saved = c.cur()!;
    // Detection 1 carries a seeded mock dispute, so the save message mentions the SPHI.
    expect(c.status(saved)).toBe('REVIEWED'); expect(c.msg()).toContain('Saved. Another reviewer disagrees'); expect(text(f)).toContain('Saved: Correct detection');
    expect(saved.detections.every(d => d.myCurrentVersion === 1)).toBe(true);
    expect(c.count('REVIEWED')).toBe(1);
    c.submit(saved); await settle(f); expect(c.msg()).toBe('No changes to save.');
  });
  it('changing a saved decision returns the frame to in-review and saves a new version', async () => {
    TestBed.configureTestingModule({ providers: [...mockProviders(), withRoute({ code: 'F' })] });
    const f = TestBed.createComponent(Review); await settle(f); const c = f.componentInstance; const fr = c.cur()!;
    for (const d of fr.detections) c.pick(fr.id, d.id, 'FALSE_POSITIVE'); c.submit(fr); await settle(f);
    const after = c.cur()!;
    c.pick(after.id, after.detections[0].id, 'UNSURE'); expect(c.status(after)).toBe('IN_REVIEW');
    c.submit(after); await settle(f);
    expect(c.cur()!.detections[0].myCurrentVersion).toBe(2);
  });
});

describe('account administration (mock)', () => {
  it('directory filters by status and search', async () => {
    TestBed.configureTestingModule({ providers: mockProviders() });
    const f = TestBed.createComponent(Directory); await settle(f); const c = f.componentInstance;
    expect(c.shown().length).toBe(5); c.status.set('PENDING'); expect(c.shown().map(r => r.uid)).toEqual(['PHI-0003']);
    c.status.set(''); c.query.set('sphi-0001'); expect(c.shown().length).toBe(1);
    expect(text(f)).toContain('UserID (permanent)');
  });
  it('status change needs a reason and a different status, then updates the account (mock only)', async () => {
    TestBed.configureTestingModule({ providers: [...mockProviders(), withRoute({ uid: 'PHI-0002' })] });
    const f = TestBed.createComponent(AccountStatusPage); await settle(f); const c = f.componentInstance;
    expect(c.canSubmit()).toBe(false); c.reason.set('Security concern reported'); expect(c.canSubmit()).toBe(false);
    c.target.set('DISABLED'); expect(c.canSubmit()).toBe(true);
    c.apply(); await settle(f); expect(c.acc()!.status).toBe('DISABLED'); expect(text(f)).toContain('not saved');
  });
  it('R1: Last login KPI shows Sri Lanka time; UTC only in a hover/focus tooltip (Esc closes); no UTC note; nothing invented', async () => {
    TestBed.configureTestingModule({ providers: [...mockProviders(), withRoute({ uid: 'PHI-0002' })] });
    const f = TestBed.createComponent(AccountStatusPage); await settle(f); const c = f.componentInstance;
    const kpi = () => [...f.nativeElement.querySelectorAll('ag-kpi')].find((k: Element) => k.textContent!.includes('Last login')) as HTMLElement;
    // Controlled synthetic value on the page's local row; the shared mock fixtures are not changed.
    const set = (lastLogin: string | null) => { c.local.set({ ...c.acc()!, lastLogin }); f.detectChanges(); return kpi().querySelector('strong') as HTMLElement; };
    let v = set('2026-12-03T18:30:00Z');
    expect(v.textContent).toBe('04 Dec 2026, 00:00'); expect(v.getAttribute('tabindex')).toBe('0');
    expect(kpi().textContent).not.toContain('UTC'); expect(kpi().textContent).toContain('Account-only history');
    v.dispatchEvent(new FocusEvent('focusin'));
    const tip = document.getElementById(v.getAttribute('aria-describedby')!)!;
    expect(tip.getAttribute('role')).toBe('tooltip'); expect(tip.textContent).toBe('Sri Lanka 04 Dec 2026, 00:00 · UTC 03 Dec 2026, 18:30');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(tip.isConnected).toBe(false); expect(v.hasAttribute('aria-describedby')).toBe(false);
    v.dispatchEvent(new MouseEvent('mouseenter'));
    expect(document.getElementById(v.getAttribute('aria-describedby')!)!.textContent).toContain('UTC 03 Dec 2026, 18:30');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    for (const [value, shown] of [['2026-11-12', '2026-11-12'], [null, 'Never'], ['not a time', 'not a time']] as const) {
      v = set(value); expect(v.textContent).toBe(shown); expect(v.hasAttribute('tabindex')).toBe(false);
      v.dispatchEvent(new FocusEvent('focusin')); expect(v.hasAttribute('aria-describedby')).toBe(false);
      expect(kpi().textContent).not.toContain('UTC');
    }
  });
  it('SPHI sees only PHI accounts, with a read-only group field', async () => {
    TestBed.configureTestingModule({ providers: mockProviders() });
    const f = TestBed.createComponent(PhiDirectory); await settle(f);
    expect(f.componentInstance.phis().every(r => r.role === 'PHI')).toBe(true); expect(text(f)).not.toContain('SPHI-0001');
    expect(f.nativeElement.querySelector('#gr').disabled).toBe(true);
  });
});

describe('mission sharing (mock)', () => {
  it('grants and revokes Editor/Viewer without touching the immutable owner', async () => {
    TestBed.configureTestingModule({ providers: [...mockProviders(), withRoute({ code: 'AG-2026-017' })] });
    const f = TestBed.createComponent(MissionShares); await settle(f); const c = f.componentInstance;
    expect(c.n('OWNER')).toBe(1); c.who.set('PHI-0003'); c.grant.set('VIEWER'); c.add(); await settle(f);
    expect(c.n('VIEWER')).toBe(1); expect(text(f)).toContain('Grant simulated (mock)');
    c.revoke(); // nothing selected: no-op
    c.toRevoke.set('PHI-0001'); c.revoke(); await settle(f); expect(c.n('OWNER')).toBe(1);
  });
});

describe('reports and analytics', () => {
  it('FINAL stays locked and mock downloads are clearly not real reports', async () => {
    TestBed.configureTestingModule({ providers: mockProviders() });
    const f = TestBed.createComponent(Reports); await settle(f); const c = f.componentInstance; c.choose('AG-2026-017'); await settle(f);
    const finalBtn = Array.from(f.nativeElement.querySelectorAll('button')).find((b: any) => b.textContent.includes('Generate FINAL')) as HTMLButtonElement;
    expect(finalBtn.disabled).toBe(true); expect(text(f)).toContain('FINAL is not ready');
    expect(await (await firstValueFrom(c.api.reportPdf(c.rows()[0].id))).text()).toContain('MOCK PLACEHOLDER - NOT A REAL INSPECTION REPORT');
    const before = c.rows().length; c.ask.set('DRAFT'); c.gen(); await settle(f); expect(c.rows().length).toBe(before + 1);
  });
  it('ready evidence without an eligible signatory shows the SPHI sign-off note and keeps FINAL locked (C-04 4.4)', async () => {
    TestBed.configureTestingModule({ providers: mockProviders() });
    const api = TestBed.inject(DataApi); const base = await firstValueFrom(api.reportReadiness('AG-2026-017'));
    api.reportReadiness = () => of({ ...base, blockers: [], canGenerateFinal: false, canSignOffFinal: false });
    const f = TestBed.createComponent(Reports); await settle(f); f.componentInstance.choose('AG-2026-017'); await settle(f);
    expect(text(f)).toContain('Ready for FINAL — awaiting an independent SPHI of this unit (not the mission creator).');
    expect(text(f)).not.toContain('FINAL is not ready');
    expect(text(f)).not.toMatch(/request (sphi )?approval/i); // S5: no request action exists
    const finalBtn = Array.from(f.nativeElement.querySelectorAll('button')).find((b: any) => b.textContent.includes('Generate FINAL')) as HTMLButtonElement;
    expect(finalBtn.disabled).toBe(true);
  });
  it('R5 S5: every non-MOCK blocker links to the mission journey; S6: eligibility list and a FINAL confirm naming version, mission and SPHI', async () => {
    TestBed.configureTestingModule({ providers: mockProviders() });
    const api = TestBed.inject(DataApi); const base = await firstValueFrom(api.reportReadiness('AG-2026-017'));
    api.reportReadiness = () => of({ ...base, blockers: [{ code: 'NOT_REVIEWED', text: '2 AI finding(s) have no human review.' }, { code: 'MOCK', text: 'MOCK only.' }] });
    const f = TestBed.createComponent(Reports); await settle(f); f.componentInstance.choose('AG-2026-017'); await settle(f);
    const fixes = Array.from(f.nativeElement.querySelectorAll('a.fix')) as HTMLAnchorElement[];
    expect(fixes.map(a => a.getAttribute('href'))).toEqual(['/missions/AG-2026-017']);
    // UI-03: a green action button with an arrow icon, same destination
    expect(fixes.map(a => a.textContent!.trim())).toEqual(['Go to Mission Journey']);
    expect(fixes[0].classList.contains('btn')).toBe(true); expect(fixes[0].querySelector('ag-icon svg')).not.toBeNull();
    expect(text(f)).not.toContain('Fix in the mission journey');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: mockProviders() });
    const api2 = TestBed.inject(DataApi);
    api2.reportReadiness = () => of({ ...base, blockers: [], canGenerate: true, canGenerateDraft: true, canGenerateFinal: true, canSignOffFinal: true });
    const g = TestBed.createComponent(Reports); await settle(g); const c = g.componentInstance; c.choose('AG-2026-017'); await settle(g);
    expect(text(g)).toContain('FINAL sign-off eligibility'); expect(text(g)).toContain('Independent SPHI of this unit (not the mission creator)YES');
    c.ask.set('FINAL'); await settle(g);
    const next = Math.max(0, ...c.rows().map(r => r.versionNo)) + 1;
    expect(c.confirmText()).toMatch(new RegExp(`^Sign off FINAL v${next} for AG-2026-017 as .+\\. This creates a new immutable version\\.$`));
    c.ask.set('');
  });
  it('percentage helper is safe for zero', () => { expect(pct(1, 0)).toBe(0); expect(pct(1, 4)).toBe(25); });
  it('analytics renders figures from the adapter with a MOCK label', async () => {
    TestBed.configureTestingModule({ providers: mockProviders() });
    const f = TestBed.createComponent(Analytics); await settle(f); expect(text(f)).toContain('MOCK DATA'); expect(text(f)).toContain('Findings by class');
  });
});

describe('AI job screen', () => {
  it('selection rules: ALL none, SINGLE exactly one, SELECTED at least one', () => {
    expect(selectionError('ALL', [])).toBe(''); expect(selectionError('SINGLE', ['a', 'b'])).not.toBe(''); expect(selectionError('SINGLE', ['a'])).toBe('');
    expect(selectionError('SELECTED', [])).not.toBe(''); expect(selectionError('SELECTED', ['a', 'b'])).toBe('');
  });
  it('selects media from real records (no typed IDs) and blocks an empty selected run', async () => {
    TestBed.configureTestingModule({ providers: [...mockProviders(), withRoute({ code: 'AG-FLT-034' })] });
    const f = TestBed.createComponent(Analysis); await settle(f); const c = f.componentInstance;
    c.mode.set('SELECTED'); await settle(f); expect(f.nativeElement.querySelectorAll('input[type=checkbox]').length).toBeGreaterThan(0); expect(f.nativeElement.querySelector('input#ids')).toBeNull();
    c.run(); expect(c.msg()).toContain('Select at least one'); c.toggle('m2'); c.run(); await settle(f); expect(c.msg()).toBe('Analysis requested.');
    c.show(c.j.data()![0]); await settle(f); expect(text(f)).toContain('MOCK'); expect(text(f)).toContain('synthetic');
  });
});

describe('flight picker: mission cards', () => {
  it('orders Active missions first and keeps the server order within a state', () => {
    const m = (code: string, state: string) => ({ code, state }) as MissionDto;
    expect(orderMissions([m('A', 'Completed'), m('B', 'Active'), m('C', 'Draft'), m('D', 'Active'), m('E', 'Archived')]).map(x => x.code)).toEqual(['B', 'D', 'C', 'A', 'E']);
  });
  it('shows mission cards, opens the flights of a mission and can change the mission (mock)', async () => {
    TestBed.configureTestingModule({ providers: [...mockProviders(), pickRoute('media')] });
    const f = TestBed.createComponent(PickFlight); await settle(f); const c = f.componentInstance;
    const cards = [...f.nativeElement.querySelectorAll('.mcard')] as HTMLButtonElement[];
    expect(cards.length).toBe(Math.min(FIRST_CARDS, c.ordered().length));
    expect(cards[0].textContent).toContain('ACTIVE');
    cards.find(b => b.textContent!.includes('AG-2026-017'))!.click(); await settle(f);
    expect(text(f)).toContain('Flights in AG-2026-017'); expect(f.nativeElement.querySelector('.mcard')).toBeNull();
    expect(f.nativeElement.querySelector('.pick-row').getAttribute('href')).toContain('/flights/AG-FLT-034/media');
    c.reset(); await settle(f); expect(f.nativeElement.querySelectorAll('.mcard').length).toBeGreaterThan(0);
  });
  it('Flights page: Add flight opens the existing flight records page of the chosen mission; not for Viewers, not on the other pickers (mock)', async () => {
    TestBed.configureTestingModule({ providers: [...mockProviders(), pickRoute('flights')] });
    const f = TestBed.createComponent(PickFlight); await settle(f); const c = f.componentInstance;
    expect(f.nativeElement.querySelector('a.add')).toBeNull(); // step 1: no mission chosen yet
    ([...f.nativeElement.querySelectorAll('.mcard')] as HTMLButtonElement[]).find(b => b.textContent!.includes('AG-2026-017'))!.click(); await settle(f);
    const add = f.nativeElement.querySelector('a.add') as HTMLAnchorElement;
    expect(add.getAttribute('href')).toBe('/missions/AG-2026-017/flights?add=1');
    expect(add.getAttribute('aria-label')).toBe('Add a flight to mission AG-2026-017');
    c.mission.set({ ...c.mission()!, access: 'VIEWER' }); f.detectChanges();
    expect(f.nativeElement.querySelector('a.add')).toBeNull();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [...mockProviders(), pickRoute('media')] });
    const g = TestBed.createComponent(PickFlight); await settle(g);
    ([...g.nativeElement.querySelectorAll('.mcard')] as HTMLButtonElement[]).find(b => b.textContent!.includes('AG-2026-017'))!.click(); await settle(g);
    expect(g.nativeElement.querySelector('a.add')).toBeNull();
  });
  it('an empty mission offers "Add a flight" to an editor only; a Viewer gets the read-only note (Abi 29 Nov item 5, mock)', async () => {
    TestBed.configureTestingModule({ providers: [...mockProviders(), pickRoute('flights')] });
    const f = TestBed.createComponent(PickFlight); await settle(f); const c = f.componentInstance;
    ([...f.nativeElement.querySelectorAll('.mcard')] as HTMLButtonElement[]).find(b => b.textContent!.includes('AG-2026-017'))!.click(); await settle(f);
    const link = () => ([...f.nativeElement.querySelectorAll('.empty-state a')] as HTMLAnchorElement[]).find(a => a.textContent!.includes('Add a flight'));
    c.flights.set([]); c.mission.set({ ...c.mission()!, access: 'EDITOR' }); f.detectChanges();
    expect(text(f)).toContain('No flights in AG-2026-017 yet');
    expect(link()?.getAttribute('href')).toBe('/missions/AG-2026-017/flights?add=1');
    c.mission.set({ ...c.mission()!, access: 'VIEWER' }); f.detectChanges();
    expect(link()).toBeUndefined();
    expect(text(f)).toContain('You have read-only (Viewer) access to this mission.');
  });
  it('a dashboard deep link (?mission=) opens a single flight straight away, or step 2 when the mission has several (mock)', async () => {
    TestBed.configureTestingModule({ providers: [...mockProviders(), pickRoute('review', 'AG-2026-016')] });
    const calls: unknown[][] = []; TestBed.inject(Router).navigate = ((...a: unknown[]) => (calls.push(a), Promise.resolve(true))) as never;
    await settle(TestBed.createComponent(PickFlight));
    expect(calls).toEqual([[['/flights', 'AG-FLT-033', 'review'], { replaceUrl: true }]]);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [...mockProviders(), pickRoute('review', 'AG-2026-017')] });
    const f = TestBed.createComponent(PickFlight); await settle(f);
    expect(text(f)).toContain('Flights in AG-2026-017'); expect(f.nativeElement.querySelectorAll('.pick-row').length).toBe(2);
  });
});

describe('Add flight from the Flights page (?add=1)', () => {
  const addRoute = (code: string) => ({ provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => code }, queryParamMap: { get: (k: string) => (k === 'add' ? '1' : null) }, data: {} } } });
  async function open(code: string) {
    TestBed.configureTestingModule({ providers: [...mockProviders(), addRoute(code)] });
    const calls: unknown[][] = []; TestBed.inject(Router).navigate = ((...a: unknown[]) => (calls.push(a), Promise.resolve(true))) as never;
    const f = TestBed.createComponent(MissionFlights); await settle(f);
    return { dialog: f.nativeElement.querySelector('dialog[aria-labelledby=af-t]') as HTMLDialogElement, calls };
  }
  it('opens the existing Add flight record dialog for an editor and drops the parameter (mock)', async () => {
    const { dialog, calls } = await open('AG-2026-017');
    expect(dialog.open || dialog.hasAttribute('open')).toBe(true);
    expect((calls[0][1] as { queryParams: unknown; replaceUrl: boolean })).toMatchObject({ queryParams: { add: null }, replaceUrl: true });
  });
  it('does not open it for a Viewer; the page shows its read-only note instead (mock)', async () => {
    const { dialog, calls } = await open('AG-2026-016');
    expect(dialog.open || dialog.hasAttribute('open')).toBe(false);
    expect(calls.length).toBe(1);
  });
});

describe('upload queue (mock)', () => {
  it('supports drop, cancel, retry and a failed file without affecting the others', async () => {
    TestBed.configureTestingModule({ providers: [...mockProviders(), withRoute({ code: 'AG-FLT-034' })] });
    const f = TestBed.createComponent(Upload); await settle(f); const c = f.componentInstance;
    const mk = (n: string, t = 'image/jpeg') => new File(['x'], n, { type: t });
    c.add([mk('a.jpg'), mk('fail-b.jpg'), mk('c.mp4', 'video/mp4'), mk('bad.txt', 'text/plain')]);
    expect(c.items().length).toBe(3); expect(c.errors().length).toBe(1);
    c.cancel(2); expect(c.items()[2].status).toBe('CANCELLED'); await c.start();
    expect(c.items().map(i => i.status)).toEqual(['DONE', 'FAILED', 'CANCELLED']);
    c.retry(2); expect(c.items()[2].status).toBe('READY'); await c.start(); expect(c.items()[2].status).toBe('DONE');
    c.retry(1); expect(c.items()[1].status).toBe('READY');
  });
});

describe('XSS-safe rendering', () => {
  it('renders hostile mission data as inert text', async () => {
    const evil = '<img src=x onerror="window.__xss=1"><script>window.__xss=1</script>';
    TestBed.configureTestingModule({ providers: mockProviders() });
    const api = TestBed.inject(DataApi); await firstValueFrom(api.createMission({ name: evil, locationName: evil, missionDate: '2026-01-01' }));
    const f = TestBed.createComponent(Missions); await settle(f);
    expect(f.nativeElement.querySelector('table img')).toBeNull(); expect(f.nativeElement.querySelector('table script')).toBeNull();
    expect(text(f)).toContain('<img src=x'); expect((window as unknown as { __xss?: number }).__xss).toBeUndefined();
  });
});

describe('real mode (no mock): server-backed screens and honest deferred states', () => {
  function real() {
    TestBed.configureTestingModule({ providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting(), HttpAuthApi, { provide: AuthApi, useExisting: HttpAuthApi }, { provide: DataApi, useClass: HttpDataApi }] });
  }
  it('SPHI activation still reports BLOCKED; AUTH-SMTP recovery and verification call the server', async () => {
    real(); const auth = TestBed.inject(HttpAuthApi); const ctl = TestBed.inject(HttpTestingController);
    await expect(firstValueFrom(auth.activateSphi())).rejects.toMatchObject({ status: 501 });
    const calls: [Promise<unknown>, string, object][] = [
      [firstValueFrom(auth.requestPasswordReset('AG-000000001'), { defaultValue: undefined }), '/auth/password-reset/request', { identifier: 'AG-000000001' }],
      [firstValueFrom(auth.resetPassword('AG-000000001', 'tok', 'A-long-new-passphrase-1'), { defaultValue: undefined }), '/auth/password-reset/confirm', { publicUid: 'AG-000000001', token: 'tok', newPassword: 'A-long-new-passphrase-1' }],
      [firstValueFrom(auth.sendEmailVerification(), { defaultValue: undefined }), '/auth/email/verification', {}],
      [firstValueFrom(auth.confirmEmail('AG-000000001', 'tok'), { defaultValue: undefined }), '/auth/email/confirm', { publicUid: 'AG-000000001', token: 'tok' }],
    ];
    for (const [p, url, body] of calls) {
      const req = ctl.expectOne(r => r.url.endsWith(url)); expect(req.request.method).toBe('POST'); expect(req.request.body).toEqual(body);
      req.flush(null, { status: url.endsWith('request') || url.endsWith('verification') ? 202 : 204, statusText: 'OK' }); await p;
    }
    // F-plan #8: the corrected address comes back as the profile, still unverified.
    const fixed = firstValueFrom(auth.correctEmail('Current-pass-123', 'new.name@gmail.com'));
    const req = ctl.expectOne(r => r.url.endsWith('/auth/email')); expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ currentPassword: 'Current-pass-123', email: 'new.name@gmail.com' });
    req.flush({ publicUid: 'AG-000000001', roleKey: 'PHI', displayName: 'P', accountStatus: 'ACTIVE', mustChangePassword: false, email: 'new.name@gmail.com', emailVerified: false });
    expect(await fixed).toMatchObject({ uid: 'AG-000000001', email: 'new.name@gmail.com', emailVerified: false });
    ctl.verify();
  });
  it('recovery page shows the honest "not available" state when the server has e-mail recovery off', async () => {
    real(); const ctl = TestBed.inject(HttpTestingController);
    const fx = TestBed.createComponent(Recovery); fx.detectChanges();
    ctl.expectOne(r => r.url.endsWith('/auth/recovery')).flush({ emailRecovery: false });
    await fx.whenStable(); fx.detectChanges();
    expect(fx.nativeElement.textContent).toContain('Recovery by e-mail is not available on this server.');
    expect(fx.nativeElement.querySelector('form')).toBeNull();
  });
  it('maps server account rows, audit events and notifications to the screen models', async () => {
    real(); const api = TestBed.inject(DataApi); const ctl = TestBed.inject(HttpTestingController);
    const dir = firstValueFrom(api.accountDirectory());
    ctl.expectOne('/api/v1/accounts').flush([{ uid: 'AG-000003', name: 'P', email: null, roleKey: 'SPH', status: 'PENDING', lastLoginUtc: '2026-11-21T08:15:30Z', unit: 'MOH-1' }]);
    expect(await dir).toEqual([{ uid: 'AG-000003', name: 'P', email: '—', role: 'SPHI', status: 'PENDING', lastLogin: '2026-11-21T08:15:30Z', unit: 'MOH-1' }]); // R1: the UTC value is kept; ag-time formats it
    const audit = firstValueFrom(api.accountAudit());
    ctl.expectOne('/api/v1/account-audit').flush([{ occurredAtUtc: '2026-11-21T08:15:30Z', actorUid: null, targetUid: 'AG-000003', eventType: 'ACCOUNT_RESET', detail: null }]);
    expect(await audit).toEqual([{ time: '21 Nov 2026, 13:45', utc: '2026-11-21T08:15:30Z', actor: 'not recorded', target: 'AG-000003', action: 'ACCOUNT_RESET', status: 'RECORDED', detail: '' }]);
    // F10 A1: a server time without a zone suffix is UTC, not local.
    expect(asUtc('2026-11-27T12:13:00')).toBe('2026-11-27T12:13:00Z');
    expect(slStamp('2026-11-27T12:13:00')).toBe(slStamp('2026-11-27T12:13:00Z'));
    const notes = firstValueFrom(api.notifications());
    ctl.expectOne('/api/v1/notifications').flush([{ id: 'n1', category: 'REVIEW', text: 't', link: '/sphi/work-center', missionCode: null, read: false }]);
    expect((await notes)[0]).toMatchObject({ id: 'n1', category: 'REVIEW', read: false, missionCode: undefined });
    ctl.verify();
  });
  it('D33: the AI class "Breeding Place" is shown as "Potential Breeding Place" in detections, disputes and analytics; other classes stay', async () => {
    expect([classLabel('Breeding Place'), classLabel(' breeding place '), classLabel('Tire'), classLabel('Drain-Inlet')])
      .toEqual(['Potential Breeding Place', 'Potential Breeding Place', 'Tire', 'Drain-Inlet']);
    real(); const api = TestBed.inject(DataApi); const ctl = TestBed.inject(HttpTestingController);
    const dets = firstValueFrom(api.detections('j1'));
    ctl.expectOne('/api/v1/ai-jobs/j1/detections').flush([{ id: 1, className: 'Breeding Place' }, { id: 2, className: 'Tire' }]);
    expect((await dets).map(d => d.className)).toEqual(['Potential Breeding Place', 'Tire']);
    const disputes = firstValueFrom(api.disputes('Open'));
    ctl.expectOne('/api/v1/review-disputes?state=Open').flush([{ id: 'd1', className: 'Breeding Place' }]);
    expect((await disputes)[0].className).toBe('Potential Breeding Place');
    const a = firstValueFrom(api.analytics('AG-2026-001'));
    ctl.expectOne('/api/v1/missions/AG-2026-001/analytics').flush({ missionCode: 'AG-2026-001', byClass: { 'Breeding Place': 3, Tire: 1 } });
    expect((await a).byClass).toEqual({ 'Potential Breeding Place': 3, Tire: 1 });
    ctl.verify();
  });
});

describe('auth interceptor', () => {
  class Stub extends MockAuthApi { constructor(private ok: boolean) { super(); } override refresh(): Observable<Session> { return this.ok ? of({ accessToken: 'fresh', user: { uid: 'PHI-0001', displayName: 'd', role: 'PHI' } }) : throwError(() => ({ status: 401 })); } }
  function setup(ok: boolean) {
    TestBed.configureTestingModule({ providers: [provideRouter(routes), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(), { provide: AuthApi, useValue: new Stub(ok) }] });
    return { http: TestBed.inject(HttpClient), ctl: TestBed.inject(HttpTestingController), auth: TestBed.inject(AuthService), router: TestBed.inject(Router) };
  }
  it('adds the bearer token only to /api/ calls', async () => {
    const { http, ctl, auth } = setup(true); await auth.restore();
    http.get('/api/v1/missions').subscribe(); expect(ctl.expectOne('/api/v1/missions').request.headers.get('Authorization')).toBe('Bearer fresh');
    http.get('/other').subscribe(); expect(ctl.expectOne('/other').request.headers.has('Authorization')).toBe(false);
  });
  it('sends the token to change-password but not to the anonymous auth calls, and never retries change-password', async () => {
    const { http, ctl, auth } = setup(true); await auth.restore();
    http.post('/api/v1/auth/change-password', {}).subscribe({ error: () => undefined });
    const cp = ctl.expectOne('/api/v1/auth/change-password'); expect(cp.request.headers.get('Authorization')).toBe('Bearer fresh');
    cp.flush({}, { status: 401, statusText: 'x' }); await new Promise(r => setTimeout(r, 20));
    ctl.expectNone('/api/v1/auth/change-password'); // no refresh-and-retry loop
    http.post('/api/v1/auth/login', {}).subscribe(); expect(ctl.expectOne('/api/v1/auth/login').request.headers.has('Authorization')).toBe(false);
    http.post('/api/v1/auth/password', {}).subscribe(); expect(ctl.expectOne('/api/v1/auth/password').request.headers.get('Authorization')).toBe('Bearer fresh');
  });
  it('I-F4: a 403 EMAIL_VERIFICATION_REQUIRED sends the account to its profile without a refresh; other 403s do not', async () => {
    const { http, ctl, auth, router } = setup(true); await auth.restore();
    const go = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    http.get('/api/v1/missions').subscribe({ error: () => undefined });
    ctl.expectOne('/api/v1/missions').flush({ code: 'FORBIDDEN' }, { status: 403, statusText: 'Forbidden' });
    expect(go).not.toHaveBeenCalled(); expect(auth.emailVerificationRequired()).toBe(false);
    http.get('/api/v1/missions').subscribe({ error: () => undefined });
    ctl.expectOne('/api/v1/missions').flush({ code: 'EMAIL_VERIFICATION_REQUIRED' }, { status: 403, statusText: 'Forbidden' });
    expect(go).toHaveBeenCalledWith('/profile'); expect(auth.emailVerificationRequired()).toBe(true);
    ctl.expectNone('/api/v1/auth/refresh');
    http.get('/api/v1/missions').subscribe(); ctl.expectOne('/api/v1/missions').flush([]);
    expect(auth.emailVerificationRequired()).toBe(false); // verified meanwhile: notice cleared
    ctl.verify();
  });
  it('sends the bearer token to the verified-address change request but not to its link redemption', async () => {
    const { http, ctl, auth } = setup(true); await auth.restore();
    http.post('/api/v1/auth/email/change', {}).subscribe();
    const change = ctl.expectOne('/api/v1/auth/email/change'); expect(change.request.headers.get('Authorization')).toBe('Bearer fresh'); change.flush(null);
    http.post('/api/v1/auth/email/change/confirm', {}).subscribe();
    const confirm = ctl.expectOne('/api/v1/auth/email/change/confirm'); expect(confirm.request.headers.has('Authorization')).toBe(false); confirm.flush(null);
    ctl.verify();
  });
  it('authenticates profile email actions, keeps link redemption and recovery anonymous, and never retries verification', async () => {
    const { http, ctl, auth } = setup(true); await auth.restore();
    const verification = '/api/v1/auth/email/verification';
    http.post(verification, {}).subscribe({ error: () => undefined });
    const request = ctl.expectOne(verification);
    expect(request.request.headers.get('Authorization')).toBe('Bearer fresh');
    request.flush({}, { status: 401, statusText: 'Unauthorized' });
    ctl.expectNone('/api/v1/auth/refresh');
    ctl.expectNone(verification);

    http.post('/api/v1/auth/email', {}).subscribe();
    const correction = ctl.expectOne('/api/v1/auth/email');
    expect(correction.request.headers.get('Authorization')).toBe('Bearer fresh');
    correction.flush(null);
    for (const path of ['email/confirm', 'password-reset/request', 'password-reset/confirm']) {
      const url = '/api/v1/auth/' + path;
      http.post(url, {}).subscribe();
      const anonymous = ctl.expectOne(url);
      expect(anonymous.request.headers.has('Authorization')).toBe(false);
      anonymous.flush(null);
    }
    ctl.verify();
  });
  it('on 401 refreshes once, retries the request, and keeps the session', async () => {
    const { http, ctl, auth } = setup(true); let got = '';
    http.get('/api/v1/missions').subscribe(v => (got = JSON.stringify(v)));
    ctl.expectOne('/api/v1/missions').flush({}, { status: 401, statusText: 'x' }); await new Promise(r => setTimeout(r, 20));
    const retry = ctl.expectOne('/api/v1/missions'); expect(retry.request.headers.get('Authorization')).toBe('Bearer fresh'); retry.flush({ ok: 1 });
    expect(got).toBe('{"ok":1}'); expect(auth.isAuthenticated()).toBe(true);
  });
  it('when refresh fails the session is cleared and the user lands on /session-expired', async () => {
    const { http, ctl, auth, router } = setup(false); let err = 0;
    // Wait for the navigation itself, not a fixed delay: /session-expired is lazy-loaded, and when this file runs alone its first chunk load takes longer than 50 ms.
    const landed = firstValueFrom(router.events.pipe(filter(e => e instanceof NavigationEnd)));
    http.get('/api/v1/missions').subscribe({ error: e => (err = e.status) });
    ctl.expectOne('/api/v1/missions').flush({}, { status: 401, statusText: 'x' }); await landed;
    expect(err).toBe(401); expect(auth.isAuthenticated()).toBe(false); expect(router.url).toBe('/session-expired');
  });
});

describe('smoke: end-to-end role journeys through the router (mock)', () => {
  async function journey(login: string, urls: string[]) {
    TestBed.configureTestingModule({ providers: mockProviders() });
    await TestBed.inject(AuthService).login(login, 'Demo#12345-mock');
    const f = TestBed.createComponent(App); f.detectChanges(); const r = TestBed.inject(Router); const seen: string[] = [];
    for (const u of urls) { await r.navigateByUrl(u); f.detectChanges(); await f.whenStable(); f.detectChanges(); seen.push(r.url + '|' + (f.nativeElement.querySelector('.top h1')?.textContent ?? '')); }
    return seen;
  }
  it('PHI: dashboard -> create mission -> detail -> flights -> upload -> analysis -> review -> reports', async () => {
    expect(await journey('phi-0001', ['/dashboard', '/missions/new', '/missions/AG-2026-017', '/missions/AG-2026-017/flights', '/flights/AG-FLT-034/upload', '/flights/AG-FLT-034/analysis', '/flights/AG-FLT-034/review', '/reports']))
      .toEqual(['/dashboard|Dashboard', '/missions/new|Create Mission', '/missions/AG-2026-017|Mission Details', '/missions/AG-2026-017/flights|Mission Flight Records', '/flights/AG-FLT-034/upload|Image & Video Upload', '/flights/AG-FLT-034/analysis|AI Analysis', '/flights/AG-FLT-034/review|Human Review', '/reports|Inspection Reports']);
  });
  it('SA: home -> directory -> status -> reset -> audit; mission routes are denied', async () => {
    const s = await journey('sa-0001', ['/admin', '/admin/accounts', '/admin/accounts/PHI-0002/status', '/admin/accounts/PHI-0002/reset', '/admin/audit', '/missions']);
    expect(s.slice(0, 5).map(x => x.split('|')[1])).toEqual(['Account Home', 'Account Directory', 'Account Status', 'Reset Account', 'Account Audit']); expect(s[5].startsWith('/forbidden')).toBe(true);
  });
  it('SPHI: PHI directory -> PHI security -> work center', async () => {
    expect((await journey('sphi@demo.mock', ['/sphi/phis', '/sphi/phis/PHI-0002/security', '/sphi/work-center'])).map(x => x.split('|')[1])).toEqual(['PHI Management', 'PHI Security', 'Work Center']);
  });
});

import { gpsLabel } from './features/review/review';
import { WorkCenter } from './features/admin/work-center';
import { TempSecret } from './features/admin/temp-secret';

describe('GPS availability states', () => {
  it('never presents GPS as a confirmed target location', () => {
    expect(gpsLabel('CAMERA_ONLY').text).toContain('not the target'); expect(gpsLabel('UNVERIFIED').text).toContain('unverified'); expect(gpsLabel('ABSENT').text).toContain('not available');
    for (const g of ['CAMERA_ONLY', 'UNVERIFIED', 'ABSENT'] as const) expect(gpsLabel(g).text.toLowerCase()).not.toContain('confirmed');
  });
  it('mock review frames expose all three GPS states', async () => {
    TestBed.configureTestingModule({ providers: mockProviders() });
    const frames = await firstValueFrom(TestBed.inject(DataApi).reviewFrames('F'));
    expect(new Set(frames.map(f => f.gps))).toEqual(new Set(['CAMERA_ONLY', 'UNVERIFIED', 'ABSENT']));
  });
});

describe('SPHI dispute resolution', () => {
  it('requires a definite outcome and a reason, keeps reviewer verdicts and records history (mock)', async () => {
    TestBed.configureTestingModule({ providers: mockProviders() });
    const f = TestBed.createComponent(WorkCenter); await settle(f); const c = f.componentInstance;
    expect(c.count('Open')).toBe(2); expect(text(f)).toContain('Correct detection'); expect(text(f)).toContain('False positive');
    const open = [...f.nativeElement.querySelectorAll('a.btn')].find((a: Element) => a.textContent!.includes('Open video analysis')) as HTMLAnchorElement;
    expect(open.getAttribute('href')).toBe('/flights/AG-FLT-034/media/m1/analysis');
    expect(c.outcomes).not.toContain('UNSURE');
    c.outcome.set('CORRECT'); c.reason.set('  '); expect(c.canSave()).toBe(false); c.save(); await settle(f); expect(c.count('Resolved')).toBe(0);
    c.reason.set('Water visible in the frame'); c.save(); await settle(f);
    expect(c.count('Resolved')).toBe(1); expect(text(f)).toContain('Resolution saved');
    expect(c.sel()!.history.map(h => h.action)).toEqual(['Opened', 'Resolved']);
    expect(c.sel()!.currentVerdicts.map(v => v.verdict)).toEqual(['CORRECT', 'FALSE_POSITIVE']);
  });
  it('hides the resolve form from an SPHI who reviewed the detection', async () => {
    TestBed.configureTestingModule({ providers: mockProviders() });
    const f = TestBed.createComponent(WorkCenter); await settle(f); const c = f.componentInstance;
    c.d.data.update(l => l!.map((x, i) => (i === 0 ? { ...x, callerReviewed: true } : x))); await settle(f);
    expect(text(f)).toContain('another SPHI must resolve it'); expect(f.nativeElement.querySelector('#rr')).toBeNull();
  });
  it('real mode calls the review-disputes endpoint', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting(), { provide: DataApi, useClass: HttpDataApi }] });
    const f = TestBed.createComponent(WorkCenter); f.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/review-disputes').flush([]); await settle(f);
    expect(f.nativeElement.querySelector('.chipbtn')).toBeNull();
  });
});

describe('one-time credential dialog', () => {
  it('masks the secret by default, reveals on demand and labels mock secrets', async () => {
    TestBed.configureTestingModule({ providers: mockProviders() });
    const f = TestBed.createComponent(TempSecret); f.componentRef.setInput('uid', 'PHI-9'); f.componentRef.setInput('secret', 'S3cret!'); f.componentRef.setInput('mock', true); f.detectChanges();
    const input = f.nativeElement.querySelector('#ts-sec') as HTMLInputElement; expect(input.type).toBe('password');
    f.componentInstance.reveal.set(true); f.detectChanges(); expect(input.type).toBe('text');
    expect(text(f)).toContain('not a real credential'); expect(text(f)).toContain('No copy stored in the browser');
  });
});

describe('Add flight: the chosen flight site is sent with the flight (migration #9 / D1)', () => {
  async function page() {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [...mockProviders(), { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => 'AG-2026-017' }, queryParamMap: { get: () => null }, data: {} } } }] });
    const f = TestBed.createComponent(MissionFlights); await settle(f);
    const sent: unknown[][] = [];
    (TestBed.inject(DataApi) as { createFlight: unknown }).createFlight = (...a: unknown[]) => (sent.push(a), of());
    return { c: f.componentInstance, sent };
  }
  it('a chosen site goes as a GEOCODER location rounded to 6 decimals; no site sends null', async () => {
    const { c, sent } = await page();
    c.site.set({ name: 'Nallur', label: 'Nallur, Jaffna District', lat: 9.67456789, lon: 80.02966401, kind: 'suburb', osmRef: 'N7' });
    c.create('Morning run', '');
    expect(sent[0][3]).toEqual({ placeName: 'Nallur', address: 'Nallur, Jaffna District', lat: 9.674568, lon: 80.029664, source: 'GEOCODER', osmRef: 'N7' });
    c.site.set(null); c.create('', '');
    expect(sent[1][3]).toBeNull();
    expect(c.siteText2(null)).toBe('Location unavailable');
  });
});

describe('Location fixes L-1 and L-2 (migration #9 / D1)', () => {
  it('L-1: a site pinned on the map in the Add flight dialog goes as MAP_PIN without an OSM reference', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [...mockProviders(), { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => 'AG-2026-017' }, queryParamMap: { get: () => null }, data: {} } } }] });
    const f = TestBed.createComponent(MissionFlights); await settle(f);
    const sent: unknown[][] = [];
    (TestBed.inject(DataApi) as { createFlight: unknown }).createFlight = (...a: unknown[]) => (sent.push(a), of());
    const c = f.componentInstance;
    c.pinSite({ lat: 9.6612345, lon: 80.0154321 }); c.create('', '');
    expect(sent[0][3]).toEqual({ placeName: null, address: null, lat: 9.661235, lon: 80.015432, source: 'MAP_PIN', osmRef: null });
  });
  it('L-2: Save sends no location when untouched, an empty location to remove it, and a MAP_PIN for a new pin', async () => {
    const { MissionDetail } = await import('./features/missions/mission-detail');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [...mockProviders(), { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => 'AG-2026-017' }, queryParamMap: { get: () => null }, data: {} } } }] });
    const f = TestBed.createComponent(MissionDetail); await settle(f);
    const bodies: Record<string, unknown>[] = [];
    (TestBed.inject(DataApi) as { updateMission: unknown }).updateMission = (_c: string, b: Record<string, unknown>) => (bodies.push(b), of());
    const c = f.componentInstance, x = { code: 'AG-2026-017', version: 'v1', location: null } as unknown as MissionDto;
    c.save(x); expect('location' in bodies[0]).toBe(false);
    c.locEdit.set(null); c.save(x); expect(bodies[1]['location']).toEqual({});
    c.pinned({ lat: 9.1, lon: 80.2 }); c.save(x);
    expect(bodies[2]['location']).toEqual({ placeName: null, address: null, lat: 9.1, lon: 80.2, source: 'MAP_PIN', osmRef: null });
    expect(c.locText(x)).toContain('new pin 9.100000, 80.200000');
  });
});

describe('DEFECT-UI-1: a map change alone enables Save', () => {
  it('pristine form: Save disabled; moving the pin (or removing the location) enables it without touching other fields; a saved form is pristine again', async () => {
    const { MissionDetail } = await import('./features/missions/mission-detail');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [...mockProviders(), { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => 'AG-2026-017' }, queryParamMap: { get: () => null }, data: {} } } }] });
    const f = TestBed.createComponent(MissionDetail); await settle(f);
    const c = f.componentInstance; const save = () => (f.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[type=submit]');
    expect(c.f.pristine).toBe(true);
    if (save()) expect(save()!.disabled).toBe(true);
    c.pinned({ lat: 9.1, lon: 80.2 }); f.detectChanges();
    expect(c.f.dirty).toBe(true); expect(c.f.valid).toBe(true); expect(c.f.value.name).toBeTruthy();
    if (save()) expect(save()!.disabled).toBe(false);
    c.f.markAsPristine(); c.locEdit.set(undefined); c.removeLocation(); f.detectChanges();
    expect(c.f.dirty).toBe(true); expect(c.locEdit()).toBeNull();
  });
});

describe('Configurable 10 km warning with a recorded reason (Abi)', () => {
  const far = { status: 400, error: { detail: 'site: the flight site is 49.6 km from the mission location, beyond the 10 km warning radius. If this is correct, save it again with a reason (siteOverrideReason) (SITE_OUTSIDE_MISSION_AREA).' } };
  async function page() {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [...mockProviders(), { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => 'AG-2026-017' }, queryParamMap: { get: () => null }, data: {} } } }] });
    const f = TestBed.createComponent(MissionFlights); await settle(f);
    return { f, c: f.componentInstance, api: TestBed.inject(DataApi) as unknown as Record<string, unknown> };
  }
  it('Add flight: a far site asks for a reason and resends it; a short reason is refused locally', async () => {
    const { c, api } = await page();
    const sent: unknown[][] = [];
    api['createFlight'] = (...a: unknown[]) => (sent.push(a), sent.length === 1 ? throwError(() => far) : of());
    c.pinSite({ lat: 9.39, lon: 80.4 }); c.create('', '');
    expect(c.askReason()).toBe(true);
    expect(c.derr()).toContain('beyond the 10 km warning radius');
    c.farReason.set('x'); c.create('', '');
    expect(sent.length).toBe(1); // not sent: too short
    c.farReason.set('Second ward survey agreed with the MOH'); c.create('', '');
    expect(sent[1][4]).toBe('Second ward survey agreed with the MOH');
  });
  it('Change site: a far pin opens the reason box and "Save with this reason" sends it', async () => {
    const { c, api } = await page();
    const bodies: Record<string, unknown>[] = [];
    api['updateFlight'] = (_c: string, b: Record<string, unknown>) => (bodies.push(b), bodies.length === 1 ? throwError(() => far) : of());
    const s = { code: 'AG-F-1', name: null, notes: null, version: 'v1' } as unknown as FlightDto, pin = { lat: 9.39, lon: 80.4, source: 'MAP_PIN' as const, osmRef: null };
    c.saveSite(s, pin);
    expect(c.farSite()).toEqual(pin);
    expect('siteOverrideReason' in bodies[0]).toBe(false);
    c.saveSite(s, pin, ' Second ward survey ');
    expect(bodies[1]['siteOverrideReason']).toBe('Second ward survey');
  });
});
