import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader, problemText } from '../../core/load';
import { AnalysisJobDto, DetectionDto } from '../../core/models';
import { Hero, StateView } from '../shared/state';

/** Percent box inside the source image, from backend pixel coordinates (frame = image pixels, origin top-left). */
export function boxStyle(d: DetectionDto) {
  return { left: (d.xMin / d.imageWidth) * 100, top: (d.yMin / d.imageHeight) * 100, width: ((d.xMax - d.xMin) / d.imageWidth) * 100, height: ((d.yMax - d.yMin) / d.imageHeight) * 100 };
}

@Component({
  selector: 'app-analysis',
  imports: [Hero, StateView],
  template: `
    <app-hero [title]="'AI analysis · ' + code" sub="Manual start only. YOLO11 results are potential candidates that need human review, never confirmed breeding sites." />
    @if (api.isMock) { <p><span class="badge mock">MOCK DATA</span></p> }
    <div class="card">
      <label for="mode">Selection</label>
      <select id="mode" #mode><option value="ALL">All media in this flight</option><option value="SELECTED">Selected media (enter IDs)</option></select>
      <label for="ids">Media IDs (SELECTED only, comma-separated)</label><input id="ids" #ids />
      @if (msg()) { <p class="err" role="alert">{{ msg() }}</p> }
      <p><button class="btn" type="button" (click)="run($any(mode.value), ids.value)">Run AI</button></p>
    </div>
    <app-state [loading]="j.loading()" [error]="j.error()" [empty]="j.data()?.length === 0" (retry)="j.retry()">
      <div class="card table-wrap"><table>
        <caption class="sr-only">Analysis jobs</caption>
        <thead><tr><th>Job</th><th>Mode</th><th>State</th><th>Items</th><th>Attempts</th><th></th></tr></thead>
        <tbody>@for (x of j.data(); track x.id) { <tr><td>{{ x.id.slice(0, 8) }}</td><td>{{ x.selectionMode }}</td><td><span class="badge" [class.bad]="x.state === 'Failed'">{{ x.state }}</span></td><td>{{ x.itemCount }}</td><td>{{ pairs(x) }}</td>
          <td><button class="btn outline" type="button" (click)="show(x)">Detections</button></td></tr> }</tbody>
      </table></div>
    </app-state>
    @if (dets(); as list) {
      <div class="card"><h2>Detections (potential risks)</h2>
        @if (!list.length) { <p>No detections for this job.</p> }
        <div class="table-wrap"><table><caption class="sr-only">Detections</caption>
          <thead><tr><th>Class</th><th>Confidence</th><th>Box (in image)</th><th>Provenance</th><th>Model</th></tr></thead>
          <tbody>@for (d of list; track d.id) { <tr><td>{{ d.className }}</td><td>{{ d.confidence.toFixed(2) }}</td>
            <td><div class="mini" role="img" [attr.aria-label]="d.className + ' box'"><span [style.left.%]="box(d).left" [style.top.%]="box(d).top" [style.width.%]="box(d).width" [style.height.%]="box(d).height"></span></div></td>
            <td><span class="badge" [class.mock]="d.provenance === 'Mock'">{{ d.provenance.toUpperCase() }}</span>{{ d.provenance === 'Mock' ? ' synthetic' : '' }}</td><td>{{ d.modelName }} {{ d.modelVersion }}</td></tr> }</tbody></table></div></div>
    }`,
  styles: `.mini { position: relative; width: 96px; aspect-ratio: 16/9; background: #cfe5d6; border-radius: 4px; span { position: absolute; border: 2px solid #e5352b; } }`,
})
export class Analysis {
  api = inject(DataApi); code = inject(ActivatedRoute).snapshot.paramMap.get('code')!;
  j = loader(() => this.api.jobs(this.code));
  dets = signal<DetectionDto[] | null>(null); msg = signal(''); box = boxStyle;
  pairs = (x: AnalysisJobDto) => Object.entries(x.currentAttemptStates).map(([k, v]) => `${k} ${v}`).join(' · ');
  run(mode: 'ALL' | 'SELECTED', ids: string) {
    const list = ids.split(',').map(s => s.trim()).filter(Boolean);
    if (mode === 'SELECTED' && !list.length) { this.msg.set('Enter at least one media ID for a selected run.'); return; }
    this.msg.set('');
    this.api.createJob(this.code, mode, mode === 'ALL' ? [] : list, []).subscribe({ next: () => this.j.retry(), error: e => this.msg.set(problemText(e)) });
  }
  show(x: AnalysisJobDto) { this.api.detections(x.id).subscribe({ next: d => this.dets.set(d), error: e => { this.dets.set(null); this.msg.set(problemText(e)); } }); }
}
