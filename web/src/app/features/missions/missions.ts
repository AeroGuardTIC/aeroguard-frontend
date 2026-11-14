import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader } from '../../core/load';
import { Hero, StateView } from '../shared/state';

@Component({
  selector: 'app-missions',
  imports: [Hero, StateView, RouterLink],
  template: `
    <app-hero title="Missions" sub="Missions in your scope. Access is enforced by the server." />
    @if (api.isMock) { <p><span class="badge mock">MOCK DATA</span></p> }
    <div class="card bar">
      <div><label for="q">Search</label><input id="q" #q (keyup.enter)="search.set(q.value); m.retry()" placeholder="Name or code" /></div>
      <div><label for="st">State</label><select id="st" (change)="state.set($any($event.target).value); m.retry()"><option value="">All</option><option>Draft</option><option>Active</option><option>Completed</option><option>Archived</option></select></div>
      <a class="btn" routerLink="/missions/new">New mission</a>
    </div>
    <app-state [loading]="m.loading()" [error]="m.error()" [empty]="m.data()?.items?.length === 0" (retry)="m.retry()">
      <div class="card table-wrap"><table>
        <caption class="sr-only">Missions</caption>
        <thead><tr><th>Code</th><th>Name</th><th>Location</th><th>Date</th><th>State</th><th>Access</th><th>Flights</th></tr></thead>
        <tbody>@for (x of m.data()?.items; track x.code) { <tr>
          <td><a [routerLink]="['/missions', x.code]">{{ x.code }}</a></td><td>{{ x.name }}</td><td>{{ x.locationName }}</td><td>{{ x.missionDate }}</td>
          <td><span class="badge">{{ x.state }}</span></td><td><span class="badge">{{ x.isOwner ? 'OWNED' : 'UNIT' }}</span></td><td>{{ x.flightCount }}</td></tr> }</tbody>
      </table></div>
      <p class="muted">Showing {{ m.data()?.items?.length }} of {{ m.data()?.totalCount }}.</p>
    </app-state>`,
  styles: `.bar { display: flex; gap: 1rem; align-items: end; flex-wrap: wrap; > div { flex: 1; min-width: 180px; } } .muted { color: var(--ag-muted); font-size: 14px; }`,
})
export class Missions {
  api = inject(DataApi); search = signal(''); state = signal('');
  m = loader(() => this.api.missions(this.search(), this.state()));
}
