import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FlightDto, MissionDto, ReportReadiness, ReportRow, canEditMission, canManageMission } from '../../core/models';

/**
 * R2 (DEC-B2): the nine-stage mission journey. Every status is read from existing server data (mission, flights,
 * readiness, report versions); nothing here decides eligibility, and no progress is kept on the client.
 */
export type StageStatus = 'done' | 'progress' | 'blocked' | 'locked' | 'notset';
export interface StageLink { path: string[]; query?: Record<string, string> }
export interface Stage { n: number; label: string; status: StageStatus; text: string; link?: StageLink }

export const STAGE_LABELS = ['Mission', 'Inspection area', 'Planned flight sites', 'Upload', 'AI analysis', 'Human review', 'Report readiness', 'SPHI FINAL approval', 'PDF'];
/** Readiness blocker codes owned by stages 4–6; any other code is shown at stage 7, so none is ever dropped. */
const UPLOAD = ['EMPTY_FLIGHT'];
const ANALYSIS = ['NOT_ANALYSED', 'ANALYSIS_RUNNING', 'FRAMES_PENDING', 'AI_FAILED', 'FRAMES_FAILED'];
const REVIEW = ['NOT_REVIEWED', 'UNSURE', 'OPEN_DISPUTE', 'NO_BOX_NOT_REVIEWED', 'NO_BOX_UNRESOLVED'];

/** The flight a per-flight stage should open: the selected one when it needs that stage, else the first that does. */
function pick(flights: FlightDto[], state: string, selected?: string | null): FlightDto | undefined {
  return flights.find(f => f.code === selected && f.state === state) ?? flights.find(f => f.state === state) ?? flights.find(f => f.code === selected) ?? flights[0];
}

/** Follow-up A (Abi V3, 8 Dec): mission-page review entries open the first outstanding required finding. */
const START = { start: 'required' };

/** Server-derived flight state (Planned → Uploaded → Analyzed → Reviewed → Completed) mapped to the flight's next page. */
export function flightNext(f: FlightDto, missionCode: string): { label: string; link?: StageLink } {
  switch (f.state) {
    case 'Planned': return { label: 'Upload evidence', link: { path: ['/flights', f.code, 'upload'] } };
    case 'Uploaded': return { label: 'AI analysis', link: { path: ['/flights', f.code, 'analysis'] } };
    case 'Analyzed': return { label: 'Human review', link: { path: ['/flights', f.code, 'review'], query: START } };
    case 'Reviewed': return { label: 'Mark flight completed', link: { path: ['/missions', missionCode, 'flights'] } };
    default: return { label: 'Done' };
  }
}

/** r = null: readiness could not be loaded, so stages 4–9 are shown as unavailable rather than guessed. */
export function missionStages(m: MissionDto, flights: FlightDto[], r: ReportReadiness | null, reports: ReportRow[], selected?: string | null): Stage[] {
  const all = stagesFor(m, flights, r, reports, selected);
  if (canEditMission(m)) return all;
  // A Viewer sees every stage but cannot plan, upload, run AI or review: those steps are locked with the reason, never a dead end.
  return all.map(x => x.n >= 3 && x.n <= 6 && (x.status === 'progress' || x.status === 'blocked')
    ? { ...x, status: 'locked' as const, text: x.text + ' Read-only access: the owner or an editor does this step.' } : x);
}

function stagesFor(m: MissionDto, flights: FlightDto[], r: ReportReadiness | null, reports: ReportRow[], selected?: string | null): Stage[] {
  const s =(n: number, status: StageStatus, text: string, link?: StageLink): Stage => ({ n, label: STAGE_LABELS[n - 1], status, text, link });
  const active = m.state === 'Active';
  const reportsLink: StageLink = { path: ['/reports'], query: { mission: m.code } };
  const withSite = flights.filter(f => f.site).length;
  const head = [
    m.state !== 'Draft' ? s(1, 'done', `Mission ${m.state}.`)
      : canManageMission(m) ? s(1, 'progress', 'Draft: activate the mission to start uploading evidence.')
      : s(1, 'locked', 'Draft: the mission owner or a supervising SPHI activates it.'),
    m.inspectionRadiusM && m.location ? s(2, 'done', `${m.inspectionRadiusM} m around the mission map location.`)
      : m.inspectionRadiusM ? s(2, 'progress', `${m.inspectionRadiusM} m radius set. Add a map location so flight sites can be checked.`)
      : s(2, 'notset', 'Not set: add an inspection radius (50–5000 m) on the mission.'),
    flights.length ? s(3, 'done', `${flights.length} flight(s) planned, ${withSite} with a site.`, { path: ['/missions', m.code, 'flights'] })
      : s(3, 'progress', 'Plan the first flight.', { path: ['/missions', m.code, 'flights'] }),
  ];
  if (!r) return [...head, ...[4, 5, 6, 7, 8, 9].map(n => s(n, 'locked', 'Progress could not be loaded.'))];

  const c = r.counts;
  const codes = (list: string[]) => r.blockers.filter(b => list.includes(b.code));
  const texts = (list: string[]) => codes(list).map(b => b.text).join(' ');
  const flightLink = (state: string, page: string): StageLink | undefined => { const f = pick(flights, state, selected); return f && { path: ['/flights', f.code, page], query: page === 'review' ? START : undefined }; };
  const notActive = `The mission is ${m.state}; uploads and AI runs need an Active mission.`;
  const uploadDone = c.flights > 0 && c.flightsWithoutEvidence === 0;
  const empty = flights.filter(f => f.state === 'Planned').map(f => f.code).join(', ');

  const upload = uploadDone ? s(4, 'done', `Evidence uploaded for all ${c.flights} flight(s).`)
    : !c.flights ? s(4, 'locked', 'Add a flight first.')
    : !active ? s(4, 'locked', notActive)
    : s(4, 'progress', `${c.flightsWithoutEvidence} flight(s) have no evidence yet${empty ? ': ' + empty : ''}.`, flightLink('Planned', 'upload'));

  const failed = codes(['AI_FAILED', 'FRAMES_FAILED']).length > 0;
  const analysing = codes(ANALYSIS).length > 0;
  const analysis = c.sources === 0 && c.videosExtracting === 0 ? s(5, 'locked', 'Upload evidence first.')
    : (failed || analysing) && !active ? s(5, 'locked', notActive + ' ' + texts(ANALYSIS))
    : failed ? s(5, 'blocked', texts(ANALYSIS) + ' Re-run the failed items on the AI analysis page.', flightLink('Uploaded', 'analysis'))
    : analysing ? s(5, 'progress', texts(ANALYSIS), flightLink('Uploaded', 'analysis'))
    // Complete only when every flight meets it: an empty flight has nothing analysed yet.
    : !uploadDone ? s(5, 'progress', `All uploaded evidence is analysed; ${c.flightsWithoutEvidence} flight(s) still have no evidence.`, flightLink('Planned', 'upload'))
    : s(5, 'done', `${c.sourcesAnalysed} image(s)/frame(s) analysed.`);

  const reviewing = codes(REVIEW).filter(b => b.code !== 'OPEN_DISPUTE').length > 0;
  const partial = analysing || failed ? ` (${c.sourcesAnalysed} of ${c.sources} image(s)/frame(s) reviewable now)` : '';
  const review = c.sourcesAnalysed === 0 ? s(6, 'locked', 'No analysed image or frame yet.')
    : codes(['OPEN_DISPUTE']).length ? s(6, 'blocked', texts(REVIEW), flightLink('Analyzed', 'review'))
    : reviewing ? s(6, 'progress', texts(REVIEW) + partial, flightLink('Analyzed', 'review'))
    : analysing || failed || !uploadDone ? s(6, 'progress', 'Every analysed finding is reviewed; review continues when the remaining evidence is analysed.')
    : s(6, 'done', `${c.detectionsResolved} of ${c.detections} AI finding(s) reviewed.`);

  const final = reports.find(x => x.kind === 'FINAL');
  const draft = reports.find(x => x.kind === 'DRAFT');
  const other = r.blockers.filter(b => ![...UPLOAD, ...ANALYSIS, ...REVIEW].includes(b.code));
  const readiness = r.blockers.length
    ? s(7, 'blocked', `${r.blockers.length} item(s) pending before FINAL.${other.length ? ' ' + other.map(b => b.text).join(' ') : ''}`, reportsLink)
    : s(7, 'done', 'No item is pending before FINAL.', reportsLink);
  const sign = final ? s(8, 'done', `FINAL ${final.code} issued.`, reportsLink)
    : r.missionState !== 'Active' ? s(8, 'locked', 'Reports are generated while the mission is Active.', reportsLink)
    : r.blockers.length ? s(8, 'locked', 'Resolve the items pending before FINAL first.', reportsLink)
    : r.canGenerateFinal ? s(8, 'progress', 'FINAL can be signed off now.', reportsLink)
    : s(8, 'locked', 'FINAL is issued by an SPHI of this unit who does not own the mission.', reportsLink);
  const pdf = final ? s(9, 'done', `FINAL PDF ${final.code} available.`, reportsLink)
    : draft ? s(9, 'progress', `DRAFT ${draft.code} available; the FINAL PDF is pending.`, reportsLink)
    : r.canGenerateDraft ? s(9, 'progress', 'No report yet. A DRAFT can be generated.', reportsLink)
    : s(9, 'locked', r.missionState !== 'Active' ? 'Reports are generated while the mission is Active.' : 'Only the mission owner or a supervising SPHI can generate reports.', reportsLink);
  return [...head, upload, analysis, review, readiness, sign, pdf];
}

/** Continue = the first stage that needs work and is not locked; null when nothing is actionable. */
export const nextStage = (stages: Stage[]) => stages.find(x => x.status === 'progress' || x.status === 'blocked') ?? null;

const MARK: Record<StageStatus, string> = { done: '✓', progress: '◐', blocked: '⚠', locked: '🔒', notset: '○' };
const WORD: Record<StageStatus, string> = { done: 'done', progress: 'in progress', blocked: 'blocked', locked: 'locked', notset: 'not set' };

@Component({
  selector: 'ag-mission-stepper',
  imports: [RouterLink],
  template: `
    @let cur = current();
    <nav aria-label="Mission stages">
      <p class="where">@if (cur) { Stage {{ cur.n }} of 9: <b>{{ cur.label }}</b> } @else { All stages are done or waiting on someone else. }</p>
      <ol>
        @for (x of stages(); track x.n) {
          <li [class]="x.status">
            @if (x.link) {
              <a [routerLink]="x.link.path" [queryParams]="x.link.query" [attr.aria-current]="x === cur ? 'step' : null">
                <span class="mk" aria-hidden="true">{{ mark[x.status] }}</span> <span class="nm">{{ x.n }} {{ x.label }}</span><span class="sr-only">, {{ word[x.status] }}</span></a>
            } @else {
              <span class="nolink" [attr.aria-current]="x === cur ? 'step' : null">
                <span class="mk" aria-hidden="true">{{ mark[x.status] }}</span> <span class="nm">{{ x.n }} {{ x.label }}</span><span class="sr-only">, {{ word[x.status] }}</span></span>
            }
            <small>{{ x.text }}</small>
          </li>
        }
      </ol>
      @if (cur) {
        <p class="go">@if (cur.link) { <a class="btn" [routerLink]="cur.link.path" [queryParams]="cur.link.query">Continue: {{ cur.label }} ▶</a> }
          @else { <button class="btn" type="button" (click)="act.emit(cur)">Continue: {{ cur.label }} ▶</button> }</p>
      }
    </nav>`,
  styles: `
    ol { list-style: none; padding: 0; margin: .5rem 0; display: grid; gap: .5rem; grid-template-columns: 1fr; }
    @media (min-width: 1024px) { ol { grid-template-columns: repeat(9, minmax(0, 1fr)); } }
    li { border: 1px solid var(--ag-border); border-radius: 10px; padding: .5rem .6rem; background: var(--ag-surface); min-width: 0; }
    li.done { border-color: #cfe5d6; } li.blocked { border-color: #ecd9ae; background: #fdf3df; } li.locked, li.notset { background: #f3f5f4; }
    li a, .nolink { display: block; font-weight: 700; font-size: 13.5px; color: var(--ag-text); text-decoration: none; overflow-wrap: anywhere; }
    li a { color: var(--ag-primary-hover); text-decoration: underline; }
    [aria-current='step'] { outline: 2px solid var(--ag-primary); outline-offset: 3px; border-radius: 6px; }
    small { display: block; color: var(--ag-muted); font-size: 12px; margin-top: .2rem; overflow-wrap: anywhere; }
    .where { margin: 0; font-size: 14px; } .go { margin: .5rem 0 0; }`,
})
export class MissionStepper {
  stages = input.required<Stage[]>();
  /** Continue for a stage with no page of its own (stage 1: the Lifecycle panel on this page). */
  act = output<Stage>();
  current = () => nextStage(this.stages());
  mark = MARK; word = WORD;
}
