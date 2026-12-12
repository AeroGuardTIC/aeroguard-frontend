import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FlightDto, MissionDto, ReportReadiness, ReportRow, canEditMission, canManageMission } from '../../core/models';
import { Icon } from '../shared/ui';

/**
 * R2 (DEC-B2): the nine-stage mission journey. Every status is read from existing server data (mission, flights,
 * readiness, report versions); nothing here decides eligibility, and no progress is kept on the client.
 */
export type StageStatus = 'done' | 'progress' | 'blocked' | 'locked' | 'notset';
export interface StageLink { path: string[]; query?: Record<string, string> }
/** wait: a locked stage that is only waiting for an earlier stage (shown "Pending"); other locked stages are shown "Locked" (permission, mission state or unavailable data). Display only. */
export interface Stage { n: number; label: string; status: StageStatus; text: string; link?: StageLink; wait?: boolean }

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
  const s =(n: number, status: StageStatus, text: string, link?: StageLink, wait?: boolean): Stage => ({ n, label: STAGE_LABELS[n - 1], status, text, link, ...(wait ? { wait } : {}) });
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
    : !c.flights ? s(4, 'locked', 'Add a flight first.', undefined, true)
    : !active ? s(4, 'locked', notActive)
    : s(4, 'progress', `${c.flightsWithoutEvidence} flight(s) have no evidence yet${empty ? ': ' + empty : ''}.`, flightLink('Planned', 'upload'));

  const failed = codes(['AI_FAILED', 'FRAMES_FAILED']).length > 0;
  const analysing = codes(ANALYSIS).length > 0;
  const analysis = c.sources === 0 && c.videosExtracting === 0 ? s(5, 'locked', 'Upload evidence first.', undefined, true)
    : (failed || analysing) && !active ? s(5, 'locked', notActive + ' ' + texts(ANALYSIS))
    : failed ? s(5, 'blocked', texts(ANALYSIS) + ' Re-run the failed items on the AI analysis page.', flightLink('Uploaded', 'analysis'))
    : analysing ? s(5, 'progress', texts(ANALYSIS), flightLink('Uploaded', 'analysis'))
    // Complete only when every flight meets it: an empty flight has nothing analysed yet.
    : !uploadDone ? s(5, 'progress', `All uploaded evidence is analysed; ${c.flightsWithoutEvidence} flight(s) still have no evidence.`, flightLink('Planned', 'upload'))
    : s(5, 'done', `${c.sourcesAnalysed} image(s)/frame(s) analysed.`);

  const reviewing = codes(REVIEW).filter(b => b.code !== 'OPEN_DISPUTE').length > 0;
  const partial = analysing || failed ? ` (${c.sourcesAnalysed} of ${c.sources} image(s)/frame(s) reviewable now)` : '';
  const review = c.sourcesAnalysed === 0 ? s(6, 'locked', 'No analysed image or frame yet.', undefined, true)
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
    : r.blockers.length ? s(8, 'locked', 'Resolve the items pending before FINAL first.', reportsLink, true)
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

const WORD: Record<StageStatus, string> = { done: 'done', progress: 'in progress', blocked: 'blocked', locked: 'locked', notset: 'not set' };
/** One icon per stage (existing icon set). */
const STAGE_ICONS = ['list', 'pin', 'drone', 'upload', 'ai', 'eye', 'file', 'shield', 'reports'];
export type ChipKind = 'done' | 'progress' | 'pending' | 'locked' | 'action';
/** The visible status: Completed, In Progress, Pending (waiting for an earlier stage or not set), Locked (permission / mission state), Action Required. */
export function stageChip(x: Stage): { kind: ChipKind; text: string; icon: string } {
  switch (x.status) {
    case 'done': return { kind: 'done', text: 'Completed', icon: 'check' };
    case 'progress': return { kind: 'progress', text: 'In Progress', icon: 'clock' };
    case 'blocked': return { kind: 'action', text: 'Action Required', icon: 'alert' };
    case 'notset': return { kind: 'pending', text: 'Pending', icon: 'clock' };
    default: return x.wait ? { kind: 'pending', text: 'Pending', icon: 'lock' } : { kind: 'locked', text: 'Locked', icon: 'lock' };
  }
}
export const LEGEND: { kind: ChipKind; text: string; icon: string }[] = [
  { kind: 'done', text: 'Completed', icon: 'check' }, { kind: 'progress', text: 'In Progress', icon: 'clock' }, { kind: 'pending', text: 'Pending', icon: 'clock' },
  { kind: 'locked', text: 'Locked', icon: 'lock' }, { kind: 'action', text: 'Action Required', icon: 'alert' }];

@Component({
  selector: 'ag-mission-stepper',
  imports: [RouterLink, Icon],
  template: `
    @let cur = current();
    <nav aria-label="Mission stages">
      <p class="sub">Track the complete mission workflow from planning to final report.</p>
      <p class="where">@if (cur) { Stage {{ cur.n }} of 9: <b>{{ cur.label }}</b> } @else { All stages are done or waiting on someone else. }</p>
      <ol>
        @for (x of stages(); track x.n; let i = $index) {
          @let chip = chipOf(x);
          <li [class]="x.status + ' k-' + chip.kind" [class.cur]="x === cur" [class.lead]="i > 0 && stages()[i - 1].status === 'done'" [class.first]="i === 0" [class.last]="i === stages().length - 1">
            <span class="node" aria-hidden="true"><b>@switch (chip.kind) { @case ('done') { <ag-icon name="check" /> } @case ('action') { <ag-icon name="alert" /> } @default { {{ x.n }} } }</b></span>
            <div class="card">
              <span class="ico" aria-hidden="true"><ag-icon [name]="icons[i]" /></span>
              @if (x.link) {
                <a [routerLink]="x.link.path" [queryParams]="x.link.query" [attr.aria-current]="x === cur ? 'step' : null">
                  <span class="nm">{{ x.n }} {{ x.label }}</span><span class="sr-only">, {{ word[x.status] }}</span></a>
              } @else {
                <span class="nolink" [attr.aria-current]="x === cur ? 'step' : null">
                  <span class="nm">{{ x.n }} {{ x.label }}</span><span class="sr-only">, {{ word[x.status] }}</span></span>
              }
              <small>{{ x.text }}</small>
              <span class="chip" [class]="'chip ' + chip.kind" aria-hidden="true"><ag-icon [name]="chip.icon" /> {{ chip.text }}</span>
            </div>
          </li>
        }
      </ol>
      <div class="foot">
        @if (cur) {
          <p class="go">@if (cur.link) { <a class="btn" [routerLink]="cur.link.path" [queryParams]="cur.link.query">Continue: {{ cur.label }} <ag-icon name="arrow" /></a> }
            @else { <button class="btn" type="button" (click)="act.emit(cur)">Continue: {{ cur.label }} <ag-icon name="arrow" /></button> }</p>
        }
        <ul class="legend" aria-label="Status legend">@for (l of legend; track l.kind) { <li><span class="chip" [class]="'chip ' + l.kind"><ag-icon [name]="l.icon" /></span> {{ l.text }}</li> }</ul>
      </div>
    </nav>`,
  styles: `
    .sub { margin: 0 0 .25rem; color: var(--ag-muted); font-size: 14px; } .where { margin: 0 0 .5rem; font-size: 14px; }
    ol { list-style: none; padding: 0; margin: .5rem 0; display: grid; gap: .6rem; grid-template-columns: 1fr; }
    li { display: grid; grid-template-columns: 38px minmax(0, 1fr); gap: .6rem; position: relative; min-width: 0; padding: 0; border: 0; background: none; }
    /* connected rail: vertical on narrow screens, horizontal from 1440px */
    .node { position: relative; display: flex; justify-content: center; align-items: flex-start; }
    .node::before, .node::after { content: ''; position: absolute; left: 50%; width: 3px; margin-left: -1.5px; background: #d9dfdb; z-index: 0; }
    .node::before { top: -.6rem; height: calc(19px + .6rem); } .node::after { top: 19px; bottom: -.6rem; }
    li.first .node::before, li.last .node::after { display: none; }
    li.lead .node::before { background: var(--ag-primary); } li.done .node::after { background: var(--ag-primary); }
    .node b { position: relative; z-index: 1; width: 38px; height: 38px; border-radius: 50%; display: inline-grid; place-items: center; font-size: 15px; font-weight: 700; background: #eef1ef; color: #4a5650; border: 2px solid #d9dfdb; box-shadow: 0 1px 3px rgb(16 56 38 / 14%); }
    .node b ag-icon { font-size: 18px; }
    li.k-done .node b { background: var(--ag-primary); border-color: var(--ag-primary); color: #fff; }
    li.k-progress .node b { background: #fff; border-color: var(--ag-primary); color: var(--ag-primary-hover); box-shadow: 0 0 0 4px #d3ecdd; }
    li.k-action .node b { background: #e59b1c; border-color: #e59b1c; color: #fff; }
    .card { position: relative; display: flex; flex-direction: column; gap: .35rem; min-width: 0; padding: .75rem .8rem; border: 1px solid var(--ag-border); border-radius: 14px; background: #f7f8f7; box-shadow: 0 1px 2px rgb(16 56 38 / 6%); }
    li.k-done .card { background: #eaf6ee; border-color: #cfe5d6; } li.k-progress .card { background: #fff; border: 2px solid var(--ag-primary); } li.k-action .card { background: #fdf3df; border-color: #ecd9ae; }
    li.k-locked .card { background: #f3f5f4; }
    .ico { display: inline-grid; place-items: center; width: 40px; height: 40px; color: var(--ag-primary-hover); font-size: 26px; } .k-pending .ico, .k-locked .ico { color: #4a5650; } .k-action .ico { color: var(--ag-warning); }
    .card a, .nolink { display: block; font-weight: 700; font-size: 14px; color: var(--ag-text); text-decoration: none; overflow-wrap: anywhere; }
    .card a { color: var(--ag-primary-hover); } .card a:hover { text-decoration: underline; }
    /* the current stage is marked by its ring, green border and aria-current; keyboard focus keeps the browser focus outline */
    li.cur .card { box-shadow: 0 0 0 3px #d3ecdd, 0 2px 8px rgb(16 56 38 / 12%); }
    small { display: block; color: var(--ag-muted); font-size: 12.5px; line-height: 1.4; overflow-wrap: anywhere; flex: 1; }
    .chip { display: inline-flex; align-items: center; gap: .3rem; align-self: flex-start; padding: .2rem .65rem; border-radius: 999px; font-size: 12.5px; font-weight: 700; background: #eef1ef; color: #4a5650; border: 1px solid #dbe0dc; margin-top: .25rem; }
    .chip.done { background: #dff1e6; color: var(--ag-success); border-color: #bfe0cb; } .chip.progress { background: var(--ag-primary); color: #fff; border-color: var(--ag-primary); }
    .chip.action { background: #fdf3df; color: var(--ag-warning); border-color: #ecd9ae; } .chip ag-icon { font-size: 14px; }
    .foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .8rem 1.5rem; margin-top: .75rem; }
    .go { margin: 0; } .go .btn { min-height: 46px; padding: 0 1.4rem; font-size: 16px; box-shadow: 0 2px 6px rgb(15 98 65 / 30%); }
    .legend { list-style: none; margin: 0; padding: .4rem .9rem; display: flex; flex-wrap: wrap; gap: .4rem 1.1rem; border: 1px solid var(--ag-border); border-radius: 12px; background: #fff; font-size: 13px; color: var(--ag-text); }
    .legend li { display: inline-flex; align-items: center; gap: .4rem; padding: 0; border: 0; background: none; } .legend .chip { margin: 0; padding: .15rem; border-radius: 50%; }
    @media (min-width: 1440px) {
      ol { grid-template-columns: repeat(9, minmax(0, 1fr)); gap: 0 .6rem; }
      li { grid-template-columns: 1fr; grid-template-rows: auto 1fr; gap: .6rem; }
      .node { height: 42px; align-items: center; }
      .node::before, .node::after { top: calc(50% - 1.5px); bottom: auto; height: 3px; width: auto; margin: 0; }
      .node::before { left: -.3rem; right: 50%; } .node::after { left: 50%; right: -.3rem; }
      li.first .node::before, li.last .node::after { display: none; }
    }
    @media (prefers-reduced-motion: no-preference) { .card { transition: box-shadow .15s ease; } .card:hover { box-shadow: 0 4px 12px rgb(16 56 38 / 12%); } }`,
})
export class MissionStepper {
  stages = input.required<Stage[]>();
  /** Continue for a stage with no page of its own (stage 1: the Lifecycle panel on this page). */
  act = output<Stage>();
  current = () => nextStage(this.stages());
  chipOf = stageChip; word = WORD; icons = STAGE_ICONS; legend = LEGEND;
}
