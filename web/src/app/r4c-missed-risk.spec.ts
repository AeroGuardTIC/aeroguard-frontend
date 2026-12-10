import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import axe from 'axe-core';
import { Observable, of } from 'rxjs';
import { DataApi } from './core/data.api';
import { MissedRiskRecordDto, MissedRiskSourceDto } from './core/models';
import { MISSED_CLASSES, MissedRisk, canSaveMissed, classText } from './features/review/missed-risk';

const v = (n: number, comment: string, over: Partial<MissedRiskRecordDto['current']> = {}) =>
  ({ versionNo: n, riskClass: null, comment, box: null, isWithdrawn: false, createdAtUtc: '2026-12-10T00:00:00Z', ...over });
const rec = (key: string, mine: boolean, versions: MissedRiskRecordDto['versions']): MissedRiskRecordDto =>
  ({ recordKey: key, reviewerPublicUid: mine ? 'AG-1' : 'AG-2', isMine: mine, current: versions[versions.length - 1], versions });
const target = (records: MissedRiskRecordDto[] = []): MissedRiskSourceDto =>
  ({ attemptId: 'att-1', mediaId: 'img-1', frameId: null, mediaName: 'a.png', timestampMs: null, imageWidth: 80, imageHeight: 50, records });

describe('R4c missed-risk rules', () => {
  it('needs 3 to 1000 characters saying what and where; class is optional', () => {
    expect(canSaveMissed('  ab ')).toBe(false);
    expect(canSaveMissed('a tyre')).toBe(true);
    expect(canSaveMissed('x'.repeat(1001))).toBe(false);
    expect(MISSED_CLASSES.map(c => c.v)).toEqual(['Artificial Container', 'Breeding Place', 'Drain-Inlet', 'Tire', 'OTHER']);
    expect([classText(null), classText('OTHER'), classText('Tire')]).toEqual(['Class not specified', 'Other', 'Tire']);
  });
});

describe('MissedRisk', () => {
  let list: MissedRiskSourceDto[];
  let calls: unknown[][];

  function make(frameId = 'img-1') {
    calls = [];
    const api: Partial<DataApi> = {
      isMock: false,
      missedRisks: () => of(list),
      createMissedRisk: (id: string, cls: string | null, c: string): Observable<MissedRiskSourceDto> => {
        calls.push(['create', id, cls, c]);
        return of(target([rec('k1', true, [v(1, c.trim(), { riskClass: cls })])]));
      },
      missedRiskVersion: (key: string, expected: number, change: { riskClass: string | null; comment: string } | 'WITHDRAW'): Observable<MissedRiskSourceDto> => {
        calls.push(['version', key, expected, change]);
        const head = list[0].records[0].current;
        const next = change === 'WITHDRAW' ? v(expected + 1, head.comment, { isWithdrawn: true }) : v(expected + 1, change.comment, { riskClass: change.riskClass });
        return of(target([rec(key, true, [...list[0].records[0].versions, next])]));
      },
    };
    TestBed.configureTestingModule({ providers: [{ provide: DataApi, useValue: api }, { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ code: 'AG-F-1' }) } } }] });
    const f = TestBed.createComponent(MissedRisk); f.componentRef.setInput('frameId', frameId); f.detectChanges();
    return f;
  }
  afterEach(() => TestBed.resetTestingModule());

  it('shows nothing for a frame that is not a boxed target', () => {
    list = [target()];
    const f = make('other-frame');
    expect(f.nativeElement.textContent.trim()).toBe('');
    expect(f.componentInstance.open()).toBe(false);
  });

  it('records a missed risk with an optional class only once the comment is long enough', async () => {
    list = [target()];
    const f = make(); const el: HTMLElement = f.nativeElement;
    expect(el.textContent).toContain('Human-marked missed risks (not AI)');
    expect(el.querySelector('button[aria-keyshortcuts="M"]')).toBeTruthy();
    expect(f.componentInstance.open()).toBe(true); f.detectChanges();
    const save = () => [...el.querySelectorAll('button')].find(b => b.textContent?.includes('Save record')) as HTMLButtonElement;
    f.componentInstance.note.set('ab'); f.detectChanges();
    expect(save().disabled).toBe(true);
    f.componentInstance.cls.set('Tire'); f.componentInstance.note.set('water in a tyre, bottom left'); f.detectChanges();
    expect(save().disabled).toBe(false);
    expect((await axe.run(el)).violations).toEqual([]);
    save().click(); f.detectChanges();
    expect(calls).toEqual([['create', 'att-1', 'Tire', 'water in a tyre, bottom left']]);
    expect(el.textContent).toContain('listed in the report as human-marked, not AI');
    expect(el.querySelector('.rec')!.textContent).toContain('You · Tire · v1');
  });

  it('offers a record of an earlier run for one-click re-confirmation on this run (I-7.6)', () => {
    list = [{ ...target(), earlierRuns: [rec('old', false, [v(1, 'water in a drain', { riskClass: 'Drain-Inlet' })])] }];
    const f = make(); const el: HTMLElement = f.nativeElement;
    expect(el.textContent).toContain('A missed-risk record exists on an earlier run');
    ([...el.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Copy to this run') as HTMLButtonElement).click(); f.detectChanges();
    expect(calls).toEqual([['create', 'att-1', 'Drain-Inlet', 'water in a drain']]);
    expect(el.textContent).not.toContain('A missed-risk record exists on an earlier run');
    expect(el.textContent).toContain('Re-confirmed on this run');
  });

  it('lets only the author edit or withdraw, appending a version each time', () => {
    list = [target([rec('k1', true, [v(1, 'standing water')])]), ];
    const f = make(); const el: HTMLElement = f.nativeElement; const c = f.componentInstance;
    const btn = (t: string) => [...el.querySelectorAll('button')].find(b => b.textContent?.trim() === t) as HTMLButtonElement;
    btn('Edit').click(); f.detectChanges();
    c.note.set('standing water, left edge'); f.detectChanges();
    btn('Save record').click(); f.detectChanges();
    expect(calls[0]).toEqual(['version', 'k1', 1, { riskClass: null, comment: 'standing water, left edge' }]);
    list = [c.target()!];
    btn('Withdraw').click(); f.detectChanges();
    expect(calls[1]).toEqual(['version', 'k1', 2, 'WITHDRAW']);
    expect(el.textContent).toContain('Withdrawn');
    expect(btn('Edit')).toBeUndefined();

    TestBed.resetTestingModule();
    list = [target([rec('k2', false, [v(1, 'someone else')])])];
    const g = make();
    expect(g.nativeElement.textContent).toContain('AG-2');
    expect([...g.nativeElement.querySelectorAll('button')].some((b: HTMLButtonElement) => b.textContent?.trim() === 'Edit')).toBe(false);
  });
});
