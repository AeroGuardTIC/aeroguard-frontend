import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { routes } from './app.routes';
import { AuthApi } from './core/auth.api';
import { DataApi } from './core/data.api';
import { AnalysisJobDto } from './core/models';
import { VideoAnalysis } from './features/evidence/video-analysis';
import { MockAuthApi } from './mock/mock-auth';
import { MockDataApi } from './mock/mock-data';

const withRoute = (params: Record<string, string>) => ({ provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: (k: string) => params[k] ?? null } } } });
const settle = async (f: { detectChanges(): void }) => { f.detectChanges(); await new Promise(r => setTimeout(r, 300)); f.detectChanges(); };
const text = (f: { nativeElement: HTMLElement }) => f.nativeElement.textContent!.replace(/\s+/g, ' ');
const setup = (id = 'm1') => {
  TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: AuthApi, useClass: MockAuthApi }, { provide: DataApi, useClass: MockDataApi }, withRoute({ code: 'AG-FLT-001', id })] });
  return TestBed.createComponent(VideoAnalysis);
};

describe('video analysis page (mock)', () => {
  it('lists findings on the timeline, labels them unconfirmed and MOCK, and opens one on click', async () => {
    const f = setup(); await settle(f); const c = f.componentInstance;
    expect(c.runId()).toBe(''); // default: latest result per frame across both mock runs
    expect(c.jobs().length).toBe(2);
    expect(c.findings().length).toBe(5);
    expect(f.nativeElement.querySelectorAll('.mark').length).toBe(5);
    expect(text(f)).toContain('Not confirmed');
    expect(text(f)).toContain('Not reviewed');
    expect(text(f)).toContain('MOCK');

    (f.nativeElement.querySelectorAll('.mark')[0] as HTMLButtonElement).click(); await settle(f);
    expect(c.sel()?.key).toBe(c.findings()[0].key);
    expect(text(f)).toContain('Finding at 00:00:00');
    expect(text(f)).toContain('raw score, no threshold applied');

    c.step(1); c.step(1); expect(c.sel()?.key).toBe(c.findings()[2].key);
    c.step(-1); c.step(-1); c.step(-1); expect(c.sel()?.key).toBe(c.findings()[4].key); // wraps around
  });

  it('offers retry only for a partial or failed run and keeps completed frames', async () => {
    const f = setup(); await settle(f); const c = f.componentInstance;
    c.pickRun('a1111111-0000-0000-0000-000000000001'); await settle(f);
    expect(c.summary().state).toBe('Complete');
    expect(text(f)).not.toContain('Retry failed frames');
    c.pickRun('a2222222-0000-0000-0000-000000000002'); await settle(f);
    expect(c.summary().state).toBe('Partial');
    expect(text(f)).toContain('Retry failed frames');
    c.retry(); await settle(f);
    expect(c.msg()).toContain('already finished are kept');
  });

  it('splits a long video into runs of at most 600 frames', async () => {
    const f = setup(); await settle(f); const c = f.componentInstance; const api = TestBed.inject(DataApi);
    c.frames.data.set(Array.from({ length: 1300 }, (_, i) => ({ id: 'x' + i, mediaId: 'm1', frameIndex: i, timestampMs: i * 2000, sizeBytes: 1 })));
    const sizes: number[] = [];
    api.createJob = ((_c: string, _m: string, _i: string[], frameIds: string[]) => { sizes.push(frameIds.length); return of({ id: 'b' + sizes.length, state: 'Queued' } as AnalysisJobDto); }) as never;
    c.analyze(); await settle(f);
    expect(sizes).toEqual([600, 600, 100]);
    expect(c.msg()).toContain('3 runs of up to 600 frames');

    sizes.length = 0; let n = 0;
    api.createJob = (() => (++n === 2 ? throwError(() => ({ status: 409, error: { detail: 'busy' } })) : of({ id: 'c', state: 'Queued' } as AnalysisJobDto))) as never;
    c.analyze(); await settle(f);
    expect(c.ok()).toBe(false); expect(c.msg()).toContain('1 of 3 runs started');
  });

  it('records a review as a new version on the strongest detection and shows disputes', async () => {
    const f = setup(); await settle(f); const c = f.componentInstance;
    const tire = c.findings().find(x => x.className === 'Tire' && x.best.id === 1)!;
    expect(c.status(tire).text).toBe('Disputed'); // seeded mock dispute on detection 1
    const pot = c.findings().find(x => x.className === 'Drain-Inlet')!;
    expect(c.status(pot).text).toBe('Not reviewed');

    c.select(pot); await settle(f);
    c.verdict.set('WRONG_CLASS'); expect(c.canReview()).toBe(false); // needs the suggested class
    c.comment.set('Looks like a gutter'); expect(c.canReview()).toBe(false); // R4b: also needs the structured class
    c.corrected.set(3); expect(c.canReview()).toBe(true);
    c.saveReview(pot); await settle(f);
    expect(c.reviewMsg()).toBe('Review saved.');
    expect(c.status(pot).text).toBe('You: Wrong class');
    expect(c.reviewOf(pot)!.myCurrentVersion).toBe(1);
    expect(c.reviewOf(pot)!.versions.find(v => v.isMine)!.correctedClassName).toBe('Tire');

    c.verdict.set('CORRECT'); c.saveReview(pot); await settle(f);
    expect(c.reviewOf(pot)!.versions.map(v => [v.versionNo, v.isCurrent])).toEqual([[1, false], [2, true]]);
    expect(text(f)).toContain('Save new version');
  });

  it('offers Continue to Reports only once a review is saved, with the real mission and return context', async () => {
    const f = setup(); await settle(f); const c = f.componentInstance;
    const pot = c.findings().find(x => x.className === 'Drain-Inlet')!;
    c.select(pot); await settle(f);
    expect(text(f)).not.toContain('Continue to Reports');
    c.verdict.set('CORRECT'); c.saveReview(pot); await settle(f);
    expect(text(f)).toContain('Continue to Reports');
    const a = (f.nativeElement as HTMLElement).querySelector('a[href^="/reports"]') as HTMLAnchorElement;
    const q = new URL(a.href, 'http://x').searchParams;
    expect(q.get('mission')).toBe(c.missionCode()); expect(q.get('flight')).toBe(c.code); expect(q.get('media')).toBe(c.id);
    expect(c.missionCode()).not.toBe('');
  });
  it('filters by class and minimum confidence', async () => {
    const f = setup(); await settle(f); const c = f.componentInstance;
    c.cls.set('Tire'); expect(c.findings().every(x => x.className === 'Tire')).toBe(true);
    c.cls.set(''); c.df.min.set(0.9); expect(c.findings().map(x => x.maxConfidence)).toEqual([0.92, 0.91]);
  });

  it('shows boxes only near sampled frames and has no playable video in mock mode', async () => {
    const f = setup(); await settle(f); const c = f.componentInstance;
    c.currentMs.set(15200); expect(c.overlay().map(d => d.className).sort()).toEqual(['Drain-Inlet', 'Tire']);
    c.currentMs.set(7600); expect(c.overlay()).toEqual([]); // nearest boxed frame (5 s) is more than half a 5 s step away
    expect(f.nativeElement.querySelector('video')).toBeNull();
    expect(text(f)).toContain('No demonstration video in mock mode');
  });

  it('starts a run with exactly this video\'s frames and refuses a video whose frames failed', async () => {
    const f = setup(); await settle(f); const c = f.componentInstance; const api = TestBed.inject(DataApi);
    let sent: string[] = [];
    api.createJob = ((_code: string, mode: string, _m: string[], frameIds: string[]) => { sent = frameIds; expect(mode).toBe('SELECTED'); return of({ id: 'new', state: 'Queued' } as AnalysisJobDto); }) as never;
    c.analyze(); expect(sent).toEqual(['f1', 'f2', 'f3', 'f4']); expect(c.msg()).toContain('results are saved');

    api.createJob = (() => throwError(() => ({ status: 409, error: { detail: 'already being analyzed' } }))) as unknown as () => Observable<AnalysisJobDto>;
    c.analyze(); expect(c.ok()).toBe(false); expect(c.msg()).toContain('already being analyzed');
    TestBed.resetTestingModule();

    const g = setup('m3'); await settle(g); g.componentInstance.analyze();
    expect(g.componentInstance.msg()).toContain('could not be extracted');
  });
});
