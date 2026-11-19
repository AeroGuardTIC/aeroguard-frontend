import { Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader, problemText } from '../../core/load';
import { AnalysisJobDto, DetectionDto } from '../../core/models';
import { boxStyle } from '../review/analysis';
import { StateView } from '../shared/state';
import { Hero, Icon, MockNote, Panel } from '../shared/ui';
import { Finding, TimedDetection, classColor, groupFindings, isMockProvenance, timed, visibleAt } from './findings';
import { fmtMs, procTone } from './gallery';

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
    .ph { position: absolute; left: .5rem; bottom: .4rem; font-size: 11px; color: #fff; background: rgb(0 0 0 / 45%); padding: .1rem .4rem; border-radius: 6px; }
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
  imports: [Hero, Panel, StateView, MockNote, Icon, RouterLink, BoxedFrame],
  template: `
    <ag-hero eyebrow="Evidence · Video analysis" [title]="video()?.originalFileName ?? 'Video analysis'" [sub]="'Flight ' + code + '. Play the whole video with findings marked, or jump to a finding.'" tag="Post-flight video" [link]="'/flights/' + code + '/media'" linkLabel="Back to evidence" />
    <ag-mock text="Findings from the MOCK engine are synthetic boxes, not AI." />
    <p class="note-box warn" role="note"><ag-icon name="alert" /><span><b>Potential risks found by AI. Not confirmed.</b> A PHI must review every finding before it is treated as a breeding site.</span></p>

    <app-state [loading]="media.loading()" [error]="media.error()" (retry)="media.retry()">
      @if (video(); as v) {
        <div class="bar">
          <span [class]="'pill ' + tone(v.processingState)">Frames: {{ v.processingState }}</span>
          <span class="pill">{{ frames.data()?.length ?? 0 }} frames · every {{ interval() / 1000 }} s</span>
          @if (run(); as r) { <span [class]="'pill ' + runTone(r.state)">Run {{ r.state }} · {{ progress(r) }}</span> }
          @if (runs.data()?.length) {
            <label class="inline" for="run">Run</label>
            <select id="run" (change)="pickRun($any($event.target).value)">
              @for (r of runs.data(); track r.id) { <option [value]="r.id" [selected]="r.id === run()?.id">{{ r.createdAtUtc.slice(0, 16).replace('T', ' ') }} · {{ r.state }}</option> }
            </select>
          }
          @if (run()?.state === 'Partial' || run()?.state === 'Failed') { <button class="btn outline" type="button" (click)="retry()" [disabled]="busy()">Retry failed frames</button> }
          <button class="btn" type="button" (click)="analyze()" [disabled]="busy()"><ag-icon name="ai" /> {{ runs.data()?.length ? 'Re-analyze' : 'Analyze video' }}</button>
        </div>
        @if (msg()) { <p [class]="ok() ? 'pill' : 'err'" role="status">{{ msg() }}</p> }
        @if (v.processingError) { <p class="err" role="alert">{{ v.processingError }}</p> }

        <div class="layout">
          <ag-panel title="Player" [tag]="overlay().length ? overlay().length + ' boxes on screen' : 'Boxes appear at sampled frames'">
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
            <div class="timeline" role="group" aria-label="Findings on the timeline">
              <div class="track"><span class="head" [style.left.%]="pct(currentMs())"></span>
                @for (f of findings(); track f.key) {
                  <button type="button" class="mark" [class.on]="sel()?.key === f.key" [style.left.%]="pct(f.startMs)" [style.width.%]="Math.max(0.6, pct(f.endMs) - pct(f.startMs))"
                    [style.background]="color(f.className)" [style.opacity]="0.45 + f.maxConfidence * 0.55" (click)="select(f)"
                    [attr.aria-label]="f.className + ' at ' + fmt(f.startMs) + ', confidence ' + f.maxConfidence.toFixed(2)" [title]="f.className + ' · ' + fmt(f.startMs)"></button> }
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
              <label for="conf">Minimum confidence: {{ minConf().toFixed(2) }}</label>
              <input id="conf" type="range" min="0" max="1" step="0.05" [value]="minConf()" (input)="minConf.set(+$any($event.target).value)" />
            </div>
            @if (detError()) { <p class="err" role="alert">{{ detError() }}</p> }
            @if (!run()) { <p>No analysis yet. Choose <b>Analyze video</b> to run AI on {{ frames.data()?.length ?? 0 }} frames.</p> }
            @else if (!findings().length) { <p>{{ running() ? 'Analysis in progress…' : 'No findings at this filter.' }}</p> }
            <ul class="list">@for (f of findings(); track f.key) {
              <li><button type="button" class="row" [class.on]="sel()?.key === f.key" (click)="select(f)">
                <ag-boxed-frame [frameId]="f.best.sourceFrameId!" [boxes]="[f.best]" [labels]="false" [alt]="f.className + ' thumbnail'" />
                <span><b><i class="dot" [style.background]="color(f.className)"></i>{{ fmt(f.startMs) }} · {{ f.className }}</b>
                  <small>conf {{ f.maxConfidence.toFixed(2) }} · {{ f.frameCount }} frame{{ f.frameCount === 1 ? '' : 's' }}</small>
                  <span class="pill warn">Not reviewed</span> @if (mock(f.best)) { <span class="pill info">MOCK</span> }</span>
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
                <dt>Review</dt><dd><span class="pill warn">Not reviewed</span> <a [routerLink]="['/flights', code, 'review']">Human review</a></dd>
              </dl>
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
    .timeline { margin-top: .6rem; } .track { position: relative; height: 22px; background: var(--ag-primary-soft); border-radius: 6px; }
    .mark { position: absolute; top: 3px; height: 16px; min-width: 6px; border: 0; border-radius: 3px; padding: 0; cursor: pointer; } .mark.on, .mark:focus-visible { outline: 2px solid #111; outline-offset: 1px; }
    .head { position: absolute; top: -3px; bottom: -3px; width: 2px; background: #111; pointer-events: none; }
    .ticks { display: flex; justify-content: space-between; font-size: 11px; color: var(--ag-muted); }
    .controls { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; margin-top: .6rem; }
    .filters { display: grid; gap: .3rem; margin-bottom: .6rem; } .filters input[type=range] { min-height: 0; padding: 0; }
    .list { list-style: none; margin: 0; padding: 0; display: grid; gap: .45rem; max-height: 62vh; overflow: auto; }
    .row { display: grid; grid-template-columns: 96px 1fr; gap: .6rem; width: 100%; text-align: left; background: #fff; border: 1px solid var(--ag-border); border-radius: 10px; padding: .45rem; cursor: pointer; font: inherit; }
    .row.on { border-color: var(--ag-primary); background: var(--ag-primary-soft); } .row small { display: block; color: var(--ag-muted); } .row > span { display: grid; gap: .2rem; align-content: start; }
    .dot { display: inline-block; width: .65em; height: .65em; border-radius: 50%; margin-right: .35rem; }
    .detail { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 1rem; } @media (max-width: 760px) { .detail { grid-template-columns: 1fr; } }
    dl { display: grid; grid-template-columns: auto 1fr; gap: .4rem 1rem; margin: 0; align-content: start; } dt { color: var(--ag-muted); font-size: 13px; } dd { margin: 0; font-weight: 600; }`,
})
export class VideoAnalysis {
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

  runId = signal<string | null>(null);
  run = computed<AnalysisJobDto | null>(() => { const r = this.runs.data() ?? []; return r.find(x => x.id === this.runId()) ?? r[0] ?? null; });
  running = computed(() => RUNNING.includes(this.run()?.state ?? ''));
  dets = signal<DetectionDto[]>([]); detError = signal('');
  cls = signal(''); minConf = signal(0); showBoxes = signal(true);
  all = computed(() => timed(this.dets(), this.frames.data() ?? []));
  classes = computed(() => [...new Set(this.all().map(d => d.className))].sort());
  shown = computed(() => this.all().filter(d => (!this.cls() || d.className === this.cls()) && d.confidence >= this.minConf()));
  findings = computed(() => groupFindings(this.shown(), this.interval()));
  sel = signal<Finding | null>(null);

  src = signal(''); private srcRetried = false; private srcError = signal('');
  currentMs = signal(0); private metaMs = signal(0);
  durationMs = computed(() => this.metaMs() || Math.max(0, ...(this.frames.data() ?? []).map(f => f.timestampMs)) + this.interval());
  overlay = computed<TimedDetection[]>(() => (this.showBoxes() ? visibleAt(this.shown(), this.currentMs(), this.interval()) : []));
  busy = signal(false); msg = signal(''); ok = signal(true);

  constructor() {
    this.loadSrc();
    effect(() => { const r = this.run(); if (r) untracked(() => this.loadDetections(r.id)); else this.dets.set([]); });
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
  progress = (r: AnalysisJobDto) => `${(r.currentAttemptStates['Completed'] ?? 0) + (r.currentAttemptStates['Failed'] ?? 0) + (r.currentAttemptStates['Blocked'] ?? 0)} / ${r.itemCount}`;
  frameBoxes = (d: TimedDetection) => this.shown().filter(x => x.sourceFrameId === d.sourceFrameId);

  pickRun(id: string) { this.runId.set(id); this.sel.set(null); }

  private loadDetections(jobId: string) {
    this.api.detections(jobId).subscribe({ next: d => { this.dets.set(d); this.detError.set(''); }, error: e => this.detError.set(problemText(e)) });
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
    const r = this.run(); if (!r) return;
    this.busy.set(true);
    this.api.retryFailed(r.id).subscribe({
      next: () => { this.busy.set(false); this.msg.set('Failed frames were queued again; frames that already finished are kept.'); this.ok.set(true); this.runs.retry(); },
      error: e => { this.busy.set(false); this.msg.set(problemText(e)); this.ok.set(false); },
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
    if (frames.length > MAX_FRAMES) return fail(`This video has ${frames.length} frames; at most ${MAX_FRAMES} can be analysed in one run.`);
    this.busy.set(true);
    this.api.createJob(this.code, 'SELECTED', [], frames.map(f => f.id)).subscribe({
      next: j => { this.busy.set(false); this.msg.set('Analysis started. You can leave this page; results are saved.'); this.ok.set(true); this.runId.set(j.id); this.sel.set(null); this.runs.retry(); },
      error: e => { this.busy.set(false); fail(problemText(e)); },
    });
  }
}
