import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import axe from 'axe-core';
import { FlightDto, MissionDto, ReadinessCounts, ReadinessItem, ReportReadiness, ReportRow } from './core/models';
import { MissionStepper, flightNext, missionStages, nextStage, stageChip } from './features/missions/mission-stages';

const mission = (state = 'Active', access = 'OWNER') => ({ code: 'M-1', state, access }) as MissionDto;
const fl = (code: string, state: string, site = false) => ({ code, state, site: site ? { lat: 7, lon: 80 } : null }) as FlightDto;
const zero: ReadinessCounts = { flights: 0, flightsWithoutEvidence: 0, sources: 0, sourcesAnalysed: 0, sourcesFailed: 0, sourcesInProgress: 0, sourcesNotAnalysed: 0, sourcesWithoutBoxes: 0,
  videosExtracting: 0, videosExtractionFailed: 0, detections: 0, detectionsResolved: 0, detectionsNotReviewed: 0, detectionsUnsure: 0, openDisputes: 0, mockDetections: 0, realDetections: 0, mockSources: 0 };
const ready = (counts: Partial<ReadinessCounts>, blockers: string[] = [], extra: Partial<ReportReadiness> = {}): ReportReadiness => ({
  missionCode: 'M-1', missionState: 'Active', canGenerate: true, canGenerateDraft: true, canGenerateFinal: false, canSignOffFinal: false,
  blockers: blockers.map((code): ReadinessItem => ({ code, text: code + ' text.' })), disclosures: [], counts: { ...zero, ...counts }, ...extra });
const rpt = (kind: 'DRAFT' | 'FINAL', code = kind + '-1') => ({ kind, code }) as ReportRow;
const status = (st: ReturnType<typeof missionStages>) => st.map(x => x.status);
const at = (st: ReturnType<typeof missionStages>, n: number) => st[n - 1];

describe('R2 mission stages (derived from server data only)', () => {
  it('always nine stages in the approved order; stage 2 is "not set" until R11', () => {
    const st = missionStages(mission(), [], ready({}, ['NO_EVIDENCE']), []);
    expect(st.map(x => x.label)).toEqual(['Mission', 'Inspection area', 'Planned flight sites', 'Upload', 'AI analysis', 'Human review', 'Report readiness', 'SPHI FINAL approval', 'PDF']);
    expect(at(st, 2).status).toBe('notset');
  });

  it('Draft mission: stage 1 in progress and Continue points at it; no flights → stage 3 in progress, upload locked', () => {
    const st = missionStages(mission('Draft'), [], ready({}, ['NO_EVIDENCE'], { missionState: 'Draft', canGenerate: false, canGenerateDraft: false }), []);
    expect(status(st).slice(0, 4)).toEqual(['progress', 'notset', 'progress', 'locked']);
    expect(nextStage(st)?.n).toBe(1);
    expect(at(st, 1).link).toBeUndefined(); // handled on the page (Lifecycle panel)
    // a Viewer or Editor cannot activate: locked with the reason, so Continue never points at an action they lack
    const v = missionStages(mission('Draft', 'VIEWER'), [], ready({}, ['NO_EVIDENCE'], { missionState: 'Draft' }), []);
    expect(at(v, 1)).toMatchObject({ status: 'locked' });
    expect(at(v, 1).text).toContain('owner or a supervising SPHI');
  });

  it('empty flights are named and Continue opens the selected flight when it needs upload', () => {
    const flights = [fl('F1', 'Uploaded', true), fl('F2', 'Planned'), fl('F3', 'Planned')];
    const r = ready({ flights: 3, flightsWithoutEvidence: 2, sources: 2, sourcesNotAnalysed: 2 }, ['NOT_ANALYSED', 'EMPTY_FLIGHT']);
    const st = missionStages(mission(), flights, r, [], 'F3');
    expect(at(st, 3).text).toBe('3 flight(s) planned, 1 with a site.');
    expect(at(st, 4)).toMatchObject({ status: 'progress', link: { path: ['/flights', 'F3', 'upload'] } });
    expect(at(st, 4).text).toContain('F2, F3');
    expect(nextStage(st)?.n).toBe(4);
    // without a selection: the first flight that needs it
    expect(at(missionStages(mission(), flights, r, []), 4).link?.path).toEqual(['/flights', 'F2', 'upload']);
  });

  it('a technical AI failure is "blocked" with Re-run, never done or "no detection"', () => {
    const r = ready({ flights: 1, sources: 3, sourcesAnalysed: 2, sourcesFailed: 1, detections: 1, detectionsResolved: 1 }, ['AI_FAILED']);
    const st = missionStages(mission(), [fl('F1', 'Uploaded')], r, []);
    expect(at(st, 4).status).toBe('done');
    expect(at(st, 5)).toMatchObject({ status: 'blocked', link: { path: ['/flights', 'F1', 'analysis'] } });
    expect(at(st, 5).text).toContain('Re-run');
    expect(at(st, 6).status).toBe('progress'); // completed sources stay reviewable; not done while analysis is incomplete
  });

  it('partial analysis: review reads "x of y reviewable"; an open dispute blocks review', () => {
    const r = ready({ flights: 1, sources: 4, sourcesAnalysed: 3, sourcesInProgress: 1, detections: 2, detectionsNotReviewed: 2 }, ['ANALYSIS_RUNNING', 'NOT_REVIEWED']);
    const st = missionStages(mission(), [fl('F1', 'Uploaded')], r, []);
    expect(at(st, 5).status).toBe('progress');
    expect(at(st, 6).text).toContain('3 of 4 image(s)/frame(s) reviewable now');
    const d = missionStages(mission(), [fl('F1', 'Analyzed')], ready({ flights: 1, sources: 1, sourcesAnalysed: 1, detections: 1, openDisputes: 1 }, ['OPEN_DISPUTE']), []);
    expect(at(d, 6)).toMatchObject({ status: 'blocked', link: { path: ['/flights', 'F1', 'review'], query: { start: 'required' } } });
    expect(flightNext(fl('F1', 'Analyzed'), 'M-1').link).toEqual({ path: ['/flights', 'F1', 'review'], query: { start: 'required' } });
    expect(at(st, 5).link?.query).toBeUndefined(); // only review entries get the first-outstanding landing
  });

  it('analysis and review are not "done" while another flight has no evidence', () => {
    const r = ready({ flights: 2, flightsWithoutEvidence: 1, sources: 1, sourcesAnalysed: 1, detections: 1, detectionsResolved: 1 }, ['EMPTY_FLIGHT']);
    const st = missionStages(mission(), [fl('F1', 'Reviewed'), fl('F2', 'Planned')], r, []);
    expect(status(st).slice(3, 6)).toEqual(['progress', 'progress', 'progress']);
  });

  it('unknown blocker codes are shown at stage 7, never dropped', () => {
    const r = ready({ flights: 1, sources: 1, sourcesAnalysed: 1 }, ['SOMETHING_NEW']);
    const st = missionStages(mission(), [fl('F1', 'Reviewed')], r, []);
    expect(at(st, 7)).toMatchObject({ status: 'blocked' });
    expect(at(st, 7).text).toContain('SOMETHING_NEW text.');
  });

  it('stage 8 follows the server flags only: owner PHI is locked with the SPHI reason; eligible SPHI can sign off', () => {
    const done = { flights: 1, sources: 1, sourcesAnalysed: 1, detections: 1, detectionsResolved: 1 };
    const owner = missionStages(mission(), [fl('F1', 'Reviewed')], ready(done), []);
    expect(status(owner).slice(3, 7)).toEqual(['done', 'done', 'done', 'done']);
    expect(at(owner, 8)).toMatchObject({ status: 'locked' });
    expect(at(owner, 8).text).toContain('SPHI of this unit who does not own the mission');
    expect(at(owner, 9).status).toBe('progress'); // a DRAFT can be generated
    const sphi = missionStages(mission(), [fl('F1', 'Reviewed')], ready(done, [], { canGenerateFinal: true, canSignOffFinal: true }), [rpt('DRAFT')]);
    expect(at(sphi, 8).status).toBe('progress');
    expect(nextStage(sphi)?.n).toBe(8);
    expect(at(sphi, 8).link).toEqual({ path: ['/reports'], query: { mission: 'M-1' } });
  });

  it('a FINAL version completes stages 8 and 9; with blockers stage 8 stays locked', () => {
    const st = missionStages(mission('Completed'), [fl('F1', 'Completed')], ready({ flights: 1, sources: 1, sourcesAnalysed: 1 }, [], { missionState: 'Completed' }), [rpt('FINAL', 'RPT-9')]);
    expect(status(st).slice(6)).toEqual(['done', 'done', 'done']);
    expect(nextStage(st)).toBeNull();
    const b = missionStages(mission(), [fl('F1', 'Analyzed')], ready({ flights: 1, sources: 1, sourcesAnalysed: 1, detections: 1, detectionsNotReviewed: 1 }, ['NOT_REVIEWED']), []);
    expect(at(b, 8).status).toBe('locked');
  });

  it('uploads and AI runs are locked with the reason when the mission is not Active', () => {
    const r = ready({ flights: 1, flightsWithoutEvidence: 1 }, ['NO_EVIDENCE', 'EMPTY_FLIGHT'], { missionState: 'Completed' });
    const st = missionStages(mission('Completed'), [fl('F1', 'Planned')], r, []);
    expect(at(st, 4)).toMatchObject({ status: 'locked' });
    expect(at(st, 4).text).toContain('need an Active mission');
  });

  it('a Viewer: stages 3–6 that need work are locked with the read-only reason; Continue never points at them', () => {
    const flights = [fl('F1', 'Uploaded'), fl('F2', 'Planned')];
    const r = ready({ flights: 2, flightsWithoutEvidence: 1, sources: 2, sourcesAnalysed: 1, sourcesFailed: 1, detections: 1, detectionsNotReviewed: 1 }, ['AI_FAILED', 'NOT_REVIEWED', 'EMPTY_FLIGHT']);
    const st = missionStages(mission('Active', 'VIEWER'), flights, r, []);
    expect(status(st).slice(3, 6)).toEqual(['locked', 'locked', 'locked']);
    expect(at(st, 5).text).toContain('Read-only access');
    expect(nextStage(st)?.n).toBe(7); // the readiness page is viewable read-only
    expect(status(missionStages(mission('Active', 'EDITOR'), flights, r, [])).slice(3, 6)).toEqual(['progress', 'blocked', 'progress']);
    expect(at(missionStages(mission('Active', 'VIEWER'), [], ready({}, ['NO_EVIDENCE']), []), 3).status).toBe('locked');
  });

  it('readiness unavailable → stages 4–9 shown as unavailable, never guessed', () => {
    const st = missionStages(mission(), [fl('F1', 'Planned')], null, []);
    expect(status(st).slice(3)).toEqual(Array(6).fill('locked'));
    expect(at(st, 9).text).toBe('Progress could not be loaded.');
  });

  it('per-flight next step follows the server-derived flight state', () => {
    expect(['Planned', 'Uploaded', 'Analyzed', 'Reviewed', 'Completed'].map(s => flightNext(fl('F1', s), 'M-1').label))
      .toEqual(['Upload evidence', 'AI analysis', 'Human review', 'Mark flight completed', 'Done']);
    expect(flightNext(fl('F1', 'Reviewed'), 'M-1').link?.path).toEqual(['/missions', 'M-1', 'flights']);
  });
});

describe('UI-01 mission journey redesign', () => {
  const kinds = (st: ReturnType<typeof missionStages>) => st.map(x => stageChip(x).kind);
  it('every stage state maps to one of the five visible statuses, from server data only', () => {
    expect(stageChip({ n: 1, label: 'x', status: 'done', text: '' })).toMatchObject({ kind: 'done', text: 'Completed' });
    expect(stageChip({ n: 1, label: 'x', status: 'progress', text: '' })).toMatchObject({ kind: 'progress', text: 'In Progress' });
    expect(stageChip({ n: 1, label: 'x', status: 'blocked', text: '' })).toMatchObject({ kind: 'action', text: 'Action Required' });
    expect(stageChip({ n: 1, label: 'x', status: 'notset', text: '' })).toMatchObject({ kind: 'pending', text: 'Pending' });
    expect(stageChip({ n: 1, label: 'x', status: 'locked', text: '', wait: true })).toMatchObject({ kind: 'pending', text: 'Pending' });
    expect(stageChip({ n: 1, label: 'x', status: 'locked', text: '' })).toMatchObject({ kind: 'locked', text: 'Locked' });
    // Draft mission, flight planned: real states, nothing hardcoded
    const st = missionStages(mission(), [fl('F1', 'Planned')], ready({ flights: 1, flightsWithoutEvidence: 1 }, ['NO_EVIDENCE', 'EMPTY_FLIGHT']), []);
    expect(st.length).toBe(9); expect(kinds(st)[3]).toBe('progress'); expect(kinds(st)[4]).toBe('pending');
    const viewer = missionStages(mission('Active', 'VIEWER'), [fl('F1', 'Planned')], ready({ flights: 1, flightsWithoutEvidence: 1 }, ['EMPTY_FLIGHT']), []);
    expect(kinds(viewer)[3]).toBe('locked'); // read-only permission lock, not "pending"
  });
  it('renders nine connected stages, icons, status chips, a five-item legend and an arrow Continue button', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const f = TestBed.createComponent(MissionStepper);
    f.componentRef.setInput('stages', missionStages(mission(), [fl('F1', 'Planned')], ready({ flights: 1, flightsWithoutEvidence: 1 }, ['NO_EVIDENCE', 'EMPTY_FLIGHT']), []));
    f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    expect(el.querySelectorAll('ol > li .node').length).toBe(9);
    expect(el.querySelectorAll('ol > li .ico ag-icon svg').length).toBe(9);
    expect(el.querySelectorAll('ol > li .chip').length).toBe(9);
    expect([...el.querySelectorAll('.legend li')].map(x => x.textContent!.trim())).toEqual(['Completed', 'In Progress', 'Pending', 'Locked', 'Action Required']);
    const go = el.querySelector('.go a.btn')!;
    expect(go.textContent!.replace(/\s+/g, ' ').trim()).toBe('Continue: Upload'); expect(go.querySelector('ag-icon svg')).not.toBeNull();
    expect(el.querySelector('ol > li.cur')!.textContent).toContain('4 Upload');
  });
});

describe('R2 stepper markup', () => {
  it('an <ol> of stages; only the Continue stage has aria-current="step"; status is announced; axe clean', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const f = TestBed.createComponent(MissionStepper);
    const st = missionStages(mission(), [fl('F1', 'Planned')], ready({ flights: 1, flightsWithoutEvidence: 1 }, ['NO_EVIDENCE', 'EMPTY_FLIGHT']), []);
    f.componentRef.setInput('stages', st);
    f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    expect(el.querySelectorAll('ol > li').length).toBe(9);
    const cur = el.querySelectorAll('[aria-current="step"]');
    expect(cur.length).toBe(1);
    expect(cur[0].textContent).toContain('4 Upload');
    expect(cur[0].textContent).toContain('in progress');
    expect(el.querySelector('.where')?.textContent).toContain('Stage 4 of 9');
    expect(el.querySelector('.go a')?.getAttribute('href')).toBe('/flights/F1/upload');
    const r = await axe.run(el, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(r.violations.filter(v => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  });
});
