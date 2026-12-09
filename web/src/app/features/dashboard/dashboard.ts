import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { DataApi } from '../../core/data.api';
import { loader } from '../../core/load';
import { ActivityDto, DashboardDto, DashboardFilter, ReviewOutcomesDto, Role, asUtc, classLabel } from '../../core/models';
import { timeTip } from '../../core/format-time';
import { StateView } from '../shared/state';
import { Tip } from '../shared/tip';
import { Icon, Kpi, MockNote, Panel } from '../shared/ui';
import { stateTone } from '../missions/missions';

type Tone = 'mission' | 'evidence' | 'ai' | 'review' | 'alert' | 'done';
/** Label, icon and colour family for every audit action the backend writes (S07/S08/S09 services and workers). */
export const ACTIVITY_META: Record<string, { label: string; icon: string; tone: Tone }> = {
  MISSION_CREATED: { label: 'Mission created', icon: 'missions', tone: 'mission' },
  MISSION_UPDATED: { label: 'Mission details updated', icon: 'missions', tone: 'mission' },
  MISSION_STATE_CHANGED: { label: 'Mission state changed', icon: 'missions', tone: 'mission' },
  FLIGHT_CREATED: { label: 'Flight added', icon: 'drone', tone: 'mission' },
  FLIGHT_UPDATED: { label: 'Flight updated', icon: 'drone', tone: 'mission' },
  FLIGHT_STATE_CHANGED: { label: 'Flight state changed', icon: 'drone', tone: 'mission' },
  FLIGHT_STATE_DERIVED: { label: 'Flight progressed (from evidence)', icon: 'drone', tone: 'mission' },
  MEDIA_UPLOADED: { label: 'Evidence uploaded', icon: 'upload', tone: 'evidence' },
  FRAME_EXTRACTION_REQUESTED: { label: 'Frame extraction requested', icon: 'frame', tone: 'evidence' },
  FRAME_EXTRACTION_COMPLETED: { label: 'Video frames extracted', icon: 'frame', tone: 'evidence' },
  FRAME_EXTRACTION_FAILED: { label: 'Frame extraction failed', icon: 'alert', tone: 'alert' },
  FRAME_EXTRACTION_BLOCKED: { label: 'Frame extraction blocked', icon: 'alert', tone: 'alert' },
  AI_JOB_CREATED: { label: 'AI analysis started', icon: 'ai', tone: 'ai' },
  AI_JOB_RETRY_REQUESTED: { label: 'AI retry requested', icon: 'ai', tone: 'ai' },
  AI_SOURCE_INTEGRITY_INCIDENT: { label: 'Evidence integrity incident', icon: 'alert', tone: 'alert' },
  DETECTION_REVIEWED: { label: 'Finding reviewed', icon: 'review', tone: 'review' },
  REVIEW_DISPUTE_OPENED: { label: 'Review dispute opened', icon: 'alert', tone: 'alert' },
  REVIEW_DISPUTE_REOPENED: { label: 'Review dispute reopened', icon: 'alert', tone: 'alert' },
  REVIEW_DISPUTE_RESOLVED: { label: 'Review dispute resolved', icon: 'check', tone: 'done' },
  INSPECTION_REPORT_GENERATED: { label: 'Inspection report generated', icon: 'reports', tone: 'done' },
  MISSION_SHARED: { label: 'Mission shared', icon: 'users', tone: 'mission' },
  MISSION_SHARE_CHANGED: { label: 'Mission grant changed', icon: 'users', tone: 'mission' },
  MISSION_SHARE_REVOKED: { label: 'Mission access revoked', icon: 'users', tone: 'mission' },
};

/** Unknown future codes still read as words ("SOME_NEW_EVENT" → "Some new event"), never as a raw constant. */
export function activityMeta(action: string) {
  return ACTIVITY_META[action] ?? { label: action.charAt(0) + action.slice(1).toLowerCase().replace(/_/g, ' '), icon: 'clock', tone: 'mission' as Tone };
}

/** Collapses back-to-back identical events (same action, mission, flight and person) into one row with a count. */
export function groupActivity(list: ActivityDto[]): { e: ActivityDto; count: number }[] {
  const out: { e: ActivityDto; count: number }[] = [];
  for (const e of list) {
    const last = out[out.length - 1];
    if (last && last.e.action === e.action && last.e.missionCode === e.missionCode && last.e.flightCode === e.flightCode && last.e.actorPublicUid === e.actorPublicUid) last.count++;
    else out.push({ e, count: 1 });
  }
  return out;
}

/** Review-outcome segments, in legend order. Colour is never the only cue: every segment has a text label and count. */
export type OutcomeKey = keyof Omit<ReviewOutcomesDto, 'findings'>;
/** Order = order of the slices in the donut: human decisions first, then what still needs action, unreviewed last (grey track). */
export const OUTCOME_SEGMENTS: { key: OutcomeKey; label: string; color: string; hint: string; group: 'decided' | 'action' }[] = [
  { key: 'correct', label: 'Correct detection', color: '#d83a2e', hint: 'Potential risk confirmed by a reviewer', group: 'decided' },
  { key: 'wrongClass', label: 'Wrong class', color: '#f0b429', hint: 'Real object, but a different class', group: 'decided' },
  { key: 'falsePositive', label: 'False positive', color: '#2faa63', hint: 'Rejected: no risk object in the box', group: 'decided' },
  { key: 'disputed', label: 'Disputed', color: '#9b4dca', hint: 'Reviewers disagree, an SPHI decides', group: 'action' },
  { key: 'unsure', label: 'Unsure', color: '#5b8def', hint: 'Reviewer unsure, needs another look', group: 'action' },
  { key: 'notReviewed', label: 'Not reviewed', color: '#aab4ac', hint: 'Waiting for a human review', group: 'action' },
];
/** The donut draws "not reviewed" as a light track so the reviewed share stands out. */
const DONUT_TRACK = '#e3e9e5';

/** Plain-language state of the review work, shown as a chip above the numbers. */
export function reviewStatus(o: ReviewOutcomesDto): { text: string; tone: 'mute' | 'warn' | 'ok'; icon: string } {
  if (o.notReviewed === o.findings) return { text: 'Review not started', tone: 'mute', icon: 'clock' };
  if (o.notReviewed || o.disputed || o.unsure) return { text: 'Review in progress', tone: 'warn', icon: 'review' };
  return { text: 'Review complete', tone: 'ok', icon: 'check' };
}

/** What is left to do, in words (no jargon, no codes). */
export function reviewNextSteps(o: ReviewOutcomesDto): string[] {
  const s = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const l: string[] = [];
  if (o.notReviewed) l.push(s(o.notReviewed, 'finding waits', 'findings wait') + ' for a human review');
  if (o.disputed) l.push(s(o.disputed, 'dispute waits', 'disputes wait') + ' for an SPHI decision');
  if (o.unsure) l.push(s(o.unsure, 'finding is', 'findings are') + ' marked unsure and needs another look');
  if (!l.length) l.push('Every finding has a definite human verdict');
  return l;
}

/** Conic-gradient slices in OUTCOME_SEGMENTS order; proportional, never rounded up, so small counts stay honest.
 *  `hot` (a hovered or focused tile) keeps its slice in full colour and fades the others, so the tile and slice read as one. */
export function outcomeDonut(o: ReviewOutcomesDto, hot: OutcomeKey | null = null): string {
  if (!o.findings) return DONUT_TRACK;
  let at = 0;
  const stops = OUTCOME_SEGMENTS.filter(s => o[s.key]).map(s => {
    const from = at; at += (o[s.key] / o.findings) * 100;
    const color = s.key === 'notReviewed' && hot !== 'notReviewed' ? DONUT_TRACK : s.color;
    return `${hot && hot !== s.key ? color + '40' : color} ${from}% ${at}%`;
  });
  return `conic-gradient(${stops.join(', ')})`;
}

/** Where each outcome tile leads (Abi, 24 Nov): open work goes to Human Review (disputes: the SPHI's Work Center), human decisions to Reports. */
export function outcomeLink(key: OutcomeKey, role: Role | null): { link: string; page: string } {
  if (key === 'disputed' && role === 'SPHI') return { link: '/sphi/work-center', page: 'Work Center' };
  return OUTCOME_SEGMENTS.find(s => s.key === key)?.group === 'decided' ? { link: '/reports', page: 'Inspection Reports' } : { link: '/review', page: 'Human Review' };
}

/** "3 minutes ago" style time for the feed; the exact Sri Lanka and UTC times are in the tooltip (R1). */
export function ago(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - Date.parse(asUtc(iso.trim()))) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60); if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.round(h / 24); return `${d} day${d === 1 ? '' : 's'} ago`;
}

/** Selector value → API filter: '' = all missions, 'code:<code>' = one mission. (Mission names are unique since 24 Nov, so the same-name picker is gone.) */
export function toFilter(value: string): DashboardFilter {
  return value.startsWith('code:') ? { missionCode: value.slice(5) } : {};
}

/** Role dashboard. Shows only server-supplied counts; unavailable panels say so, never an invented number. */
@Component({
  selector: 'app-dashboard',
  imports: [Kpi, Panel, StateView, RouterLink, Icon, MockNote, Tip],
  template: `
    <ag-mock />
    <section class="scopebar" aria-label="Dashboard scope">
      <div class="sc-head"><span class="sc-ico"><ag-icon name="missions" /></span>
        <span><label for="scope">Showing</label><small>Every panel below counts this selection</small></span></div>
      <div class="sc-row">
      <select id="scope" (change)="pick($any($event.target).value)">
        <option value="" [selected]="!sel()">All missions{{ all().length ? ' (' + all().length + ')' : '' }}</option>
        <optgroup label="One mission">
          @for (m of all(); track m.code) { <option [value]="'code:' + m.code" [selected]="sel() === 'code:' + m.code">{{ m.code }} · {{ m.name }}</option> }
        </optgroup>
      </select>
      @if (sel().startsWith('code:')) { <a class="btn sm" [routerLink]="['/missions', sel().slice(5)]">Open mission <ag-icon name="arrow" /></a> }
      @if (sel()) { <button class="btn sm outline" type="button" (click)="pick('')">Show all missions</button> }
      </div>
      @if (d.data(); as x) {
        <p class="scope" aria-live="polite">@if (single(x); as m) { <span [class]="'pill ' + tone(m.state)">{{ m.state }}</span> }<span>{{ scopeText(x) }}</span></p> }
    </section>
    <app-state [loading]="d.loading()" [error]="d.error()" (retry)="d.retry()">
      @if (d.data(); as x) {
        <div class="kpis">
          <ag-kpi icon="missions" label="Total missions" [value]="sum(x.missionsByState)" [note]="pairs(x.missionsByState)" />
          <ag-kpi icon="evidence" label="Evidence items" [value]="x.images + x.videos" [note]="x.images + ' images · ' + x.videos + ' videos'" />
          <ag-kpi icon="ai" label="AI potential findings" [value]="x.realDetections" [note]="aiNote(x)" [tip]="AI_TIP" />
          <ag-kpi icon="frame" label="Extracted frames" [value]="x.extractedFrames" note="From completed videos" />
        </div>
        <div class="split2b row1">
          <ag-panel title="Flight state summary" [tag]="tag(x)">
            @for (k of keys(x.flightsByState); track k) { <div class="bar"><span>{{ k }}</span><div class="track"><i [style.width.%]="w(x.flightsByState[k], x.flightsByState)"></i></div><b>{{ x.flightsByState[k] }}</b></div> }
            @if (!keys(x.flightsByState).length) { <p>No flights yet.</p> }
          </ag-panel>
          <ag-panel title="Post-flight processing workflow" [tag]="tag(x)">
            <!-- Each step is also its action (Abi, 24 Nov: the separate Quick actions panel is gone). -->
            <ol class="flow">
              <li><a routerLink="/evidence" [queryParams]="scopeQ(x)" [attr.aria-label]="'Upload: ' + (x.images + x.videos) + ' items. Upload evidence'"><span class="dot" [class.ok]="x.images + x.videos > 0"><ag-icon name="check" /></span>Upload<small>{{ x.images + x.videos }} items</small></a></li>
              <li><a routerLink="/evidence" [queryParams]="scopeQ(x)" [attr.aria-label]="'Frames: ' + x.extractedFrames + ' extracted. Open evidence and video frames'"><span class="dot" [class.ok]="x.extractedFrames > 0"><ag-icon name="frame" /></span>Frames<small>{{ x.extractedFrames }}</small></a></li>
              <li><a routerLink="/analysis" [queryParams]="scopeQ(x)" [attr.aria-label]="'AI: ' + x.reviewOutcomes.findings + ' findings. Start AI analysis'"><span class="dot" [class.ok]="x.reviewOutcomes.findings > 0"><ag-icon name="ai" /></span>AI<small>{{ x.reviewOutcomes.findings }} findings</small></a></li>
              <li><a routerLink="/review" [queryParams]="scopeQ(x)" [attr.aria-label]="'Review: ' + reviewed(x.reviewOutcomes) + ' of ' + x.reviewOutcomes.findings + ' reviewed. Review detections'"><span class="dot" [class.ok]="x.reviewOutcomes.findings > 0 && x.reviewOutcomes.notReviewed === 0"><ag-icon name="review" /></span>Review<small>{{ reviewed(x.reviewOutcomes) }} / {{ x.reviewOutcomes.findings }} reviewed</small></a></li>
              <li><a routerLink="/reports" aria-label="Report: DRAFT or FINAL on Reports. Generate report"><span class="dot"><ag-icon name="reports" /></span>Report<small>DRAFT / FINAL on Reports</small></a></li>
            </ol>
            <h3 class="clsh">AI potential findings by class · REAL only</h3>
            @if (x.aiPotentialFindingsByClass; as bc) {
              <div class="cls">@for (k of keys(bc); track k) { <div class="bar"><span>{{ cls(k) }}</span><div class="track"><i [style.width.%]="w(bc[k], bc)"></i></div><b>{{ bc[k] }}</b></div> }</div>
              @if (!keys(bc).length) { <p class="note-box">No REAL AI potential findings in this selection.@if (x.mockDetections) { MOCK boxes are synthetic and are not counted here. }</p> }
              <p class="hint">Class names are the AI model's own labels; the approved class map is still being confirmed.</p>
            } @else { <p class="note-box">Not available from this server version.</p> }
            <details class="defs"><summary>How the AI numbers are counted</summary>
              <dl>
                <dt>Current AI findings: {{ num(x.currentAiFindings) }}</dt><dd>Every AI box of the current run (per image or video frame, the newest analysis and its latest attempt), before any review threshold.</dd>
                <dt>Threshold-eligible: {{ x.realDetections + x.mockDetections }}</dt><dd>Current AI findings at or above the review threshold ({{ thr(x) }}). These are the findings people review.</dd>
                <dt>REAL / MOCK: {{ x.realDetections }} / {{ x.mockDetections }}</dt><dd>The threshold-eligible findings by engine. Only REAL ones are AI potential findings; MOCK boxes are synthetic.</dd>
                <dt>Human-accepted: {{ x.reviewOutcomes.correct }}</dt><dd>Effective human verdict "Correct detection". Wrong class ({{ x.reviewOutcomes.wrongClass }}) is counted separately.</dd>
                <dt>Missed by AI: {{ num(x.missedByAi) }}</dt><dd>Images or frames with no AI finding where reviewers decided a risk was missed.</dd>
                <dt>Raw detections: not shown</dt><dd>Every stored AI box of every attempt, re-runs included. Kept for audit only.</dd>
              </dl>
            </details>
          </ag-panel>
        </div>
        <div class="split2b row1">
          <ag-panel title="Breeding-risk summary" [tag]="tag(x)" [tone]="x.mockDetections && !x.realDetections ? 'blue' : 'green'">
            @if (x.reviewOutcomes; as o) {
              @if (o.findings) {
                <div class="risk-head">
                  <div class="donut" role="img" [class.hot]="hot()" [style.background]="donut(o, hot())" [attr.aria-label]="pct(o) + ' percent of AI findings reviewed. ' + donutLabel(o)">
                    <span><b>{{ pct(o) }}%</b><small>reviewed</small><em>{{ reviewed(o) }} / {{ o.findings }}</em></span></div>
                  <div class="rh-text">
                    @if (status(o); as st) { <p [class]="'status ' + st.tone"><ag-icon [name]="st.icon" /> {{ st.text }}</p> }
                    <p class="big"><b>{{ reviewed(o) }}</b> of {{ o.findings }} AI findings reviewed</p>
                    <ul class="next">@for (n of nextSteps(o); track n) { <li>{{ n }}</li> }</ul>
                    <div class="acts">
                      @if (o.disputed && role() === 'SPHI') { <a class="btn sm" routerLink="/sphi/work-center"><ag-icon name="alert" /> Resolve {{ o.disputed }} dispute{{ o.disputed === 1 ? '' : 's' }}</a> }
                      @if (o.notReviewed) { <a class="btn sm" [class.outline]="o.disputed && role() === 'SPHI'" [routerLink]="reviewLink(x)"><ag-icon name="review" /> Review findings</a> }
                    </div>
                  </div>
                </div>
                @for (g of outcomeGroups; track g.key) {
                  <h3 class="grp">{{ g.title }}</h3>
                  <!-- Each tile opens its page (Abi, 24 Nov) and lights up its slice of the circle on hover or focus. -->
                  <ul class="tiles">@for (s of g.items; track s.key) { @let to = tileLink(s.key);
                    <li [class.zero]="!o[s.key]"><a [routerLink]="to.link" [queryParams]="to.link === '/review' ? scopeQ(x) : null" (mouseenter)="hot.set(s.key)" (mouseleave)="hot.set(null)" (focus)="hot.set(s.key)" (blur)="hot.set(null)">
                      <i [style.background]="s.color"></i><b>{{ o[s.key] }}<em>{{ share(o, s.key) }}%</em></b><span>{{ s.label }}</span><small>{{ s.hint }}</small><ag-icon class="go" name="arrow" /></a></li> }</ul>
                }
                <p class="note-box" [class.info]="x.mockDetections && !x.realDetections">
                  Potential risks by human review — not confirmed breeding sites.@if (x.mockDetections && !x.realDetections) { Findings come from the MOCK engine (synthetic boxes, not AI). }</p>
              } @else { <p class="note-box">No AI findings in this selection yet. Run an analysis on a video or image to see review outcomes here.</p> }
            }
          </ag-panel>
          <ag-panel title="Recent activity" [tag]="tag(x)">
            @if (x.recentActivity.length) {
              <ul class="act">@for (g of feed(x); track $index) {
                <li><span class="ai" [attr.data-tone]="meta(g.e).tone"><ag-icon [name]="meta(g.e).icon" /></span>
                  <span class="txt"><b>{{ meta(g.e).label }}</b>@if (g.count > 1) { <span class="times" [attr.aria-label]="g.count + ' times'">×{{ g.count }}</span> }
                    <em>@if (!single(x)) { <a [routerLink]="['/missions', g.e.missionCode]">{{ g.e.missionCode }}</a> · {{ g.e.missionName }} · }@if (g.e.flightCode) { {{ g.e.flightCode }} · }by {{ g.e.actorPublicUid }}</em></span>
                  <small tabindex="0" [agTip]="tip(g.e.occurredAtUtc)">{{ when(g.e.occurredAtUtc) }}</small></li> }</ul>
            } @else { <p class="note-box">No activity in this selection yet.</p> }
          </ag-panel>
        </div>
        <ag-panel title="Recent missions" tag="Latest">
          <app-state [loading]="m.loading()" [error]="m.error()" [empty]="m.data()?.items?.length === 0" (retry)="m.retry()">
            <div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table><caption class="sr-only">Recent missions</caption><thead><tr><th>Mission ID</th><th>Name</th><th>Date</th><th>State</th><th>Flights</th></tr></thead>
              <tbody>@for (r of m.data()?.items?.slice(0, 4); track r.code) { <tr><td><a [routerLink]="['/missions', r.code]"><b>{{ r.code }}</b></a></td><td>{{ r.name }}</td><td>{{ r.missionDate }}</td><td><span [class]="'pill ' + tone(r.state)">{{ r.state }}</span></td><td>{{ r.flightCount }}</td></tr> }</tbody></table></div>
          </app-state>
        </ag-panel>
      }
    </app-state>`,
  styles: `.scopebar { display: flex; flex-wrap: wrap; align-items: center; gap: .75rem 1.5rem; margin: 0 0 1.25rem; padding: .9rem 1.25rem; background: var(--ag-surface); border: 1px solid var(--ag-border); border-left: 4px solid var(--ag-primary); border-radius: var(--ag-radius); box-shadow: var(--ag-shadow); }
    .sc-head { display: flex; gap: .7rem; align-items: center; flex: none; } .sc-ico { width: 36px; height: 36px; border-radius: 10px; display: grid; place-items: center; background: var(--ag-primary-soft); color: var(--ag-primary); font-size: 18px; flex: none; }
    .sc-head label { display: block; font-weight: 700; font-size: 16px; } .sc-head small { display: block; color: var(--ag-muted); font-size: 13px; }
    .sc-row { display: flex; flex-wrap: wrap; gap: .6rem; align-items: center; flex: 1 1 26rem; min-width: 0; } .sc-row select { flex: 1 1 18rem; max-width: 30rem; min-width: 0; font-weight: 600; }
    .scope { margin: 0 0 0 auto; color: var(--ag-muted); font-size: 14px; display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; overflow-wrap: anywhere; max-width: 100%; }
    @media (max-width: 1100px) { .scope { margin-left: 0; flex-basis: 100%; } }
    .split2b { display: grid; gap: 1rem; align-items: start; grid-template-columns: repeat(2, minmax(0, 1fr)); @media (max-width: 1199px) { grid-template-columns: 1fr; } }
    .split2b.row1 { align-items: stretch; }
    .risk-head { display: flex; gap: 1.25rem; align-items: center; flex-wrap: wrap; margin-bottom: 1rem; }
    .donut { width: 168px; height: 168px; border-radius: 50%; display: grid; place-items: center; flex: none; box-shadow: inset 0 0 0 1px rgb(16 56 38 / 6%);
      transition: transform .18s, box-shadow .18s; &.hot { transform: translateY(calc(var(--ag-shift) / -2)); box-shadow: var(--ag-shadow-2); }
      span { background: #fff; width: 122px; height: 122px; border-radius: 50%; display: grid; place-content: center; text-align: center; line-height: 1.15; box-shadow: 0 1px 4px rgb(16 56 38 / 10%); }
      b { font-size: 34px; color: var(--ag-text); font-variant-numeric: tabular-nums; } small { font-size: 13px; color: var(--ag-muted); } em { font-style: normal; font-size: 13px; font-weight: 600; color: var(--ag-text); margin-top: .2rem; font-variant-numeric: tabular-nums; } }
    .status { display: inline-flex; align-items: center; gap: .35rem; margin: 0 0 .45rem; padding: .2rem .65rem; border-radius: 999px; font-size: 13px; font-weight: 700; }
    .status.warn { background: #fff4d6; color: #7a5300; } .status.ok { background: #e3f6ea; color: #17633a; } .status.mute { background: #eef1ef; color: #4a5a50; }
    .next { margin: .35rem 0 .75rem; padding-left: 1.1rem; color: var(--ag-text); font-size: 14px; li { margin: .1rem 0; } }
    .grp, .clsh { font-size: 13px; font-weight: 650; letter-spacing: 0; color: var(--ag-ink-2, #33423a); margin: .4rem 0 .45rem; }
    .tiles a b em { font-style: normal; font-size: 13px; font-weight: 600; color: var(--ag-muted); margin-left: .4rem; }
    .rh-text { flex: 1 1 14rem; min-width: 0; } .big { margin: 0; font-size: 17px; b { font-size: 22px; font-variant-numeric: tabular-nums; } } .acts { display: flex; flex-wrap: wrap; gap: .5rem; }
    .tiles { list-style: none; padding: 0; margin: 0 0 .9rem; display: grid; gap: .6rem; grid-template-columns: repeat(3, minmax(0, 1fr));
      /* phones: one compact row per outcome (no orphan tile): count on the left, label and meaning on the right */
      @media (max-width: 560px) { grid-template-columns: 1fr; a { grid-template-columns: 5.4rem minmax(0, 1fr); column-gap: .5rem; align-items: center; } a b { grid-row: span 2; } }
      li { display: grid; }
      a { position: relative; display: grid; align-content: start; gap: .1rem; padding: .65rem 1.9rem .65rem 1rem; border: 1px solid var(--ag-border); border-radius: 10px; background: #fbfdfb; overflow: hidden;
        color: inherit; text-decoration: none; transition: transform var(--ag-t-fast) var(--ag-ease-out), box-shadow var(--ag-t-fast) var(--ag-ease-out), border-color var(--ag-t-fast) ease; }
      a:focus-visible { border-color: #9fc9b0; }
      @media (hover: hover) and (pointer: fine) { a:hover { transform: translateY(calc(var(--ag-shift) / -3)); border-color: #9fc9b0; box-shadow: var(--ag-shadow-2); } }
      a i { position: absolute; left: 0; top: 0; bottom: 0; width: 5px; } a b { font-size: 22px; line-height: 1.1; font-variant-numeric: tabular-nums; } a span { font-weight: 600; font-size: 14px; } a small { color: var(--ag-muted); font-size: 13px; }
      .go { position: absolute; right: .6rem; top: .75rem; color: var(--ag-muted); } a:hover .go, a:focus-visible .go { color: var(--ag-primary); }
      li.zero b { color: var(--ag-muted); } }
    .act { list-style: none; padding: 0 .4rem 0 0; margin: 0; max-height: 30rem; overflow-y: auto; li { padding: .6rem 0; border-top: 1px solid var(--ag-border); display: flex; gap: .75rem; align-items: flex-start; &:first-child { border-top: 0; padding-top: 0; } }
      .ai { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; flex: none; font-size: 15px; background: var(--ag-primary-soft); color: var(--ag-primary); }
      .ai[data-tone=evidence] { background: #e6f0fb; color: #1d4f91; } .ai[data-tone=ai] { background: #f1e9fb; color: #6b2fa3; } .ai[data-tone=review] { background: #fdf3df; color: #7a4a0c; }
      .ai[data-tone=alert] { background: #fdecea; color: #a8241a; } .ai[data-tone=done] { background: #e3f4e9; color: #166534; }
      .txt { flex: 1; min-width: 0; overflow-wrap: anywhere; } .times { margin-left: .4rem; font-size: 12.5px; font-weight: 700; color: var(--ag-muted); background: #eef1ef; border-radius: 999px; padding: 0 .45rem; }
      em { display: block; font-style: normal; color: var(--ag-muted); font-size: 13px; margin-top: .1rem; } em a { display: inline-block; min-height: 24px; line-height: 24px; } small { color: var(--ag-muted); white-space: nowrap; font-size: 13px; padding-top: .15rem; } }
    .bar { display: grid; grid-template-columns: 90px 1fr 30px; gap: .6rem; align-items: center; margin: .5rem 0; } .track { background: #e7efe9; border-radius: 999px; height: 10px; overflow: hidden; box-shadow: inset 0 1px 1px rgb(16 56 38 / 10%); } .track i { display: block; height: 100%; border-radius: 999px; background: var(--ag-primary); } .bar b { font-variant-numeric: tabular-nums; text-align: right; } .bar > span { color: var(--ag-muted); font-size: 14px; }
    .flow { list-style: none; display: grid; grid-template-columns: repeat(5, 1fr); gap: .3rem; padding: 0; margin: 0 0 .75rem; text-align: center; font-size: 13px; font-weight: 600; small { color: var(--ag-muted); font-weight: 400; } }
    .flow li { position: relative; } .flow li:not(:last-child)::after { content: ""; position: absolute; top: 20px; left: calc(50% + 24px); right: calc(-50% + 24px); height: 2px; background: var(--ag-line); } .dot { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: #eef1ef; color: var(--ag-muted); font-size: 18px; box-shadow: inset 0 0 0 1px var(--ag-line); } .dot.ok { background: linear-gradient(145deg, #2faa63, var(--ag-primary)); color: #fff; box-shadow: 0 2px 6px rgb(15 98 65 / 25%); }
    .flow a { display: grid; justify-items: center; gap: .2rem; padding-bottom: .3rem; border-radius: 10px; color: inherit; text-decoration: none; .dot { transition: transform var(--ag-t-fast) var(--ag-ease-out), box-shadow var(--ag-t-fast) var(--ag-ease-out); } }
    .flow a:focus-visible { color: var(--ag-primary); }
    .cls .bar { grid-template-columns: minmax(0, 10rem) 1fr 30px; } .cls .bar > span { overflow-wrap: anywhere; }
    .hint { color: var(--ag-muted); font-size: 13px; margin: .3rem 0 .6rem; }
    .defs { font-size: 14px; summary { cursor: pointer; font-weight: 600; min-height: 24px; } dl { margin: .5rem 0 0; } dt { font-weight: 600; margin-top: .45rem; } dd { margin: .1rem 0 0; color: var(--ag-muted); } }
    @media (hover: hover) and (pointer: fine) { .flow a:hover { color: var(--ag-primary); .dot { transform: translateY(calc(var(--ag-shift) / -3)); box-shadow: 0 0 0 3px var(--ag-primary-soft); } } }`,
})
export class Dashboard {
  api = inject(DataApi); role = inject(AuthService).role; tone = stateTone; segments = OUTCOME_SEGMENTS;
  sel = signal('');
  d = loader(() => this.api.dashboard(toFilter(this.sel()))); m = loader(() => this.api.missions());
  /** The picker always lists the whole scope, whatever is selected. */
  all = computed(() => this.d.data()?.availableMissions ?? []);
  /** The outcome tile under the pointer or keyboard focus; its donut slice is highlighted. */
  hot = signal<OutcomeKey | null>(null);
  tileLink = (k: OutcomeKey) => outcomeLink(k, this.role());
  keys = (o: Record<string, number>) => Object.keys(o);
  sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);
  pairs = (r: Record<string, number>) => Object.entries(r).map(([k, v]) => `${k} ${v}`).join(' · ') || '—';
  w = (v: number, o: Record<string, number>) => Math.round((v / Math.max(1, ...Object.values(o))) * 100);
  reviewed = (o: ReviewOutcomesDto) => o.findings - o.notReviewed;
  /** R8 (DEC-B6): the KPI counts REAL findings only; MOCK is named, never added in. */
  readonly AI_TIP = 'REAL AI findings of the current run at or above the review threshold. Potential risks, not confirmed breeding sites.';
  aiNote = (x: DashboardDto) => 'REAL · current run' + (x.mockDetections ? ` · ${x.mockDetections} MOCK not counted` : '');
  cls = classLabel;
  num = (v: number | undefined) => v ?? '—';
  thr = (x: DashboardDto) => (x.reviewThreshold === undefined ? 'not reported' : x.reviewThreshold === null ? 'none set' : x.reviewThreshold);
  meta =(e: ActivityDto) => activityMeta(e.action);
  feed = (x: DashboardDto) => groupActivity(x.recentActivity);
  when = (iso: string) => ago(iso); tip = timeTip;
  /** The one mission in view when the picker is on a single mission, else null. */
  // Looked up by the picked code in the full list, so the line is right at once, even while the new counts load.
  single = (x: DashboardDto) => (this.sel().startsWith('code:') ? x.availableMissions.find(m => m.code === this.sel().slice(5)) ?? null : null);
  /** "Review findings" goes to the picked mission's flights, otherwise to the flight picker. */
  reviewLink = (x: DashboardDto) => { const m = this.single(x); return m ? ['/missions', m.code, 'flights'] : ['/evidence']; };
  /** With one mission in view, the flight pickers open on that mission (and straight on its flight when it has one). */
  scopeQ = (x: DashboardDto) => { const m = this.single(x); return m ? { mission: m.code } : null; };

  pick(value: string) { this.sel.set(value); this.d.retry(); }

  /** Short panel tag naming the scope, so every panel says which missions it covers. */
  tag(x: DashboardDto): string {
    const v = this.sel();
    if (v.startsWith('code:')) return v.slice(5);
    return `All ${x.selectedMissions.length} missions`;
  }

  scopeText(x: DashboardDto): string {
    const v = this.sel(), list = x.selectedMissions;
    const where = x.scope === 'SPHI_UNIT' ? `in unit ${x.unitCode}` : 'you own';
    if (v.startsWith('code:')) { const m = this.single(x); return m ? `Mission ${m.code} · ${m.name}` : 'This mission is not in your scope.'; }
    return `All ${list.length} missions ${where}.`;
  }

  /** Reviewed share, rounded down so 99.6 % never shows as "100 % reviewed" while one finding is still open. */
  pct = (o: ReviewOutcomesDto) => (o.findings ? Math.floor((this.reviewed(o) / o.findings) * 100) : 0);
  donut = outcomeDonut; status = reviewStatus; nextSteps = reviewNextSteps;
  outcomeGroups = [
    { key: 'action', title: 'Needs action', items: ['notReviewed', 'disputed', 'unsure'].map(k => OUTCOME_SEGMENTS.find(s => s.key === k)!) },
    { key: 'decided', title: 'Human decisions', items: OUTCOME_SEGMENTS.filter(s => s.group === 'decided') },
  ];
  /** Share of all findings, rounded down; a non-zero share under 1 % reads "<1" (never "0" next to a real count, never an inflated 1). */
  share = (o: ReviewOutcomesDto, k: OutcomeKey) => { const p = o.findings ? Math.floor((o[k] / o.findings) * 100) : 0; return o[k] && p < 1 ? '<1' : String(p); };
  donutLabel = (o: ReviewOutcomesDto) => `${o.findings} AI findings: ` + this.segments.map(s => `${s.label} ${o[s.key]}`).join(', ');
}
