import { Component, inject } from '@angular/core';
import { DataApi } from '../../core/data.api';
import { loader } from '../../core/load';
import { StateView } from '../shared/state';
import { Hero, Kpi, MockNote, Panel } from '../shared/ui';

export const pct = (v: number, max: number) => (max ? Math.round((v / max) * 100) : 0);

/** Mission analytics. No backend endpoint: BLOCKED in real mode; synthetic figures in mock mode. */
@Component({
  selector: 'app-analytics',
  imports: [Hero, Kpi, Panel, StateView, MockNote],
  template: `
    <ag-hero eyebrow="Mission analytics" title="Mission Analytics" sub="Detection candidates by class and flight, and review coverage. Figures are never presented without a source." tag="Reviewed records only" />
    <ag-mock text="All figures are synthetic." />
    <app-state [loading]="a.loading()" [error]="a.error()" (retry)="a.retry()">
      @if (a.data(); as d) {
        <div class="kpis">
          <ag-kpi icon="ai" label="Candidates" [value]="total(d.byClass)" note="By class" />
          <ag-kpi icon="check" label="Reviewed" [value]="d.reviewed" note="Decisions recorded" />
          <ag-kpi icon="clock" label="Pending" [value]="d.pending" note="Awaiting review" />
          <ag-kpi icon="flights" label="Flights" [value]="keys(d.byFlight).length" note="With detections" />
        </div>
        <div class="split3">
          <ag-panel title="Candidates by class" tag="Accessible chart + table">
            @for (k of keys(d.byClass); track k) { <div class="bar"><span>{{ k }}</span><div class="track"><i [style.width.%]="pct(d.byClass[k], max(d.byClass))"></i></div><b>{{ d.byClass[k] }}</b></div> }
          </ag-panel>
          <ag-panel title="Candidates by flight">
            <div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table><caption class="sr-only">By flight</caption><thead><tr><th>Flight</th><th>Candidates</th></tr></thead><tbody>@for (k of keys(d.byFlight); track k) { <tr><td>{{ k }}</td><td>{{ d.byFlight[k] }}</td></tr> }</tbody></table></div>
          </ag-panel>
          <ag-panel title="Review coverage"><div class="bar"><span>Reviewed</span><div class="track"><i [style.width.%]="pct(d.reviewed, d.reviewed + d.pending)"></i></div><b>{{ pct(d.reviewed, d.reviewed + d.pending) }}%</b></div></ag-panel>
        </div>
        <ag-panel title="Evidence interpretation"><p class="note-box warn"><b>Illustrative dataset.</b> Values are synthetic UI samples, not verified model metrics or actual mission results.</p><div class="list-rows"><div><span><b>Human review ≠ model score</b><small>Confirmed outcomes need versioned PHI reviews.</small></span></div><div><span><b>GPS is camera position</b><small>Do not derive ground-object coordinates from boxes.</small></span></div></div></ag-panel>
      }
    </app-state>`,
  styles: `.bar { display: grid; grid-template-columns: 90px 1fr 36px; gap: .6rem; align-items: center; margin: .5rem 0; } .track { background: #e7efe9; border-radius: 999px; height: 12px; overflow: hidden; } i { display: block; height: 100%; background: var(--ag-primary); }`,
})
export class Analytics {
  api = inject(DataApi); a = loader(() => this.api.analytics()); pct = pct;
  keys = (o: Record<string, number>) => Object.keys(o); total = (o: Record<string, number>) => Object.values(o).reduce((x, y) => x + y, 0); max = (o: Record<string, number>) => Math.max(0, ...Object.values(o));
}
