import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DataApi } from '../../core/data.api';
import { problemText } from '../../core/load';
import { CreatedAccountDto } from '../../core/models';
import { Hero } from '../shared/state';
import { TempSecret } from './temp-secret';

/** Super Admin: accounts only (no mission/evidence/AI data). Backend has no account-list endpoint, so no directory is shown. */
@Component({
  selector: 'app-sa-accounts',
  imports: [ReactiveFormsModule, Hero, TempSecret],
  template: `
    <app-hero title="Account Administration" sub="Super Admin: create SPHI accounts and promote existing PHIs. Mission, evidence and AI data are not available to this role." />
    @if (api.isMock) { <p><span class="badge mock">MOCK DATA</span></p> }
    <div class="grid cols-2">
      <form class="card" [formGroup]="sphi" (ngSubmit)="create()" novalidate>
        <h2>Create SPHI account</h2>
        <label for="fn">Full name</label><input id="fn" formControlName="fullName" />
        <label for="em">Email</label><input id="em" type="email" formControlName="email" />
        <label for="ou">Organization unit code</label><input id="ou" formControlName="unit" />
        @if (sphi.touched && sphi.invalid) { <p class="err" role="alert">All fields are required; enter a valid email.</p> }
        @if (err()) { <p class="err" role="alert">{{ err() }}</p> }
        <p><button class="btn" type="submit">Create SPHI</button></p>
      </form>
      <form class="card" [formGroup]="promo" (ngSubmit)="promote()" novalidate>
        <h2>Promote PHI to SPHI</h2>
        <label for="uid">UserID (permanent, unchanged by promotion)</label><input id="uid" formControlName="uid" />
        <label for="rs">Reason</label><input id="rs" formControlName="reason" />
        @if (ok()) { <p class="badge" role="status">{{ ok() }}</p> }
        <p><button class="btn" type="submit">Promote</button></p>
      </form>
    </div>
    <p class="held">Account directory, disable/reset and account audit are BLOCKED: the backend exposes only create, promote and read-one account endpoints.</p>
    @if (created(); as c) { <app-temp-secret [uid]="c.publicUid" [secret]="c.temporaryPassword" [mock]="api.isMock" (closed)="created.set(null)" /> }`,
})
export class SaAccounts {
  api = inject(DataApi); private fb = inject(FormBuilder);
  created = signal<CreatedAccountDto | null>(null); err = signal(''); ok = signal('');
  sphi = this.fb.nonNullable.group({ fullName: ['', Validators.required], email: ['', [Validators.required, Validators.email]], unit: ['', Validators.required] });
  promo = this.fb.nonNullable.group({ uid: ['', Validators.required], reason: ['', Validators.required] });
  create() {
    if (this.sphi.invalid) { this.sphi.markAllAsTouched(); return; }
    this.err.set(''); const v = this.sphi.getRawValue();
    this.api.createSphi(v.fullName, v.email, v.unit).subscribe({ next: c => { this.created.set(c); this.sphi.reset(); }, error: e => this.err.set(problemText(e)) });
  }
  promote() {
    if (this.promo.invalid) { this.promo.markAllAsTouched(); return; }
    this.ok.set(''); this.err.set(''); const v = this.promo.getRawValue();
    this.api.promote(v.uid, v.reason).subscribe({ next: a => this.ok.set(`${a.publicUid} is now ${a.roleKey}.`), error: e => this.err.set(problemText(e)) });
  }
}
