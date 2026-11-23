import { AfterViewInit, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import { PW_MAX, PW_MIN, passwordsMatch } from './first-login';

/** Same rules as the backend (PasswordRules.cs D56, GmailRules.cs); the server re-checks everything, including the common-password list. */
export const PW_MIN_DISTINCT = 4;
export const GMAIL = /^[A-Za-z0-9][A-Za-z0-9.+_-]*@gmail\.com$/i;
export const distinctChars = (s: string) => new Set(s.split('')).size;

/**
 * Shown in place of every screen while the account still has its temporary password (Abi, 2026-11-17).
 * It cannot be dismissed: Esc is blocked and the only ways out are a successful change or signing out.
 * The backend enforces the same rule (PASSWORD_CHANGE_REQUIRED), so this is the UX, not the security boundary.
 */
@Component({
  selector: 'ag-change-password',
  imports: [ReactiveFormsModule],
  template: `
    <dialog #dlg aria-labelledby="cp-t" aria-describedby="cp-d" (cancel)="$event.preventDefault()">
      <h2 id="cp-t">Set your password and Gmail</h2>
      <p id="cp-d">You signed in with a temporary password. Choose your own password and add your Gmail address to continue.</p>
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <label for="cp-current">Temporary password</label>
        <input id="cp-current" type="password" formControlName="current" autocomplete="current-password" />
        <label for="cp-next">New password</label>
        <input id="cp-next" [type]="show() ? 'text' : 'password'" formControlName="next" autocomplete="new-password" aria-describedby="cp-req" />
        <label for="cp-confirm">Confirm new password</label>
        <input id="cp-confirm" [type]="show() ? 'text' : 'password'" formControlName="confirm" autocomplete="new-password" />
        <button type="button" class="rowbtn" (click)="show.set(!show())" [attr.aria-pressed]="show()">{{ show() ? 'Hide' : 'Show' }} passwords</button>
        <ul class="req" id="cp-req" aria-label="Password requirements">
          <li [class.met]="len()">{{ min }} to {{ max }} characters</li>
          <li [class.met]="distinct()">At least {{ minDistinct }} different characters</li>
          <li [class.met]="match()">New password and confirmation match</li>
          <li [class.met]="differs()">Different from the temporary password</li>
          <li class="info">Not a common password (checked when you continue)</li>
        </ul>
        <label for="cp-gmail">Gmail address</label>
        <input id="cp-gmail" type="email" formControlName="email" autocomplete="email" placeholder="name@gmail.com" aria-describedby="cp-gmail-note"
          [attr.aria-invalid]="gmailBad()" />
        <small id="cp-gmail-note" class="note">Saved to your account. You keep signing in with your UserID until the address is verified.</small>
        @if (gmailBad()) { <p class="err" role="alert">Enter a valid Gmail address (name@gmail.com).</p> }
        @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
        <p class="acts">
          <button class="btn outline" type="button" (click)="auth.logout()">Sign out</button>
          <button class="btn" type="submit" [disabled]="busy()">{{ busy() ? 'Saving…' : 'Save & continue' }}</button>
        </p>
      </form>
    </dialog>`,
  styles: `
    form { display: grid; gap: .35rem; min-width: min(420px, 78vw); } h2 { margin: 0 0 .25rem; } #cp-d { color: var(--ag-muted); margin: 0 0 .75rem; }
    .req { margin: .25rem 0 .5rem; padding-left: 1.2rem; font-size: 14px; color: var(--ag-muted); li.met { color: var(--ag-success); } }
    .note { color: var(--ag-muted); font-size: 13px; }
    .acts { display: flex; gap: .6rem; justify-content: flex-end; margin: .75rem 0 0; }`,
})
export class ChangePasswordDialog implements AfterViewInit {
  protected auth = inject(AuthService);
  private fb = inject(FormBuilder);
  private dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  readonly min = PW_MIN; readonly max = PW_MAX; readonly minDistinct = PW_MIN_DISTINCT;
  show = signal(false); busy = signal(false); error = signal('');
  form = this.fb.nonNullable.group({
    current: ['', Validators.required],
    next: ['', [Validators.required, Validators.minLength(PW_MIN), Validators.maxLength(PW_MAX)]],
    confirm: ['', Validators.required],
    email: [this.auth.user()?.email ?? '', [Validators.required, Validators.pattern(GMAIL)]],
  }, { validators: passwordsMatch });
  private next = () => this.form.controls.next.value;
  len = () => this.next().length >= PW_MIN && this.next().length <= PW_MAX;
  distinct = () => distinctChars(this.next()) >= PW_MIN_DISTINCT;
  match = () => !!this.next() && !this.form.hasError('mismatch');
  differs = () => !!this.next() && this.next() !== this.form.controls.current.value;
  /** Shown once the field was touched or holds a value (a prefilled non-Gmail address is flagged at once). */
  gmailBad = () => { const c = this.form.controls.email; return c.invalid && (c.touched || !!c.value); };

  ngAfterViewInit() {
    const d = this.dlg().nativeElement;
    if (!d.open) (d.showModal ? d.showModal() : d.setAttribute('open', '')); // jsdom has no showModal
  }

  async submit() {
    this.error.set('');
    const passwordOk = !!this.form.controls.current.value && this.len() && this.distinct() && this.match() && this.differs();
    if (!passwordOk || this.form.controls.email.invalid) {
      this.form.markAllAsTouched(); // the Gmail field shows its own message, so only a password problem needs the alert
      if (!passwordOk) this.error.set('Check the password requirements and try again.');
      return;
    }
    this.busy.set(true);
    try {
      const v = this.form.getRawValue();
      await this.auth.changePassword(v.current, v.next, v.email.trim()); // the new session has no restriction, so the shell swaps this dialog for the page
    } catch (e) {
      const x = e as { status?: number; error?: { detail?: string } };
      this.error.set(
        x.status === 400 || x.status === 409 ? x.error?.detail ?? 'The details were not accepted.'
        : x.status === 429 ? 'Too many attempts. Try again later.'
        : x.status === 401 ? 'Your session has ended. Sign out and sign in again.'
        : 'Could not save. Try again later.');
    } finally { this.busy.set(false); }
  }
}
