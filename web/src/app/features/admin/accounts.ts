import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DataApi } from '../../core/data.api';
import { problemText } from '../../core/load';
import { CreatedAccountDto } from '../../core/models';
import { ConfirmDialog, Hero, MockNote, Panel } from '../shared/ui';
import { TempSecret } from './temp-secret';

/** Super Admin: SPHI provisioning and promotion only. */
@Component({
  selector: 'app-sa-accounts',
  imports: [ReactiveFormsModule, Hero, Panel, TempSecret, ConfirmDialog, MockNote],
  template: `
    <ag-hero eyebrow="Super Admin · SPHI management" title="SPHI Account Management" sub="Create SPHI accounts and promote existing PHIs. The permanent UserID is preserved on promotion." tag="SA account scope" link="/admin/accounts" linkLabel="Account Directory" />
    <ag-mock />
    <div class="split3">
      <ag-panel title="Create SPHI account" tag="SA action">
        <form [formGroup]="sphi" (ngSubmit)="create()" novalidate>
          <label for="fn">Full name</label><input id="fn" formControlName="fullName" />
          <label for="em">Email</label><input id="em" type="email" formControlName="email" />
          <label for="ou">Organization unit code</label><input id="ou" formControlName="unit" />
          @if (sphi.touched && sphi.invalid) { <p class="err" role="alert">All fields are required; enter a valid email.</p> }
          @if (err()) { <p class="err" role="alert">{{ err() }}</p> }
          <p><button class="btn" type="submit">Create SPHI</button></p>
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
  promo = this.fb.nonNullable.group({ uid: ['', Validators.required], reason: ['', Validators.required] });
  create() {
    if (this.sphi.invalid) { this.sphi.markAllAsTouched(); return; }
    this.err.set(''); const v = this.sphi.getRawValue();
    this.api.createSphi(v.fullName, v.email, v.unit).subscribe({ next: c => { this.created.set(c); this.sphi.reset(); }, error: e => this.err.set(problemText(e)) });
  }
  promote() {
    this.ask.set(false);
    if (this.promo.invalid) { this.promo.markAllAsTouched(); return; }
    this.ok.set(''); this.err.set(''); const v = this.promo.getRawValue();
    this.api.promote(v.uid, v.reason).subscribe({ next: a => this.ok.set(`${a.publicUid} is now ${a.roleKey}.`), error: e => this.err.set(problemText(e)) });
  }
}
