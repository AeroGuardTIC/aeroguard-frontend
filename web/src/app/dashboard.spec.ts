import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { routes } from './app.routes';
import { AuthApi } from './core/auth.api';
import { DataApi, HttpDataApi } from './core/data.api';
import { ActivityDto } from './core/models';
import { ACTIVITY_META, Dashboard, activityMeta, ago, groupActivity, toFilter } from './features/dashboard/dashboard';
import { MockAuthApi } from './mock/mock-auth';
import { MockDataApi } from './mock/mock-data';

const settle = async (f: { detectChanges(): void }) => { f.detectChanges(); await new Promise(r => setTimeout(r, 200)); f.detectChanges(); };
const text = (f: { nativeElement: HTMLElement }) => f.nativeElement.textContent!.replace(/\s+/g, ' ');

describe('dashboard scope and panels', () => {
  it('maps the picker value to the API filter', () => {
    expect(toFilter('')).toEqual({});
    expect(toFilter('code:AG-M-000003')).toEqual({ missionCode: 'AG-M-000003' });
    expect(toFilter('name:Canal bank survey')).toEqual({ missionName: 'Canal bank survey' });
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
    expect(f.nativeElement.querySelector('.stack').getAttribute('aria-label')).toBe('5 AI findings: Correct detection 1, Wrong class 0, Disputed 2, Unsure 0, False positive 0, Not reviewed 2');
    expect(f.nativeElement.querySelector('.ring').getAttribute('aria-label')).toBe('60 percent of AI findings reviewed');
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
    // Single mission in view: the feed no longer repeats the mission code on every row.
    expect(f.nativeElement.querySelector('.act em').textContent).not.toContain('AG-2026-017');
  });

  it('offers same-name groups only for names used by more than one mission', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: AuthApi, useClass: MockAuthApi }, { provide: DataApi, useClass: MockDataApi }] });
    const f = TestBed.createComponent(Dashboard); await settle(f); const c = f.componentInstance;
    expect(c.groups()).toEqual([]);
    c.d.data.update(x => ({ ...x!, availableMissions: [
      { code: 'A', name: 'Canal bank survey', state: 'Active' }, { code: 'B', name: 'canal bank survey ', state: 'Draft' }, { code: 'C', name: 'Other', state: 'Active' }] }));
    expect(c.groups()).toEqual([{ name: 'Canal bank survey', count: 2 }]);
  });
});
