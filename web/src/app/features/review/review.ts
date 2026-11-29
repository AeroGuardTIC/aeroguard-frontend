import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader, problemText } from '../../core/load';
import { Decision, GpsState, ReviewFrame } from '../../core/models';
import { fmtMs } from '../evidence/gallery';
import { FrameImg } from '../evidence/frame-img';
import { StateView } from '../shared/state';
import { Tip } from '../shared/tip';
import { Hero, Icon, Kpi, MockNote, Panel } from '../shared/ui';
import { boxStyle } from './analysis';
import { NoBoxReview } from './no-box';

export const DECISIONS: { v: Decision; label: string }[] = [
  { v: 'CORRECT', label: 'Correct detection' }, { v: 'FALSE_POSITIVE', label: 'False positive' },
  { v: 'WRONG_CLASS', label: 'Wrong class' }, { v: 'UNSURE', label: 'Unsure' }];
export const NOTE_MAX = 500;
/** GPS availability is never presented as a confirmed ground location. */
export function gpsLabel(g: GpsState): { text: string; tone: string } {
  return g === 'CAMERA_ONLY' ? { text: 'GPS: camera position only (not the target)', tone: 'warn' } : g === 'UNVERIFIED' ? { text: 'GPS: unverified', tone: 'warn' } : { text: 'GPS: not available', tone: 'mute' };
}
export type FrameStatus = 'PENDING' | 'IN_REVIEW' | 'REVIEWED';

/**
 * Pure rule: a frame can be saved when every detection has a decision. The note is optional (S09 §09.3) except for
 * Wrong class, where it must name the class the reviewer sees (there is no verified class map to pick from).
 */
export function canSubmit(f: ReviewFrame, decisions: Record<number, Decision>, note: string): boolean {
  const all = f.detections.every(d => !!decisions[d.id]);
  const needsNote = f.detections.some(d => decisions[d.id] === 'WRONG_CLASS');
  return all && (!needsNote || note.trim().length > 0) && note.length <= NOTE_MAX;
}

/**
 * Multi-frame human review of one flight (S09 V1, real endpoints). The queue holds every image/frame with current AI
 * findings; each decision is saved as a new version of the caller's own review of that detection.
 */
@Component({
  selector: 'app-review',
  imports: [Hero, Kpi, Panel, StateView, MockNote, Icon, FrameImg, RouterLink, Tip, NoBoxReview],
  template: `
    <ag-hero [subject]="'Flight ' + code" eyebrow="Human verification · Flight-scoped" title="Review candidate evidence" sub="Compare the source frame with the AI annotation, then record a reviewer decision for every detection." [tag]="'Flight ' + code" />
      <ag-mock text="Decisions are kept in this tab only. They are NOT saved to any server and are lost on reload." />
      <p class="note-box warn" role="note"><ag-icon name="alert" /><span><b>Potential risks found by AI. Not confirmed.</b> Your decision is a judgement of the AI box, not a field confirmation of a breeding site.</span></p>
      <app-state [loading]="f.loading()" [error]="f.error()" [empty]="!f.data()?.length" emptyText="No AI findings to review on this flight yet. Run an analysis first." (retry)="f.retry()">
        <div class="kpis">
          <ag-kpi icon="evidence" label="Frames in queue" [value]="frames().length" note="Images and video frames" />
          <ag-kpi icon="clock" label="Pending" [value]="count('PENDING')" note="Not yet reviewed by you" />
          <ag-kpi icon="check" label="Reviewed by you" [value]="count('REVIEWED')" note="Saved on the server" />
          <ag-kpi icon="ai" label="Detections" [value]="totalDets()" note="AI candidates" />
        </div>
        @if (cur(); as fr) {
          <div class="split2">
            <ag-panel [title]="'Evidence comparison · ' + fr.name" [tag]="(idx() + 1) + ' / ' + frames().length">
              <div class="chips" role="group" aria-label="Image view"><button class="chipbtn" type="button" [attr.aria-pressed]="view() === 'annotated'" (click)="view.set('annotated')">Annotated</button><button class="chipbtn" type="button" [attr.aria-pressed]="view() === 'original'" (click)="view.set('original')">Original</button><button class="chipbtn" type="button" [attr.aria-pressed]="view() === 'compare'" (click)="view.set('compare')">Compare side by side</button></div>
              <div class="viewer" role="group" aria-label="Frame viewer. Use the left and right arrow keys to change frame." (keydown)="key($event)">
              <p class="sr-only" aria-live="polite">Frame {{ idx() + 1 }} of {{ frames().length }}: {{ fr.name }}</p>
              <div class="filmhead"><span class="fl">All frames</span><div class="chips" role="group" aria-label="Filter frames"><button class="chipbtn" type="button" [attr.aria-pressed]="filter() === ''" (click)="filter.set('')">All ({{ frames().length }})</button><button class="chipbtn" type="button" [attr.aria-pressed]="filter() === 'PENDING'" (click)="filter.set('PENDING')">Pending ({{ count('PENDING') }})</button><button class="chipbtn" type="button" [attr.aria-pressed]="filter() === 'REVIEWED'" (click)="filter.set('REVIEWED')">Reviewed ({{ count('REVIEWED') }})</button></div></div>
              <div class="film" role="list">@for (x of queue(); track x.f.id) { <button type="button" role="listitem" class="th" [class.cur]="x.i === idx()" [attr.aria-current]="x.i === idx() ? 'true' : null" (click)="open(x.i)" [agTip]="x.f.name" [attr.aria-label]="'Open frame ' + (x.i + 1) + ' of ' + frames().length + ', ' + x.f.name + ', ' + x.s"><ag-frame [frameId]="x.f.id" [source]="x.f.kind ?? 'frame'" [ratio]="ratio(x.f)" [alt]="x.f.name" /><span class="tn"><b>{{ x.i + 1 }}</b> {{ thumb(x.f) }}</span><span class="pill" [class.mute]="x.s === 'PENDING'">{{ x.s }}</span></button> }
                @if (!queue().length) { <p class="muted-note">No frames match this filter.</p> }</div>
              @if (view() === 'compare') {
                <div class="pair"><figure><figcaption>Original source (immutable)</figcaption><ag-frame [frameId]="fr.id" [source]="fr.kind ?? 'frame'" [ratio]="ratio(fr)" [alt]="'Original ' + fr.name" /></figure>
                  <figure><figcaption>AI boxes (derived view)</figcaption><ag-frame [frameId]="fr.id" [source]="fr.kind ?? 'frame'" [ratio]="ratio(fr)" [alt]="'Annotated ' + fr.name">@for (d of fr.detections; track d.id) { <span class="box" [style.left.%]="box(d).left" [style.top.%]="box(d).top" [style.width.%]="box(d).width" [style.height.%]="box(d).height"><b>{{ d.className }} {{ d.confidence.toFixed(2) }}</b></span> }</ag-frame></figure></div>
              } @else {
              <div class="stage" tabindex="0" aria-label="Current frame">
                <ag-frame [frameId]="fr.id" [source]="fr.kind ?? 'frame'" [ratio]="ratio(fr)" [alt]="'Frame ' + fr.name">
                  @if (view() === 'annotated') { @for (d of fr.detections; track d.id) { <span class="box" [class.sel]="d.id === selDet()" [style.left.%]="box(d).left" [style.top.%]="box(d).top" [style.width.%]="box(d).width" [style.height.%]="box(d).height"><b>{{ d.className }} {{ d.confidence.toFixed(2) }}</b></span> } }
                </ag-frame>
                <button class="nav prev" type="button" aria-label="Previous frame" [disabled]="idx() === 0" (click)="go(-1)"><ag-icon name="arrow" /></button>
                <button class="nav next" type="button" aria-label="Next frame" [disabled]="idx() === frames().length - 1" (click)="go(1)"><ag-icon name="arrow" /></button>
              </div>
              }
              </div>
              <p class="meta">@if (mock(fr)) { <span class="pill info">SYNTHETIC DEMONSTRATION · MOCK</span> } <span [class]="'pill ' + gps(fr.gps).tone">{{ gps(fr.gps).text }}</span>@if (fr.kind !== 'image') { t = {{ fmt(fr.timestampMs) }} }</p>
            </ag-panel>
            <ag-panel title="AI detections" [tag]="fr.detections.length + (fr.detections.length === 1 ? ' candidate' : ' candidates')" tone="blue">
              @if (!fr.detections.length) { <p>No detections on this frame. Nothing to decide.</p> }
              @for (d of fr.detections; track d.id) {
                <fieldset [class.on]="d.id === selDet()"><legend><button type="button" class="rowbtn" (click)="selDet.set(d.id)">{{ d.className }} · {{ d.confidence.toFixed(2) }}</button> <span class="pill info">{{ d.provenance.toUpperCase() }}</span>
                    @if (d.dispute === 'Open') { <span class="pill bad">Disputed</span> } @else if (d.myVerdict) { <span class="pill">Saved: {{ label(d.myVerdict) }}</span> }</legend>
                  <small>{{ d.modelName }} {{ d.modelVersion }}</small>
                  @for (o of decisions; track o.v) { <label class="opt"><input type="radio" [name]="'d' + d.id" [checked]="decision(fr, d.id) === o.v" (change)="pick(fr.id, d.id, o.v)" /> {{ o.label }}</label> }
                </fieldset> }
              <label for="note">Reviewer note {{ needsNote(fr) ? '(required for Wrong class: name the class)' : '(optional)' }}</label>
              <textarea id="note" rows="3" [maxLength]="max" [value]="notes()[fr.id] ?? ''" (input)="setNote(fr.id, $any($event.target).value)"></textarea>
              <small>{{ (notes()[fr.id] ?? '').length }} / {{ max }}</small>
              @if (msg()) { <p [class]="ok() ? 'pill' : 'err'" role="status">{{ msg() }}</p> }
              <p class="acts"><button class="btn outline" type="button" (click)="go(1)" [disabled]="idx() === frames().length - 1">Skip</button><button class="btn" type="button" [disabled]="!ready() || saving()" (click)="submit(fr)"><ag-icon name="check" /> {{ saving() ? 'Saving…' : 'Save review' }}</button></p>
            </ag-panel>
          </div>
        }
        <div class="split2c">
          <ag-panel title="Review workflow" tag="Your progress">
            <ol class="wf"><li class="ok"><b>AI analysis completed</b><small>{{ anyMock() ? 'MOCK engine: synthetic boxes, not AI' : 'Current run per image/frame' }}</small></li>
              <li [class.cur]="count('REVIEWED') < frames().length" [class.ok]="count('REVIEWED') === frames().length"><b>Your review ({{ count('REVIEWED') < frames().length ? 'in progress' : 'complete' }})</b><small>{{ count('REVIEWED') }} of {{ frames().length }} frames reviewed by you</small></li>
              <li [class.cur]="disputes() > 0"><b>SPHI resolution</b><small>{{ disputes() ? disputes() + ' open dispute(s) on this flight' : 'Only when reviewers disagree' }}</small></li><li><b>Review completed</b><small>Closed and ready for reporting (not available)</small></li></ol>
          </ag-panel>
          <ag-panel title="Report generation" tag="Next step">
            <p>After review, generate the inspection report from the Reports screen. It will include:</p>
            <ul class="inc"><li>Reviewed findings ({{ count('REVIEWED') }} frames)</li><li>AI summary ({{ totalDets() }} candidates{{ anyMock() ? ', synthetic' : '' }})</li><li>Original and annotated evidence</li></ul>
            <a class="btn" routerLink="/reports"><ag-icon name="reports" /> Open Reports</a>
          </ag-panel>
        </div>
      </app-state>
      <!-- C-04 4.1: outside the state view, so a flight whose frames all lack AI boxes still shows it. -->
      <app-no-box-review />`,
  styles: `.split2c { display: grid; gap: 1rem; grid-template-columns: repeat(2, minmax(0, 1fr)); @media (max-width: 1199px) { grid-template-columns: 1fr; } } .wf { list-style: none; margin: 0; padding: 0; li { display: grid; padding: .5rem 0 .5rem 1.4rem; border-left: 3px solid var(--ag-border); position: relative; &::before { content: ""; position: absolute; left: -9px; top: .7rem; width: 15px; height: 15px; border-radius: 50%; background: #fff; border: 3px solid var(--ag-border); } &.ok { border-color: var(--ag-primary); &::before { background: var(--ag-primary); border-color: var(--ag-primary); } } &.cur::before { border-color: var(--ag-primary); } small { color: var(--ag-muted); } } } .inc { margin: .3rem 0 1rem; padding-left: 1.2rem; } .pair { display: grid; grid-template-columns: 1fr 1fr; gap: .6rem; margin: 0; figure { margin: 0; font-size: 12px; } @media (max-width: 700px) { grid-template-columns: 1fr; } } .stage { position: relative; } .box { position: absolute; border: 3px solid #c62820; b { position: absolute; top: -1.4em; left: -3px; background: #c62820; color: #fff; font-size: 11px; padding: 0 .3rem; white-space: nowrap; } } .box.sel { border-color: #3ddc57; b { background: #1f9d52; } }
    .nav { position: absolute; top: 45%; background: #fff; border: 1px solid var(--ag-border); border-radius: 50%; width: 40px; height: 40px; cursor: pointer; display: grid; place-items: center; &:disabled { opacity: .4; } } .prev { left: 8px; transform: scaleX(-1); } .next { right: 8px; }
    legend .rowbtn { text-decoration: none; font-weight: 700; } fieldset { border: 1px solid var(--ag-border); border-radius: 10px; margin: .6rem 0; } fieldset.on { border-color: var(--ag-primary); background: #f3faf5; } .opt { display: flex; gap: .5rem; align-items: center; font-weight: 500; } .opt input { width: auto; min-height: 0; } .opt input[type=radio], .opt input[type=checkbox] { inline-size: 24px; block-size: 24px; margin: 0; accent-color: var(--ag-primary); flex: none; } .acts { display: flex; gap: .6rem; } .meta { font-size: 13px; }
    .filmhead { margin-bottom: .1rem; display: flex; justify-content: space-between; align-items: center; gap: .5rem; flex-wrap: wrap; margin-top: var(--ag-s-3); .fl { font-size: 13px; font-weight: 650; color: var(--ag-ink-2, #33423a); letter-spacing: 0; } }
    .film { margin-bottom: var(--ag-s-3); display: flex; gap: .65rem; overflow-x: auto; padding: .5rem .25rem .6rem; scroll-snap-type: x proximity; }
    .th { flex: none; width: 118px; scroll-snap-align: start; background: #fff; border: 2px solid var(--ag-line); border-radius: 12px; padding: .35rem; cursor: pointer; display: grid; gap: .3rem; justify-items: start; font: inherit; font-size: 12px; text-align: left; transition: border-color var(--ag-t-fast) ease, box-shadow var(--ag-t-fast) var(--ag-ease-out), transform var(--ag-t-press) var(--ag-ease-out); ag-frame { width: 100%; } .tn { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .tn b { display: inline-grid; place-items: center; min-width: 18px; height: 18px; border-radius: 50%; background: var(--ag-primary-soft); color: var(--ag-primary-hover); font-size: 11px; } }
    .th:active { transform: scale(var(--ag-press)); } .th.cur { border-color: var(--ag-primary); box-shadow: 0 0 0 3px rgb(22 125 82 / 18%); background: #f3faf5; .tn b { background: var(--ag-primary); color: #fff; } }
    @media (hover: hover) and (pointer: fine) { .th:not(.cur):hover { border-color: #9fc9b0; box-shadow: var(--ag-shadow-1); } }
    .stage:focus-visible { outline-offset: 3px; border-radius: 12px; } .nav { transition: background-color var(--ag-t-fast) ease, opacity var(--ag-t-fast) ease, transform var(--ag-t-press) var(--ag-ease-out); box-shadow: var(--ag-shadow-2); } .nav:not(:disabled):active { transform: scale(var(--ag-press)); } .prev:not(:disabled):active { transform: scaleX(-1) scale(var(--ag-press)); }`,
})
export class Review {
  api = inject(DataApi); code = inject(ActivatedRoute).snapshot.paramMap.get('code') ?? ''; decisions = DECISIONS; max = NOTE_MAX; box = boxStyle; fmt = fmtMs; gps = gpsLabel;
  f = loader(() => this.api.reviewFrames(this.code));
  frames = computed(() => this.f.data() ?? []);
  idx = signal(0); view = signal<'annotated' | 'original' | 'compare'>('annotated'); filter = signal<'' | FrameStatus>(''); selDet = signal(0);
  /** Unsaved local choices only; saved verdicts come from the server (d.myVerdict). */
  dec = signal<Record<string, Record<number, Decision>>>({}); notes = signal<Record<string, string>>({});
  msg = signal(''); ok = signal(true); saving = signal(false);
  cur = computed(() => this.frames()[this.idx()] ?? null);
  /** Effective decision: the local unsaved choice, else the caller's saved verdict. */
  decision = (f: ReviewFrame, id: number): Decision | undefined => this.dec()[f.id]?.[id] ?? f.detections.find(d => d.id === id)?.myVerdict ?? undefined;
  decisionsOf = (f: ReviewFrame) => Object.fromEntries(f.detections.flatMap(d => { const v = this.decision(f, d.id); return v ? [[d.id, v]] : []; })) as Record<number, Decision>;
  /** REVIEWED = every detection has a saved verdict of the caller and nothing local is pending. */
  status = (f: ReviewFrame): FrameStatus => {
    const local = Object.keys(this.dec()[f.id] ?? {}).length > 0;
    if (!local && f.detections.length && f.detections.every(d => (d.myCurrentVersion ?? 0) > 0)) return 'REVIEWED';
    return local || f.detections.some(d => (d.myCurrentVersion ?? 0) > 0) ? 'IN_REVIEW' : 'PENDING';
  };
  ratio = (f: ReviewFrame) => { const d = f.detections[0]; return d ? `${d.imageWidth} / ${d.imageHeight}` : '16 / 9'; };
  mock = (f: ReviewFrame) => f.detections.some(d => d.provenance.toUpperCase() === 'MOCK');
  anyMock = computed(() => this.frames().some(f => this.mock(f)));
  disputes = computed(() => this.frames().reduce((a, f) => a + f.detections.filter(d => d.dispute === 'Open').length, 0));
  label = (v: Decision) => DECISIONS.find(o => o.v === v)?.label ?? v;
  /** Frame cards show only the video time (the panel title names the video); images keep their file name. */
  thumb = (f: ReviewFrame) => (f.kind === 'image' ? f.name : f.name.split(' · ').pop()!);
  needsNote = (f: ReviewFrame) => f.detections.some(d => this.decision(f, d.id) === 'WRONG_CLASS');
  queue = computed(() => this.frames().map((f, i) => ({ f, i, s: this.status(f) })).filter(x => !this.filter() || x.s === this.filter() || (this.filter() === 'PENDING' && x.s === 'IN_REVIEW')));
  count = (s: FrameStatus) => this.frames().filter(f => (s === 'PENDING' ? this.status(f) !== 'REVIEWED' : this.status(f) === s)).length;
  totalDets = () => this.frames().reduce((a, f) => a + f.detections.length, 0);
  ready = () => { const f = this.cur(); return !!f && f.detections.length > 0 && canSubmit(f, this.decisionsOf(f), this.notes()[f.id] ?? ''); };
  open(i: number) { this.msg.set(''); this.idx.set(Math.min(Math.max(i, 0), this.frames().length - 1)); this.selDet.set(this.cur()?.detections[0]?.id ?? 0); }
  /** Arrow keys change frame only when focus is not in a form control, so typing a note never moves the frame. */
  key(e: KeyboardEvent) {
    const t = e.target as HTMLElement; if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowRight') { this.go(1); e.preventDefault(); } else if (e.key === 'ArrowLeft') { this.go(-1); e.preventDefault(); }
    else if (e.key === 'Home') { this.open(0); e.preventDefault(); } else if (e.key === 'End') { this.open(this.frames().length - 1); e.preventDefault(); }
  }
  go(d: number) { this.msg.set(''); this.idx.update(i => Math.min(Math.max(i + d, 0), this.frames().length - 1)); this.selDet.set(this.cur()?.detections[0]?.id ?? 0); }
  pick(fid: string, did: number, v: Decision) { this.dec.update(m => ({ ...m, [fid]: { ...(m[fid] ?? {}), [did]: v } })); }
  setNote(fid: string, v: string) { this.notes.update(m => ({ ...m, [fid]: v })); }
  submit(fr: ReviewFrame) {
    this.saving.set(true);
    this.api.submitReview(fr, this.decisionsOf(fr), this.notes()[fr.id] ?? '').subscribe({
      next: saved => {
        this.saving.set(false);
        // Fold the server's answer into the queue so status and "Saved:" pills reflect what was stored.
        const byId = new Map(saved.map(r => [r.detectionId, r]));
        this.f.data.update(list => (list ?? []).map(f => f.id !== fr.id ? f : { ...f, detections: f.detections.map(d => {
          const r = byId.get(d.id); if (!r) return d;
          return { ...d, myCurrentVersion: r.myCurrentVersion, myVerdict: r.versions.find(v => v.isMine && v.isCurrent)?.verdict ?? d.myVerdict, dispute: r.dispute?.state ?? null };
        }) }));
        this.dec.update(m => { const { [fr.id]: _, ...rest } = m; return rest; });
        this.notes.update(m => ({ ...m, [fr.id]: '' }));
        const opened = saved.some(r => r.dispute?.state === 'Open');
        this.msg.set(!saved.length ? 'No changes to save.' : opened ? 'Saved. Another reviewer disagrees on a detection, so an SPHI will resolve it.' : 'Review saved.');
        this.ok.set(true);
      },
      error: e => {
        this.saving.set(false); this.ok.set(false);
        this.msg.set(e?.status === 409 ? 'Your review changed elsewhere. The queue was reloaded; check it and save again.' : problemText(e));
        if (e?.status === 409) this.f.retry();
      },
    });
  }
}
