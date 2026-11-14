import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { DataApi } from '../../core/data.api';
import { problemText } from '../../core/load';
import { AuthSplit } from './auth-split';

/** SPHI activation. No verified backend endpoint: real mode shows BLOCKED; the mock adapter only simulates the form flow. */
@Component({
  selector: 'app-activate',
  imports: [ReactiveFormsModule, RouterLink, AuthSplit],
  template: `
    <app-auth-split icon="shield" [steps]="['Prove temporary credential', 'Gmail verification', 'Sign in']" [step]="done() ? 2 : 1">
      <p class="eyebrow">SPHI ACCOUNT ACTIVATION</p>
      <h2>Activate your account</h2>
      <p class="sub">Prove your one-time credential, then provide the Gmail address you will sign in with.</p>
      @if (api.isMock) { <p class="badge mock">MOCK — simulated only, nothing is sent</p> }
      @if (done()) {
        <p class="note-box" role="status">✓ Activation simulated. Next you would verify your Gmail address.</p>
        <a class="btn" routerLink="/verify-email">Continue to email verification</a>
      } @else {
        <form [formGroup]="f" (ngSubmit)="go()" novalidate>
          <label for="uid">UserID</label><input id="uid" formControlName="uid" autocomplete="username" />
          <label for="tp">Temporary password</label><input id="tp" type="password" formControlName="tp" autocomplete="one-time-code" />
          <label for="gm">Gmail address</label><input id="gm" type="email" formControlName="gm" autocomplete="email" />
          @if (f.touched && f.invalid) { <p class="err" role="alert">Enter your UserID, temporary password and a Gmail address.</p> }
          @if (err()) { <p class="err" role="alert">{{ err() }}</p> }
          <button class="btn go" type="submit" [disabled]="busy()">{{ busy() ? 'Checking…' : 'Activate account' }}</button>
        </form>
        <p class="back"><a routerLink="/login">Back to Sign In</a></p>
      }
    </app-auth-split>`,
  styles: `.eyebrow { letter-spacing: .15em; font-size: 12px; color: var(--ag-primary-hover); font-weight: 700; margin: 0 } h2 { font-size: 30px; margin: .2rem 0; } .sub { color: var(--ag-muted); } .go { width: 100%; justify-content: center; margin-top: 1rem; border-radius: 999px; min-height: 52px; } .back { text-align: center; }`,
})
export class Activate {
  api = inject(DataApi); private auth = inject(AuthService); private fb = inject(FormBuilder);
  busy = signal(false); done = signal(false); err = signal('');
  f = this.fb.nonNullable.group({ uid: ['', Validators.required], tp: ['', Validators.required], gm: ['', [Validators.required, Validators.email]] });
  async go() {
    if (this.f.invalid) { this.f.markAllAsTouched(); return; }
    this.busy.set(true); this.err.set('');
    try { const v = this.f.getRawValue(); await this.auth.activateSphi(v.uid, v.tp, v.gm); this.done.set(true); }
    catch (e) { this.err.set((e as { status?: number })?.status === 501 ? 'BLOCKED: SPHI activation has no backend endpoint yet.' : 'Could not activate. Check your details.'); }
    finally { this.busy.set(false); }
  }
}
