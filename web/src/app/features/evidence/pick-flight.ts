import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader } from '../../core/load';
import { FlightDto } from '../../core/models';
import { Hero, Icon, MockNote, Panel } from '../shared/ui';
import { StateView } from '../shared/state';

/** Flight-scoped screens are opened by choosing a real mission/flight record, never by typing IDs. */
@Component({
  selector: 'app-pick-flight',
  imports: [Hero, Panel, StateView, RouterLink, MockNote, Icon],
  template: `
    <ag-hero eyebrow="Select a flight" [title]="d['t']" sub="These screens are scoped to a single flight. Choose a mission, then a flight record." />
    <ag-mock />
    <app-state [loading]="m.loading()" [error]="m.error()" [empty]="m.data()?.items?.length === 0" emptyText="You have no missions in scope yet. Create a mission first, then its flights appear here." (retry)="m.retry()">
      <ag-panel title="Choose a flight" [tag]="mission() ? mission() : 'Step 1 of 2'">
        <ol class="steps" aria-label="Steps"><li class="on">Choose a mission</li><li [class.on]="flights() !== null">Open a flight</li></ol>
        <label for="ms" style="margin-top:0">Mission</label>
        <select id="ms" (change)="choose($any($event.target).value)"><option value="">Choose a mission…</option>
          @for (x of m.data()?.items; track x.code) { <option [value]="x.code">{{ x.code }} — {{ x.name }}</option> }</select>
        <div class="gap" aria-live="polite">
          @if (!mission()) {
            <div class="empty-state"><span class="tile-ico"><ag-icon name="flights" /></span><h2>Select a mission to see its flights</h2><p>Flights belong to a mission. Pick one above and its flight records will be listed here for you to open.</p></div>
          } @else if (flights() === null) {
            <p class="muted-note" role="status">Loading flights…</p>
          } @else if (!flights()!.length) {
            <div class="empty-state"><span class="tile-ico"><ag-icon name="flights" /></span><h2>No flights in {{ mission() }} yet</h2><p>This mission has no flight records.</p><a class="btn outline" [routerLink]="['/missions', mission(), 'flights']"><ag-icon name="plus" /> Add a flight</a></div>
          } @else {
            <h2 class="sec">Flights in {{ mission() }} <span class="pill info">{{ flights()!.length }}</span></h2>
            <div class="list-grid">@for (f of flights(); track f.code) {
              <a class="pick-row" [routerLink]="target(f)" [attr.aria-label]="'Open ' + d['t'] + ' for flight ' + f.code"><span class="tile-ico"><ag-icon name="flights" /></span>
                <span class="grow"><b>{{ f.code }} <span class="pill">{{ f.state }}</span></b></span><span class="go">Open {{ d['t'] }} <ag-icon name="arrow" /></span></a> }</div>
          }
        </div>
      </ag-panel>
    </app-state>`,
  styles: `.gap { margin-top: var(--ag-s-4); } .sec { font-size: 15px; display: flex; align-items: center; gap: .5rem; margin: 0 0 var(--ag-s-3); }`,
})
export class PickFlight {
  api = inject(DataApi); d = inject(ActivatedRoute).snapshot.data;
  m = loader(() => this.api.missions());
  flights = signal<FlightDto[] | null>(null); mission = signal('');
  choose(code: string) { this.mission.set(code); this.flights.set(null); if (code) this.api.flights(code).subscribe({ next: f => this.flights.set(f), error: () => this.flights.set([]) }); }
  target(f: FlightDto) { return this.d['to'] === 'flights' ? ['/missions', f.missionCode, 'flights'] : ['/flights', f.code, this.d['to']]; }
}
