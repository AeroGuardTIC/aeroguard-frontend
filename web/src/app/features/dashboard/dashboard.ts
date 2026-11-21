import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { DataApi } from '../../core/data.api';
import { loader } from '../../core/load';
import { ActivityDto, DashboardDto, DashboardFilter, ReviewOutcomesDto } from '../../core/models';
import { StateView } from '../shared/state';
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
export const OUTCOME_SEGMENTS: { key: keyof Omit<ReviewOutcomesDto, 'findings'>; label: string; color: string; hint: string }[] = [
  { key: 'correct', label: 'Correct detection', color: '#d83a2e', hint: 'Reviewer agrees: potential risk' },
  { key: 'wrongClass', label: 'Wrong class', color: '#f0b429', hint: 'Real object, other class' },
  { key: 'disputed', label: 'Disputed', color: '#9b4dca', hint: 'Reviewers disagree · SPHI decides' },
  { key: 'unsure', label: 'Unsure', color: '#5b8def', hint: 'Needs another look' },
  { key: 'falsePositive', label: 'False positive', color: '#2faa63', hint: 'Reviewer rejected the box' },
  { key: 'notReviewed', label: 'Not reviewed', color: '#aab4ac', hint: 'No human review yet' },
];

/** "3 minutes ago" style time for the feed; the exact UTC time is in the title attribute. */
export function ago(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60); if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.round(h / 24); return `${d} day${d === 1 ? '' : 's'} ago`;
}

/** Selector value → API filter: '' = all missions, 'code:<code>' = one mission, 'name:<name>' = every mission with that name. */
export function toFilter(value: string): DashboardFilter {
  if (value.startsWith('code:')) return { missionCode: value.slice(5) };
  if (value.startsWith('name:')) return { missionName: value.slice(5) };
  return {};
}

/** Role dashboard. Shows only server-supplied counts; unavailable panels say so, never an invented number. */
@Component({
  selector: 'app-dashboard',
  imports: [Kpi, Panel, StateView, RouterLink, Icon, MockNote],
  template: `
    <ag-mock />
    <section class="scopebar" aria-label="Dashboard scope">
      <div class="sc-head"><span class="sc-ico"><ag-icon name="missions" /></span>
        <span><label for="scope">Showing</label><small>Every panel below counts this selection</small></span></div>
      <div class="sc-row">
      <select id="scope" (change)="pick($any($event.target).value)">
        <option value="" [selected]="!sel()">All missions{{ all().length ? ' (' + all().length + ')' : '' }}</option>
        @if (groups().length) {
          <optgroup label="Missions with the same name">
            @for (g of groups(); track g.name) { <option [value]="'name:' + g.name" [selected]="sel() === 'name:' + g.name">{{ g.name }} — all {{ g.count }} missions</option> }
          </optgroup>
        }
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
          <ag-kpi icon="ai" label="AI findings" [value]="x.realDetections + x.mockDetections" [note]="x.realDetections + ' real · ' + x.mockDetections + ' mock · current run'" />
          <ag-kpi icon="frame" label="Extracted frames" [value]="x.extractedFrames" note="From completed videos" />
        </div>
        <div class="split3">
          <ag-panel title="Flight state summary" [tag]="tag(x)">
            @for (k of keys(x.flightsByState); track k) { <div class="bar"><span>{{ k }}</span><div class="track"><i [style.width.%]="w(x.flightsByState[k], x.flightsByState)"></i></div><b>{{ x.flightsByState[k] }}</b></div> }
            @if (!keys(x.flightsByState).length) { <p>No flights yet.</p> }
          </ag-panel>
          <ag-panel title="Post-flight processing workflow" [tag]="tag(x)">
            <ol class="flow">
              <li><span class="dot" [class.ok]="x.images + x.videos > 0"><ag-icon name="check" /></span>Upload<small>{{ x.images + x.videos }} items</small></li>
              <li><span class="dot" [class.ok]="x.extractedFrames > 0"><ag-icon name="frame" /></span>Frames<small>{{ x.extractedFrames }}</small></li>
              <li><span class="dot" [class.ok]="x.reviewOutcomes.findings > 0"><ag-icon name="ai" /></span>AI<small>{{ x.reviewOutcomes.findings }} findings</small></li>
              <li><span class="dot" [class.ok]="x.reviewOutcomes.findings > 0 && x.reviewOutcomes.notReviewed === 0"><ag-icon name="review" /></span>Review<small>{{ reviewed(x.reviewOutcomes) }} / {{ x.reviewOutcomes.findings }} reviewed</small></li>
              <li><span class="dot"><ag-icon name="reports" /></span>Report<small>not available yet</small></li>
            </ol>
            <p class="note-box">Not available yet: inspection reports, a breakdown by object class (no verified model class map) and mission sharing.</p>
          </ag-panel>
          <ag-panel title="Quick actions">
            <div class="qa"><a class="btn" routerLink="/evidence"><ag-icon name="upload" /> Upload evidence <ag-icon class="go" name="arrow" /></a><a class="btn outline" routerLink="/analysis"><ag-icon name="ai" /> Start AI analysis <ag-icon class="go" name="arrow" /></a><a class="btn outline" routerLink="/review"><ag-icon name="review" /> Review detections <ag-icon class="go" name="arrow" /></a><a class="btn outline" routerLink="/reports"><ag-icon name="reports" /> Generate report <ag-icon class="go" name="arrow" /></a></div>
          </ag-panel>
        </div>
        <div class="split2b">
          <ag-panel title="Breeding-risk summary" [tag]="tag(x)" [tone]="x.mockDetections && !x.realDetections ? 'blue' : 'green'">
            @if (x.reviewOutcomes; as o) {
              @if (o.findings) {
                <div class="risk-head">
                  <div class="ring" role="img" [style.background]="ring(o)" [attr.aria-label]="pct(o) + ' percent of AI findings reviewed'"><span><b>{{ pct(o) }}%</b>reviewed</span></div>
                  <div class="rh-text">
                    <p class="big"><b>{{ reviewed(o) }}</b> of {{ o.findings }} AI findings reviewed</p>
                    <p class="muted">{{ o.notReviewed ? o.notReviewed + ' still need a human review.' : 'Every finding has a human review.' }}@if (o.disputed) { {{ o.disputed }} disputed. }</p>
                    <div class="acts">
                      @if (o.disputed && role() === 'SPHI') { <a class="btn sm" routerLink="/sphi/work-center"><ag-icon name="alert" /> Resolve {{ o.disputed }} dispute{{ o.disputed === 1 ? '' : 's' }}</a> }
                      @if (o.notReviewed) { <a class="btn sm" [class.outline]="o.disputed && role() === 'SPHI'" [routerLink]="reviewLink(x)"><ag-icon name="review" /> Review findings</a> }
                    </div>
                  </div>
                </div>
                <div class="stack" role="img" [attr.aria-label]="donutLabel(o)">@for (s of segments; track s.key) { @if (o[s.key]) { <i [style.background]="s.color" [style.flex-grow]="o[s.key]" [title]="s.label + ': ' + o[s.key]"></i> } }</div>
                <ul class="tiles">@for (s of segments; track s.key) {
                  <li [class.zero]="!o[s.key]"><i [style.background]="s.color"></i><b>{{ o[s.key] }}</b><span>{{ s.label }}</span><small>{{ s.hint }}</small></li> }</ul>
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
                  <small [title]="g.e.occurredAtUtc.slice(0, 16).replace('T', ' ') + ' UTC'">{{ when(g.e.occurredAtUtc) }}</small></li> }</ul>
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
    .risk-head { display: flex; gap: 1.25rem; align-items: center; flex-wrap: wrap; margin-bottom: 1rem; }
    .ring { width: 116px; height: 116px; border-radius: 50%; display: grid; place-items: center; flex: none; span { background: #fff; width: 86px; height: 86px; border-radius: 50%; display: grid; place-content: center; text-align: center; font-size: 12px; color: var(--ag-muted); b { font-size: 24px; color: var(--ag-text); font-variant-numeric: tabular-nums; } } }
    .rh-text { flex: 1 1 14rem; min-width: 0; } .big { margin: 0; font-size: 17px; b { font-size: 22px; font-variant-numeric: tabular-nums; } } .muted { margin: .2rem 0 .7rem; color: var(--ag-muted); font-size: 14px; } .acts { display: flex; flex-wrap: wrap; gap: .5rem; }
    .stack { display: flex; height: 14px; border-radius: 999px; overflow: hidden; background: #eef1ef; margin: 0 0 .9rem; gap: 2px; i { display: block; min-width: 4px; } }
    .tiles { list-style: none; padding: 0; margin: 0 0 .9rem; display: grid; gap: .6rem; grid-template-columns: repeat(3, minmax(0, 1fr)); @media (max-width: 560px) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      li { position: relative; display: grid; align-content: start; gap: .1rem; padding: .65rem .75rem .65rem 1rem; border: 1px solid var(--ag-border); border-radius: 10px; background: #fbfdfb; overflow: hidden; }
      li i { position: absolute; left: 0; top: 0; bottom: 0; width: 5px; } li b { font-size: 22px; line-height: 1.1; font-variant-numeric: tabular-nums; } li span { font-weight: 600; font-size: 14px; } li small { color: var(--ag-muted); font-size: 12px; }
      li.zero b { color: var(--ag-muted); } }
    .act { list-style: none; padding: 0; margin: 0; li { padding: .6rem 0; border-top: 1px solid var(--ag-border); display: flex; gap: .75rem; align-items: flex-start; &:first-child { border-top: 0; padding-top: 0; } }
      .ai { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; flex: none; font-size: 15px; background: var(--ag-primary-soft); color: var(--ag-primary); }
      .ai[data-tone=evidence] { background: #e6f0fb; color: #1d4f91; } .ai[data-tone=ai] { background: #f1e9fb; color: #6b2fa3; } .ai[data-tone=review] { background: #fdf3df; color: #7a4a0c; }
      .ai[data-tone=alert] { background: #fdecea; color: #a8241a; } .ai[data-tone=done] { background: #e3f4e9; color: #166534; }
      .txt { flex: 1; min-width: 0; overflow-wrap: anywhere; } .times { margin-left: .4rem; font-size: 12px; font-weight: 700; color: var(--ag-muted); background: #eef1ef; border-radius: 999px; padding: 0 .45rem; }
      em { display: block; font-style: normal; color: var(--ag-muted); font-size: 13px; margin-top: .1rem; } small { color: var(--ag-muted); white-space: nowrap; font-size: 12px; padding-top: .15rem; } }
    .bar { display: grid; grid-template-columns: 90px 1fr 30px; gap: .6rem; align-items: center; margin: .5rem 0; } .track { background: #e7efe9; border-radius: 999px; height: 10px; overflow: hidden; box-shadow: inset 0 1px 1px rgb(16 56 38 / 10%); } .track i { display: block; height: 100%; border-radius: 999px; background: linear-gradient(90deg, #2faa63, var(--ag-primary)); } .bar b { font-variant-numeric: tabular-nums; text-align: right; } .bar > span { color: var(--ag-muted); font-size: 14px; }
    .flow { list-style: none; display: grid; grid-template-columns: repeat(5, 1fr); gap: .3rem; padding: 0; margin: 0 0 .75rem; text-align: center; font-size: 12px; font-weight: 600; li { display: grid; justify-items: center; gap: .2rem; } small { color: var(--ag-muted); font-weight: 400; } }
    .flow li { position: relative; } .flow li:not(:last-child)::after { content: ""; position: absolute; top: 20px; left: calc(50% + 24px); right: calc(-50% + 24px); height: 2px; background: var(--ag-line); } .dot { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: #eef1ef; color: var(--ag-muted); font-size: 18px; box-shadow: inset 0 0 0 1px var(--ag-line); } .dot.ok { background: linear-gradient(145deg, #2faa63, var(--ag-primary)); color: #fff; box-shadow: 0 2px 6px rgb(15 98 65 / 25%); } .qa { display: grid; gap: .6rem; } .qa .btn { justify-content: flex-start; } .qa .go { margin-left: auto; opacity: .7; }`,
})
export class Dashboard {
  api = inject(DataApi); role = inject(AuthService).role; tone = stateTone; segments = OUTCOME_SEGMENTS;
  sel = signal('');
  d = loader(() => this.api.dashboard(toFilter(this.sel()))); m = loader(() => this.api.missions());
  /** The picker always lists the whole scope, whatever is selected. */
  all = computed(() => this.d.data()?.availableMissions ?? []);
  groups = computed(() => {
    const counts = new Map<string, { name: string; count: number }>();
    for (const m of this.all()) { const k = m.name.trim().toLowerCase(); const g = counts.get(k); if (g) g.count++; else counts.set(k, { name: m.name.trim(), count: 1 }); }
    return [...counts.values()].filter(g => g.count > 1).sort((a, b) => a.name.localeCompare(b.name));
  });
  keys = (o: Record<string, number>) => Object.keys(o);
  sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);
  pairs = (r: Record<string, number>) => Object.entries(r).map(([k, v]) => `${k} ${v}`).join(' · ') || '—';
  w = (v: number, o: Record<string, number>) => Math.round((v / Math.max(1, ...Object.values(o))) * 100);
  reviewed = (o: ReviewOutcomesDto) => o.findings - o.notReviewed;
  meta = (e: ActivityDto) => activityMeta(e.action);
  feed = (x: DashboardDto) => groupActivity(x.recentActivity);
  when = (iso: string) => ago(iso);
  /** The one mission in view when the picker is on a single mission, else null. */
  // Looked up by the picked code in the full list, so the line is right at once, even while the new counts load.
  single = (x: DashboardDto) => (this.sel().startsWith('code:') ? x.availableMissions.find(m => m.code === this.sel().slice(5)) ?? null : null);
  /** "Review findings" goes to the picked mission's flights, otherwise to the flight picker. */
  reviewLink = (x: DashboardDto) => { const m = this.single(x); return m ? ['/missions', m.code, 'flights'] : ['/evidence']; };

  pick(value: string) { this.sel.set(value); this.d.retry(); }

  /** Short panel tag naming the scope, so every panel says which missions it covers. */
  tag(x: DashboardDto): string {
    const v = this.sel();
    if (v.startsWith('code:')) return v.slice(5);
    if (v.startsWith('name:')) return `Same name · ${this.groups().find(g => g.name.toLowerCase() === v.slice(5).trim().toLowerCase())?.count ?? x.selectedMissions.length} missions`;
    return `All ${x.selectedMissions.length} missions`;
  }

  scopeText(x: DashboardDto): string {
    const v = this.sel(), list = x.selectedMissions;
    const where = x.scope === 'SPHI_UNIT' ? `in unit ${x.unitCode}` : 'you own';
    if (v.startsWith('code:')) { const m = this.single(x); return m ? `Mission ${m.code} · ${m.name}` : 'This mission is not in your scope.'; }
    if (v.startsWith('name:')) {
      const name = v.slice(5).trim().toLowerCase();
      const same = x.availableMissions.filter(m => m.name.trim().toLowerCase() === name);
      return `${same.length} missions named “${v.slice(5)}”: ${same.map(m => m.code).join(', ')}`;
    }
    return `All ${list.length} missions ${where}.`;
  }

  /** Reviewed share, rounded down so 99.6 % never shows as "100 % reviewed" while one finding is still open. */
  pct = (o: ReviewOutcomesDto) => (o.findings ? Math.floor((this.reviewed(o) / o.findings) * 100) : 0);
  ring = (o: ReviewOutcomesDto) => {
    const p = o.findings ? (this.reviewed(o) / o.findings) * 100 : 0;
    return `conic-gradient(var(--ag-primary) 0 ${p}%, #e3ebe5 ${p}% 100%)`;
  };
  donutLabel = (o: ReviewOutcomesDto) => `${o.findings} AI findings: ` + this.segments.map(s => `${s.label} ${o[s.key]}`).join(', ');
}
