import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { AuthSplit } from './auth-split';
import { PasswordChecklist } from './password-checklist';
import { PW_MAX, PW_MIN, passwordPolicy, passwordPolicyError, passwordsMatch } from './password-policy';

/** D56-A1 rules live in password-policy.ts (mirrors backend PasswordRules.cs); re-exported for existing imports. */
export { PW_MAX, PW_MIN, passwordsMatch } from './password-policy';

@Component({
  selector: 'app-first-login',
  imports: [ReactiveFormsModule, RouterLink, AuthSplit, PasswordChecklist],
  template: `
    <app-auth-split icon="lock" [steps]="['Identity check', 'New password', 'Continue']" [step]="done() ? 3 : 2">
      <p class="eyebrow">ACCOUNT ONBOARDING</p>
      <h2>First Login Setup</h2>
      <p class="sub">Set your personal password before continuing to your authorized AeroGuard workspace.</p>
      @if (done()) {
        <p class="ok" role="status">✓ Password updated. Sign in again with your new password.</p>
        <a class="btn" routerLink="/login">Go to Sign In</a>
      } @else {
        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <label for="identifier">UserID</label><input id="identifier" formControlName="identifier" autocomplete="username" />
          <label for="temp">Temporary password</label><input id="temp" type="password" formControlName="temp" autocomplete="one-time-code" />
          <label for="next">New password</label><input id="next" [type]="show() ? 'text' : 'password'" formControlName="next" autocomplete="new-password" [attr.aria-describedby]="'req'" />
          <label for="confirm">Confirm new password</label><input id="confirm" [type]="show() ? 'text' : 'password'" formControlName="confirm" autocomplete="new-password" />
          <button type="button" class="rowbtn" (click)="show.set(!show())" [attr.aria-pressed]="show()">{{ show() ? 'Hide' : 'Show' }} passwords</button>
          <div class="req"><b>Password requirements</b>
            <ag-password-checklist listId="req" [password]="form.controls.next.value" [confirm]="form.controls.confirm.value" [other]="form.controls.temp.value" otherLabel="temporary password" /></div>
          @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
          <button class="btn go" type="submit" [disabled]="busy()">{{ busy() ? 'Updating…' : 'Update Password & Continue' }}</button>
        </form>
        <p class="back"><a routerLink="/login">Back to Sign In</a></p>
      }
    </app-auth-split>`,
  styles: `.eyebrow { letter-spacing: .15em; font-size: 12px; color: var(--ag-primary-hover); font-weight: 700; margin: 0 } h2 { font-size: 32px; margin: .2rem 0; } .sub { color: var(--ag-muted); }
    .req { background: var(--ag-primary-soft); border: 1px solid var(--ag-border); border-radius: 10px; padding: .6rem 1rem; margin-top: 1rem; ul { margin: .3rem 0 0; padding-left: 1.2rem; font-size: 14px; } li::marker { content: '○ '; } li.met::marker { content: '✓ '; color: var(--ag-success); } }
    .go { width: 100%; justify-content: center; margin-top: 1rem; border-radius: 999px; min-height: 52px; font-size: 17px; } .back { text-align: center; } .ok { color: var(--ag-success); font-weight: 600; }`,
})
export class FirstLogin {
  private auth = inject(AuthService);
  private fb = inject(FormBuilder);
  readonly min = PW_MIN; readonly max = PW_MAX;
  show = signal(false); busy = signal(false); done = signal(false); error = signal('');
  form = this.fb.nonNullable.group({
    identifier: ['', Validators.required], temp: ['', Validators.required],
    next: ['', [Validators.required, passwordPolicy]], confirm: ['', Validators.required],
  }, { validators: passwordsMatch });
  len = () => { const n = this.form.controls.next.value.length; return n >= PW_MIN && n <= PW_MAX; };
  /** All D56-A1 rules the browser can check (the common-password list is checked by the server). */
  policyOk = () => passwordPolicyError(this.form.controls.next.value) === null;
  match = () => !!this.form.controls.next.value && !this.form.hasError('mismatch');
  differs = () => !!this.form.controls.next.value && this.form.controls.next.value !== this.form.controls.temp.value;

  async submit() {
    this.error.set('');
    if (this.form.invalid || !this.differs()) { this.form.markAllAsTouched(); this.error.set('Check the password requirements and try again.'); return; }
    this.busy.set(true);
    try { const v = this.form.getRawValue(); await this.auth.firstLogin(v.identifier, v.temp, v.next); this.done.set(true); }
    catch (e) {
      const x = e as { status?: number; error?: { detail?: unknown } };
      // 400 = the new password broke a rule; the server checks it before looking up any account, so its reason is safe to show.
      // Every temporary-credential problem stays one generic failure (no enumeration).
      const detail = typeof x.error?.detail === 'string' ? x.error.detail : '';
      this.error.set(x.status === 429 ? 'Too many attempts. Try again later.'
        : x.status === 400 ? (detail || 'The new password does not meet the password requirements.')
        : 'Could not complete setup. Check your UserID and temporary password.');
    } finally { this.busy.set(false); }
  }
}
