import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { DataApi } from '../../core/data.api';
import { AuthSplit } from './auth-split';
import { Icon } from '../shared/ui';

/** Email verification challenge. No verified backend endpoint: BLOCKED in real mode, simulated by the mock adapter. */
@Component({
  selector: 'app-verify-email',
  imports: [ReactiveFormsModule, RouterLink, AuthSplit, Icon],
  template: `
    <app-auth-split icon="mail" [steps]="['Prove credential', 'Verify email', 'Sign in']" [step]="done() ? 3 : 2">
      <p class="eyebrow">EMAIL VERIFICATION</p>
      <h2>Verify your Gmail</h2>
      <p class="sub">Complete the verification step required for your authorized account.</p>
      <div class="vs"><span class="envl"><ag-icon name="mail" /></span><b>Check your registered Gmail</b><small>Follow the account-verification instructions received through your approved email channel.</small>
        <div class="stat"><b>Verification status</b><span class="pill warn">Pending / unverified</span><small>Do not continue as a fully activated user until the backend confirms verification.</small></div></div>
      @if (api.isMock) { <p class="badge mock">MOCK — use code 123456; nothing is sent</p> }
      @if (done()) { <p class="note-box" role="status">✓ Email verified (simulated). Sign in again with your normal credentials.</p><a class="btn" routerLink="/login">Go to Sign In</a> }
      @else {
        <form [formGroup]="f" (ngSubmit)="go()" novalidate>
          <label for="code">Verification code</label><input id="code" inputmode="numeric" maxlength="6" formControlName="code" autocomplete="one-time-code" />
          @if (f.touched && f.invalid) { <p class="err" role="alert">Enter the 6-digit code.</p> }
          @if (err()) { <p class="err" role="alert">{{ err() }}</p> }
          <button class="btn go" type="submit" [disabled]="busy()">{{ busy() ? 'Verifying…' : 'Verify email' }}</button>
          <button class="btn outline go" type="button" (click)="resend()" [disabled]="cool() > 0">{{ cool() > 0 ? 'Resend in ' + cool() + 's' : 'Resend code' }}</button>
        </form>
        @if (sent()) { <p class="note-box info" role="status">{{ api.isMock ? 'Resend simulated.' : '' }}</p> }
      }
    </app-auth-split>`,
  styles: `.eyebrow { letter-spacing: .15em; font-size: 12px; color: var(--ag-primary-hover); font-weight: 700; margin: 0 } h2 { font-size: 30px; margin: .2rem 0; } .sub { color: var(--ag-muted); } .vs { display: grid; justify-items: center; text-align: center; gap: .3rem; margin: .5rem 0 1rem; small { color: var(--ag-muted); } } .envl { font-size: 38px; color: var(--ag-primary); background: var(--ag-primary-soft); border-radius: 18px; width: 72px; height: 72px; display: grid; place-items: center; } .stat { width: 100%; text-align: left; border: 1px solid var(--ag-border); border-radius: 10px; padding: .7rem 1rem; display: grid; gap: .3rem; margin-top: .6rem; } .go { width: 100%; justify-content: center; margin-top: .75rem; border-radius: 999px; min-height: 48px; }`,
})
export class VerifyEmail {
  api = inject(DataApi); private auth = inject(AuthService); private fb = inject(FormBuilder);
  busy = signal(false); done = signal(false); err = signal(''); cool = signal(0); sent = signal(false);
  f = this.fb.nonNullable.group({ code: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]] });
  async go() {
    if (this.f.invalid) { this.f.markAllAsTouched(); return; }
    this.busy.set(true); this.err.set('');
    try { await this.auth.verifyEmail(this.f.controls.code.value); this.done.set(true); }
    catch (e) { this.err.set((e as { status?: number })?.status === 501 ? 'BLOCKED: email verification has no backend endpoint yet.' : 'That code is not valid or has expired.'); }
    finally { this.busy.set(false); }
  }
  resend() { this.sent.set(true); this.cool.set(30); const t = setInterval(() => { this.cool.update(c => c - 1); if (this.cool() <= 0) clearInterval(t); }, 1000); }
}
