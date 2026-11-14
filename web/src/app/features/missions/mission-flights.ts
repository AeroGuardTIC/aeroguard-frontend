import { Component, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader, problemText } from '../../core/load';
import { FlightDto } from '../../core/models';
import { StateView } from '../shared/state';
import { Hero, Icon, Kpi, MockNote, Panel } from '../shared/ui';

@Component({
  selector: 'app-mission-flights',
  imports: [Hero, Kpi, Panel, StateView, RouterLink, MockNote, Icon],
  template: `
    <ag-hero eyebrow="Flight records · Post-flight capture" title="Mission Flight Records" sub="Mission-scoped flight history. This screen never controls or launches the drone." [tag]="'Mission ' + code" link="/missions/{{ code }}" linkLabel="Back to Mission" />
    <ag-mock />
    <app-state [loading]="f.loading()" [error]="f.error()" (retry)="f.retry()">
      <div class="kpis">
        <ag-kpi icon="flights" label="Flight records" [value]="f.data()?.length ?? 0" note="Selected authorized mission" />
        <ag-kpi icon="evidence" label="Uploaded" [value]="count('Uploaded')" note="Flights with evidence" />
        <ag-kpi icon="ai" label="AI inference" value="MANUAL" note="No automatic start on upload" />
        <ag-kpi icon="pin" label="GPS accuracy" value="UNKNOWN" note="Drone position ≠ ground target" />
      </div>
      <div class="split2">
        <ag-panel title="Flights" tag="Mission-scoped">
          <div class="toolbar"><div><label for="fq">Search flight code</label><input id="fq" #q (input)="query.set(q.value)" /></div></div>
          <div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table><caption class="sr-only">Flights</caption>
            <thead><tr><th>Flight</th><th>Captured</th><th>GPS provenance</th><th>State</th><th>Action</th></tr></thead>
            <tbody>@for (x of shown(); track x.code) { <tr [class.sel]="sel()?.code === x.code"><td><b>{{ x.code }}</b></td><td>{{ x.capturedAtUtc?.slice(0, 10) ?? '—' }}</td><td><span class="pill warn">UNVERIFIED</span></td><td><span class="pill">{{ x.state }}</span></td><td><button class="rowbtn" type="button" (click)="sel.set(x)">Select ›</button></td></tr> }</tbody></table></div>
          <p><button class="btn" type="button" (click)="add()"><ag-icon name="plus" /> Add flight record</button> @if (err()) { <span class="err" role="alert">{{ err() }}</span> }</p>
        </ag-panel>
        <ag-panel title="Selected flight context" tag="Evidence / provenance">
          @if (sel(); as s) {
            <dl><dt>Flight ID</dt><dd>{{ s.code }}</dd><dt>Flight number</dt><dd>{{ s.flightNo }}</dd><dt>State</dt><dd>{{ s.state }}</dd><dt>GPS source</dt><dd>Not established</dd><dt>AI result source</dt><dd>Not analysed / no claimed real run</dd></dl>
            <p class="acts"><a class="btn sm outline" [routerLink]="['/flights', s.code, 'media']">View evidence</a><a class="btn sm" [routerLink]="['/flights', s.code, 'upload']">Upload</a><a class="btn sm outline" [routerLink]="['/flights', s.code, 'analysis']">AI analysis</a></p>
          } @else { <p>Select a flight to see its context.</p> }
        </ag-panel>
      </div>
      <ag-panel title="GPS / audit QA" tag="QA pending"><div class="note-box warn"><ag-icon name="alert" /><span><b>Ground coordinates are not established.</b> Camera position must never be presented as the detected breeding target.</span></div></ag-panel>
    </app-state>`,
  styles: `dl { display: grid; grid-template-columns: 1fr 1.4fr; gap: .4rem 1rem; margin: 0 0 1rem; } dt { color: var(--ag-muted); font-size: 13px; } dd { margin: 0; font-weight: 600; } .sel { background: var(--ag-primary-soft); } .acts { display: flex; gap: .5rem; flex-wrap: wrap; }`,
})
export class MissionFlights {
  api = inject(DataApi); code = inject(ActivatedRoute).snapshot.paramMap.get('code')!;
  f = loader(() => this.api.flights(this.code));
  private first = effect(() => { const x = this.f.data()?.[0]; if (x && !untracked(() => this.sel())) untracked(() => this.sel.set(x)); });
  query = signal(''); sel = signal<FlightDto | null>(null); err = signal('');
  shown = () => (this.f.data() ?? []).filter(x => x.code.toLowerCase().includes(this.query().toLowerCase()));
  count = (s: string) => (this.f.data() ?? []).filter(x => x.state === s).length;
  add() { this.err.set(''); this.api.createFlight(this.code, '').subscribe({ next: () => this.f.retry(), error: e => this.err.set(problemText(e)) }); }
}
