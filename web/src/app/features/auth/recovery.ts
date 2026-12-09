import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { DataApi } from '../../core/data.api';
import { AuthSplit } from './auth-split';

/** AUTH-SMTP (Abi, 8 Dec 2026): PHI/SPHI e-mail self-service. The answer never reveals whether an account exists. */
@Component({
  selector: 'app-recovery',
  imports: [ReactiveFormsModule, RouterLink, AuthSplit],
  template: `
    <app-auth-split icon="key" [steps]="available() ? recoverySteps : []" [step]="sent() ? 2 : 1">
      <p class="eyebrow">SECURE ACCOUNT RECOVERY</p>
      <h2>Recover Account Access</h2>
      @if (available() === null) { <p class="sub" role="status">Checking recovery options…</p> }
      @else if (!available()) {
        <div class="note" role="status"><b>Recovery by e-mail is not available on this server.</b><br>Use the assisted recovery contacts below. This page sends nothing and does not confirm whether any account exists.</div>
      } @else if (sent()) {
        @if (api.isMock) {
          <div class="note" role="status">Recovery request simulated. No email was sent.</div>
        } @else {
          <div class="note" role="status"><b>Check your verified Gmail inbox.</b><br>If this account can be recovered by e-mail, a reset link has been sent. It expires soon and works once.</div>
        }
      } @else {
        <p class="sub">Enter your UserID or verified Gmail address. @if (!api.isMock) { Eligible PHI and SPHI accounts receive a one-time reset link at their verified address. }</p>
        @if (api.isMock) { <p class="badge mock">MOCK recovery. No email is sent.</p> }
        <form [formGroup]="f" (ngSubmit)="go()" novalidate>
          <label for="identifier">UserID or verified Gmail</label><input id="identifier" formControlName="identifier" autocomplete="username" maxlength="256" required
            [attr.aria-invalid]="f.touched && f.invalid ? true : null" [attr.aria-describedby]="f.touched && f.invalid ? 'recovery-identifier-error' : null" />
          @if (f.touched && f.invalid) { <p id="recovery-identifier-error" class="err" role="alert">Enter your UserID or Gmail address.</p> }
          @if (err()) { <p class="err" role="alert">{{ err() }}</p> }
          <button class="btn go" type="submit" [disabled]="busy()">{{ busy() ? 'Sending…' : 'Send reset link' }}</button>
        </form>
      }
      <div class="help"><h3>Need help with access?</h3><p><strong>PHI:</strong> Contact your assigned SPHI or Super Admin for identity-verified recovery.<br /><strong>SPHI:</strong> Contact Super Admin for identity-verified recovery.<br /><strong>Super Admin:</strong> Contact the authorized custodian for approved offline recovery. Never share passwords, reset links or access tokens.</p></div>
      <a class="btn back" routerLink="/login">Back to Sign In</a>
    </app-auth-split>`,
  styles: `.eyebrow { letter-spacing: .15em; font-size: 12px; color: var(--ag-primary-hover); font-weight: 700; margin: 0 } h2 { font-size: 32px; margin: .2rem 0; } .sub { color: var(--ag-muted); }
    .note { background: var(--ag-primary-soft); border: 1px solid var(--ag-border); border-radius: 10px; padding: .75rem 1rem; margin: .5rem 0; font-size: 14px; }
    .help { border: 1px solid var(--ag-border); border-radius: 10px; padding: .75rem 1rem; margin-top: .5rem; h3 { margin: 0; } p { color: var(--ag-muted); font-size: 14px; margin: .25rem 0 0; } } .back { margin-top: .5rem; }
    .go { width: 100%; justify-content: center; margin-top: 1rem; border-radius: 999px; min-height: 48px; }`,
})
export class Recovery {
  api = inject(DataApi); private auth = inject(AuthService); private fb = inject(FormBuilder);
  readonly recoverySteps = ['Identify account', 'Follow instructions', 'Sign in'];
  busy = signal(false); sent = signal(false); err = signal('');
  /** null while checking; false when the server has no e-mail delivery configured (honest deferred state). */
  available = signal<boolean | null>(null);
  constructor() { this.auth.recoveryAvailable().then(v => this.available.set(v), () => this.available.set(false)); }
  f = this.fb.nonNullable.group({ identifier: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(256)]] });
  async go() {
    if (!this.available() || this.busy() || this.sent()) return;
    if (this.f.invalid) { this.f.markAllAsTouched(); return; }
    this.busy.set(true); this.err.set('');
    try { await this.auth.requestPasswordReset(this.f.controls.identifier.value.trim()); this.sent.set(true); }
    catch (e) { this.err.set((e as { status?: number })?.status === 429 ? 'Too many attempts. Try again later.' : 'The request could not be sent. Try again later.'); }
    finally { this.busy.set(false); }
  }
}
