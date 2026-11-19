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
    expect(c.run()?.state).toBe('Complete');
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
    expect(text(f)).not.toContain('Retry failed frames'); // newest run is Complete
    c.pickRun('a2222222-0000-0000-0000-000000000002'); await settle(f);
    expect(c.run()?.state).toBe('Partial');
    expect(text(f)).toContain('Retry failed frames');
    c.retry(); await settle(f);
    expect(c.msg()).toContain('already finished are kept');
  });

  it('filters by class and minimum confidence', async () => {
    const f = setup(); await settle(f); const c = f.componentInstance;
    c.cls.set('Tire'); expect(c.findings().every(x => x.className === 'Tire')).toBe(true);
    c.cls.set(''); c.minConf.set(0.9); expect(c.findings().map(x => x.maxConfidence)).toEqual([0.92, 0.91]);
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
