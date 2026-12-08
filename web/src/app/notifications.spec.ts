import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { AuthApi } from './core/auth.api';
import { AuthService } from './core/auth.service';
import { DataApi } from './core/data.api';
import { NotificationRow, Role } from './core/models';
import { NotificationsService, ROLE_CATEGORIES, canOpen, isVisible } from './core/notifications';
import { Notifications } from './features/shared/notifications';
import { MockAuthApi } from './mock/mock-auth';
import { MockDataApi } from './mock/mock-data';

const PW = 'Demo#12345-mock';
const WHO = { SA: 'sa-0001', SPHI: 'sphi@demo.mock', PHI: 'phi-0001' } as const;
const wait = () => new Promise(r => setTimeout(r, 60));
function setup() {
  TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: AuthApi, useClass: MockAuthApi }, { provide: DataApi, useClass: MockDataApi }] });
  return { auth: TestBed.inject(AuthService), svc: TestBed.inject(NotificationsService), router: TestBed.inject(Router) };
}
async function as(ctx: ReturnType<typeof setup>, who: Role) {
  await ctx.auth.login(WHO[who], PW); TestBed.tick(); await wait(); TestBed.tick();
  return ctx.svc.items();
}
const texts = (l: NotificationRow[]) => l.map(n => n.text).join(' | ');

describe('notification scoping by role and mission permission', () => {
  it('Super Admin sees ONLY account-administration and security notifications', async () => {
    const items = await as(setup(), 'SA');
    expect(items.length).toBeGreaterThan(0);
    expect(items.every(n => ROLE_CATEGORIES.SA.includes(n.category))).toBe(true);
    for (const banned of [/AG-FLT/i, /AI analysis/i, /Review pending/i, /Editor access/i, /Dispute/i, /AG-2026/i, /report/i]) expect(texts(items)).not.toMatch(banned);
    expect(texts(items)).toMatch(/PHI-0003 is awaiting first login/);
    expect(texts(items)).toMatch(/One-time reset issued/);
  });
  it('SPHI sees supervisory, account and in-scope mission notifications, not other users grants or out-of-scope missions', async () => {
    const items = await as(setup(), 'SPHI');
    expect(texts(items)).toMatch(/Dispute DSP-MOCK-006/);
    expect(texts(items)).toMatch(/Account PHI-0003/);
    expect(texts(items)).toMatch(/AI analysis finished/);
    expect(texts(items)).not.toMatch(/Editor access/);
    expect(texts(items)).not.toMatch(/AG-2026-099/);
    expect(texts(items)).not.toMatch(/One-time reset issued/);
  });
  it('PHI sees only mission, flight, AI, review and report notifications for missions they can access', async () => {
    const items = await as(setup(), 'PHI');
    expect(items.every(n => ROLE_CATEGORIES.PHI.includes(n.category))).toBe(true);
    expect(texts(items)).toMatch(/AI analysis finished/);
    expect(texts(items)).toMatch(/Editor access to AG-2026-016/);
    expect(texts(items)).toMatch(/Draft report/);
    for (const banned of [/Dispute/, /Account PHI/, /One-time reset/, /AG-2026-099/]) expect(texts(items)).not.toMatch(banned);
  });
  it('mission-level authorization, not role alone: no mission access means no mission notification', () => {
    const row: NotificationRow = { id: 'x', text: 't', read: false, link: '/missions/AG-2026-099', category: 'REVIEW', audience: ['PHI'], missionCode: 'AG-2026-099' };
    const phi = { uid: 'PHI-0001', displayName: 'd', role: 'PHI' as Role };
    expect(isVisible(row, phi, new Set(['AG-2026-017']))).toBe(false);
    expect(isVisible(row, phi, new Set(['AG-2026-099']))).toBe(true);
  });
  it('defensive filter rejects rows the server should never send: wrong audience, category or recipient', () => {
    const sa = { uid: 'SA-0001', displayName: 'd', role: 'SA' as Role };
    const base: NotificationRow = { id: 'x', text: 't', read: false, link: '/admin', category: 'ACCOUNT', audience: ['SA'] };
    expect(isVisible(base, sa, null)).toBe(true);
    expect(isVisible({ ...base, category: 'AI' }, sa, null)).toBe(false);
    expect(isVisible({ ...base, audience: ['PHI'] }, sa, null)).toBe(false);
    expect(isVisible({ ...base, recipients: ['SA-9999'] }, sa, null)).toBe(false);
  });
});

describe('notification Open actions', () => {
  it('every visible notification has an Open target the role can open, and navigating there never lands on Access Denied', async () => {
    for (const who of ['SA', 'SPHI', 'PHI'] as Role[]) {
      TestBed.resetTestingModule();
      const ctx = setup(); const items = await as(ctx, who);
      for (const n of items) {
        expect(n.link, `${who} ${n.id} has a link`).not.toBe('');
        expect(canOpen(who, n.link), `${who} ${n.link} allowed`).toBe(true);
        await ctx.router.navigateByUrl(n.link);
        expect(ctx.router.url, `${who} ${n.link}`).not.toBe('/forbidden');
        expect(ctx.router.url, `${who} ${n.link} resolves to a real route`).toBe(n.link);
      }
    }
  });
  it('canOpen agrees with the route guards and unauthorized direct URLs still show Access Denied', async () => {
    const ctx = setup(); await as(ctx, 'SA');
    for (const u of ['/flights/AG-FLT-034/review', '/missions/AG-2026-017', '/reports', '/sphi/work-center']) {
      expect(canOpen('SA', u)).toBe(false);
      await ctx.router.navigateByUrl(u); expect(ctx.router.url).toBe('/forbidden');
    }
    TestBed.resetTestingModule();
    const c2 = setup(); await as(c2, 'PHI');
    for (const u of ['/admin/audit', '/admin/accounts', '/sphi/phis']) {
      expect(canOpen('PHI', u)).toBe(false);
      await c2.router.navigateByUrl(u); expect(c2.router.url).toBe('/forbidden');
    }
  });
});

describe('unread counts, role switching and the page', () => {
  it('badge count equals the visible unread list, before and after marking read', async () => {
    const ctx = setup(); await as(ctx, 'PHI');
    const unreadList = () => ctx.svc.items().filter(n => !n.read).length;
    expect(ctx.svc.unread()).toBe(unreadList());
    const before = ctx.svc.unread(); expect(before).toBeGreaterThan(0);
    ctx.svc.markRead(ctx.svc.items()[0].id); await wait();
    expect(ctx.svc.unread()).toBe(before - 1); expect(ctx.svc.unread()).toBe(unreadList());
  });
  it('the rendered page count equals the badge count and the list length', async () => {
    const ctx = setup(); await as(ctx, 'SA');
    const f = TestBed.createComponent(Notifications); f.detectChanges(); await wait(); f.detectChanges();
    const el = f.nativeElement as HTMLElement; const t = el.textContent!.replace(/\s+/g, ' ');
    expect(t).toContain(`${ctx.svc.unread()} unread`);
    expect(t).toContain(`All (${ctx.svc.items().length})`);
    expect(el.querySelectorAll('.list-rows > div').length).toBe(ctx.svc.items().length);
    expect(t).not.toMatch(/AG-FLT|AI analysis|Editor access/);
  });
  it('N1: only the AI review-ready Open link lands on the first outstanding finding (?start=required); a REVIEW row to the same page does not', async () => {
    const ctx = setup(); await as(ctx, 'PHI');
    const f = TestBed.createComponent(Notifications); f.detectChanges(); await wait(); f.detectChanges();
    const hrefs = [...(f.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>('a.rowlink')].map(a => a.getAttribute('href')!);
    expect(hrefs).toContain('/flights/AG-FLT-034/review?start=required');
    expect(hrefs.filter(h => h.includes('start=')).every(h => /^\/flights\/[^/]+\/review\?start=required$/.test(h))).toBe(true);
    expect(hrefs.filter(h => h === '/flights/AG-FLT-034/review?start=required').length).toBe(1);
    expect(hrefs).toContain('/flights/AG-FLT-034/review'); // n2 Review pending (REVIEW category): plain R3 landing
  });
  it('switching users clears the previous users notifications and read state', async () => {
    const ctx = setup(); await as(ctx, 'PHI');
    ctx.svc.markRead('n1'); await wait();
    expect(ctx.svc.items().find(n => n.id === 'n1')!.read).toBe(true);
    ctx.auth.clear(); TestBed.tick(); await wait(); TestBed.tick();
    expect(ctx.svc.items()).toEqual([]); expect(ctx.svc.unread()).toBe(0);
    await as(ctx, 'SA'); expect(texts(ctx.svc.items())).not.toMatch(/AG-FLT/);
    ctx.auth.clear(); TestBed.tick(); await wait();
    await as(ctx, 'SPHI'); expect(ctx.svc.items().find(n => n.id === 'n1')!.read).toBe(false);
  });
});
