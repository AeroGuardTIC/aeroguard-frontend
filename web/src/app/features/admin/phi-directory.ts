import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DataApi } from '../../core/data.api';
import { problemText } from '../../core/load';
import { CreatedAccountDto } from '../../core/models';
import { Hero } from '../shared/state';
import { TempSecret } from './temp-secret';

@Component({
  selector: 'app-phi-directory',
  imports: [ReactiveFormsModule, Hero, TempSecret],
  template: `
    <app-hero title="PHI accounts" sub="SPHI: create Public Health Inspector accounts for your unit." />
    @if (api.isMock) { <p><span class="badge mock">MOCK DATA</span></p> }
    <form class="card" [formGroup]="f" (ngSubmit)="create()" novalidate>
      <h2>Create PHI account</h2>
      <label for="fn">Full name</label><input id="fn" formControlName="fullName" />
      <label for="em">Email (optional)</label><input id="em" type="email" formControlName="email" />
      @if (f.touched && f.invalid) { <p class="err" role="alert">Enter a full name and, if given, a valid email.</p> }
      @if (err()) { <p class="err" role="alert">{{ err() }}</p> }
      <p><button class="btn" type="submit">Create PHI</button></p>
    </form>
    <p class="held">PHI directory listing, reset and status changes are BLOCKED: the backend has no list/reset/status endpoint.</p>
    @if (created(); as c) { <app-temp-secret [uid]="c.publicUid" [secret]="c.temporaryPassword" [mock]="api.isMock" (closed)="created.set(null)" /> }`,
})
export class PhiDirectory {
  api = inject(DataApi); private fb = inject(FormBuilder);
  created = signal<CreatedAccountDto | null>(null); err = signal('');
  f = this.fb.nonNullable.group({ fullName: ['', Validators.required], email: ['', Validators.email] });
  create() {
    if (this.f.invalid) { this.f.markAllAsTouched(); return; }
    this.err.set(''); const v = this.f.getRawValue();
    this.api.createPhi(v.fullName, v.email).subscribe({ next: c => { this.created.set(c); this.f.reset(); }, error: e => this.err.set(problemText(e)) });
  }
}
