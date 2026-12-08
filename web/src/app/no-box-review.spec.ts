import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import axe from 'axe-core';
import { Observable, of } from 'rxjs';
import { DataApi } from './core/data.api';
import { BatchSourceReviewDto, SourceReviewsDto, SourceVerdict } from './core/models';
import { BATCH_MAX, NoBoxReview, batchable, canDecide } from './features/review/no-box';

const src = (id: string, over: Partial<SourceReviewsDto> = {}): SourceReviewsDto => ({
  attemptId: id, mediaId: 'm-' + id, frameId: null, mediaName: `img-${id}.png`, timestampMs: null, provenance: 'REAL',
  myCurrentVersion: 0, versions: [], effective: null, ...over,
});

describe('C-04 4.1 no-box review rules', () => {
  it('needs a decision, and a note for "missed by AI"', () => {
    expect(canDecide(undefined, '')).toBe(false);
    expect(canDecide('CORRECT', '')).toBe(true);
    expect(canDecide('UNSURE', '')).toBe(true);
    expect(canDecide('INCORRECT', '  ')).toBe(false);
    expect(canDecide('INCORRECT', 'water in a tyre, top left')).toBe(true);
    expect(canDecide('CORRECT', 'x'.repeat(501))).toBe(false);
  });
  it('lets only undecided images join a batch', () => {
    expect(batchable(src('a'))).toBe(true);
    expect(batchable(src('b', { myCurrentVersion: 1 }))).toBe(false);
  });
});

describe('NoBoxReview', () => {
  let calls: { single: [string, SourceVerdict, string, number][]; batch: string[][] };
  let list: SourceReviewsDto[];

  function make(query: Record<string, string> = {}) {
    calls = { single: [], batch: [] };
    const api: Partial<DataApi> = {
      isMock: false,
      noBoxSources: () => of(list),
      mediaBlob: () => of(new Blob()), frameBlob: () => of(new Blob()),
      submitSourceReview: (id: string, v: SourceVerdict, c: string, e: number): Observable<SourceReviewsDto> => {
        calls.single.push([id, v, c, e]);
        return of(src(id, { myCurrentVersion: e + 1, effective: v === 'UNSURE' ? null : v, versions: [{ reviewerPublicUid: 'AG-1', versionNo: e + 1, verdict: v, comment: c || null, createdAtUtc: '', isCurrent: true, isMine: true }] }));
      },
      batchSourceReview: (ids: string[]): Observable<BatchSourceReviewDto> => {
        calls.batch.push(ids);
        return of({ batchId: 'b1', count: ids.length, sources: ids.map(id => src(id, { myCurrentVersion: 1, effective: 'CORRECT' })) });
      },
    };
    TestBed.configureTestingModule({ providers: [{ provide: DataApi, useValue: api }, { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ code: 'AG-F-1' }), queryParamMap: convertToParamMap(query) } } }] });
    const f = TestBed.createComponent(NoBoxReview); f.detectChanges();
    return f;
  }

  afterEach(() => TestBed.resetTestingModule());

  it('?attempt= highlights and focuses that card only, records nothing; an unknown id says so and shows the full list', async () => {
    list = [src('a'), src('b')];
    const f = make({ attempt: 'b' }); await new Promise(r => setTimeout(r)); f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    expect(el.querySelector('#nb-b')!.classList.contains('hl')).toBe(true);
    expect(el.querySelector('#nb-a')!.classList.contains('hl')).toBe(false);
    expect(el.querySelectorAll('input:checked').length).toBe(0);
    expect(calls.single.length + calls.batch.length).toBe(0);
    TestBed.resetTestingModule();
    const g = make({ attempt: 'zzz' }); g.detectChanges();
    expect(g.nativeElement.textContent).toContain('not in the no-box list');
    expect(g.nativeElement.querySelectorAll('article').length).toBe(2);
  });

  it('shows nothing when no image lacks an AI box', () => {
    list = [];
    expect(make().nativeElement.textContent.trim()).toBe('');
  });

  it('saves a missed risk only with a note, and a batch sends exactly the ticked images', () => {
    list = [src('a'), src('b'), src('c', { myCurrentVersion: 1, effective: 'CORRECT' })];
    const f = make(); const c = f.componentInstance;
    expect(f.nativeElement.textContent).toContain('2 need a decision');
    expect(f.nativeElement.querySelectorAll('input[type=checkbox]').length).toBe(2); // the decided one cannot join a batch

    c.pick('a', 'INCORRECT'); f.detectChanges();
    expect(c.canDecide(c.choice()['a'], c.note()['a'] ?? '')).toBe(false);
    c.setNote('a', 'standing water, lower right'); c.save(list[0]); f.detectChanges();
    expect(calls.single).toEqual([['a', 'INCORRECT', 'standing water, lower right', 0]]);
    expect(c.items().find(x => x.attemptId === 'a')!.effective).toBe('INCORRECT');

    c.toggle('b'); c.saveBatch(); f.detectChanges();
    expect(calls.batch).toEqual([['b']]);
    expect(c.open()).toBe(0);
    expect(c.sel().size).toBe(0);
  });

  it('never ticks more than the batch maximum', () => {
    list = Array.from({ length: BATCH_MAX + 2 }, (_, i) => src('s' + i));
    const c = make().componentInstance;
    list.forEach(s => c.toggle(s.attemptId));
    expect(c.sel().size).toBe(BATCH_MAX);
  });

  it('has no serious axe violations', async () => {
    list = [src('a'), src('b', { versions: [{ reviewerPublicUid: 'AG-2', versionNo: 1, verdict: 'UNSURE', comment: null, createdAtUtc: '', isCurrent: true, isMine: false }] })];
    const f = make(); await f.whenStable(); f.detectChanges();
    const r = await axe.run(f.nativeElement, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(r.violations.filter(v => v.impact === 'serious' || v.impact === 'critical' || v.impact === 'moderate').map(v => v.id)).toEqual([]);
  });
});
