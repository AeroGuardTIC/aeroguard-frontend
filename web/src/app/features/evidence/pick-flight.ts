import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader } from '../../core/load';
import { FlightDto } from '../../core/models';
import { Hero, Icon, MockNote } from '../shared/ui';
import { StateView } from '../shared/state';

/** Flight-scoped screens are opened by choosing a real mission/flight record, never by typing IDs. */
@Component({
  selector: 'app-pick-flight',
  imports: [Hero, StateView, RouterLink, MockNote, Icon],
  template: `
    <ag-hero eyebrow="Select a flight" [title]="d['t']" sub="These screens are scoped to a single flight. Choose a mission, then a flight record." />
    <ag-mock />
    <app-state [loading]="m.loading()" [error]="m.error()" [empty]="m.data()?.items?.length === 0" (retry)="m.retry()">
      <div class="card"><label for="ms">Mission</label>
        <select id="ms" (change)="choose($any($event.target).value)"><option value="">Choose a mission…</option>
          @for (x of m.data()?.items; track x.code) { <option [value]="x.code">{{ x.code }} — {{ x.name }}</option> }</select>
        @if (flights()) {
          <h2 style="margin-top:1rem">Flights</h2>
          @if (!flights()!.length) { <p>This mission has no flights yet. <a [routerLink]="['/missions', mission(), 'flights']">Add one</a>.</p> }
          <div class="list-rows">@for (f of flights(); track f.code) { <div><span class="tile-ico"><ag-icon name="flights" /></span><span><b>{{ f.code }} <span class="pill">{{ f.state }}</span></b>
            <a [routerLink]="target(f)">Open {{ d['t'] }}</a></span></div> }</div>
        }
      </div>
    </app-state>`,
})
export class PickFlight {
  api = inject(DataApi); d = inject(ActivatedRoute).snapshot.data;
  m = loader(() => this.api.missions());
  flights = signal<FlightDto[] | null>(null); mission = signal('');
  choose(code: string) { this.mission.set(code); this.flights.set(null); if (code) this.api.flights(code).subscribe({ next: f => this.flights.set(f), error: () => this.flights.set([]) }); }
  target(f: FlightDto) { return this.d['to'] === 'flights' ? ['/missions', f.missionCode, 'flights'] : ['/flights', f.code, this.d['to']]; }
}
