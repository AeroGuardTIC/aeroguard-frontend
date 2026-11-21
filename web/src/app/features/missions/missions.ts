import { Component, DestroyRef, inject, signal } from '@angular/core';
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
        <div><label for="q">Search</label><div class="ico-input"><ag-icon name="search" /><input id="q" #q type="search" [value]="search()" (input)="typed(q.value)" (keyup.enter)="run(q.value)" placeholder="Name, code or location" aria-describedby="qh" />
          @if (search()) { <button type="button" class="clear" aria-label="Clear search" (click)="q.value = ''; run('')">×</button> }</div><span id="qh" class="sr-only">Results update as you type</span></div>
        <div><label for="st">State</label><select id="st" (change)="state.set($any($event.target).value); m.retry()"><option value="">All states</option><option>Draft</option><option>Active</option><option>Completed</option><option>Archived</option></select></div>
      </div>
      <app-state [loading]="m.loading()" [error]="m.error()" [empty]="m.data()?.items?.length === 0" [emptyText]="search() || state() ? 'No mission matches this search or state. Clear the filters to see all missions.' : 'No missions yet. Use New mission to plan the first survey.'" (retry)="m.retry()">
        <div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table>
          <caption class="sr-only">Missions</caption>
          <thead><tr><th>Mission</th><th>Name</th><th>Location</th><th>Date</th><th>State</th><th>Access</th><th>Flights</th><th>Action</th></tr></thead>
          <tbody>@for (x of m.data()?.items; track x.code) { <tr>
            <td><a [routerLink]="['/missions', x.code]">{{ x.code }}</a></td><td>{{ x.name }}</td><td>{{ x.locationName }}</td><td class="nw">{{ x.missionDate }}</td>
            <td><span [class]="'pill ' + tone(x.state)">{{ x.state }}</span></td><td><span class="pill" [class.info]="x.access !== 'OWNER'">{{ accessLabel[x.access] }}</span></td><td>{{ x.flightCount }}</td>
            <td><a class="rowlink" [routerLink]="['/missions', x.code]">Open <ag-icon name="arrow" /></a></td></tr> }</tbody>
        </table></div>
        <p class="muted-note">Showing {{ m.data()?.items?.length }} of {{ m.data()?.totalCount }}. Page size {{ m.data()?.pageSize }}.</p>
      </app-state>
    </ag-panel>`,
  styles: `.clear { position: absolute; right: .4rem; top: 50%; translate: 0 -50%; width: 32px; height: 32px; border: 0; border-radius: 50%; background: transparent; color: var(--ag-muted); font-size: 20px; line-height: 1; cursor: pointer; }
    .clear:hover, .clear:focus-visible { background: var(--ag-primary-soft); color: var(--ag-text); } input[type=search] { padding-right: 2.5rem; } input[type=search]::-webkit-search-cancel-button { display: none; }`,
  })
export class Missions {
  api = inject(DataApi); tone = stateTone;
  accessLabel: Record<string, string> = { OWNER: 'OWNED', SUPERVISOR: 'UNIT', EDITOR: 'EDITOR', VIEWER: 'VIEWER' };
  search = signal(inject(ActivatedRoute).snapshot.queryParamMap.get('q') ?? ''); state = signal('');
  m = loader(() => this.api.missions(this.search(), this.state()));
  private timer: ReturnType<typeof setTimeout> | undefined;
  constructor() { inject(DestroyRef).onDestroy(() => clearTimeout(this.timer)); }
  /** Search as you type, 300 ms after the last key, so each keystroke is not a request. */
  typed(v: string) { clearTimeout(this.timer); this.timer = setTimeout(() => this.run(v), 300); }
  run(v: string) { clearTimeout(this.timer); const q = v.trim(); if (q === this.search()) return; this.search.set(q); this.m.retry(); }
}
