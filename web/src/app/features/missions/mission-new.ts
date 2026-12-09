import { Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { DataApi } from '../../core/data.api';
import { problemText } from '../../core/load';
import { PlaceDto, PlaceSource, radiusError, radiusField } from '../../core/models';
import { LatLon, PlaceMap } from '../shared/place-map';
import { PlaceSearch } from '../shared/place-search';
import { Hero, Icon, Kpi, MockNote, Panel } from '../shared/ui';

/** Today's date in Sri Lanka as YYYY-MM-DD, whatever the device's time zone. A new mission may not start earlier (Abi, 24 Nov); the backend enforces the same rule. */
export const sriLankaToday = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

@Component({
  selector: 'app-mission-new',
  imports: [ReactiveFormsModule, Hero, Kpi, Panel, RouterLink, MockNote, Icon, PlaceSearch, PlaceMap],
  template: `
    <ag-hero eyebrow="Mission creation · Authorized owner" title="Create New Mission" sub="Record an inspection area and purpose before collecting post-flight evidence. GPS is never fabricated." tag="Owner action" link="/missions" linkLabel="Back to Missions" />
    <ag-mock text="Created missions are simulated and are not saved to a server." />
    <div class="kpis">
      <ag-kpi icon="reports" label="Step 01" value="DETAILS" note="Mission identity and purpose" />
      <ag-kpi icon="pin" label="Step 02" value="AREA" note="Search a place or type a site name" />
      <ag-kpi icon="review" label="Step 03" value="REVIEW" note="Confirm scope and ownership" />
      <ag-kpi icon="ai" label="AI analysis" value="LATER" note="Only manually, after upload" />
    </div>
    <div class="split2">
      <ag-panel title="Mission information" tag="Step 1 of 3 · Details" tone="blue">
        <form [formGroup]="f" (ngSubmit)="save()" novalidate>
          <div class="two"><div><label for="name">Mission name *</label><input id="name" formControlName="name" maxlength="200" [attr.aria-invalid]="bad('name')" />@if (bad('name')) { <p class="err" role="alert">Mission name is required.</p> }</div>
            <div><label for="date">Planned survey date *</label><input id="date" type="date" formControlName="missionDate" [min]="today" aria-describedby="date-hint" [attr.aria-invalid]="bad('missionDate')" /><small id="date-hint" class="hint">Today or later (Sri Lanka date).</small>@if (bad('missionDate')) { <p class="err" role="alert">{{ f.controls.missionDate.hasError('past') ? 'Choose today or a later date. A new mission cannot start in the past.' : 'Choose a date.' }}</p> }</div></div>
          <label for="loc">Area / site name *</label>
          <ag-place-search inputId="loc" [control]="f.controls.locationName" [invalid]="bad('locationName')" (picked)="picked($event)" />
          @if (bad('locationName')) { <p class="err" role="alert">Area or site name is required.</p> }
          @if (point() || pinning()) {
            <section class="loc" aria-label="Map location">
              @if (point(); as pt) {
                <dl aria-live="polite"><dt>Location</dt><dd>{{ shownName() }}</dd><dt>Description</dt><dd>{{ described() }}</dd>
                  <dt>Coordinates</dt><dd>{{ pt.lat.toFixed(6) }}, {{ pt.lon.toFixed(6) }}</dd>
                  <dt>Source</dt><dd>{{ source() === 'MAP_PIN' ? 'Pin placed on the map' : 'Map search (OpenStreetMap)' }}@if (source() === 'MAP_PIN') { <small>{{ ownName() ? 'Name typed by you' : 'Name from the nearest named place' }}</small> }</dd></dl>
              } @else {
                <p class="hint">Click the map where the site is, or move the map and use “Place pin at map centre”.</p>
              }
              <ag-place-map [point]="point()" (moved)="moved($event)" />
              <button type="button" class="btn outline sm" (click)="clear()"><ag-icon name="x" /> Remove map location</button>
            </section>
          } @else {
            @if (f.controls.locationName.value.trim()) { <p class="hint">Custom site name: it is saved as typed, without a map pin. Coordinates are never guessed.</p> }
            <button type="button" class="btn outline sm pin-btn" (click)="pinning.set(true)"><ag-icon name="pin" /> Mark this site on the map</button>
          }
          <label for="radius">Inspection radius (metres)</label><input id="radius" type="number" min="50" max="5000" step="50" formControlName="inspectionRadiusM" aria-describedby="radius-hint" [attr.aria-invalid]="radiusBad()" /><small id="radius-hint" class="hint">Optional. 50 to 5000 m in steps of 50, around the map location. Flight sites outside it need a reason.</small>@if (radiusBad()) { <p class="err" role="alert">Use 50 to 5000 metres, in steps of 50.</p> }
          <label for="notes">Purpose / notes</label><textarea id="notes" rows="3" formControlName="notes" maxlength="1000"></textarea>
          <div class="note-box"><ag-icon name="pin" /><span><b>A map location is optional.</b> It is the place you chose on the map; GPS is not collected in this release. A drone or camera location never identifies the ground target or breeding activity.</span></div>
          @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
          <p class="acts"><a class="btn outline" routerLink="/missions"><ag-icon name="arrow" /> Cancel</a><button class="btn" type="submit" [disabled]="busy()"><ag-icon name="plus" /> {{ busy() ? 'Creating…' : 'Create mission' }}</button></p>
        </form>
      </ag-panel>
      <div class="stack">
        <ag-panel title="Mission preview & ownership" tag="Read-only context">
          <dl><dt>Owner account</dt><dd>{{ uid() }} (you)</dd><dt>Initial state</dt><dd>Draft</dd><dt>Mission ID</dt><dd>Assigned by the backend after creation</dd></dl>
        </ag-panel>
        <ag-panel title="Scope & permission guardrails"><div class="list-rows"><div><span class="tile-ico"><ag-icon name="users" /></span><span><b>Single PHI login role</b><small>Owner, Editor and Viewer are mission grants, not extra identities.</small></span></div></div></ag-panel>
      </div>
    </div>`,
  styles: `.two { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; @media (max-width: 700px) { grid-template-columns: 1fr; } } .acts { display: flex; gap: .6rem; } .stack { display: grid; gap: 1rem; }
    .hint { display: block; color: var(--ag-muted); font-size: 12px; margin-top: .25rem; }
    dl { display: grid; grid-template-columns: 1fr 1.5fr; gap: .4rem 1rem; margin: 0; } dt { color: var(--ag-muted); font-size: 13px; } dd { margin: 0; font-weight: 600; overflow-wrap: anywhere; }
    dd small { display: block; font-weight: 400; color: var(--ag-muted); } p.hint { margin: .2rem 0 .6rem; font-size: 13px; }
    .loc { display: grid; gap: .7rem; margin: .4rem 0 1rem; padding: .9rem; border: 1px solid #cfe3d6; border-radius: 12px; background: #f7fbf8; dl { grid-template-columns: 7rem 1fr; } > .btn { justify-self: start; } }
    .pin-btn { margin: 0 0 .8rem; }`,
})
export class MissionNew {
  api = inject(DataApi); private router = inject(Router); private fb = inject(FormBuilder);
  private auth = inject(AuthService); uid = () => this.auth.user()?.uid;
  busy = signal(false); error = signal('');
  today = sriLankaToday();
  /** ISO dates compare correctly as strings. A typed date is checked too, since not every browser enforces min. */
  private notPast = (c: AbstractControl) => (c.value && c.value < this.today ? { past: true } : null);
  f = this.fb.nonNullable.group({ name: ['', [Validators.required, Validators.maxLength(200)]], locationName: ['', Validators.required], missionDate: ['', [Validators.required, this.notPast]], notes: [''],
    inspectionRadiusM: ['' as string | number, (c: AbstractControl) => radiusError(c.value) ? { radius: true } : null] });
  radiusBad = () => this.f.controls.inspectionRadiusM.invalid && this.f.controls.inspectionRadiusM.touched;
  bad(c: 'name' | 'locationName' | 'missionDate') { const x = this.f.controls[c]; return x.invalid && x.touched; }
  /**
   * Map location. The site name follows the pin while the field still shows text the map wrote (`auto`), as in ride-booking
   * apps; a name the user typed is kept, and the nearest named place is shown as its description. A point named by the map
   * (search result or renamed pin) is dropped when the user types a different name; a pin placed for the user's own name is kept.
   */
  point = signal<LatLon | null>(null); source = signal<PlaceSource>('GEOCODER');
  /** The place that names the point: the search result, or the nearest named place to the pin. */
  place = signal<PlaceDto | null>(null);
  lookup = signal<'idle' | 'busy' | 'none' | 'down'>('idle');
  /** Custom site name: the map is open and waits for the first pin. */
  pinning = signal(false);
  private auto = ''; private seq = 0;
  ownName = () => this.f.controls.locationName.value !== this.auto;
  shownName = () => this.ownName() ? this.f.controls.locationName.value : this.place()?.name ?? (this.lookup() === 'busy' ? 'Finding the nearest named place…' : 'Pinned location');
  described = () => {
    const p = this.place();
    if (this.lookup() === 'busy') return 'Finding the nearest named place…';
    if (p) return this.ownName() ? `Near ${p.label}` : p.label;
    return this.lookup() === 'none' ? 'No named place near this point.' : 'Place names are unavailable right now; the coordinates are exact.';
  };

  picked(p: PlaceDto | null) {
    if (p) {
      this.seq++; this.point.set({ lat: p.lat, lon: p.lon }); this.source.set('GEOCODER'); this.place.set(p); this.lookup.set('idle');
      this.pinning.set(false); this.auto = this.f.controls.locationName.value;
    } else if (this.source() !== 'MAP_PIN' || this.auto) this.clear(); // a name from the map was edited away: it no longer describes the point
  }

  moved(at: LatLon) {
    const seq = ++this.seq; // only the latest pin move may rename the site
    this.point.set(at); this.source.set('MAP_PIN'); this.pinning.set(false); this.place.set(null); this.lookup.set('busy');
    const name = (text: string) => { if (!this.ownName()) { this.f.controls.locationName.setValue(text.slice(0, 200)); this.auto = this.f.controls.locationName.value; } };
    this.api.placeReverse(at.lat, at.lon).subscribe({
      next: r => { if (seq !== this.seq) return; this.place.set(r); this.lookup.set('idle'); name(r.label); },
      error: (e: { status?: number }) => {
        if (seq !== this.seq) return;
        this.lookup.set(e?.status === 404 ? 'none' : 'down'); name(`Pinned location ${at.lat.toFixed(6)}, ${at.lon.toFixed(6)}`);
      },
    });
  }

  clear() { this.seq++; this.point.set(null); this.place.set(null); this.lookup.set('idle'); this.pinning.set(false); this.source.set('GEOCODER'); this.auto = ''; }
  save() {
    if (this.f.invalid) { this.f.markAllAsTouched(); return; }
    this.busy.set(true); this.error.set('');
    const pt = this.point(), p = this.place(), source = this.source();
    // Saved with the mission (migration #9 / D1); osmRef only for a search result, as the server requires.
    const location = pt ? { placeName: p?.name ?? null, address: p?.label ?? null, lat: +pt.lat.toFixed(6), lon: +pt.lon.toFixed(6), source,
                            osmRef: source === 'GEOCODER' ? p?.osmRef ?? null : null } : null;
    const { inspectionRadiusM, ...fields } = this.f.getRawValue();
    this.api.createMission({ ...fields, ...radiusField(inspectionRadiusM), location }).subscribe({
      next: m => this.router.navigate(['/missions', m.code]),
      error: e => { this.error.set(problemText(e)); this.busy.set(false); },
    });
  }
}
