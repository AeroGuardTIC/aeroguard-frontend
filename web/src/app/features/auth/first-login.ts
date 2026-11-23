import { Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { AuthSplit } from './auth-split';

/** Backend PasswordRules (BE-1): 15-128 characters. */
export const PW_MIN = 15;
export const PW_MAX = 128;
export const passwordsMatch = (g: AbstractControl): ValidationErrors | null =>
  g.get('next')?.value === g.get('confirm')?.value ? null : { mismatch: true };

@Component({
  selector: 'app-first-login',
  imports: [ReactiveFormsModule, RouterLink, AuthSplit],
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
          <div class="req" id="req"><b>Password requirements</b>
            <ul><li [class.met]="len()">{{ min }}–{{ max }} characters</li><li [class.met]="match()">New and confirmation entries match</li><li [class.met]="differs()">Different from the temporary credential</li></ul></div>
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
    next: ['', [Validators.required, Validators.minLength(PW_MIN), Validators.maxLength(PW_MAX)]], confirm: ['', Validators.required],
  }, { validators: passwordsMatch });
  len = () => { const n = this.form.controls.next.value.length; return n >= PW_MIN && n <= PW_MAX; };
  match = () => !!this.form.controls.next.value && !this.form.hasError('mismatch');
  differs = () => !!this.form.controls.next.value && this.form.controls.next.value !== this.form.controls.temp.value;

  async submit() {
    this.error.set('');
    if (this.form.invalid || !this.differs()) { this.form.markAllAsTouched(); this.error.set('Check the password requirements and try again.'); return; }
    this.busy.set(true);
    try { const v = this.form.getRawValue(); await this.auth.firstLogin(v.identifier, v.temp, v.next); this.done.set(true); }
    catch (e) {
      const s = (e as { status?: number })?.status;
      // Backend returns one generic failure for every temporary-credential problem (no enumeration).
      this.error.set(s === 429 ? 'Too many attempts. Try again later.' : s === 400 ? 'The new password does not meet the policy.' : 'Could not complete setup. Check your UserID and temporary password.');
    } finally { this.busy.set(false); }
  }
}
