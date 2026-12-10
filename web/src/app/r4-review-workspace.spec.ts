import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { DataApi } from './core/data.api';
import { Decision, ReadinessCounts, ReportReadiness, ReviewDetection, ReviewFrame, ReviewVersionDto, SourceReviewsDto } from './core/models';
import { GROUP_WINDOW_MS, findingList, groupOf } from './core/review-queue';
import { Review } from './features/review/review';

/** R4 (DEC-B2/B3, S4, I-9 R4): progress, prev/next, next-required, deep link, D19a groups, history, shortcuts. */
const det = (id: number, className = 'Tire', required = true, history: ReviewVersionDto[] = []): ReviewDetection => ({
  id, className, confidence: 0.7, xMin: 10, yMin: 10, xMax: 50, yMax: 50, imageWidth: 100, imageHeight: 100,
  provenance: 'REAL', modelName: 'm', modelVersion: '1', myCurrentVersion: 0, myVerdict: null, dispute: null, required, history,
});
const vframe = (id: string, ms: number, ...detections: ReviewDetection[]): ReviewFrame => ({ id, name: id, timestampMs: ms, gps: 'ABSENT', detections, kind: 'frame', videoId: 'v1' });
const counts = (over: Partial<ReadinessCounts>): ReadinessCounts => ({
  flights: 1, flightsWithoutEvidence: 0, sources: 1, sourcesAnalysed: 1, sourcesFailed: 0, sourcesInProgress: 0, sourcesNotAnalysed: 0, sourcesWithoutBoxes: 0,
  videosExtracting: 0, videosExtractionFailed: 0, detections: 0, detectionsResolved: 0, detectionsNotReviewed: 0, detectionsUnsure: 0, openDisputes: 0,
  mockDetections: 0, realDetections: 0, mockSources: 0, noBoxNotReviewed: 0, noBoxUnresolved: 0, ...over,
});
const nb = (effective: SourceReviewsDto['effective']): SourceReviewsDto => ({ attemptId: 'a', mediaId: 'm', frameId: null, mediaName: 'x', timestampMs: null, provenance: 'REAL', myCurrentVersion: 0, versions: [], effective });

// A group of 4 Tire boxes within 2 s (frames at 0/0.5/1/1.5 s), a Container on the third frame, and a Tire at 9 s.
const group4 = () => [vframe('g1', 0, det(1)), vframe('g2', 500, det(2)), vframe('g3', 1000, det(3), det(5, 'Container')), vframe('g4', 1500, det(4)), vframe('g9', 9000, det(9))];

describe('R4 pure rules', () => {
  it('findingList walks every detection in queue order', () => {
    expect(findingList(group4()).map(x => x.id)).toEqual([1, 2, 3, 5, 4, 9]);
  });
  it('D19a group: same class, same video, within the window; never images; none when alone', () => {
    const f = group4();
    expect(GROUP_WINDOW_MS).toBe(2000);
    expect(groupOf(f, 0, 1).map(g => g.id)).toEqual([1, 2, 3, 4]);
    expect(groupOf(f, 2, 5)).toEqual([]); // the Container has no partner
    expect(groupOf(f, 4, 9)).toEqual([]); // 9 s is outside the window
    expect(groupOf(f.map(x => ({ ...x, kind: 'image' as const })), 0, 1)).toEqual([]);
  });
});

describe('R4 Review page', () => {
  let frames: () => ReviewFrame[]; let saved: number[];
  function open(query: Record<string, string> = {}, noBox: SourceReviewsDto[] = []) {
    saved = [];
    const api: Partial<DataApi> = {
      isMock: false,
      reviewFrames: () => of(frames()), noBoxSources: () => of(noBox),
      // R4c: the current frame is a boxed target, so M opens the missed-risk form.
      missedRisks: () => of(frames().map(fr => ({ attemptId: 'att-' + fr.id, mediaId: fr.id, frameId: null, mediaName: fr.name, timestampMs: null, imageWidth: null, imageHeight: null, records: [] }))),
      jobs: () => of([{ missionCode: 'M-1' } as never]), flights: () => of([{ code: 'F1' } as never]),
      reportReadiness: () => {
        const req = frames().flatMap(f => f.detections).filter(d => d.required).length;
        return of({ missionCode: 'M-1', counts: counts({ detectionsNotReviewed: req, noBoxNotReviewed: noBox.filter(s => !s.effective).length }) } as ReportReadiness);
      },
      submitReview: (fr: ReviewFrame, d: Record<number, Decision>) => {
        const ids = Object.keys(d).map(Number); saved.push(...ids);
        return of(ids.map(id => ({ detectionId: id, myCurrentVersion: 1, dispute: null,
          versions: [{ reviewerPublicUid: 'ME', versionNo: 1, verdict: d[id], comment: null, createdAtUtc: '2026-12-07T09:00:00Z', isCurrent: true, isMine: true }] })));
      },
      mediaBlob: () => of(new Blob()), frameBlob: () => of(new Blob()),
    };
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: DataApi, useValue: api },
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ code: 'F1' }) }, queryParamMap: of(convertToParamMap(query)) } }] });
    const f = TestBed.createComponent(Review); f.detectChanges();
    return { f, c: f.componentInstance, el: f.nativeElement as HTMLElement };
  }
  const key = (c: Review, k: string, target: EventTarget = document.body, ctrl = false) => {
    const e = new KeyboardEvent('keydown', { key: k, ctrlKey: ctrl }); Object.defineProperty(e, 'target', { value: target }); c.shortcut(e);
  };

  it('progress header, Finding X of Y with previous/next, and previous/next required (wrapping)', () => {
    frames = () => group4().map(f => ({ ...f, detections: f.detections.map(d => (d.id === 2 ? { ...d, required: false, myCurrentVersion: 1 } : d)) }));
    const { f, c, el } = open({}, [nb(null)]);
    f.detectChanges();
    expect(el.textContent).toContain('Required: 6 in this mission (server)'); // 5 required boxes + 1 no-box
    expect(el.textContent).toContain('Reviewed by you: 1 / 6 findings');
    expect(el.textContent).toContain('No-box pending: 1');
    expect(el.textContent).toContain('Saved on the server'); // REAL wording kept (isMock false)
    expect(el.textContent).toContain('Frames reviewed by you');
    expect(el.textContent).toContain('AI findings reviewed1 / 6');
    expect(el.querySelector('.kb-sw input')!.getAttribute('role')).toBe('switch');
    expect(el.textContent).toContain('Finding 1 of 6');
    c.stepFinding(1); expect(c.selDet()).toBe(2);
    c.stepFinding(1); c.stepFinding(1); expect(c.selDet()).toBe(5);
    c.stepFinding(-1); expect(c.selDet()).toBe(3);
    c.openDet(0, 1);
    c.stepRequired(1); expect(c.selDet()).toBe(3); // 2 is reviewed, skipped
    c.stepRequired(-1); expect(c.selDet()).toBe(1);
    c.stepRequired(-1); expect(c.selDet()).toBe(9); // wraps backwards
  });

  it('Decision A: ?start=required (from AI Analysis) opens the first required finding you have not reviewed; never sets a verdict', () => {
    frames = () => group4().map(f => ({ ...f, detections: f.detections.map(d =>
      d.id === 1 ? { ...d, required: true, myCurrentVersion: 1 } : d.id === 2 ? { ...d, required: false, myCurrentVersion: 1 } : d) }));
    const a = open({ start: 'required' });
    expect([a.c.idx(), a.c.selDet()]).toEqual([2, 3]); // 1 (yours, still required) and 2 (reviewed) are skipped
    expect(a.c.dec()).toEqual({}); expect(saved).toEqual([]);
    TestBed.resetTestingModule();
    const b = open(); expect([b.c.idx(), b.c.selDet()]).toEqual([0, 0]); // other entries keep the R3 landing
    TestBed.resetTestingModule();
    const c = open({ start: 'required', detection: '4' }); expect(c.c.selDet()).toBe(4); // an explicit deep link wins
  });

  it('deep link ?detection= opens its frame and selects it; an unknown id shows a notice and hides nothing', () => {
    frames = group4;
    const a = open({ detection: '4' });
    expect([a.c.idx(), a.c.selDet()]).toEqual([3, 4]);
    TestBed.resetTestingModule();
    const b = open({ detection: '999' }); b.f.detectChanges();
    expect(b.c.idx()).toBe(0);
    expect(b.el.textContent).toContain("Finding #999 is not in this flight's current review queue");
  });

  it('D19a group of 4 is presentation only: each member needs its own record (4 saves for 4 boxes)', () => {
    frames = group4;
    const { f, c, el } = open();
    expect(el.textContent).toContain('Possibly the same object');
    expect(el.querySelectorAll('.grp .chipbtn').length).toBe(4);
    for (const [i, id] of [[0, 1], [1, 2], [2, 3], [3, 4]]) {
      c.openDet(i, id); c.pick(c.cur()!.id, id, 'CORRECT');
      if (id === 3) c.pick(c.cur()!.id, 5, 'FALSE_POSITIVE'); // frame g3 also holds the Container
      c.submit(c.cur()!); f.detectChanges();
    }
    expect(saved.filter(id => id <= 4).sort()).toEqual([1, 2, 3, 4]); // one record per member; no group verdict
    expect(c.reviewedById(4)).toBe(true);
    expect(el.textContent).toContain('History (1 version)');
  });

  it('keyboard: 1–4 pick, N/P move, Ctrl+Enter saves; ignored in text fields; can be switched off', () => {
    frames = group4;
    const { c } = open();
    key(c, '2'); expect(c.decision(c.cur()!, 1)).toBe('FALSE_POSITIVE');
    key(c, '4', document.createElement('textarea')); expect(c.decision(c.cur()!, 1)).toBe('FALSE_POSITIVE');
    key(c, 'Enter', document.body, true); expect(saved).toEqual([1]);
    key(c, 'n'); expect(c.selDet()).toBe(2);
    key(c, 'p'); expect(c.selDet()).toBe(9); // 1 was just saved, so it is no longer required: wraps to the last
    c.kb.set(false); key(c, 'n'); expect(c.selDet()).toBe(9);
  });

  it('keyboard never acts from the no-box section or from any form control', () => {
    frames = group4;
    const { c } = open();
    const noBox = document.createElement('app-no-box-review'); const note = document.createElement('textarea'); noBox.appendChild(note);
    const radio = document.createElement('input'); radio.type = 'radio'; noBox.appendChild(radio);
    const otherRadio = document.createElement('input'); otherRadio.type = 'radio';
    key(c, '1', radio); key(c, '1', otherRadio); key(c, 'n', otherRadio);
    expect(c.decision(c.cur()!, 1)).toBeUndefined();
    expect(c.selDet()).toBe(0);
    c.pick(c.cur()!.id, 1, 'CORRECT');
    key(c, 'Enter', note, true); expect(saved).toEqual([]); // Ctrl+Enter in the no-box note never saves a detection review
  });

  it('R4c: M opens the missed-risk form for the current frame; keys typed in that form never act on the detection review', () => {
    frames = group4;
    const { f, c, el } = open();
    expect(el.textContent).toContain('Human-marked missed risks (not AI)');
    key(c, 'm'); f.detectChanges();
    expect(el.querySelector('form[aria-label="Mark missed risk"]')).toBeTruthy();
    const form = el.querySelector('app-missed-risk')!; const note = form.querySelector('textarea')!;
    key(c, '1', note); expect(c.decision(c.cur()!, 1)).toBeUndefined();
    c.pick(c.cur()!.id, 1, 'CORRECT');
    key(c, 'Enter', note, true); expect(saved).toEqual([]); // Ctrl+Enter in the missed-risk note never saves the detection review
    c.kb.set(false); f.detectChanges();
  });

  it('all required reviewed: says so and offers Continue to report readiness for the mission', () => {
    frames = () => group4().map(f => ({ ...f, detections: f.detections.map(d => ({ ...d, required: false, myCurrentVersion: 1 })) }));
    const { f, el } = open(); f.detectChanges();
    expect(el.textContent).toContain('All required AI findings on this flight are reviewed.');
    const a = [...el.querySelectorAll('a')].find(x => x.textContent?.includes('Continue: Report readiness'))!;
    expect(a.getAttribute('href')).toBe('/reports?mission=M-1');
  });
});
