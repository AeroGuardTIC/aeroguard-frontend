import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader } from '../../core/load';
import { FlightDto, MissionDto, canEditMission } from '../../core/models';
import { stateTone } from '../missions/missions';
import { Hero, Icon, MockNote, Panel } from '../shared/ui';
import { StateView } from '../shared/state';

/** Active missions first (where flights are being worked on), then Draft, Completed, Archived; server order (newest) within a state. */
const STATE_ORDER: Record<string, number> = { Active: 0, Draft: 1, Completed: 2, Archived: 3 };
export const orderMissions = (l: MissionDto[]) => [...l].sort((a, b) => (STATE_ORDER[a.state] ?? 9) - (STATE_ORDER[b.state] ?? 9));
/** Cards shown before "Show all": three rows on a desktop. */
export const FIRST_CARDS = 9;

/** Flight-scoped screens are opened by choosing a real mission/flight record, never by typing IDs. */
@Component({
  selector: 'app-pick-flight',
  imports: [Hero, Panel, StateView, RouterLink, MockNote, Icon],
  template: `
    <ag-hero eyebrow="Select a flight" [title]="d['t']" sub="These screens are scoped to a single flight. Choose a mission, then a flight record." />
    <ag-mock />
    <ag-panel title="Choose a flight" [tag]="mission() ? 'Step 2 of 2' : 'Step 1 of 2'">
      <ol class="steps" aria-label="Steps"><li class="on">Choose a mission</li><li [class.on]="!!mission()">Open a flight</li></ol>
      @if (!mission()) {
        <div class="find"><label for="mq">Find a mission</label>
          <div class="ico-input"><ag-icon name="search" /><input id="mq" #q type="search" [value]="search()" (input)="typed(q.value)" (keyup.enter)="run(q.value)" placeholder="Name, code or place" /></div></div>
        <app-state [loading]="m.loading()" [error]="m.error()" [empty]="m.data()?.items?.length === 0"
          [emptyText]="search() ? 'No mission matches “' + search() + '”.' : 'You have no missions in scope yet. Create a mission first, then its flights appear here.'" (retry)="m.retry()">
          <p class="hint" id="mh">Pick a mission card. Its flights open in step 2.</p>
          <ul class="cards" aria-describedby="mh">@for (x of shown(); track x.code) {
            <li><button type="button" class="mcard" [class.mute]="x.state === 'Archived'" (click)="choose(x)">
              <span class="top"><b class="code">{{ x.code }}</b><span [class]="'pill ' + tone(x.state)">{{ x.state.toUpperCase() }}</span></span>
              <span class="name">{{ x.name }}</span>
              <span class="meta"><ag-icon name="pin" /> {{ x.locationName }} · {{ x.missionDate }}</span>
              <span class="foot"><span><ag-icon name="flights" /> {{ flightsText(x) }}</span><ag-icon name="arrow" /></span>
            </button></li> }</ul>
          @if (ordered().length > shown().length) {
            <p class="more"><button type="button" class="btn outline sm" (click)="all.set(true)">Show all {{ ordered().length }} missions</button></p> }
          @if ((m.data()?.totalCount ?? 0) > (m.data()?.items?.length ?? 0)) {
            <p class="muted-note">Showing the newest {{ m.data()?.items?.length }} of {{ m.data()?.totalCount }}. Search to find an older mission.</p> }
        </app-state>
      } @else {
        <div class="chosen"><span class="tile-ico"><ag-icon name="missions" /></span>
          <span class="grow"><b>{{ mission()!.code }} — {{ mission()!.name }}</b><small>{{ mission()!.locationName }} · {{ mission()!.missionDate }} · {{ mission()!.state }}</small></span>
          <button type="button" class="btn outline sm" (click)="reset()"><ag-icon name="missions" /> Change mission</button></div>
        <div class="gap" aria-live="polite">
          @if (flights() === null) {
            <p class="muted-note" role="status">Loading flights…</p>
          } @else if (!flights()!.length) {
            <div class="empty-state"><span class="tile-ico"><ag-icon name="flights" /></span><h2>No flights in {{ mission()!.code }} yet</h2><p>This mission has no flight records.</p>
              <!-- Abi 29 Nov item 5: Viewers cannot add flights, so they get the flight records page's read-only note instead of the link. -->
              @if (canEdit(mission())) { <a class="btn outline" [routerLink]="['/missions', mission()!.code, 'flights']" [queryParams]="{ add: 1 }"><ag-icon name="plus" /> Add a flight</a> }
              @else { <p class="note-box info"><ag-icon name="info" /><span>You have read-only (Viewer) access to this mission.</span></p> }</div>
          } @else {
            <div class="sechead"><h2 class="sec">Flights in {{ mission()!.code }} <span class="pill info">{{ flights()!.length }}</span></h2>
              <!-- Flights page only. Opens the mission's flight records page with ?add=1, which opens its existing Add flight record dialog at once; Viewers cannot add. -->
              @if (d['to'] === 'flights' && canEdit(mission())) { <a class="btn sm add" [routerLink]="['/missions', mission()!.code, 'flights']" [queryParams]="{ add: 1 }" [attr.aria-label]="'Add a flight to mission ' + mission()!.code"><ag-icon name="plus" /> Add flight</a> }</div>
            <div class="list-grid">@for (f of flights(); track f.code) {
              <a class="pick-row" [routerLink]="target(f)" [attr.aria-label]="'Open ' + d['t'] + ' for flight ' + f.code + (f.name ? ', ' + f.name : '')"><span class="tile-ico"><ag-icon name="flights" /></span>
                <span class="grow"><b>{{ f.code }} <span class="pill">{{ f.state }}</span></b>@if (f.name) { <small>{{ f.name }}</small> }</span><span class="go">Open {{ d['t'] }} <ag-icon name="arrow" /></span></a> }</div>
          }
        </div>
      }
    </ag-panel>`,
  styles: `.gap { margin-top: var(--ag-s-4); } .sec { font-size: 15px; display: flex; align-items: center; gap: .5rem; margin: 0; }
    .sechead { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: .5rem 1rem; margin: 0 0 var(--ag-s-3); }
    .add { flex: none; } @media (max-width: 560px) { .add { min-height: 44px; } }
    .find { max-width: 520px; margin: 0 0 var(--ag-s-3); label { margin-top: 0; } }
    input[type=search]::-webkit-search-cancel-button { cursor: pointer; }
    .hint { color: var(--ag-muted); font-size: 14px; margin: 0 0 var(--ag-s-3); }
    .cards { list-style: none; margin: 0; padding: 0; display: grid; gap: .8rem; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); }
    .mcard { width: 100%; height: 100%; display: grid; align-content: start; gap: .35rem; text-align: left; padding: .9rem 1rem; border: 1px solid var(--ag-line); border-radius: 14px; background: #fff; box-shadow: var(--ag-shadow-1); font: inherit; color: inherit; cursor: pointer;
      transition: border-color var(--ag-t-fast) ease, box-shadow var(--ag-t-fast) ease, transform var(--ag-t-press) var(--ag-ease-out);
      .top { display: flex; align-items: center; justify-content: space-between; gap: .5rem; } .code { font-size: 14px; color: var(--ag-primary-hover); font-variant-numeric: tabular-nums; }
      .name { font-size: 16px; font-weight: 700; overflow-wrap: anywhere; } .meta { display: flex; align-items: center; gap: .3rem; color: var(--ag-muted); font-size: 13px; overflow-wrap: anywhere; }
      .foot { display: flex; align-items: center; justify-content: space-between; margin-top: .3rem; padding-top: .5rem; border-top: 1px solid var(--ag-line); font-size: 13px; font-weight: 600; span { display: inline-flex; align-items: center; gap: .35rem; } > ag-icon { color: var(--ag-primary); transition: transform var(--ag-t-fast) ease; } }
      &:active { transform: scale(var(--ag-press)); } &:focus-visible { outline-offset: 2px; } &.mute { opacity: .8; } }
    @media (hover: hover) and (pointer: fine) { .mcard:hover { border-color: #9fc9b0; box-shadow: var(--ag-shadow-2); .foot > ag-icon { transform: translateX(3px); } } }
    .more { margin: var(--ag-s-3) 0 0; }
    .chosen { display: flex; align-items: center; gap: .8rem; flex-wrap: wrap; padding: .8rem 1rem; border: 1px solid #cfe3d6; border-radius: 12px; background: var(--ag-primary-soft);
      .grow { flex: 1 1 14rem; min-width: 0; display: grid; } small { color: var(--ag-muted); font-size: 13px; } }`,
})
export class PickFlight {
  api = inject(DataApi); d = inject(ActivatedRoute).snapshot.data; tone = stateTone; canEdit = canEditMission;
  search = signal('');
  // shortcut: the newest 50 matching missions (the API allows page sizes 20/50/100); the search box reaches older ones.
  m = loader(() => this.api.missions(this.search(), '', 1, 50));
  all = signal(false);
  ordered = computed(() => orderMissions(this.m.data()?.items ?? []));
  shown = computed(() => (this.all() ? this.ordered() : this.ordered().slice(0, FIRST_CARDS)));
  flights = signal<FlightDto[] | null>(null); mission = signal<MissionDto | null>(null);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private router = inject(Router);
  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
    // Dashboard deep link (?mission=CODE): skip step 1; a mission with one flight opens that flight at once. Unknown code: stay on step 1.
    const code = inject(ActivatedRoute).snapshot.queryParamMap.get('mission');
    if (code) this.api.mission(code).subscribe({ next: m => this.choose(m, true), error: () => {} });
  }
  /** Search as you type, 300 ms after the last key (same as the Missions page). */
  typed(v: string) { clearTimeout(this.timer); this.timer = setTimeout(() => this.run(v), 300); }
  run(v: string) { clearTimeout(this.timer); const q = v.trim(); if (q === this.search()) return; this.search.set(q); this.all.set(false); this.m.retry(); }
  flightsText = (x: MissionDto) => (x.flightCount ? `${x.flightCount} flight${x.flightCount === 1 ? '' : 's'}` : 'No flights yet');
  choose(x: MissionDto, direct = false) {
    this.mission.set(x); this.flights.set(null);
    this.api.flights(x.code).subscribe({ next: f => (direct && f.length === 1 ? void this.router.navigate(this.target(f[0]), { replaceUrl: true }) : this.flights.set(f)), error: () => this.flights.set([]) });
  }
  reset() { this.mission.set(null); this.flights.set(null); }
  target(f: FlightDto) { return this.d['to'] === 'flights' ? ['/missions', f.missionCode, 'flights'] : ['/flights', f.code, this.d['to']]; }
}
