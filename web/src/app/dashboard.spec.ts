import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { routes } from './app.routes';
import { AuthApi } from './core/auth.api';
import { DataApi, HttpDataApi } from './core/data.api';
import { ActivityDto, ReviewOutcomesDto } from './core/models';
import { ACTIVITY_META, Dashboard, activityMeta, ago, groupActivity, outcomeDonut, outcomeLink, reviewNextSteps, reviewStatus, toFilter } from './features/dashboard/dashboard';
import { MockAuthApi } from './mock/mock-auth';
import { MockDataApi } from './mock/mock-data';

const settle = async (f: { detectChanges(): void }) => { f.detectChanges(); await new Promise(r => setTimeout(r, 200)); f.detectChanges(); };
const text = (f: { nativeElement: HTMLElement }) => f.nativeElement.textContent!.replace(/\s+/g, ' ');

describe('dashboard scope and panels', () => {
  it('maps the picker value to the API filter', () => {
    expect(toFilter('')).toEqual({});
    expect(toFilter('code:AG-M-000003')).toEqual({ missionCode: 'AG-M-000003' });
    expect(toFilter('name:Canal bank survey')).toEqual({}); // mission names are unique: no same-name scope any more
  });

  it('labels every backend audit action and turns unknown codes into words', () => {
    for (const code of ['FRAME_EXTRACTION_COMPLETED', 'FRAME_EXTRACTION_FAILED', 'FRAME_EXTRACTION_BLOCKED', 'MEDIA_UPLOADED', 'AI_JOB_CREATED', 'DETECTION_REVIEWED', 'REVIEW_DISPUTE_RESOLVED'])
      expect(ACTIVITY_META[code], code).toBeTruthy();
    expect(activityMeta('FRAME_EXTRACTION_COMPLETED').label).toBe('Video frames extracted');
    expect(activityMeta('SOME_NEW_EVENT').label).toBe('Some new event');
  });

  it('groups back-to-back identical events and keeps different ones apart', () => {
    const e = (action: string, flightCode: string | null, actor = 'AG-1'): ActivityDto => ({ action, missionCode: 'M', missionName: 'n', flightCode, actorPublicUid: actor, occurredAtUtc: '2026-11-20T10:00:00Z' });
    const g = groupActivity([e('AI_JOB_CREATED', 'F1'), e('AI_JOB_CREATED', 'F1'), e('AI_JOB_CREATED', 'F1'), e('AI_JOB_CREATED', 'F2'), e('AI_JOB_CREATED', 'F2', 'AG-2'), e('AI_JOB_CREATED', 'F1')]);
    expect(g.map(x => [x.e.flightCode, x.count])).toEqual([['F1', 3], ['F2', 1], ['F2', 1], ['F1', 1]]);
  });

  it('formats feed times relative to now', () => {
    const now = Date.parse('2026-11-20T12:00:00Z');
    expect(ago('2026-11-20T11:59:30Z', now)).toBe('just now');
    expect(ago('2026-11-20T11:59:00Z', now)).toBe('1 minute ago');
    expect(ago('2026-11-20T09:00:00Z', now)).toBe('3 hours ago');
    expect(ago('2026-11-18T12:00:00Z', now)).toBe('2 days ago');
  });

  it('real mode sends the filter as query parameters', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), { provide: DataApi, useClass: HttpDataApi }] });
    const api = TestBed.inject(DataApi), http = TestBed.inject(HttpTestingController);
    const one = firstValueFrom(api.dashboard({ missionName: 'Canal bank & co' }));
    http.expectOne('/api/v1/dashboard?missionName=Canal+bank+%26+co').flush({});
    await one;
    const all = firstValueFrom(api.dashboard());
    http.expectOne('/api/v1/dashboard').flush({});
    await all;
  });

  it('has no banner, names the scope on every panel and shows review outcomes and activity (mock)', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: AuthApi, useClass: MockAuthApi }, { provide: DataApi, useClass: MockDataApi }] });
    const f = TestBed.createComponent(Dashboard); await settle(f); const c = f.componentInstance;
    expect(f.nativeElement.querySelector('ag-hero')).toBeNull();
    expect(c.all().length).toBe(3);
    expect(text(f)).toContain('All 3 missions');
    expect(f.nativeElement.querySelector('.donut').getAttribute('aria-label')).toBe('60 percent of AI findings reviewed. 5 AI findings: Correct detection 1, Wrong class 0, False positive 0, Disputed 2, Unsure 0, Not reviewed 2');
    expect(text(f)).toContain('Review in progress');
    expect(text(f)).toContain('2 findings wait for a human review'); expect(text(f)).toContain('2 disputes wait for an SPHI decision');
    expect([...f.nativeElement.querySelectorAll('.grp')].map((h: Element) => h.textContent!.trim())).toEqual(['Needs action', 'Human decisions']);
    expect(text(f)).toContain('3 of 5 AI findings reviewed');
    expect(f.nativeElement.querySelectorAll('.tiles li').length).toBe(6);
    expect(text(f)).toContain('Review findings');
    expect(text(f)).not.toContain('Resolve 2 disputes'); // PHI in mock: only SPHIs resolve
    expect(text(f)).toContain('3 / 5 reviewed');
    expect(text(f)).toContain('not confirmed breeding sites');
    expect(text(f)).toContain('Evidence uploaded');
    expect(text(f)).toContain('AG-2026-017 · Canal bank survey · AG-FLT-034 · by PHI-0001');
    expect(text(f)).not.toContain('humanReview:'); // no raw server keys shown to users

    c.pick('code:AG-2026-016');
    expect(c.scopeText(c.d.data()!)).toBe('Mission AG-2026-016 · Market drainage'); // right at once, before the new counts arrive
    await settle(f);
    expect(c.scopeText(c.d.data()!)).toBe('Mission AG-2026-016 · Market drainage');
    expect(f.nativeElement.querySelector('.scope .pill').textContent).toContain('Draft');
    expect(f.nativeElement.querySelectorAll('ag-panel')[0].textContent).toContain('AG-2026-016');
    expect(c.reviewLink(c.d.data()!)).toEqual(['/missions', 'AG-2026-016', 'flights']);
    // Flow steps and open-work tiles carry the mission, so the picker skips step 1; Reports stays unscoped.
    const hrefs = (sel: string) => [...f.nativeElement.querySelectorAll(sel)].map((a: Element) => a.getAttribute('href'));
    const q = '?mission=AG-2026-016';
    expect(hrefs('.flow a')).toEqual(['/evidence' + q, '/evidence' + q, '/analysis' + q, '/review' + q, '/reports']);
    expect(hrefs('.tiles a')).toEqual(['/review' + q, '/review' + q, '/review' + q, '/reports', '/reports', '/reports']);
    // Single mission in view: the feed no longer repeats the mission code on every row.
    expect(f.nativeElement.querySelector('.act em').textContent).not.toContain('AG-2026-017');
  });

  it('workflow steps are the actions, outcome tiles are links, and the Quick actions panel and same-name picker are gone', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: AuthApi, useClass: MockAuthApi }, { provide: DataApi, useClass: MockDataApi }] });
    const f = TestBed.createComponent(Dashboard); await settle(f); const el: HTMLElement = f.nativeElement;
    expect([...el.querySelectorAll('.flow a')].map(a => a.getAttribute('href'))).toEqual(['/evidence', '/evidence', '/analysis', '/review', '/reports']);
    expect(text(f)).not.toContain('Quick actions');
    expect(el.querySelector('optgroup[label="Missions with the same name"]')).toBeNull();
    const tiles = [...el.querySelectorAll('.tiles a')] as HTMLElement[];
    expect(tiles.length).toBe(6);
    tiles[0].dispatchEvent(new MouseEvent('mouseenter')); f.detectChanges();
    expect(el.querySelector('.donut')!.classList.contains('hot')).toBe(true);
    tiles[0].dispatchEvent(new MouseEvent('mouseleave')); f.detectChanges();
    expect(el.querySelector('.donut')!.classList.contains('hot')).toBe(false);
  });
});

describe('breeding-risk summary helpers', () => {
  const o = (p: Partial<ReviewOutcomesDto>): ReviewOutcomesDto => ({ findings: 0, notReviewed: 0, correct: 0, falsePositive: 0, wrongClass: 0, unsure: 0, disputed: 0, ...p });
  it('status: not started, in progress, complete', () => {
    expect(reviewStatus(o({ findings: 4, notReviewed: 4 })).text).toBe('Review not started');
    expect(reviewStatus(o({ findings: 4, notReviewed: 1, correct: 3 })).text).toBe('Review in progress');
    expect(reviewStatus(o({ findings: 4, correct: 3, unsure: 1 })).text).toBe('Review in progress'); // UNSURE is not finished
    expect(reviewStatus(o({ findings: 4, correct: 3, falsePositive: 1 })).text).toBe('Review complete');
  });
  it('next steps read as sentences with correct plurals', () => {
    expect(reviewNextSteps(o({ findings: 3, notReviewed: 1, disputed: 1, unsure: 1 }))).toEqual([
      '1 finding waits for a human review', '1 dispute waits for an SPHI decision', '1 finding is marked unsure and needs another look']);
    expect(reviewNextSteps(o({ findings: 2, correct: 2 }))).toEqual(['Every finding has a definite human verdict']);
  });
  it('donut slices are proportional and unreviewed findings are the light track', () => {
    expect(outcomeDonut(o({ findings: 4, correct: 1, notReviewed: 3 }))).toBe('conic-gradient(#d83a2e 0% 25%, #e3e9e5 25% 100%)');
    expect(outcomeDonut(o({}))).toBe('#e3e9e5');
  });
  it('a hovered tile keeps its slice in full colour and fades the others', () => {
    expect(outcomeDonut(o({ findings: 4, correct: 1, notReviewed: 3 }), 'correct')).toBe('conic-gradient(#d83a2e 0% 25%, #e3e9e540 25% 100%)');
    expect(outcomeDonut(o({ findings: 4, correct: 1, notReviewed: 3 }), 'notReviewed')).toBe('conic-gradient(#d83a2e40 0% 25%, #aab4ac 25% 100%)');
  });
  it('tiles open the page Abi approved: open work to Human Review (SPHI disputes to the Work Center), decisions to Reports', () => {
    for (const k of ['notReviewed', 'unsure'] as const) expect(outcomeLink(k, 'PHI').link).toBe('/review');
    expect(outcomeLink('disputed', 'PHI').link).toBe('/review'); expect(outcomeLink('disputed', 'SPHI').link).toBe('/sphi/work-center');
    for (const k of ['correct', 'wrongClass', 'falsePositive'] as const) expect(outcomeLink(k, 'SPHI').link).toBe('/reports');
  });
});
