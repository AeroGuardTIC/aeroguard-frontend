import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { DISPLAY_MIN, DisplayFilter, hiddenCount, isVisible } from './core/display-filter';
import { DataApi } from './core/data.api';
import { DetectionReviewsDto, ReadinessCounts, ReportReadiness, ReviewDetection, ReviewFrame, SourceReviewsDto } from './core/models';
import { effectiveVerdict, requiredCount } from './core/review-queue';
import { Review } from './features/review/review';

/** R3 (D1, I-7.5, I-9.3 R3): display filter 0.50, Show all raw, hidden-but-required reviews. */
const det = (id: number, confidence: number, required = true): ReviewDetection => ({
  id, className: 'Container', confidence, xMin: 10, yMin: 10, xMax: 50, yMax: 50, imageWidth: 100, imageHeight: 100,
  provenance: 'REAL', modelName: 'm', modelVersion: '1', myCurrentVersion: 0, myVerdict: null, dispute: null, required,
});
const frame = (id: string, ...detections: ReviewDetection[]): ReviewFrame => ({ id, name: id, timestampMs: 0, gps: 'ABSENT', detections, kind: 'image' });
const v = (verdict: 'CORRECT' | 'UNSURE' | 'FALSE_POSITIVE', isCurrent = true) =>
  ({ reviewerPublicUid: 'U', versionNo: 1, verdict, comment: null, createdAtUtc: '', isCurrent, isMine: false });
const reviews = (versions: ReturnType<typeof v>[], dispute: DetectionReviewsDto['dispute'] = null): DetectionReviewsDto => ({ detectionId: 1, myCurrentVersion: 0, versions, dispute });
const counts = (over: Partial<ReadinessCounts>): ReadinessCounts => ({
  flights: 1, flightsWithoutEvidence: 0, sources: 1, sourcesAnalysed: 1, sourcesFailed: 0, sourcesInProgress: 0, sourcesNotAnalysed: 0, sourcesWithoutBoxes: 0,
  videosExtracting: 0, videosExtractionFailed: 0, detections: 0, detectionsResolved: 0, detectionsNotReviewed: 0, detectionsUnsure: 0, openDisputes: 0,
  mockDetections: 0, realDetections: 0, mockSources: 0, noBoxNotReviewed: 0, noBoxUnresolved: 0, ...over,
});

describe('R3 display filter rules', () => {
  it('a box is visible iff confidence >= minimum or Show all; no upper cap; hidden = total - visible', () => {
    const c = [0.05, 0.3, 0.5, 0.69, 0.7, 0.99, 1];
    expect(DISPLAY_MIN).toBe(0.5);
    expect(c.filter(x => isVisible(x, 0.5, false))).toEqual([0.5, 0.69, 0.7, 0.99, 1]);
    expect(hiddenCount(c, 0.5, false)).toBe(2);
    expect(hiddenCount(c, 0.7, false)).toBe(4);
    expect(hiddenCount(c, 0.7, true)).toBe(0);
    expect(isVisible(1, 1, false)).toBe(true); // no upper cap
  });

  it('effective verdict mirrors the server rule (ReviewCoverage.Effective)', () => {
    expect(effectiveVerdict(undefined)).toBeNull();
    expect(effectiveVerdict(reviews([]))).toBeNull();
    expect(effectiveVerdict(reviews([v('CORRECT')]))).toBe('CORRECT');
    expect(effectiveVerdict(reviews([v('UNSURE')]))).toBeNull();
    expect(effectiveVerdict(reviews([v('CORRECT'), v('FALSE_POSITIVE')]))).toBeNull(); // disagreement
    expect(effectiveVerdict(reviews([v('UNSURE', false), v('CORRECT')]))).toBe('CORRECT'); // superseded versions ignored
    const dispute = (state: 'Open' | 'Resolved') => ({ id: 'd', state, effectiveVerdict: state === 'Resolved' ? 'FALSE_POSITIVE' as const : null, openedAtUtc: '', updatedAtUtc: '', version: '1' });
    expect(effectiveVerdict(reviews([v('CORRECT')], dispute('Open')))).toBeNull();
    expect(effectiveVerdict(reviews([v('CORRECT'), v('UNSURE')], dispute('Resolved')))).toBe('FALSE_POSITIVE');
  });

  it('required count = required boxes + undecided or unresolved no-box sources', () => {
    const nb = (effective: SourceReviewsDto['effective']) => ({ attemptId: 'a', mediaId: 'm', frameId: null, mediaName: 'x', timestampMs: null, provenance: 'REAL', myCurrentVersion: 0, versions: [], effective });
    expect(requiredCount([frame('f', det(1, 0.9), det(2, 0.1, false))], [nb(null), nb('CORRECT')])).toBe(2);
  });
});

describe('R3 Review page: hidden-but-required items', () => {
  let calls: string[]; let readiness: () => ReturnType<DataApi['reportReadiness']>;
  // Seeds at 0.05, 0.30 and 0.80 (I-9.3 R3 criterion 6), plus one reviewed box below the minimum.
  const frames = () => [frame('img-a', det(1, 0.05), det(2, 0.8)), frame('img-b', det(3, 0.3), det(4, 0.2, false))];
  const ok = (m: number) => () => of({ missionCode: 'M-1', counts: counts({ detectionsNotReviewed: m }) } as ReportReadiness);

  function open() {
    calls = [];
    const log = <T>(name: string, v: T) => { calls.push(name); return v; };
    const api: Partial<DataApi> = {
      isMock: false,
      reviewFrames: (c: string) => log('reviewFrames:' + c, of(frames())),
      noBoxSources: (c: string) => log('noBoxSources:' + c, of([])),
      missedRisks: () => of([]),
      jobs: (c: string) => log('jobs:' + c, of([{ missionCode: 'M-1' } as never])),
      flights: () => log('flights', of([{ code: 'F1' } as never])),
      reportReadiness: () => log('readiness', readiness()),
      mediaBlob: () => of(new Blob()), frameBlob: () => of(new Blob()),
    };
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: DataApi, useValue: api },
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ code: 'F1' }) } } }] });
    const f = TestBed.createComponent(Review); f.detectChanges();
    return { f, c: f.componentInstance, el: f.nativeElement as HTMLElement };
  }

  it('reconciled with the server: hides boxes below 0.50, counts hidden and required, and changes no request on slider moves', () => {
    readiness = ok(3);
    const { f, c, el } = open();
    expect(c.recon()).toMatchObject({ state: 'ok', m: 3, client: 3 });
    expect([c.hiddenHere(), c.requiredHere(), c.hiddenRequired()]).toEqual([3, 3, 2]);
    expect(el.textContent).toContain('3 AI boxes hidden by display filter');
    expect(el.textContent).toContain('3 AI boxes need review on this flight (2 below your display minimum)');
    expect(c.boxesOf(c.frames()[0]).map(d => d.id)).toEqual([2]); // the 0.05 box is hidden until selected
    expect(c.boxesOf(c.frames()[1]).map(d => d.id)).toEqual([]);
    // Every detection stays in the decision list, tagged when hidden.
    expect(el.querySelectorAll('fieldset').length).toBe(2);
    expect(el.textContent).toContain('Below display minimum (0.50) — review required');

    const before = calls.length;
    TestBed.inject(DisplayFilter).min.set(0.85); f.detectChanges();
    expect(c.hiddenHere()).toBe(4);
    TestBed.inject(DisplayFilter).showAll.set(true); f.detectChanges();
    expect(c.hiddenHere()).toBe(0);
    expect(calls.length).toBe(before); // criterion 7: display only
  });

  it('"Review next required item" reaches every required item, including the hidden ones, and skips reviewed ones', () => {
    readiness = ok(3);
    const { c } = open();
    const seen: number[] = [];
    for (let i = 0; i < 4; i++) { c.nextRequired(); seen.push(c.selDet()); }
    expect(seen).toEqual([1, 2, 3, 1]); // queue order, reviewed box 4 skipped, then wraps
    expect(seen.slice(0, 3).map(id => c.frames().flatMap(fr => fr.detections).find(d => d.id === id)!.confidence).sort()).toEqual([0.05, 0.3, 0.8]);
    expect(c.selDet()).toBe(1);
    expect(c.boxesOf(c.cur()!).map(d => d.id)).toContain(1); // the hidden 0.05 box is drawn while it is selected
  });

  it('a stale list (page count differs from the server) falls back to Show all with a notice', () => {
    readiness = ok(5);
    const { c, el } = open();
    expect(c.recon()).toMatchObject({ state: 'mismatch', m: 5, client: 3 });
    expect(c.hiddenHere()).toBe(0);
    expect(el.textContent).toContain('Counts are updating — showing all required items');
  });

  it('server count unavailable: shows everything with a notice', () => {
    readiness = () => throwError(() => ({ status: 403 }));
    const { c, el } = open();
    expect(c.recon().state).toBe('unavailable');
    expect(c.hiddenHere()).toBe(0);
    expect(el.textContent).toContain('could not be loaded, so all required items are shown');
  });
});
