import { Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { DisplayFilter, DisplayFilterBar } from '../../core/display-filter';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader, problemText } from '../../core/load';
import { AnalysisJobDto, DetectionDto, DetectionReviewsDto, Verdict } from '../../core/models';
import { boxStyle } from '../review/analysis';
import { slStamp } from '../../core/format-time';
import { StateView } from '../shared/state';
import { Time } from '../shared/time';
import { Tip } from '../shared/tip';
import { Hero, Icon, MockNote, Panel } from '../shared/ui';
import { concat, forkJoin, of, toArray } from 'rxjs';
import { Finding, TimedDetection, VERDICT_LABEL, chunk, classColor, groupFindings, isMockProvenance, latestPerFrame, timed, visibleAt } from './findings';
import { fmtMs, procTone } from './gallery';
import { classChoices } from '../../core/classes';

const RUNNING = ['Queued', 'Processing'];
const MAX_FRAMES = 600; // backend AiInference:MaxSelection default

/** A protected frame drawn at its true aspect ratio, so pixel boxes line up exactly. */
@Component({
  selector: 'ag-boxed-frame',
  template: `<div class="bf" [style.aspect-ratio]="ratio()" role="img" [attr.aria-label]="alt()">
      @if (url()) { <img [src]="url()" alt="" /> } @else { <span class="ph">{{ api.isMock ? 'Synthetic placeholder frame' : 'Loading frame…' }}</span> }
      @for (d of boxes(); track d.id) {
        <span class="box" [style.border-color]="color(d.className)" [style.left.%]="box(d).left" [style.top.%]="box(d).top" [style.width.%]="box(d).width" [style.height.%]="box(d).height">
          @if (labels()) { <em [style.background]="color(d.className)">{{ d.className }} {{ d.confidence.toFixed(2) }}</em> }</span>
      }</div>`,
  styles: `.bf { position: relative; width: 100%; border-radius: 8px; overflow: hidden; background: linear-gradient(135deg, #2f7d46, #98c9a2); }
    img { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
    .ph { position: absolute; left: .5rem; bottom: .4rem; font-size: 12.5px; color: #fff; background: rgb(0 0 0 / 45%); padding: .1rem .4rem; border-radius: 6px; }
    .box { position: absolute; border: 2px solid; border-radius: 2px; } em { position: absolute; left: -2px; top: -1.35em; font: 600 11px/1.3 inherit; font-style: normal; color: #fff; padding: 0 .3rem; border-radius: 3px; white-space: nowrap; }`,
})
export class BoxedFrame {
  api = inject(DataApi);
  frameId = input.required<string>(); boxes = input<DetectionDto[]>([]); alt = input('Frame'); labels = input(true);
  url = signal(''); color = classColor; box = boxStyle;
  ratio = computed(() => { const d = this.boxes()[0]; return d ? `${d.imageWidth} / ${d.imageHeight}` : '16 / 9'; });
  constructor() {
    effect(() => {
      const id = this.frameId(); untracked(() => this.revoke());
      this.api.frameBlob(id).subscribe({ next: b => b.size > 0 && untracked(() => this.url.set(URL.createObjectURL(b))), error: () => undefined });
    });
    inject(DestroyRef).onDestroy(() => this.revoke());
  }
  private revoke() { if (this.url()) URL.revokeObjectURL(this.url()); this.url.set(''); }
}

@Component({
  selector: 'app-video-analysis',
  imports: [Hero, Panel, StateView, MockNote, Icon, BoxedFrame, Tip, RouterLink, Time, DisplayFilterBar],
  template: `
    <ag-hero [subject]="(video()?.originalFileName ?? 'Video') + ' · Flight ' + code" eyebrow="Evidence · Video analysis" [title]="video()?.originalFileName ?? 'Video analysis'" [sub]="'Flight ' + code + '. Play the whole video with findings marked, or jump to a finding.'" tag="Post-flight video" [link]="'/flights/' + code + '/media'" linkLabel="Back to evidence" />
    <ag-mock text="Findings from the MOCK engine are synthetic boxes, not AI." />
    <p class="note-box warn" role="note"><ag-icon name="alert" /><span><b>Potential risks found by AI. Not confirmed.</b> A PHI must review every finding before it is treated as a breeding site.</span></p>

    <app-state [loading]="media.loading()" [error]="media.error()" (retry)="media.retry()">
      @if (video(); as v) {
        <div class="bar">
          <span [class]="'pill ' + tone(v.processingState)">Frames: {{ v.processingState }}</span>
          <span class="pill">{{ frames.data()?.length ?? 0 }} frames · every {{ interval() / 1000 }} s</span>
          @if (jobs().length; as n) { <span [class]="'pill ' + runTone(summary().state)">{{ n > 1 ? n + ' runs' : 'Run' }} {{ summary().state }} · {{ summary().done }} / {{ summary().total }}</span> }
          @if (runs.data()?.length) {
            <label class="inline" for="run">Results</label>
            <select id="run" (change)="pickRun($any($event.target).value)">
              <option value="" [selected]="!runId()">Latest per frame (all runs)</option>
              @for (r of runs.data(); track r.id) { <option [value]="r.id" [selected]="r.id === runId()">Run {{ sl(r.createdAtUtc) }} · {{ r.itemCount }} frames · {{ r.state }}</option> }
            </select>
          }
          @if (retryable().length) { <button class="btn outline" type="button" (click)="retry()" [disabled]="busy()">Retry failed frames</button> }
          <button class="btn" type="button" (click)="analyze()" [disabled]="busy()"><ag-icon name="ai" /> {{ runs.data()?.length ? 'Re-analyze' : 'Analyze video' }}</button>
        </div>
        @if (msg()) { <p [class]="ok() ? 'pill' : 'err'" role="status">{{ msg() }}</p> }
        @if (v.processingError) { <p class="err" role="alert">{{ v.processingError }}</p> }

        <div class="layout">
          <ag-panel title="Player" [tag]="overlay().length ? overlay().length + (overlay().length === 1 ? ' box' : ' boxes') + ' on screen' : 'Boxes appear at sampled frames'">
            <div class="player">
              @if (src()) {
                <video #vid controls preload="metadata" [src]="src()" (timeupdate)="onTime()" (seeked)="onTime()" (loadedmetadata)="onMeta()" (error)="onVideoError()"></video>
                @if (showBoxes()) {
                  <div class="boxes" aria-hidden="true">@for (d of overlay(); track d.id) {
                    <span [style.border-color]="color(d.className)" [style.left.%]="box(d).left" [style.top.%]="box(d).top" [style.width.%]="box(d).width" [style.height.%]="box(d).height"><em [style.background]="color(d.className)">{{ d.className }} {{ d.confidence.toFixed(2) }}</em></span> }</div>
                }
              } @else {
                <div class="novideo"><ag-icon name="drone" /><span>{{ videoNote() }}</span></div>
              }
            </div>
            <div class="timeline">
              <!-- Pointer shortcut only: markers can sit pixels apart on small screens, so keyboard and screen-reader users
                   use the findings list, which does the same thing with full-size targets (WCAG 2.5.8 "equivalent"). -->
              <div class="track" aria-hidden="true"><span class="head" [style.left.%]="pct(currentMs())"></span>
                @for (f of findings(); track f.key) {
                  <button type="button" tabindex="-1" class="mark" [class.on]="sel()?.key === f.key" [style.left.%]="pct(f.startMs)" [style.width.%]="Math.max(0.6, pct(f.endMs) - pct(f.startMs))"
                    [style.background]="color(f.className)" [style.opacity]="0.45 + f.maxConfidence * 0.55" (click)="select(f)"
                    [attr.aria-label]="f.className + ' at ' + fmt(f.startMs) + ', confidence ' + f.maxConfidence.toFixed(2)" [agTip]="f.className + ' · ' + fmt(f.startMs)"></button> }
              </div>
              <div class="ticks"><span>00:00:00</span><span>{{ fmt(durationMs()) }}</span></div>
            </div>
            <div class="controls">
              <label class="inline"><input type="checkbox" [checked]="showBoxes()" (change)="showBoxes.set(!showBoxes())" /> Show boxes</label>
              <button class="btn outline" type="button" (click)="step(-1)" [disabled]="!findings().length">◀ Previous finding</button>
              <button class="btn outline" type="button" (click)="step(1)" [disabled]="!findings().length">Next finding ▶</button>
            </div>
          </ag-panel>

          <ag-panel title="Findings" [tag]="findings().length + ' potential'">
            <div class="filters">
              <label for="cls">Class</label>
              <select id="cls" [value]="cls()" (change)="cls.set($any($event.target).value)"><option value="">All classes</option>@for (c of classes(); track c) { <option [value]="c">{{ c }}</option> }</select>
            </div>
            <ag-display-filter [hidden]="hiddenCount()" />
            @if (detError()) { <p class="err" role="alert">{{ detError() }}</p> }
            @if (!jobs().length) { <p>No analysis yet. Choose <b>Analyze video</b> to run AI on {{ frames.data()?.length ?? 0 }} frames.</p> }
            @else if (!findings().length) { <p>{{ running() ? 'Analysis in progress…' : 'No findings at this filter.' }}</p> }
            <ul class="list">@for (f of findings(); track f.key) {
              <li><button type="button" class="row" [class.on]="sel()?.key === f.key" (click)="select(f)">
                <ag-boxed-frame [frameId]="f.best.sourceFrameId!" [boxes]="[f.best]" [labels]="false" [alt]="f.className + ' thumbnail'" />
                <span><b><i class="dot" [style.background]="color(f.className)"></i>{{ fmt(f.startMs) }} · {{ f.className }}</b>
                  <small>conf {{ f.maxConfidence.toFixed(2) }} · {{ f.frameCount }} frame{{ f.frameCount === 1 ? '' : 's' }}</small>
                  <span [class]="'pill ' + status(f).tone">{{ status(f).text }}</span> @if (mock(f.best)) { <span class="pill info">MOCK</span> }</span>
              </button></li> }</ul>
          </ag-panel>
        </div>

        @if (sel(); as f) {
          <ag-panel [title]="'Finding at ' + fmt(f.best.timestampMs)" tag="Potential risk · needs PHI review">
            <div class="detail">
              <ag-boxed-frame [frameId]="f.best.sourceFrameId!" [boxes]="frameBoxes(f.best)" [alt]="'Frame ' + f.best.frameIndex + ' with boxes'" />
              <dl>
                <dt>Class</dt><dd>{{ f.className }}</dd>
                <dt>Best confidence</dt><dd>{{ f.maxConfidence.toFixed(2) }} (raw score, no threshold applied)</dd>
                <dt>Seen</dt><dd>{{ fmt(f.startMs) }} – {{ fmt(f.endMs) }} · {{ f.frameCount }} sampled frame{{ f.frameCount === 1 ? '' : 's' }}</dd>
                <dt>Frame</dt><dd>#{{ f.best.frameIndex }} at {{ fmt(f.best.timestampMs) }}</dd>
                <dt>Engine</dt><dd>{{ f.best.engineName ?? '—' }} {{ f.best.modelName ?? '' }} {{ f.best.modelVersion ?? '' }}</dd>
                <dt>Provenance</dt><dd><span class="pill" [class.info]="mock(f.best)">{{ f.best.provenance.toUpperCase() }}</span> {{ mock(f.best) ? 'synthetic, not AI' : '' }}</dd>
                <dt>Review</dt><dd><span [class]="'pill ' + status(f).tone">{{ status(f).text }}</span></dd>
              </dl>
            </div>
          </ag-panel>

          <ag-panel title="Your review" tag="Human judgement of this AI box">
            <div class="review">
              <form (submit)="$event.preventDefault(); saveReview(f)">
                <fieldset><legend>Is this AI detection right?</legend>
                  @for (v of verdicts; track v) { <label class="opt"><input type="radio" name="verdict" [value]="v" [checked]="verdict() === v" (change)="verdict.set(v)" /> {{ label(v) }}</label> }
                </fieldset>
                @if (verdict() === 'WRONG_CLASS') {
                  <label for="rcc">Corrected class (required)</label>
                  <select id="rcc" (change)="corrected.set($any($event.target).value === '' ? undefined : +$any($event.target).value)"><option value="" [selected]="corrected() === undefined" disabled>Choose the class…</option>
                    @for (c of choices(f.best.className); track c.id) { <option [value]="c.id" [selected]="corrected() === c.id">{{ c.name }}</option> }</select> }
                <label for="rc">{{ verdict() === 'WRONG_CLASS' ? 'Why is the class wrong? (required)' : 'Comment (optional)' }}</label>
                <textarea id="rc" rows="2" maxlength="500" [value]="comment()" (input)="comment.set($any($event.target).value)"></textarea>
                <p class="hint">Recorded on the strongest detection of this finding (frame #{{ f.best.frameIndex }}). Saving again adds a new version; earlier versions stay.</p>
                @if (reviewMsg()) { <p [class]="reviewOk() ? 'pill' : 'err'" role="status">{{ reviewMsg() }}</p> }
@if ((reviewOf(f)?.myCurrentVersion ?? 0) > 0) { <p class="cont"><span class="pill">Review saved · your version v{{ reviewOf(f)!.myCurrentVersion }}</span> <a class="btn outline sm" routerLink="/reports" [queryParams]="reportsQ()">Continue to Reports <ag-icon name="arrow" /></a></p> }
                <button class="btn" type="submit" [disabled]="!canReview() || saving()"><ag-icon name="check" /> {{ (reviewOf(f)?.myCurrentVersion ?? 0) ? 'Save new version' : 'Save review' }}</button>
              </form>
              <div>
                <h3>Review history</h3>
                @if (reviewOf(f)?.dispute; as dsp) {
                  <p class="note-box warn" role="note"><ag-icon name="alert" /><span>{{ dsp.state === 'Open' ? 'Reviewers disagree. An SPHI will resolve this dispute.' : 'Dispute resolved by an SPHI: ' + label(dsp.effectiveVerdict) + '.' }}</span></p>
                }
                @if (!reviewOf(f)?.versions?.length) { <p>No reviews yet.</p> }
                <ul class="hist">@for (r of reviewOf(f)?.versions ?? []; track r.reviewerPublicUid + r.versionNo) {
                  <li [class.old]="!r.isCurrent"><b>{{ r.isMine ? 'You' : r.reviewerPublicUid }} · v{{ r.versionNo }} · {{ label(r.verdict) }}</b>
                    <small><ag-time [utc]="r.createdAtUtc" />{{ r.isCurrent ? ' · current' : ' · earlier' }}</small>
                    @if (r.comment) { <span>{{ r.comment }}</span> }</li> }</ul>
              </div>
            </div>
          </ag-panel>
        }
      } @else { <div class="empty-state"><h2>Video not found</h2><p>It may belong to another flight, or you do not have access.</p></div> }
    </app-state>`,
  styles: `.bar { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; margin: 0 0 .75rem; } .bar select { width: auto; min-width: 0; } .bar .btn { margin-left: auto; }
    .inline { display: inline-flex; gap: .35rem; align-items: center; font-weight: 500; } .inline input { width: auto; min-height: 0; }
    .layout { display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr); gap: 1rem; } @media (max-width: 960px) { .layout { grid-template-columns: 1fr; } }
    .player { position: relative; background: #0d1a12; border-radius: 10px; overflow: hidden; } video { display: block; width: 100%; max-height: 70vh; }
    .boxes { position: absolute; inset: 0; pointer-events: none; } .boxes span { position: absolute; border: 2px solid; border-radius: 2px; }
    .boxes em { position: absolute; left: -2px; top: -1.35em; font: 600 11px/1.3 inherit; font-style: normal; color: #fff; padding: 0 .3rem; border-radius: 3px; white-space: nowrap; }
    .novideo { aspect-ratio: 16/9; display: grid; place-content: center; gap: .4rem; justify-items: center; color: #dfeee3; padding: 1rem; text-align: center; ag-icon { font-size: 32px; } }
    .timeline { margin-top: .6rem; } .track { position: relative; height: 28px; background: var(--ag-primary-soft); border-radius: 6px; }
    .mark { position: absolute; top: 2px; height: 24px; min-width: 8px; border: 0; border-radius: 3px; padding: 0; cursor: pointer; } .mark.on { outline: 2px solid #111; outline-offset: 1px; }
    .head { position: absolute; top: -3px; bottom: -3px; width: 2px; background: #111; pointer-events: none; }
    .ticks { display: flex; justify-content: space-between; font-size: 12.5px; font-variant-numeric: tabular-nums; color: var(--ag-muted); }
    .controls { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; margin-top: .6rem; }
    .filters { display: grid; gap: .3rem; margin-bottom: .6rem; } .filters input[type=range] { min-height: 0; padding: 0; }
    .list { list-style: none; margin: 0; padding: 0; display: grid; gap: .45rem; max-height: 62vh; overflow: auto; }
    .row { display: grid; grid-template-columns: 96px 1fr; gap: .6rem; width: 100%; text-align: left; background: #fff; border: 1px solid var(--ag-border); border-radius: 10px; padding: .45rem; cursor: pointer; font: inherit; }
    .row.on { border-color: var(--ag-primary); background: var(--ag-primary-soft); } .row small { display: block; color: var(--ag-muted); } .row > span { display: grid; gap: .2rem; align-content: start; justify-items: start; }
    .dot { display: inline-block; width: .65em; height: .65em; border-radius: 50%; margin-right: .35rem; }
    .detail { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 1rem; } @media (max-width: 760px) { .detail { grid-template-columns: 1fr; } }
    dl { display: grid; grid-template-columns: auto 1fr; gap: .4rem 1rem; margin: 0; align-content: start; } dt { color: var(--ag-muted); font-size: 13px; } dd { margin: 0; font-weight: 600; }
    .cont { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; margin: .4rem 0 0; } .review { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 1rem; } @media (max-width: 760px) { .review { grid-template-columns: 1fr; } }
    fieldset { border: 1px solid var(--ag-border); border-radius: 10px; margin: 0 0 .6rem; } .opt { display: flex; gap: .5rem; align-items: center; font-weight: 500; } .opt input { width: auto; min-height: 0; }
    .hint { font-size: 13px; color: var(--ag-muted); } h3 { margin: 0 0 .4rem; font-size: 15px; }
    .hist { list-style: none; margin: 0; padding: 0; display: grid; gap: .4rem; } .hist li { display: grid; gap: .1rem; background: #f3f8f4; border: 1px solid var(--ag-border); border-radius: 8px; padding: .4rem .6rem; }
    .hist li.old { opacity: .7; } .hist small { color: var(--ag-muted); }`,
})
export class VideoAnalysis {
  /** R1: a run label inside <option> cannot carry a tooltip, so it shows Sri Lanka time only. */
  sl = slStamp;
  api = inject(DataApi);
  private route = inject(ActivatedRoute).snapshot.paramMap;
  code = this.route.get('code')!; id = this.route.get('id')!;
  fmt = fmtMs; tone = procTone; color = classColor; box = boxStyle; Math = Math; mock = (d: DetectionDto) => isMockProvenance(d.provenance);
  vid = viewChild<ElementRef<HTMLVideoElement>>('vid');

  media = loader(() => this.api.media(this.code));
  frames = loader(() => this.api.frames(this.id));
  runs = loader(() => this.api.mediaJobs(this.id));
  video = computed(() => this.media.data()?.find(m => m.id === this.id && m.kind === 'Video') ?? null);
  interval = computed(() => this.video()?.frameIntervalMs ?? 2000);

  /** '' = latest result per frame across all runs (default); otherwise one run's id. */
  runId = signal('');
  /** The runs whose results are shown: one picked run, or every run of this video. */
  jobs = computed<AnalysisJobDto[]>(() => { const r = this.runs.data() ?? []; const one = r.find(x => x.id === this.runId()); return one ? [one] : r; });
  running = computed(() => this.jobs().some(j => RUNNING.includes(j.state)));
  /** Mission of this flight: from the stored run when known, else the flight code (AG-M-000001-F01 -> AG-M-000001). */
  missionCode = computed(() => this.jobs()[0]?.missionCode ?? this.code.replace(/-F\d+$/, ''));
  reportsQ = computed(() => ({ mission: this.missionCode(), flight: this.code, media: this.id }));
  retryable = computed(() => this.jobs().filter(j => j.state === 'Partial' || j.state === 'Failed'));
  summary = computed(() => {
    const js = this.jobs(), st = (s: string) => js.some(j => j.state === s);
    const state = st('Queued') || st('Processing') ? 'Processing' : st('Failed') || st('Partial') ? 'Partial' : 'Complete';
    const done = js.reduce((a, r) => a + (r.currentAttemptStates['Completed'] ?? 0) + (r.currentAttemptStates['Failed'] ?? 0) + (r.currentAttemptStates['Blocked'] ?? 0), 0);
    return { state, done, total: js.reduce((a, r) => a + r.itemCount, 0) };
  });
  dets = signal<DetectionDto[]>([]); detError = signal('');
  /** R3 (D1): shared display filter (default 0.50, Show all raw); display only, the review rule is unchanged. */
  df = inject(DisplayFilter);
  cls = signal(''); showBoxes = signal(true);
  all = computed(() => timed(this.dets(), this.frames.data() ?? []));
  classes = computed(() => [...new Set(this.all().map(d => d.className))].sort());
  shown = computed(() => this.all().filter(d => (!this.cls() || d.className === this.cls()) && this.df.visible(d.confidence)));
  hiddenCount = computed(() => this.all().filter(d => !this.df.visible(d.confidence)).length);
  findings = computed(() => groupFindings(this.shown(), this.interval()));
  sel = signal<Finding | null>(null);

  src = signal(''); private srcRetried = false; private srcError = signal('');
  currentMs = signal(0); private metaMs = signal(0);
  durationMs = computed(() => this.metaMs() || Math.max(0, ...(this.frames.data() ?? []).map(f => f.timestampMs)) + this.interval());
  overlay = computed<TimedDetection[]>(() => (this.showBoxes() ? visibleAt(this.shown(), this.currentMs(), this.interval()) : []));
  busy = signal(false); msg = signal(''); ok = signal(true);

  constructor() {
    this.loadSrc();
    effect(() => { const js = this.jobs(); untracked(() => this.loadResults(js)); });
    // While frames are extracting or a run is in progress, refresh quietly every 4 s (no loading state, so the
    // player is never re-created mid-playback); nothing polls otherwise.
    const timer = setInterval(() => {
      if (['Pending', 'Processing'].includes(this.video()?.processingState ?? '')) {
        this.api.media(this.code).subscribe({ next: m => this.media.data.set(m), error: () => undefined });
        this.api.frames(this.id).subscribe({ next: f => this.frames.data.set(f), error: () => undefined });
      }
      if (this.running()) this.api.mediaJobs(this.id).subscribe({ next: r => this.runs.data.set(r), error: () => undefined });
    }, 4000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  videoNote = () => this.srcError() || (this.api.isMock ? 'No demonstration video in mock mode. Findings and frames below still work.' : 'Preparing secure playback…');
  pct = (ms: number) => (this.durationMs() ? Math.min(100, (ms / this.durationMs()) * 100) : 0);
  runTone = (s: string) => (s === 'Complete' ? '' : s === 'Failed' ? 'bad' : s === 'Partial' ? 'warn' : 'info');
  frameBoxes = (d: TimedDetection) => this.shown().filter(x => x.sourceFrameId === d.sourceFrameId);

  pickRun(id: string) { this.runId.set(id); this.sel.set(null); }

  // ---- S09 human review of the finding's strongest detection ----
  verdicts: Verdict[] = ['CORRECT', 'FALSE_POSITIVE', 'WRONG_CLASS', 'UNSURE'];
  label = (v: Verdict | null) => (v ? VERDICT_LABEL[v] : '—');
  reviews = signal(new Map<number, DetectionReviewsDto>());
  verdict = signal<Verdict | ''>(''); comment = signal(''); saving = signal(false); reviewMsg = signal(''); reviewOk = signal(true);
  /** R4b (D13.1 a): Wrong class needs the structured corrected class and a comment. */
  corrected = signal<number | undefined>(undefined); choices = classChoices;
  canReview = computed(() => !!this.verdict() && (this.verdict() !== 'WRONG_CLASS' || (this.comment().trim().length > 0 && this.corrected() !== undefined)));
  reviewOf = (f: Finding) => this.reviews().get(f.best.id) ?? null;
  status(f: Finding): { text: string; tone: string } {
    const r = this.reviewOf(f);
    if (r?.dispute?.state === 'Open') return { text: 'Disputed', tone: 'bad' };
    if (r?.dispute?.state === 'Resolved') return { text: 'Resolved · ' + this.label(r.dispute.effectiveVerdict), tone: '' };
    const current = r?.versions.filter(v => v.isCurrent) ?? [];
    if (!current.length) return { text: 'Not reviewed', tone: 'warn' };
    const mine = current.find(v => v.isMine);
    return { text: mine ? 'You: ' + this.label(mine.verdict) : `Reviewed by ${current.length}`, tone: 'info' };
  }

  saveReview(f: Finding) {
    const v = this.verdict(); if (!v || !this.canReview()) return;
    this.saving.set(true);
    this.api.submitDetectionReview(f.best.id, v, this.comment(), this.reviewOf(f)?.myCurrentVersion ?? 0, this.corrected()).subscribe({
      next: r => {
        this.saving.set(false); this.reviews.update(m => new Map(m).set(r.detectionId, r));
        this.reviewMsg.set(r.dispute?.state === 'Open' ? 'Saved. Another reviewer disagrees, so this is now a dispute for an SPHI.' : 'Review saved.');
        this.reviewOk.set(true); this.verdict.set(''); this.comment.set(''); this.corrected.set(undefined);
      },
      error: e => {
        this.saving.set(false); this.reviewOk.set(false);
        this.reviewMsg.set(e?.status === 409 && (e?.error?.code ?? e?.code) === 'VERSION_CONFLICT'
          ? 'Your review changed in another tab. The latest history is shown; check it and save again.' : problemText(e));
        this.loadReviews(this.jobs());
      },
    });
  }

  private loadReviews(jobs: AnalysisJobDto[]) {
    if (!jobs.length) { this.reviews.set(new Map()); return; }
    forkJoin(jobs.map(j => this.api.jobReviews(j.id))).subscribe({
      next: lists => this.reviews.set(new Map(lists.flat().map(r => [r.detectionId, r]))), error: () => undefined,
    });
  }

  /**
   * One run: its detections. Several runs: per frame, the newest run that analysed it (latestPerFrame).
   * shortcut: three requests per run (detections, items, reviews); fine for the few runs a video has, batch on the server if it grows.
   */
  private loadResults(jobs: AnalysisJobDto[]) {
    if (!jobs.length) { this.dets.set([]); this.reviews.set(new Map()); return; }
    const items$ = jobs.length === 1 ? of([]) : forkJoin(jobs.map(j => this.api.job(j.id)));
    forkJoin([forkJoin(jobs.map(j => this.api.detections(j.id))), items$]).subscribe({
      next: ([lists, details]) => {
        const all = lists.flat();
        this.dets.set(jobs.length === 1 ? all : latestPerFrame(details.map(d => ({
          id: d.id, createdAtUtc: d.createdAtUtc, frameIds: (d.items ?? []).flatMap(i => (i.frameId ? [i.frameId] : [])),
        })), all));
        this.detError.set('');
      },
      error: e => this.detError.set(problemText(e)),
    });
    this.loadReviews(jobs);
  }

  private loadSrc() {
    this.api.playbackUrl(this.id).subscribe({ next: p => { this.src.set(p.url); this.srcError.set(''); }, error: e => this.srcError.set(problemText(e, 'Video playback is not available.')) });
  }

  /** The playback link expires after an hour; fetch a fresh one once, keeping the position. */
  onVideoError() {
    if (this.srcRetried) { this.srcError.set('The video could not be played in this browser.'); this.src.set(''); return; }
    this.srcRetried = true; this.loadSrc();
  }
  onTime() { const v = this.vid()?.nativeElement; if (v) this.currentMs.set(v.currentTime * 1000); }
  onMeta() { const v = this.vid()?.nativeElement; if (v && Number.isFinite(v.duration)) this.metaMs.set(v.duration * 1000); }

  select(f: Finding) {
    this.sel.set(f);
    const v = this.vid()?.nativeElement;
    if (v) { v.pause(); v.currentTime = f.best.timestampMs / 1000; }
    this.currentMs.set(f.best.timestampMs);
  }

  step(dir: 1 | -1) {
    const list = this.findings(); if (!list.length) return;
    const i = list.findIndex(f => f.key === this.sel()?.key);
    const next = i < 0 ? (dir > 0 ? 0 : list.length - 1) : (i + dir + list.length) % list.length;
    this.select(list[next]);
  }

  retry() {
    const rs = this.retryable(); if (!rs.length) return;
    this.busy.set(true);
    concat(...rs.map(r => this.api.retryFailed(r.id))).pipe(toArray()).subscribe({
      next: () => { this.busy.set(false); this.msg.set('Failed frames were queued again; frames that already finished are kept.'); this.ok.set(true); this.runs.retry(); },
      error: e => { this.busy.set(false); this.msg.set(problemText(e)); this.ok.set(false); this.runs.retry(); },
    });
  }

  analyze() {
    const v = this.video(), frames = this.frames.data() ?? [];
    const fail = (m: string) => { this.msg.set(m); this.ok.set(false); };
    if (!v) return;
    if (v.processingState !== 'Completed') return fail(v.processingState === 'Pending' || v.processingState === 'Processing'
      ? 'Frames are still being extracted from this video. Analysis can start when that finishes.'
      : 'Frames could not be extracted from this video, so it cannot be analysed yet.');
    if (!frames.length) return fail('This video has no extracted frames to analyse.');
    // Long videos: one run per MAX_FRAMES frames (Thikal, 2026-11-19); the default view merges them per frame.
    const batches = chunk(frames.map(f => f.id), MAX_FRAMES);
    let started = 0;
    this.busy.set(true);
    concat(...batches.map(ids => this.api.createJob(this.code, 'SELECTED', [], ids))).subscribe({
      next: () => started++,
      complete: () => {
        this.busy.set(false); this.ok.set(true); this.runId.set(''); this.sel.set(null); this.runs.retry();
        this.msg.set((batches.length > 1 ? `Analysis started in ${batches.length} runs of up to ${MAX_FRAMES} frames.` : 'Analysis started.') + ' You can leave this page; results are saved.');
      },
      error: e => {
        this.busy.set(false); this.runs.retry();
        fail((started ? `${started} of ${batches.length} runs started, then: ` : '') + problemText(e));
      },
    });
  }
}
