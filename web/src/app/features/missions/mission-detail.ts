import { Component, ElementRef, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin, tap } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { DataApi } from '../../core/data.api';
import { loader, problemText } from '../../core/load';
import { FlightDto, LocationInput, MissionDto, canEditMission, radiusError, radiusField } from '../../core/models';
import { LatLon, PlaceMap } from '../shared/place-map';
import { StateView } from '../shared/state';
import { Time } from '../shared/time';
import { ConfirmDialog, Hero, Icon, Kpi, MockNote, Panel } from '../shared/ui';
import { MissionStepper, Stage, flightNext, missionStages } from './mission-stages';
import { stateTone } from './missions';

export interface LifecycleAction { target: string; label: string; needsReason: boolean; danger?: boolean; disabledWhy?: string }

/**
 * Only the transitions the backend allows (LifecycleRules, D13/D60/D04/D62): Draft→Active and Active→Completed by the
 * owner or an SPHI; Completed→Active (reopen, reason) by owner/SPHI; Completed→Archived (reason) by an SPHI only.
 * Completion also needs at least one flight and every flight Completed (backend checklist).
 */
export function lifecycleActions(m: MissionDto, isSphi: boolean, flights: FlightDto[] | null): LifecycleAction[] {
  const can = m.isOwner || isSphi;
  if (!can && !(m.state === 'Completed' && isSphi)) return [];
  switch (m.state) {
    case 'Draft': return [{ target: 'Active', label: 'Activate mission', needsReason: false }];
    case 'Active': {
      const fl = flights ?? [];
      const why = !fl.length ? 'add at least one flight first.' : fl.some(f => f.state !== 'Completed') ? 'every flight must be Completed first.' : undefined;
      return [{ target: 'Completed', label: 'Mark mission completed', needsReason: false, disabledWhy: why }];
    }
    case 'Completed': return [
      { target: 'Active', label: 'Reopen mission', needsReason: true },
      ...(isSphi ? [{ target: 'Archived', label: 'Archive mission', needsReason: true, danger: true }] : []),
    ];
    default: return [];
  }
}

@Component({
  selector: 'app-mission-detail',
  imports: [ReactiveFormsModule, Hero, Kpi, Panel, StateView, RouterLink, MockNote, Icon, ConfirmDialog, PlaceMap, Time, MissionStepper],
  template: `
    <ag-hero [subject]="'Mission ' + code" eyebrow="Mission overview · Post-flight evidence" [title]="'Mission ' + code" sub="Trace mission flights, captured imagery and authorized sharing in one workspace." [tag]="m.data()?.isOwner ? 'PHI owner' : 'Unit access'" link="/missions" linkLabel="View all missions" />
    <ag-mock />
    <app-state [loading]="m.loading()" [error]="m.error()" (retry)="m.retry()">
      @if (m.data(); as x) {
        <ag-panel title="Mission journey" tag="From server data">
          <app-state [loading]="flights.loading() || progress.loading()" [error]="flights.error()" (retry)="flights.retry()">
            @if (progress.error()) { <p class="err" role="alert">Progress could not be loaded: {{ progress.error() }} <button class="btn sm outline" type="button" (click)="progress.retry()">Retry</button></p> }
            <ag-mission-stepper [stages]="stages(x)" (act)="toLifecycle()" />
          </app-state>
        </ag-panel>
        <div class="kpis">
          <ag-kpi icon="flights" label="Flight records" [value]="x.flightCount" note="Post-flight capture context" />
          <ag-kpi icon="review" label="Mission state" [value]="x.state" note="Lifecycle" />
          <ag-kpi icon="user" label="Your access" [value]="x.access" [note]="'Owner ' + x.createdByPublicUid" />
          <ag-kpi icon="pin" label="Map location" [value]="x.location ? x.location.lat.toFixed(6) + ', ' + x.location.lon.toFixed(6) : 'Location unavailable'"
                  [note]="x.location ? (x.location.source === 'MAP_PIN' ? 'Pin placed on the map' : (x.location.placeName ?? 'Chosen place')) + ' · not drone GPS' : 'No coordinates recorded'" />
          <ag-kpi icon="pin" label="GPS" value="Not imported" note="Never shown as confirmed" />
        </div>
        <div class="split2">
          <ag-panel title="Mission summary" tag="Authorized mission data">
            <form [formGroup]="f" (ngSubmit)="ask.set(f.valid)" novalidate>
              <p><span [class]="'pill ' + tone(x.state)">{{ x.state }}</span> <span class="pill info">{{ edit(x) ? x.access : 'READ ONLY' }}</span></p>
              <fieldset [disabled]="!edit(x)" class="fs">
                <label for="name">Mission name</label><input id="name" formControlName="name" />
                <label for="loc">Site description</label><input id="loc" formControlName="locationName" />
                <label for="date">Mission date</label><input id="date" type="date" formControlName="missionDate" />
                <label for="notes">Purpose / notes</label><textarea id="notes" rows="2" formControlName="notes"></textarea>
                <label for="radius">Inspection radius (metres)</label><input id="radius" type="number" min="50" max="5000" step="50" formControlName="inspectionRadiusM" aria-describedby="radius-hint" [attr.aria-invalid]="f.controls.inspectionRadiusM.invalid" />
                <small id="radius-hint" class="hint">50 to 5000 m in steps of 50. Flight sites outside it need a reason.</small>@if (f.controls.inspectionRadiusM.invalid) { <p class="err" role="alert">Use 50 to 5000 metres, in steps of 50.</p> }
              </fieldset>
              <p class="muted">Map location: {{ locText(x) }} The place you choose, never drone GPS.</p>
              @if (edit(x) && !api.isMock) { <p><button type="button" class="btn outline sm" (click)="showMap.set(!showMap())"><ag-icon name="pin" /> {{ showMap() ? 'Close the map' : 'Change map location' }}</button>
                @if (x.location || locEdit()) { <button type="button" class="btn outline sm" (click)="removeLocation()">Remove map location</button> }</p>
                @if (showMap()) { <ag-place-map [point]="mapPoint(x)" (moved)="pinned($event)" /> } }
              <p class="muted">Mission ID <b>{{ x.code }}</b> · Unit {{ x.organizationUnitCode }}</p>
              @if (msg()) { <p [class]="ok() ? 'pill' : 'err'" role="status">{{ msg() }}</p> }
              @if (edit(x)) { <p><button class="btn" type="submit" [disabled]="f.invalid || f.pristine">Save changes</button></p> }
            </form>
          </ag-panel>
          <div class="stack">
            <ag-panel title="Workflow & access" tag="Review pending">
              <div class="list-rows"><div><span class="tile-ico"><ag-icon name="missions" /></span><span><b>Mission {{ x.state.toLowerCase() }}</b><small>Created by {{ x.createdByPublicUid }}</small></span></div>
                <div><span class="tile-ico"><ag-icon name="ai" /></span><span><b>AI is always a manual start</b><small>Nothing runs automatically on upload.</small></span></div></div>
              <p class="acts"><a class="btn sm" [routerLink]="['/missions', code, 'flights']"><ag-icon name="layers" /> View flight records</a>
                <a class="btn sm outline" [routerLink]="['/missions', code, 'shares']"><ag-icon name="users" /> Share mission</a>
                <a class="btn sm outline" [routerLink]="['/missions', code, 'activity']">Activity</a></p>
            </ag-panel>
            @if (actions(x); as acts) { @if (acts.length) {
              <ag-panel id="lifecycle" title="Lifecycle" [tag]="'Now ' + x.state" tone="blue">
                @if (acts.some(a => a.needsReason)) {
                  <label for="reason">Reason (required to reopen or archive)</label>
                  <input id="reason" maxlength="400" [value]="reason()" (input)="reason.set($any($event.target).value)" />
                }
                <div class="acts">@for (a of acts; track a.target) {
                  <button type="button" [class]="'btn sm ' + (a.danger ? 'danger' : a.needsReason ? 'outline' : '')"
                    [disabled]="!!a.disabledWhy || (a.needsReason && reason().trim().length < 3)" (click)="pending.set([a.target, reason().trim()])">{{ a.label }}</button> }</div>
                @for (a of acts; track a.target) { @if (a.disabledWhy) { <p class="muted">{{ a.label }}: {{ a.disabledWhy }}</p> } }
              </ag-panel>
            } }
          </div>
        </div>
        <ag-panel title="Flight records" tag="Selected mission only">
          <app-state [loading]="flights.loading()" [error]="flights.error()" [empty]="flights.data()?.length === 0" (retry)="flights.retry()">
            <div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table><caption class="sr-only">Flights</caption><thead><tr><th>Flight</th><th>Captured</th><th>State</th><th>Next step</th><th>Actions</th></tr></thead>
              <tbody>@for (fl of flights.data(); track fl.code) { <tr [class.sel]="fl.code === flight()" [attr.aria-current]="fl.code === flight() ? 'true' : null"><td><a [routerLink]="[]" [queryParams]="{ flight: fl.code }" (click)="flight.set(fl.code)"><b>{{ fl.code }}</b></a>@if (fl.name) { <small class="fname">{{ fl.name }}</small> }</td><td><ag-time [utc]="fl.capturedAtUtc" day /></td><td><span class="pill">{{ fl.state }}</span></td>
                <td>@let nx = next(fl); @if (nx.link) { <a [routerLink]="nx.link.path">{{ nx.label }}</a> } @else { {{ nx.label }} }</td>
                <td><a [routerLink]="['/flights', fl.code, 'upload']">Upload</a> · <a [routerLink]="['/flights', fl.code, 'media']">Evidence</a> · <a [routerLink]="['/flights', fl.code, 'analysis']">AI</a> · <a [routerLink]="['/flights', fl.code, 'review']" [queryParams]="{ start: 'required' }">Review</a></td></tr> }</tbody></table></div>
          </app-state>
        </ag-panel>
        <ag-confirm [open]="ask()" title="Save mission changes?" message="Your changes will replace the current mission details." confirmLabel="Save" (confirmed)="save(x)" (cancelled)="ask.set(false)" />
        <ag-confirm [open]="!!pending()" title="Change mission state?" [message]="'Move ' + code + ' from ' + x.state + ' to ' + pending()?.[0] + '?'" confirmLabel="Apply" [danger]="pending()?.[0] === 'Archived'" (confirmed)="move(x)" (cancelled)="pending.set(null)" />
      }
    </app-state>`,
  styles: `.stack { display: grid; gap: 1rem; } .fs { border: 0; padding: 0; margin: 0; } .muted { color: var(--ag-muted); font-size: 13px; } .acts { display: flex; gap: .5rem; flex-wrap: wrap; } .sel td { background: var(--ag-primary-soft); } .fname { display: block; color: var(--ag-muted); font-size: 12.5px; font-weight: 600; overflow-wrap: anywhere; }`,
})
export class MissionDetail {
  api = inject(DataApi); private fb = inject(FormBuilder); tone = stateTone;
  private route = inject(ActivatedRoute); private host: ElementRef<HTMLElement> = inject(ElementRef);
  code = this.route.snapshot.paramMap.get('code')!;
  /** R2 deep link missions/:code?flight=: read on load and set on a flight-code click (same route reuses the component, so the snapshot alone would go stale). */
  flight = signal<string | null>(this.route.snapshot.queryParamMap.get('flight'));
  private isSphi = inject(AuthService).role() === 'SPHI';
  msg = signal(''); ok = signal(true); ask = signal(false); pending = signal<string[] | null>(null); reason = signal('');
  f = this.fb.nonNullable.group({ name: ['', Validators.required], locationName: ['', Validators.required], missionDate: ['', Validators.required], notes: [''],
    inspectionRadiusM: ['' as string | number, (c: AbstractControl) => radiusError(c.value) ? { radius: true } : null] });
  // tap, not a second subscribe: the mission is fetched once.
  m = loader(() => this.api.mission(this.code).pipe(tap(x => this.patch(x))));
  flights = loader(() => this.api.flights(this.code));
  /** R2: readiness and report versions, loaded separately so a failure here never blocks the mission page. */
  progress = loader(() => forkJoin([this.api.reportReadiness(this.code), this.api.reports(this.code)]));
  stages = (x: MissionDto): Stage[] => { const p = this.progress.data(); return missionStages(x, this.flights.data() ?? [], p?.[0] ?? null, p?.[1] ?? [], this.flight()); };
  next = (fl: FlightDto) => flightNext(fl, this.code);
  toLifecycle() { this.host.nativeElement.querySelector<HTMLElement>('#lifecycle button:not([disabled])')?.focus(); }
  actions = (x: MissionDto) => lifecycleActions(x, this.isSphi, this.flights.data());
  edit = (x: MissionDto) => canEditMission(x) && (x.state === 'Draft' || x.state === 'Active');
  private patch(x: MissionDto) { this.f.setValue({ name: x.name, locationName: x.locationName, missionDate: x.missionDate, notes: x.notes ?? '', inspectionRadiusM: x.inspectionRadiusM ?? '' }); this.f.markAsPristine(); }
  private done(x: MissionDto, text: string) { this.m.data.set(x); this.patch(x); this.locEdit.set(undefined); this.showMap.set(false); this.msg.set(text); this.ok.set(true); }
  /** L-2: undefined = unchanged, null = remove, a value = the new pin (saved with Save). */
  locEdit = signal<LocationInput | null | undefined>(undefined); showMap = signal(false);
  mapPoint = (x: MissionDto): LatLon | null => { const l = this.locEdit(); return l === null ? null : l ? { lat: l.lat!, lon: l.lon! } : x.location ? { lat: x.location.lat, lon: x.location.lon } : null; };
  /** DEFECT-UI-1: a map change alone must enable Save (the location is not a form control, so mark the form dirty). */
  removeLocation() { this.locEdit.set(null); this.f.markAsDirty(); }
  pinned(p: LatLon) { this.f.markAsDirty(); this.locEdit.set({ placeName: null, address: null, lat: +p.lat.toFixed(6), lon: +p.lon.toFixed(6), source: 'MAP_PIN', osmRef: null }); }
  locText = (x: MissionDto) => {
    const l = this.locEdit();
    if (l === null) return 'will be removed when you save.';
    if (l) return `new pin ${l.lat!.toFixed(6)}, ${l.lon!.toFixed(6)} (saved when you save).`;
    return x.location ? `${x.location.lat.toFixed(6)}, ${x.location.lon.toFixed(6)} (${x.location.source === 'MAP_PIN' ? 'map pin' : x.location.placeName ?? 'chosen place'}).` : 'Location unavailable (no coordinates recorded).';
  };
  private fail(e: unknown) { this.msg.set(problemText(e)); this.ok.set(false); }
  save(x: MissionDto) { this.ask.set(false); const { inspectionRadiusM, ...fields } = this.f.getRawValue(); this.api.updateMission(x.code, { ...fields, ...radiusField(inspectionRadiusM), ...(this.locEdit() === undefined ? {} : { location: this.locEdit() ?? {} }) }, x.version).subscribe({ next: r => this.done(r, 'Saved.'), error: e => this.fail(e) }); }
  move(x: MissionDto) { const [t, r] = this.pending()!; this.pending.set(null); this.api.transitionMission(x.code, t, r, x.version).subscribe({ next: res => { this.reason.set(''); this.done(res, 'State updated.'); this.progress.retry(); }, error: e => this.fail(e) }); }
}
