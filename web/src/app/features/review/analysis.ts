import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader } from '../../core/load';
import { Hero, StateView } from '../shared/state';

@Component({
  selector: 'app-analysis',
  imports: [Hero, StateView],
  template: `
    <app-hero title="AI analysis" sub="Manual start only. YOLO11 results are potential candidates that require human review." />
    @if (api.isMock) { <p><span class="badge mock">MOCK DATA</span></p> }
    <div class="card">
      <label for="scope">Scope</label>
      <select id="scope"><option>SINGLE</option><option>SELECTED</option><option>ALL</option></select>
      <p><button class="btn" type="button" disabled aria-disabled="true">Run AI (pending backend)</button></p>
    </div>
    <app-state [loading]="j.loading()" [error]="j.error()" [empty]="j.data()?.length === 0" (retry)="j.retry()">
      <div class="card table-wrap"><table>
        <caption class="sr-only">Analysis jobs</caption>
        <thead><tr><th>Job</th><th>Flight</th><th>Scope</th><th>Status</th><th>Model provenance</th></tr></thead>
        <tbody>@for (x of j.data(); track x.id) { <tr><td>{{ x.id }}</td><td>{{ x.flightId }}</td><td>{{ x.scope }}</td><td><span class="badge">{{ x.status }}</span></td><td>{{ x.model }} · {{ x.modelVersion }}</td></tr> }</tbody>
      </table></div>
    </app-state>`,
})
export class Analysis { api = inject(DataApi); id = inject(ActivatedRoute).snapshot.paramMap.get('flightId')!; j = loader(() => this.api.jobs(this.id)); }
