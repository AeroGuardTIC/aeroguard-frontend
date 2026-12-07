import { Component, computed, inject, signal } from '@angular/core';
import { tap } from 'rxjs';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DataApi } from '../../core/data.api';
import { loader, problemText } from '../../core/load';
import { CreatedAccountDto, OrgUnit } from '../../core/models';
import { ConfirmDialog, Hero, MockNote, Panel } from '../shared/ui';
import { TempSecret } from './temp-secret';

/** R7 (DEC-B2): zero units = form blocked; one = shown read-only and pre-filled; several = a select (type-ahead). */
export const singleUnit = (l: OrgUnit[] | null) => (l?.length === 1 ? l[0].code : '');

/** Super Admin: SPHI provisioning and promotion only. */
@Component({
  selector: 'app-sa-accounts',
  imports: [ReactiveFormsModule, Hero, Panel, TempSecret, ConfirmDialog, MockNote],
  styles: `.unit { margin: .6rem 0; } .lbl { display: block; font-weight: 600; font-size: 14px; }`,
  template: `
    <ag-hero eyebrow="Super Admin · SPHI management" title="SPHI Account Management" sub="Create SPHI accounts and promote existing PHIs. The permanent UserID is preserved on promotion." tag="SA account scope" link="/admin/accounts" linkLabel="Account Directory" />
    <ag-mock />
    <div class="split3">
      <ag-panel title="Create SPHI account" tag="SA action">
        <form [formGroup]="sphi" (ngSubmit)="create()" novalidate>
          <label for="fn">Full name</label><input id="fn" formControlName="fullName" />
          <label for="em">Email</label><input id="em" type="email" formControlName="email" />
          @if (units.loading()) { <p role="status">Loading organization units…</p> }
          @else if (units.error()) { <p class="note-box warn" role="alert">The organization unit list could not be loaded ({{ units.error() }}). A unit must be chosen from the list.
            <button class="btn" type="button" (click)="units.retry()">Retry</button></p> }
          @else if (units.data(); as l) {
            @if (l.length === 0) { <p class="note-box warn" role="alert">No organization unit is configured; contact the system maintainer.</p> }
            @else if (l.length === 1) { <p class="unit"><span class="lbl">Organization unit</span> <b>{{ l[0].code }}</b> — {{ l[0].name }}</p> }
            @else { <label for="ou">Organization unit</label>
              <select id="ou" formControlName="unit"><option value="">Choose a unit…</option>@for (u of l; track u.code) { <option [value]="u.code">{{ u.code }} — {{ u.name }}</option> }</select> }
          }
          @if (sphi.touched && sphi.invalid) { <p class="err" role="alert">All fields are required; enter a valid email.</p> }
          @if (err()) { <p class="err" role="alert">{{ err() }}</p> }
          <p><button class="btn" type="submit" [disabled]="!unitsReady()">Create SPHI</button></p>
        </form>
      </ag-panel>
      <ag-panel title="Promote PHI to SPHI" tag="Protected action">
        <form [formGroup]="promo" (ngSubmit)="ask.set(promo.valid)" novalidate>
          <label for="uid">UserID (permanent, unchanged by promotion)</label><input id="uid" formControlName="uid" />
          <label for="rs">Reason</label><input id="rs" formControlName="reason" />
          @if (promo.touched && promo.invalid) { <p class="err" role="alert">UserID and reason are required.</p> }
          @if (ok()) { <p class="pill" role="status">{{ ok() }}</p> }
          <p><button class="btn" type="submit">Promote…</button></p>
        </form>
      </ag-panel>
      <ag-panel title="Boundaries"><p>Super Admin is restricted to account administration. Group reassignment, transfers and custody actions are HELD.</p></ag-panel>
    </div>
    <ag-confirm [open]="ask()" title="Promote to SPHI?" [message]="'Promote ' + promo.controls.uid.value + ' to SPHI. The UserID does not change.'" confirmLabel="Promote" (confirmed)="promote()" (cancelled)="ask.set(false)" />
    @if (created(); as c) { <app-temp-secret [uid]="c.publicUid" [secret]="c.temporaryPassword" [mock]="api.isMock" (closed)="created.set(null)" /> }`,
})
export class SaAccounts {
  api = inject(DataApi); private fb = inject(FormBuilder);
  created = signal<CreatedAccountDto | null>(null); err = signal(''); ok = signal(''); ask = signal(false);
  sphi = this.fb.nonNullable.group({ fullName: ['', Validators.required], email: ['', [Validators.required, Validators.email]], unit: ['', Validators.required] });
  /** No free-text fallback (DEC-B2 chose selection over free text): if the list fails, Create stays disabled until Retry succeeds. */
  units = loader(() => this.api.orgUnits().pipe(tap(l => this.sphi.controls.unit.setValue(singleUnit(l)))));
  /** Fail-closed: stale data from an earlier load does not count while a reload is running or has failed. */
  unitsReady = computed(() => !this.units.loading() && !this.units.error() && !!this.units.data()?.length);
  promo = this.fb.nonNullable.group({ uid: ['', Validators.required], reason: ['', Validators.required] });
  create() {
    if (!this.unitsReady()) return;
    if (this.sphi.invalid) { this.sphi.markAllAsTouched(); return; }
    this.err.set(''); const v = this.sphi.getRawValue();
    this.api.createSphi(v.fullName, v.email, v.unit).subscribe({ next: c => { this.created.set(c); this.sphi.reset({ unit: singleUnit(this.units.data()) }); }, error: e => this.err.set(problemText(e)) });
  }
  promote() {
    this.ask.set(false);
    if (this.promo.invalid) { this.promo.markAllAsTouched(); return; }
    this.ok.set(''); this.err.set(''); const v = this.promo.getRawValue();
    this.api.promote(v.uid, v.reason).subscribe({ next: a => this.ok.set(`${a.publicUid} is now ${a.roleKey}.`), error: e => this.err.set(problemText(e)) });
  }
}
