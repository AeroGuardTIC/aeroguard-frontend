import { Component, ElementRef, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { FormControl } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { DataApi } from '../../core/data.api';
import { loader, problemText } from '../../core/load';
import { FlightDto, LocationDto, LocationInput, PlaceDto, canEditMission, canManageMission } from '../../core/models';
import { PlaceSearch } from '../shared/place-search';
import { LatLon, PlaceMap } from '../shared/place-map';
import { StateView } from '../shared/state';
import { Time } from '../shared/time';
import { ConfirmDialog, Hero, Icon, Kpi, MockNote, Panel } from '../shared/ui';

export const FLIGHT_NOTE_MAX = 200;

/** The server derives Planned → Uploaded → Analyzed → Reviewed from the evidence (OPS-G19); this says what moves it next. */
export const FLIGHT_NEXT: Record<string, string> = {
  Planned: 'Upload the images or video of this flight.',
  Uploaded: 'Run AI on every image and video frame. A failed item must be retried before the flight counts as analysed. A video that could not be split into frames keeps the flight here (open decision).',
  Analyzed: 'Review every AI finding. UNSURE verdicts and open disputes keep the flight here.',
  Reviewed: 'Every finding has a human review. The owner or an SPHI can now mark the flight completed. New uploads are refused.',
  Completed: 'Closed. The mission can be completed once every flight is Completed.',
};

@Component({
  selector: 'app-mission-flights',
  imports: [Hero, Kpi, Panel, StateView, RouterLink, MockNote, Icon, ConfirmDialog, PlaceSearch, PlaceMap, Time],
  template: `
    <ag-hero [subject]="'Mission ' + code" eyebrow="Flight records · Post-flight capture" title="Mission Flight Records" sub="Mission-scoped flight history. This screen never controls or launches the drone." [tag]="'Mission ' + code" link="/missions/{{ code }}" linkLabel="Back to Mission" />
    <ag-mock />
    <app-state [loading]="f.loading()" [error]="f.error()" (retry)="f.retry()">
      <div class="kpis">
        <ag-kpi icon="flights" label="Flight records" [value]="f.data()?.length ?? 0" note="Selected authorized mission" />
        <ag-kpi icon="ai" label="AI inference" value="MANUAL" note="No automatic start on upload" />
        <ag-kpi icon="pin" label="GPS" value="Not imported" note="Drone position ≠ ground target" />
      </div>
      <div class="split2">
        <ag-panel title="Flights" tag="Mission-scoped">
          <div class="toolbar tb2"><div><label for="fq">Search flights</label><div class="ico-input"><ag-icon name="search" /><input id="fq" #q (input)="query.set(q.value)" placeholder="Flight code or name" /></div></div>
            <button class="btn" type="button" (click)="openAdd()" [disabled]="denied()" [attr.aria-describedby]="denied() ? 'addwhy' : null"><ag-icon name="plus" /> Add flight record</button></div>
          @if (denied()) { <p id="addwhy" class="note-box info"><ag-icon name="info" /><span>You have read-only (Viewer) access to this mission.</span></p> }
          @if (done()) { <p class="note-box" role="status"><ag-icon name="check" /><span>{{ done() }}</span></p> }
          <div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table class="sel-table"><caption class="sr-only">Flights. Click a row or use its Select button to show its context.</caption>
            <thead><tr><th>Flight</th><th>Captured</th><th>GPS</th><th>State</th><th>Action</th></tr></thead>
            <tbody>@for (x of shown(); track x.code) { <tr [class.sel]="sel()?.code === x.code" (click)="sel.set(x)">
              <td><b>{{ x.code }}</b>@if (x.synthetic) { <span class="pill info">MOCK</span> }@if (x.name) { <small class="fname">{{ x.name }}</small> }</td><td class="nw"><ag-time [utc]="x.capturedAtUtc" day /></td><td><span class="pill">Not imported</span></td><td><span class="pill">{{ x.state }}</span></td>
              <td><button class="selbtn" type="button" [attr.aria-pressed]="sel()?.code === x.code" [attr.aria-label]="'Select flight ' + x.code" (click)="$event.stopPropagation(); sel.set(x)">@if (sel()?.code === x.code) { <ag-icon name="check" /> Selected } @else { Select <ag-icon name="arrow" /> }</button></td></tr> }
              @if (!shown().length) { <tr><td colspan="5" class="none">No flight matches this search.</td></tr> }</tbody></table></div>
        </ag-panel>
        <ag-panel title="Selected flight context" tag="Evidence / provenance">
          @if (sel(); as s) {
            <div aria-live="polite"><dl><dt>Flight ID</dt><dd>{{ s.code }}@if (s.synthetic) { <span class="pill info">MOCK</span> }</dd><dt>Flight name</dt><dd>{{ s.name || '—' }}</dd><dt>Flight number</dt><dd>{{ s.flightNo }}</dd><dt>State</dt><dd>{{ s.state }}</dd><dt>Captured</dt><dd><ag-time [utc]="s.capturedAtUtc" day empty="Not captured yet" /></dd><dt>Notes</dt><dd>{{ s.notes || '—' }}</dd><dt>Flight site</dt><dd>{{ siteText2(s.site) }}</dd>@if (s.siteOutsideKm) { <dt>Site warning</dt><dd class="warnv">{{ s.siteOutsideKm }} km from the mission location, beyond the inspection area. Recorded reason: {{ s.siteOverrideReason || 'none recorded' }}</dd> }<dt>GPS source</dt><dd>Not imported (not in this release)</dd></dl></div>
            @if (!denied() && s.state !== 'Completed' && !api.isMock) {
              <p class="acts"><button class="btn outline sm" type="button" (click)="editSite.set(!editSite())"><ag-icon name="pin" /> {{ editSite() ? 'Close the site map' : 'Change flight site' }}</button>
                @if (s.site) { <button class="btn outline sm" type="button" (click)="saveSite(s, {})">Remove flight site</button> }</p>
              @if (editSite()) { <ag-place-map [point]="s.site ? { lat: s.site.lat, lon: s.site.lon } : missionPoint()" (moved)="saveSite(s, { lat: +$event.lat.toFixed(6), lon: +$event.lon.toFixed(6), source: 'MAP_PIN', osmRef: null })" /> <small>Moving the pin saves it as the flight site. Beyond the warning radius around the mission location you are asked for a reason.</small> }
              @if (farSite(); as fs) { <div class="note-box warn" role="alert"><span>{{ farMsg() }}</span>
                <label for="fs-r">Reason for keeping this site (required)</label><textarea id="fs-r" rows="2" maxlength="500" [value]="farReason()" (input)="farReason.set($any($event.target).value)"></textarea>
                <p class="acts"><button class="btn sm" type="button" [disabled]="farReason().trim().length < 3" (click)="saveSite(s, fs, farReason())">Save with this reason</button><button class="btn outline sm" type="button" (click)="farSite.set(null)">Cancel</button></p></div> }
            }
            <p class="note-box info"><ag-icon name="info" /><span><b>Next:</b> {{ next(s.state) }}</span></p>
            @if (s.state === 'Reviewed' && canClose()) { <p class="acts"><button class="btn sm" type="button" (click)="ask.set(true)"><ag-icon name="check" /> Mark flight completed</button></p> }
            @if (fmsg()) { <p [class]="fok() ? 'pill' : 'err'" role="status">{{ fmsg() }}</p> }
            <p class="acts"><a class="btn sm outline" [routerLink]="['/flights', s.code, 'media']">View evidence</a><a class="btn sm" [routerLink]="['/flights', s.code, 'upload']">Upload</a><a class="btn sm outline" [routerLink]="['/flights', s.code, 'analysis']">AI analysis</a></p>
          } @else { <div class="empty-state"><span class="tile-ico"><ag-icon name="flights" /></span><h2>No flight selected</h2><p>Select a flight in the table to see its context.</p></div> }
        </ag-panel>
      </div>
      <ag-confirm [open]="ask()" title="Mark this flight completed?" [message]="'Flight ' + (sel()?.code ?? '') + ' will be closed. Completing it is a manual decision; the server checks it is still Reviewed.'" confirmLabel="Complete flight" (confirmed)="complete()" (cancelled)="ask.set(false)" />
      <ag-panel title="GPS" tag="Not in this release"><div class="note-box warn"><ag-icon name="alert" /><span><b>GPS is not imported in this release.</b> Camera position must never be presented as the detected breeding target.</span></div></ag-panel>
    </app-state>
    <dialog #dlg aria-labelledby="af-t" (cancel)="$event.preventDefault(); close()">
      <form (submit)="$event.preventDefault(); create(nm.value, n.value)">
        <h2 id="af-t">Add flight record</h2>
        <p class="hint">Creates a <b>Planned</b> flight record in mission {{ code }}.@if (api.isMock) { <b> Development mock: kept in this tab only, not saved to a server.</b> } No GPS, telemetry or evidence is created.</p>
        <label for="af-name">Flight name (optional)</label>
        <input id="af-name" #nm maxlength="100" placeholder="For example: Morning canal run" aria-describedby="af-name-h" />
        <small id="af-name-h">Up to 100 characters. Several flights may share a name; the flight ID stays unique.</small>
        <label for="af-site">Flight site (optional)</label>
        <ag-place-search inputId="af-site" placeholder="Search near the mission location" [control]="siteText" [near]="missionPoint()" (picked)="site.set($event); sitePin.set(null)" />
        <button type="button" class="btn outline sm" (click)="siteMap.set(true)"><ag-icon name="pin" /> Pin the site on the map</button>
        @if (siteMap()) { <ag-place-map [point]="sitePin() ?? missionPoint()" (moved)="pinSite($event)" /> }
        <small id="af-site-h">@if (sitePin(); as q) { Pinned: {{ q.lat.toFixed(6) }}, {{ q.lon.toFixed(6) }}. } @else if (site(); as p) { Chosen: {{ p.label }} ({{ p.lat.toFixed(6) }}, {{ p.lon.toFixed(6) }}). } A place you choose, never drone GPS. Beyond the warning radius around the mission location, a reason is required.</small>
        @if (askReason()) { <label for="af-r">Reason for a site beyond the warning radius (required)</label><textarea id="af-r" rows="2" maxlength="500" [value]="farReason()" (input)="farReason.set($any($event.target).value)"></textarea> }
        <label for="af-n">Notes (optional)</label>
        <textarea id="af-n" #n rows="3" [maxLength]="max" (input)="cnt.set(n.value.length)" [attr.aria-invalid]="!!derr()" aria-describedby="af-c"></textarea>
        <small id="af-c">{{ cnt() }} / {{ max }}</small>
        @if (derr()) { <p class="err" role="alert">{{ derr() }}</p> }
        <p class="acts"><button class="btn outline" type="button" (click)="close()">Cancel</button><button class="btn" type="submit" [disabled]="busy()"><ag-icon name="plus" /> {{ busy() ? 'Adding…' : 'Add flight record' }}</button></p>
      </form>
    </dialog>`,
  styles: `dl { display: grid; grid-template-columns: 1fr 1.4fr; gap: .45rem 1rem; margin: 0 0 1rem; } dt { color: var(--ag-muted); font-size: 13px; } dd { margin: 0; font-weight: 600; overflow-wrap: anywhere; } dd.warnv { color: var(--ag-warn-ink, #8a5a00); } .acts { display: flex; gap: .5rem; flex-wrap: wrap; }
    .tb2 { grid-template-columns: minmax(0, 1fr) auto; } .note-box { margin: 0 0 var(--ag-s-3); }
    .sel-table tbody tr { cursor: pointer; box-shadow: inset 3px 0 0 transparent; transition: background-color var(--ag-t-fast) ease, box-shadow var(--ag-t-fast) var(--ag-ease-out); }
    .sel-table tbody tr.sel { background: var(--ag-primary-soft); box-shadow: inset 3px 0 0 var(--ag-primary); }
    .sel-table tbody tr:focus-within { outline: 2px solid var(--ag-focus); outline-offset: -2px; }
    @media (hover: hover) and (pointer: fine) { .sel-table tbody tr:not(.sel):hover { background: #eef6f0; } }
    .selbtn { display: inline-flex; align-items: center; gap: .3rem; min-height: 36px; padding: 0 .75rem; border-radius: 8px; border: 1px solid var(--ag-border-input); background: #fff; color: var(--ag-link); font: 650 13px var(--ag-font); cursor: pointer; transition: background-color var(--ag-t-fast) ease, color var(--ag-t-fast) ease, border-color var(--ag-t-fast) ease, transform var(--ag-t-press) var(--ag-ease-out); }
    .selbtn:active { transform: scale(var(--ag-press)); } .selbtn[aria-pressed='true'] { background: var(--ag-primary); border-color: var(--ag-primary); color: #fff; }
    .sel-table th, .sel-table td { padding-inline: .55rem; } .sel-table td:first-child { white-space: nowrap; } .selbtn { padding: 0 .6rem; }
    .none { text-align: center; color: var(--ag-muted); padding: 1.5rem; } td .pill { margin-left: .4rem; }
    .fname { display: block; max-width: 16rem; white-space: normal; overflow-wrap: anywhere; color: var(--ag-muted); font-size: 13px; font-weight: 600; }
    dialog small { display: block; color: var(--ag-muted); font-size: 13px; margin-top: .2rem; }
    dialog { width: min(480px, 92vw); } dialog h2 { margin-top: 0; } .hint { color: var(--ag-muted); font-size: 14px; margin: 0 0 .5rem; } dialog .acts { justify-content: flex-end; margin: 1rem 0 0; }`,
})
export class MissionFlights {
  api = inject(DataApi); code = inject(ActivatedRoute).snapshot.paramMap.get('code')!; max = FLIGHT_NOTE_MAX;
  f = loader(() => this.api.flights(this.code));
  mis = loader(() => this.api.mission(this.code));
  private first = effect(() => { const x = this.f.data()?.[0]; if (x && !untracked(() => this.sel())) untracked(() => this.sel.set(x)); });
  query = signal(''); sel = signal<FlightDto | null>(null); done = signal(''); derr = signal(''); busy = signal(false); cnt = signal(0);
  private dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  denied = () => !!this.mis.data() && !canEditMission(this.mis.data());
  /**
   * `?add=1` (the Flights page's Add flight button): open the existing Add flight record dialog once the caller's access
   * is known, for editors only, then drop the parameter so a reload or Back does not reopen it (same component instance).
   */
  private route = inject(ActivatedRoute); private router = inject(Router); private addDone = false;
  private dlgReady = viewChild<ElementRef<HTMLDialogElement>>('dlg');
  private addOnOpen = effect(() => {
    const m = this.mis.data(), ready = !!this.dlgReady(); // re-runs when the access or the dialog element arrives
    if (!m || !ready || this.addDone || this.route.snapshot.queryParamMap?.get('add') !== '1') return;
    this.addDone = true;
    void this.router.navigate([], { relativeTo: this.route, queryParams: { add: null }, queryParamsHandling: 'merge', replaceUrl: true });
    if (canEditMission(m)) untracked(() => this.openAdd());
  });
  private isSphi = inject(AuthService).role() === 'SPHI';
  ask = signal(false); fmsg = signal(''); fok = signal(true);
  canClose = () => canManageMission(this.mis.data());
  next = (state: string) => FLIGHT_NEXT[state] ?? '—';
  complete() {
    this.ask.set(false); const s = this.sel(); if (!s) return;
    this.api.transitionFlight(s.code, 'Completed', '', s.version).subscribe({
      next: r => { this.sel.set(r); this.f.data.update(l => (l ?? []).map(x => (x.code === r.code ? r : x))); this.fmsg.set(`Flight ${r.code} completed.`); this.fok.set(true); },
      error: e => { this.fmsg.set(e?.status === 409 ? 'The flight changed meanwhile (a new review or dispute). The list was reloaded.' : problemText(e)); this.fok.set(false); this.f.retry(); },
    });
  }
  shown = () => { const q = this.query().toLowerCase(); return (this.f.data() ?? []).filter(x => x.code.toLowerCase().includes(q) || !!x.name?.toLowerCase().includes(q)); };
  openAdd() { this.derr.set(''); this.cnt.set(0); this.askReason.set(false); this.farReason.set(''); this.site.set(null); this.siteText.setValue(''); this.sitePin.set(null); this.siteMap.set(false); const d = this.dlg().nativeElement; (d.querySelector('textarea') as HTMLTextAreaElement).value = ''; (d.querySelector('#af-name') as HTMLInputElement).value = ''; d.showModal ? d.showModal() : d.setAttribute('open', ''); }
  /** Add-flight dialog: the chosen site (search result) and the text in its box. */
  site = signal<PlaceDto | null>(null); siteText = new FormControl('', { nonNullable: true });
  missionPoint = () => { const l = this.mis.data()?.location; return l ? { lat: l.lat, lon: l.lon } : null; };
  siteText2 = (l: LocationDto | null | undefined) => l ? `${l.placeName ?? 'Pinned site'} · ${l.lat.toFixed(6)}, ${l.lon.toFixed(6)}` : 'Location unavailable';
  sitePin = signal<LatLon | null>(null); siteMap = signal(false); editSite = signal(false);
  pinSite(p: LatLon) { this.sitePin.set(p); this.site.set(null); this.siteText.setValue(''); }
  /** C-03 flight location: change or clear (empty object) an existing flight's site; name and notes are sent unchanged. */
  saveSite(s: FlightDto, site: LocationInput, reason = '') {
    this.derr.set('');
    this.api.updateFlight(s.code, { name: s.name ?? null, notes: s.notes ?? '', site, ...(reason.trim() ? { siteOverrideReason: reason.trim() } : {}) }, s.version).subscribe({
      next: r => { this.sel.set(r); this.editSite.set(false); this.farSite.set(null); this.farReason.set(''); this.done.set(r.site ? `Flight site of ${r.code} saved.` : `Flight site of ${r.code} removed.`); this.f.retry(); },
      error: e => { if (outsideRadius(e)) { this.farSite.set(site); this.farMsg.set(problemText(e)); } else this.done.set(problemText(e)); },
    });
  }
  /** Configurable 10 km warning (Abi): the server refuses a far site until a reason is given, then records it. */
  farSite = signal<LocationInput | null>(null); farMsg = signal(''); farReason = signal(''); askReason = signal(false);
  close() { const d = this.dlg().nativeElement; d.close ? d.close() : d.removeAttribute('open'); }
  create(name: string, notes: string) {
    if (name.trim().length > 100) { this.derr.set('The flight name may not exceed 100 characters.'); return; }
    if (notes.length > this.max) { this.derr.set(`Notes may not exceed ${this.max} characters.`); return; }
    this.busy.set(true); this.derr.set('');
    const p = this.site(), q = this.sitePin();
    const site = q ? { placeName: null, address: null, lat: +q.lat.toFixed(6), lon: +q.lon.toFixed(6), source: 'MAP_PIN' as const, osmRef: null }
      : p ? { placeName: p.name, address: p.label, lat: +p.lat.toFixed(6), lon: +p.lon.toFixed(6), source: 'GEOCODER' as const, osmRef: p.osmRef } : null;
    const reason = this.askReason() ? this.farReason().trim() : '';
    if (this.askReason() && reason.length < 3) { this.busy.set(false); this.derr.set('Give a reason (at least 3 characters) for a site beyond the warning radius, or choose a nearer site.'); return; }
    this.api.createFlight(this.code, name.trim(), notes.trim(), site, reason || undefined).subscribe({
      next: nf => { this.askReason.set(false); this.farReason.set(''); this.busy.set(false); this.close(); this.done.set(`Flight ${nf.code}${nf.name ? ' “' + nf.name + '”' : ''} added${this.api.isMock ? ' in this tab only (mock). Not saved to a server.' : '.'}`); this.f.retry(); this.sel.set(nf); },
      error: e => { this.busy.set(false); this.derr.set(problemText(e)); if (outsideRadius(e)) this.askReason.set(true); },
    });
  }
}

/** The server's configurable-radius warning (SITE_OUTSIDE_MISSION_AREA): the site can still be saved with a reason. */
export const outsideRadius = (e: unknown) => problemText(e).includes('SITE_OUTSIDE_MISSION_AREA');
