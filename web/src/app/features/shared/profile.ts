import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import { problemText } from '../../core/load';
import { ROLE_LABEL } from '../../core/models';
import { PW_MAX, PW_MIN, passwordsMatch } from '../auth/first-login';
import { initials } from '../../shell/shell';
import { Hero, Icon, Panel } from './ui';

/** Profile & security. Identity comes from the signed-in session; the password change goes to POST /auth/password. */
@Component({
  selector: 'app-profile',
  imports: [ReactiveFormsModule, Hero, Panel, Icon],
  template: `
    <ag-hero eyebrow="Account · Privacy & access" title="My Profile & Security" sub="Your permanent UserID stays the same across any authorized role change." [tag]="role() + ' profile'" />
    <div class="split3">
      <ag-panel title="Personal information" tag="Identity from authorized session">
        <div class="id"><span class="av" aria-hidden="true">{{ ini() }}</span><span><b>{{ auth.user()?.displayName }}</b><br><small>{{ label() }}</small><br><span class="pill">ACTIVE</span> <span class="pill info">UID: {{ auth.user()?.uid }}</span></span></div>
        <dl><dt>Account UID (permanent)</dt><dd>{{ auth.user()?.uid }}</dd><dt>Role</dt><dd>{{ label() }}</dd></dl>
        <p class="note-box"><ag-icon name="info" /><span>Name and email changes are not available in this build.</span></p>
      </ag-panel>
      <ag-panel title="Password & security" tag="Protected" tone="blue">
        <form [formGroup]="f" (ngSubmit)="submit()" novalidate>
          <label for="cur">Current password</label><input id="cur" [type]="show() ? 'text' : 'password'" formControlName="cur" autocomplete="current-password" />
          <label for="nw">New password</label><input id="nw" [type]="show() ? 'text' : 'password'" formControlName="next" autocomplete="new-password" />
          <label for="cf">Confirm new password</label><input id="cf" [type]="show() ? 'text' : 'password'" formControlName="confirm" autocomplete="new-password" />
          <button type="button" class="rowbtn" (click)="show.set(!show())" [attr.aria-pressed]="show()">{{ show() ? 'Hide' : 'Show' }} passwords</button>
          <p class="hint">{{ min }}–{{ max }} characters. Never share credentials or tokens.</p>
          @if (err()) { <p class="err" role="alert">{{ err() }}</p> }
          @if (info()) { <p class="note-box" role="status">{{ info() }}</p> }
          <p><button class="btn" type="submit" [disabled]="busy()"><ag-icon name="key" /> {{ busy() ? 'Updating…' : 'Update password' }}</button></p>
        </form>
      </ag-panel>
      <ag-panel title="Sessions & preferences" tag="Sign-in activity">
        <div class="list-rows"><div><span class="tile-ico"><ag-icon name="shield" /></span><span><b>Current browser session</b><small>Active on this device. Tokens are kept in memory only.</small></span></div></div>
        <p><button class="btn outline" type="button" (click)="auth.logout()"><ag-icon name="logout" /> Sign out</button></p>
      </ag-panel>
    </div>
    <ag-panel title="Privacy & data access"><div class="split3"><span><b>Role-aware access</b><br><small>You can open only the resources your role and grants allow.</small></span><span><b>Private evidence</b><br><small>Images and reports require authorized access; storage paths are never exposed.</small></span><span><b>Need assistance?</b><br><small>Contact your supervisor or Super Admin.</small></span></div></ag-panel>`,
  styles: `.id { display: flex; gap: 1rem; align-items: center; margin-bottom: 1rem; } .av { background: linear-gradient(145deg, #2faa63, var(--ag-primary)); color: #fff; border-radius: 16px; width: 72px; height: 72px; display: grid; place-items: center; font-size: 24px; font-weight: 700; }
    dl { display: grid; grid-template-columns: 1fr 1.4fr; gap: .4rem 1rem; } dt { color: var(--ag-muted); font-size: 13px; } dd { margin: 0; font-weight: 600; } .hint { font-size: 12px; color: var(--ag-muted); }`,
})
export class Profile {
  auth = inject(AuthService); private fb = inject(FormBuilder); min = PW_MIN; max = PW_MAX;
  role = computed(() => this.auth.role() ?? '');
  label = computed(() => (this.auth.role() ? ROLE_LABEL[this.auth.role()!] : ''));
  ini = computed(() => initials(this.auth.user()?.displayName ?? ''));
  show = signal(false); err = signal(''); info = signal('');
  f = this.fb.nonNullable.group({ cur: ['', Validators.required], next: ['', [Validators.required, Validators.minLength(PW_MIN), Validators.maxLength(PW_MAX)]], confirm: ['', Validators.required] }, { validators: passwordsMatch });
  busy = signal(false);
  async submit() {
    this.err.set(''); this.info.set('');
    if (this.f.invalid) { this.f.markAllAsTouched(); this.err.set(this.f.hasError('mismatch') ? 'New password and confirmation do not match.' : `Use ${PW_MIN}–${PW_MAX} characters and fill every field.`); return; }
    const v = this.f.getRawValue(); this.busy.set(true);
    try {
      await this.auth.changeOwnPassword(v.cur, v.next);
      this.f.reset(); this.info.set('Password changed. Other signed-in sessions of this account have ended.');
    } catch (e) { this.err.set(problemText(e)); }
    finally { this.busy.set(false); }
  }
}
