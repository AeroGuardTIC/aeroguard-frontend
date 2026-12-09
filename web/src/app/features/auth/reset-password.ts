import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { AuthSplit } from './auth-split';
import { PasswordChecklist } from './password-checklist';
import { passwordPolicy, passwordsMatch } from './password-policy';
import { linkParams } from './link-params';

/** AUTH-SMTP: completes a reset from the one-time e-mail link (#uid=…&token=…). */
@Component({
  selector: 'app-reset-password',
  imports: [ReactiveFormsModule, RouterLink, AuthSplit, PasswordChecklist],
  template: `
    <app-auth-split icon="key" [steps]="['Identify account', 'New password', 'Sign in']" [step]="done() ? 3 : 2">
      <p class="eyebrow">SECURE ACCOUNT RECOVERY</p>
      <h2>Choose a New Password</h2>
      @if (!link()) {
        <p class="err" role="alert">This page needs the reset link from your e-mail. Request a new link if it has expired.</p>
        <a class="btn" routerLink="/recovery">Request a reset link</a>
      } @else if (done()) {
        <p class="ok" role="status">✓ Password reset. Every earlier session was signed out. Sign in with your new password.</p>
        <a class="btn" routerLink="/login">Go to Sign In</a>
      } @else {
        <p class="sub">Account <b>{{ link()!.uid }}</b>. The link works once and expires soon.</p>
        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <label for="next">New password</label><input id="next" [type]="show() ? 'text' : 'password'" formControlName="next" autocomplete="new-password" aria-describedby="req" />
          <label for="confirm">Confirm new password</label><input id="confirm" [type]="show() ? 'text' : 'password'" formControlName="confirm" autocomplete="new-password" />
          <button type="button" class="rowbtn" (click)="show.set(!show())" [attr.aria-pressed]="show()">{{ show() ? 'Hide' : 'Show' }} passwords</button>
          <div class="req"><b>Password requirements</b>
            <ag-password-checklist listId="req" [password]="form.controls.next.value" [confirm]="form.controls.confirm.value" /></div>
          @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
          <button class="btn go" type="submit" [disabled]="busy()">{{ busy() ? 'Saving…' : 'Reset password' }}</button>
        </form>
        <p class="back"><a routerLink="/recovery">Request a new link</a></p>
      }
    </app-auth-split>`,
  styles: `.eyebrow { letter-spacing: .15em; font-size: 12px; color: var(--ag-primary-hover); font-weight: 700; margin: 0 } h2 { font-size: 32px; margin: .2rem 0; } .sub { color: var(--ag-muted); }
    .req { background: var(--ag-primary-soft); border: 1px solid var(--ag-border); border-radius: 10px; padding: .6rem 1rem; margin-top: 1rem; }
    .go { width: 100%; justify-content: center; margin-top: 1rem; border-radius: 999px; min-height: 52px; font-size: 17px; } .back { text-align: center; } .ok { color: var(--ag-success); font-weight: 600; }`,
})
export class ResetPassword {
  private auth = inject(AuthService); private fb = inject(FormBuilder);
  readonly link = linkParams();
  show = signal(false); busy = signal(false); done = signal(false); error = signal('');
  form = this.fb.nonNullable.group({ next: ['', [Validators.required, passwordPolicy]], confirm: ['', Validators.required] }, { validators: passwordsMatch });

  async submit() {
    this.error.set('');
    const link = this.link();
    if (!link || this.form.invalid) { this.form.markAllAsTouched(); this.error.set('Check the password requirements and try again.'); return; }
    this.busy.set(true);
    try { await this.auth.resetPassword(link.uid, link.token, this.form.controls.next.value); this.done.set(true); }
    catch (e) {
      const x = e as { status?: number; error?: { detail?: unknown } };
      const detail = typeof x.error?.detail === 'string' ? x.error.detail : '';
      this.error.set(x.status === 429 ? 'Too many attempts. Try again later.' : x.status === 400 ? (detail || 'The password was not accepted.') : 'Could not reset the password. Try again later.');
    } finally { this.busy.set(false); }
  }
}
