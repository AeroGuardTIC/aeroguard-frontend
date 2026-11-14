import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader } from '../../core/load';
import { StateView } from '../shared/state';
import { Hero, Icon, MockNote, Panel } from '../shared/ui';

export const stateTone = (s: string) => ({ draft: 'mute', active: '', completed: 'info', archived: 'mute' } as Record<string, string>)[s.toLowerCase()] ?? 'mute';

@Component({
  selector: 'app-missions',
  imports: [Hero, Panel, StateView, RouterLink, MockNote, Icon],
  template: `
    <ag-hero eyebrow="Missions · Post-flight evidence" title="Missions" sub="Missions in your scope. Owned and unit missions are labelled; the server enforces access." tag="Authorized scope" link="/missions/new" linkLabel="New mission" />
    <ag-mock />
    <ag-panel title="Mission list" [tag]="(m.data()?.totalCount ?? 0) + ' missions'">
      <div class="toolbar">
        <div><label for="q">Search</label><div class="ico-input"><ag-icon name="search" /><input id="q" #q [value]="search()" (keyup.enter)="search.set(q.value); m.retry()" placeholder="Name, code or location" aria-describedby="qh" /></div><span id="qh" class="sr-only">Press Enter to search</span></div>
        <div><label for="st">State</label><select id="st" (change)="state.set($any($event.target).value); m.retry()"><option value="">All states</option><option>Draft</option><option>Active</option><option>Completed</option><option>Archived</option></select></div>
        <a class="btn" routerLink="/missions/new"><ag-icon name="plus" /> New mission</a>
      </div>
      <app-state [loading]="m.loading()" [error]="m.error()" [empty]="m.data()?.items?.length === 0" (retry)="m.retry()">
        <div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table>
          <caption class="sr-only">Missions</caption>
          <thead><tr><th>Mission</th><th>Name</th><th>Location</th><th>Date</th><th>State</th><th>Access</th><th>Flights</th><th>Action</th></tr></thead>
          <tbody>@for (x of m.data()?.items; track x.code) { <tr>
            <td><a [routerLink]="['/missions', x.code]">{{ x.code }}</a></td><td>{{ x.name }}</td><td>{{ x.locationName }}</td><td class="nw">{{ x.missionDate }}</td>
            <td><span [class]="'pill ' + tone(x.state)">{{ x.state }}</span></td><td><span class="pill" [class.info]="!x.isOwner">{{ x.isOwner ? 'OWNED' : 'UNIT' }}</span></td><td>{{ x.flightCount }}</td>
            <td><a class="rowlink" [routerLink]="['/missions', x.code]">Open <ag-icon name="arrow" /></a></td></tr> }</tbody>
        </table></div>
        <p class="muted-note">Showing {{ m.data()?.items?.length }} of {{ m.data()?.totalCount }}. Page size {{ m.data()?.pageSize }}.</p>
      </app-state>
    </ag-panel>`,
  })
export class Missions {
  api = inject(DataApi); tone = stateTone;
  search = signal(inject(ActivatedRoute).snapshot.queryParamMap.get('q') ?? ''); state = signal('');
  m = loader(() => this.api.missions(this.search(), this.state()));
}
