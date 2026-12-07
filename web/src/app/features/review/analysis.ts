import { Component, computed, inject, signal } from '@angular/core';
import { DisplayFilter, DisplayFilterBar } from '../../core/display-filter';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader, problemText } from '../../core/load';
import { AnalysisJobDto, DetectionDto } from '../../core/models';
import { isMockProvenance } from '../evidence/findings';
import { StateView } from '../shared/state';
import { Hero, Icon, Kpi, MockNote, Panel } from '../shared/ui';

/** Percent box inside the source image, from backend pixel coordinates (frame = image pixels, origin top-left). */
export function boxStyle(d: { xMin: number; yMin: number; xMax: number; yMax: number; imageWidth: number; imageHeight: number }) {
  return { left: (d.xMin / d.imageWidth) * 100, top: (d.yMin / d.imageHeight) * 100, width: ((d.xMax - d.xMin) / d.imageWidth) * 100, height: ((d.yMax - d.yMin) / d.imageHeight) * 100 };
}
export const jobTone = (s: string) => (s === 'Complete' ? '' : s === 'Failed' ? 'bad' : s === 'Partial' ? 'warn' : 'info');
/** Request body rule: ALL takes no IDs; SINGLE exactly one; SELECTED one or more. */
export function selectionError(mode: 'ALL' | 'SINGLE' | 'SELECTED', ids: string[]): string {
  if (mode === 'SINGLE' && ids.length !== 1) return 'Single analysis needs exactly one media record.';
  if (mode === 'SELECTED' && ids.length < 1) return 'Select at least one media record.';
  return '';
}

@Component({
  selector: 'app-analysis',
  imports: [Hero, Kpi, Panel, StateView, MockNote, Icon, RouterLink, DisplayFilterBar],
  template: `
    <ag-hero [subject]="'Flight ' + code" eyebrow="Manual AI · Controlled inference" [title]="'AI analysis · ' + code" sub="Analysis starts only when an authorized editor chooses records. Every result keeps its source and model provenance." tag="Manual start only" [link]="'/flights/' + code + '/review'" linkLabel="Go to review" [linkQuery]="{ start: 'required' }" />
    <ag-mock text="Jobs and detections are synthetic. A mock detection is never real AI evidence." />
    <app-state [loading]="j.loading()" [error]="j.error()" (retry)="j.retry()">
      <div class="kpis">
        <ag-kpi icon="ai" label="Jobs" [value]="j.data()?.length ?? 0" note="For this flight" />
        <ag-kpi icon="evidence" label="Media records" [value]="media.data()?.length ?? 0" note="Selectable" />
        <ag-kpi icon="check" label="Complete" [value]="count('Complete')" note="All items processed" />
        <ag-kpi icon="alert" label="Partial / failed" [value]="count('Partial') + count('Failed')" note="Technical failures disclosed" />
      </div>
    </app-state>
    <div class="split2">
      <ag-panel title="Start analysis" tag="Editor / owner action" tone="blue">
        <fieldset><legend>Selection mode</legend>
          @for (o of modes; track o.v) { <label class="opt"><input type="radio" name="mode" [checked]="mode() === o.v" (change)="mode.set(o.v)" /> {{ o.label }}</label> }</fieldset>
        @if (mode() !== 'ALL') {
          <fieldset><legend>Media records</legend>
            @for (m of media.data(); track m.id) { <label class="opt"><input type="checkbox" [checked]="picked().includes(m.id)" (change)="toggle(m.id)" /> {{ m.originalFileName }} <span class="pill">{{ m.kind }}</span></label> }
            @if (!media.data()?.length) { <p>No media records to select. <a [routerLink]="['/flights', code, 'upload']">Upload evidence</a>.</p> }</fieldset>
        }
        @if (msg()) { <p [class]="ok() ? 'pill' : 'err'" role="status">{{ msg() }}</p> }
        <p><button class="btn" type="button" (click)="run()"><ag-icon name="ai" /> Run AI</button></p>
      </ag-panel>
      <ag-panel title="Manual start & provenance safeguards">
        <p class="note-box warn"><ag-icon name="alert" /><span><b>A bounding box is an AI potential-risk candidate</b>, never a confirmed breeding site. Mock output must never be upgraded to real.</span></p>
        <div class="list-rows"><div><span class="tile-ico"><ag-icon name="lock" /></span><span><b>Private AI boundary</b><small>The browser talks to the ASP.NET API only, never to the AI service.</small></span></div></div>
      </ag-panel>
    </div>
    <ag-panel title="Analysis jobs" [tag]="(j.data()?.length ?? 0) + ' jobs'">
      @if (!j.data()?.length) { <p>No analysis jobs yet.</p> } @else {
        <div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table><caption class="sr-only">Analysis jobs</caption>
          <thead><tr><th>Job</th><th>Mode</th><th>State</th><th>Engine</th><th>Items</th><th>Attempts</th><th>Progress</th><th></th></tr></thead>
          <tbody>@for (x of j.data(); track x.id) { <tr><td>{{ x.id.slice(0, 8) }}</td><td>{{ x.selectionMode }}</td><td><span [class]="'pill ' + tone(x.state)">{{ x.state }}</span></td>
            <td>@for (p of x.provenances ?? []; track p) { <span class="pill" [class.info]="isMock(p)">{{ p.toUpperCase() }}</span> {{ isMock(p) ? 'synthetic' : '' }} } @empty { — }</td><td>{{ x.itemCount }}</td><td>{{ pairs(x) }}</td>
            <td><progress [value]="done(x)" [max]="x.itemCount || 1" [attr.aria-label]="'Progress ' + done(x) + ' of ' + x.itemCount"></progress></td>
            <td><button class="rowbtn" type="button" (click)="show(x)">Detections</button></td></tr> }</tbody></table></div>
      }
    </ag-panel>
    @if (dets(); as list) {
      <ag-panel title="Detections (potential risks)" [tag]="list.length + ' candidates'">
        <ag-display-filter [hidden]="list.length - visibleDets().length" />
        @if (!list.length) { <p>No detections for this job.</p> }
        <div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table><caption class="sr-only">Detections</caption>
          <thead><tr><th>Class</th><th>Confidence</th><th>Box in image</th><th>Provenance</th><th>Model</th></tr></thead>
          <tbody>@for (d of visibleDets(); track d.id) { <tr><td><b>{{ d.className }}</b></td><td>{{ d.confidence.toFixed(2) }}</td>
            <td><div class="mini" role="img" [attr.aria-label]="d.className + ' bounding box'"><span [style.left.%]="box(d).left" [style.top.%]="box(d).top" [style.width.%]="box(d).width" [style.height.%]="box(d).height"></span></div></td>
            <td><span class="pill" [class.info]="isMock(d.provenance)">{{ d.provenance.toUpperCase() }}</span> {{ isMock(d.provenance) ? 'synthetic' : '' }}</td><td>{{ d.modelName }} {{ d.modelVersion }}</td></tr> }</tbody></table></div>
      </ag-panel>
    }`,
  styles: `.mini { position: relative; width: 96px; aspect-ratio: 16/9; background: #cfe5d6; border-radius: 4px; span { position: absolute; border: 2px solid #c62820; } } progress { width: 110px; accent-color: var(--ag-primary); }
    fieldset { border: 1px solid var(--ag-border); border-radius: 10px; margin: 0 0 .7rem; } .opt { display: flex; gap: .5rem; align-items: center; font-weight: 500; } .opt input { width: 24px; height: 24px; min-height: 0; flex: none; }`,
})
export class Analysis {
  api = inject(DataApi); code = inject(ActivatedRoute).snapshot.paramMap.get('code')!; tone = jobTone; box = boxStyle; isMock = isMockProvenance; // the API sends "MOCK", the mock adapter "Mock"
  j = loader(() => this.api.jobs(this.code)); media = loader(() => this.api.media(this.code));
  modes: { v: 'ALL' | 'SINGLE' | 'SELECTED'; label: string }[] = [{ v: 'ALL', label: 'All media in this flight' }, { v: 'SELECTED', label: 'Selected media' }, { v: 'SINGLE', label: 'Single media record' }];
  mode = signal<'ALL' | 'SINGLE' | 'SELECTED'>('ALL'); picked = signal<string[]>([]);
  dets = signal<DetectionDto[] | null>(null); msg = signal(''); ok = signal(true);
  /** R3 (D1): shared display filter; display only. */
  df = inject(DisplayFilter);
  visibleDets = computed(() => (this.dets() ?? []).filter(d => this.df.visible(d.confidence)));
  count = (s: string) => (this.j.data() ?? []).filter(x => x.state === s).length;
  pairs = (x: AnalysisJobDto) => Object.entries(x.currentAttemptStates).map(([k, v]) => `${k} ${v}`).join(' · ');
  done = (x: AnalysisJobDto) => (x.currentAttemptStates['Completed'] ?? 0) + (x.currentAttemptStates['Failed'] ?? 0);
  toggle(id: string) { this.picked.update(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id])); }
  run() {
    const ids = this.mode() === 'ALL' ? [] : this.picked();
    const err = selectionError(this.mode(), ids); if (err) { this.msg.set(err); this.ok.set(false); return; }
    this.api.createJob(this.code, this.mode(), ids, []).subscribe({ next: () => { this.msg.set('Analysis requested.'); this.ok.set(true); this.j.retry(); }, error: e => { this.msg.set(problemText(e)); this.ok.set(false); } });
  }
  show(x: AnalysisJobDto) { this.api.detections(x.id).subscribe({ next: d => this.dets.set(d), error: e => { this.dets.set(null); this.msg.set(problemText(e)); this.ok.set(false); } }); }
}
