import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import { problemText } from '../../core/load';
import { ROLE_LABEL } from '../../core/models';
import { GMAIL } from '../auth/change-password-dialog';
import { PasswordChecklist } from '../auth/password-checklist';
import { PW_MAX, PW_MIN, passwordPolicy, passwordPolicyError, passwordsMatch } from '../auth/password-policy';
import { RoleIdentity } from './role-identity';
import { Hero, Icon, Panel } from './ui';

/** Profile & security. Identity comes from the signed-in session; the password change goes to POST /auth/password. */
@Component({
  selector: 'app-profile',
  imports: [ReactiveFormsModule, Hero, Panel, Icon, RoleIdentity, PasswordChecklist],
  template: `
    <ag-hero eyebrow="Account · Privacy & access" title="My Profile & Security" sub="Your permanent UserID stays the same across any authorized role change." [tag]="role() + ' profile'" />
    <div class="two">
      <ag-panel title="Personal information" tag="Identity from authorized session">
        @if (auth.emailVerificationRequired() && !auth.user()?.emailVerified) {
          <p class="err" role="alert">Verify your Gmail address to continue. Until it is verified, only this page, sign-out and the verification link work.</p>
        }
        @if (auth.role(); as r) { <ag-role-identity class="band" [role]="r" size="lg" [name]="auth.user()?.displayName ?? ''" [label]="label()" /> }
        <!-- Each fact once: the role is in the band above; UserID and status here. -->
        <dl class="facts">
          <div><dt>UserID (permanent)</dt><dd class="mono">{{ auth.user()?.uid }}</dd></div>
          @if (status()) { <div><dt>Account status</dt><dd><span class="pill" [class.bad]="status() !== 'Active'">{{ status() }}</span></dd></div> }
        </dl>
        @if (auth.user()?.email; as mail) {
          <div class="verify"><span>Gmail <b class="mono">{{ mail }}</b> <span class="pill">{{ auth.user()?.emailVerified ? 'Verified' : 'Not verified' }}</span></span>
            @if (!auth.user()?.emailVerified) {
              @if (emailRecovery()) {
                <button class="btn outline" type="button" (click)="sendVerification()" [disabled]="vBusy()"><ag-icon name="mail" /> {{ vBusy() ? 'Sending…' : 'Send verification link' }}</button>
                @if (vMsg()) { <p class="note-box" role="status">{{ vMsg() }}</p> }
                <small>A verified Gmail is needed for password recovery by e-mail (PHI and SPHI).</small>
              }
              <!-- F-plan #8: a mistyped, still-unverified address is corrected by the account itself (current password re-proof). -->
              <details class="fix"><summary>Wrong address? Correct it</summary>
                <form [formGroup]="ef" (ngSubmit)="correctEmail()" novalidate>
                  <div class="fld"><label for="ecur">Current password</label><input id="ecur" type="password" formControlName="cur" autocomplete="current-password" /></div>
                  <div class="fld"><label for="egm">Correct Gmail address</label><input id="egm" type="email" formControlName="gmail" autocomplete="email" placeholder="name@gmail.com" /></div>
                  @if (eErr()) { <p class="err" role="alert">{{ eErr() }}</p> }
                  <div><button class="btn outline" type="submit" [disabled]="eBusy()">{{ eBusy() ? 'Saving…' : 'Save address' }}</button></div>
                </form>
              </details>
              @if (eInfo()) { <p class="note-box" role="status">{{ eInfo() }}</p> }
            } @else {
              <!-- F4 (M16): a verified address changes only after the new mailbox confirms it; until then the current one stays in use. -->
              @if (auth.user()?.pendingEmail; as pending) {
                <p class="note-box" role="status">Change requested to <b class="mono">{{ pending }}</b>. Open the link sent there within 30 minutes. Until then <b>{{ mail }}</b> stays in use.</p>
              }
              @if (emailRecovery()) {
                <details class="fix"><summary class="btn outline" [attr.aria-disabled]="cBusy() || null"><ag-icon name="mail" /> Change email address</summary>
                  <form [formGroup]="cf" (ngSubmit)="requestChange()" novalidate>
                    <div class="fld"><label for="ccur">Current password</label><input id="ccur" type="password" formControlName="cur" autocomplete="current-password" /></div>
                    <div class="fld"><label for="cgm">New Gmail address</label><input id="cgm" type="email" formControlName="gmail" autocomplete="email" placeholder="name@gmail.com" /></div>
                    @if (cErr()) { <p class="err" role="alert">{{ cErr() }}</p> }
                    <div><button class="btn outline" type="submit" [disabled]="cBusy()">{{ cBusy() ? 'Sending…' : 'Send confirmation link' }}</button></div>
                  </form>
                </details>
                <small>Confirming the new address signs this account out everywhere.</small>
              }
            }
          </div>
        } @else {
          <!-- I-F4: an account without any address adds one here (current password re-proof); it stays unverified until its link. -->
          <div class="verify"><span>Gmail <span class="pill">Not set</span></span>
            <form [formGroup]="ef" (ngSubmit)="correctEmail()" novalidate>
              <div class="fld"><label for="ecur">Current password</label><input id="ecur" type="password" formControlName="cur" autocomplete="current-password" /></div>
              <div class="fld"><label for="egm">Gmail address</label><input id="egm" type="email" formControlName="gmail" autocomplete="email" placeholder="name@gmail.com" /></div>
              @if (eErr()) { <p class="err" role="alert">{{ eErr() }}</p> }
              <div><button class="btn outline" type="submit" [disabled]="eBusy()">{{ eBusy() ? 'Saving…' : 'Save address' }}</button></div>
            </form>
            @if (eInfo()) { <p class="note-box" role="status">{{ eInfo() }}</p> }
          </div>
        }
        <p class="note-box"><ag-icon name="info" /><span>Name changes are not available in this build.</span></p>
      </ag-panel>
      <ag-panel title="Password & security" tag="Protected" tone="blue">
        <form [formGroup]="f" (ngSubmit)="submit()" novalidate>
          <div class="fld"><label for="cur">Current password</label><input id="cur" [type]="show() ? 'text' : 'password'" formControlName="cur" autocomplete="current-password" /></div>
          <div class="fld"><label for="nw">New password</label><input id="nw" [type]="show() ? 'text' : 'password'" formControlName="next" autocomplete="new-password" aria-describedby="pw-req" />
            <ag-password-checklist listId="pw-req" [password]="f.controls.next.value" [confirm]="f.controls.confirm.value" [other]="f.controls.cur.value" otherLabel="current password" />
            <p class="hint">Never share credentials or tokens.</p></div>
          <div class="fld"><label for="cf">Confirm new password</label><input id="cf" [type]="show() ? 'text' : 'password'" formControlName="confirm" autocomplete="new-password" /></div>
          <button type="button" class="rowbtn eye" (click)="show.set(!show())" [attr.aria-pressed]="show()"><ag-icon [name]="show() ? 'eyeOff' : 'eye'" />{{ show() ? 'Hide' : 'Show' }} passwords</button>
          @if (err()) { <p class="err" role="alert">{{ err() }}</p> }
          @if (info()) { <p class="note-box" role="status">{{ info() }}</p> }
          <div class="submit"><button class="btn" type="submit" [disabled]="busy()"><ag-icon name="key" /> {{ busy() ? 'Updating…' : 'Update password' }}</button></div>
        </form>
      </ag-panel>
    </div>
    <ag-panel title="Privacy & data access"><ul class="privacy">
      <li><span class="tile-ico"><ag-icon name="shield" /></span><span><b>Role-aware access</b><small>You can open only the resources your role and grants allow.</small></span></li>
      <li><span class="tile-ico"><ag-icon name="fileLock" /></span><span><b>Private evidence</b><small>Images and reports require authorized access; storage paths are never exposed.</small></span></li>
      <li><span class="tile-ico"><ag-icon name="support" /></span><span><b>Need assistance?</b><small>Contact your supervisor or Super Admin.</small></span></li>
    </ul></ag-panel>`,
  styles: `.verify { display: grid; gap: .4rem; margin: .6rem 0; small { color: var(--ag-muted); } } .fix summary { cursor: pointer; min-height: 36px; display: flex; align-items: center; } .fix summary.btn { display: inline-flex; list-style: none; width: fit-content; user-select: none; } .fix summary.btn::-webkit-details-marker { display: none; } .fix summary.btn[aria-disabled='true'] { opacity: .55; cursor: not-allowed; pointer-events: none; } .fix form { margin-top: .5rem; } /* Final Profile & Security refinement (25 Nov): compact band, each fact once, natural card heights, form rhythm, icons. */
    .two { display: grid; gap: var(--ag-s-4); grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; @media (max-width: 1199px) { grid-template-columns: 1fr; } } /* Sessions panel removed (Abi, 24 Nov); Sign out stays in the account menu */
    .band { display: flex; margin: 0 0 .9rem; }
    .facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: .75rem 1.25rem; margin: 0 0 .9rem; padding: 0 .1rem;
      div { display: grid; gap: .2rem; align-content: start; min-width: 0; } dt { color: var(--ag-muted); font-size: 13px; } dd { margin: 0; font-weight: 600; overflow-wrap: anywhere; } }
    .mono { font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace; font-size: 15px; font-weight: 500; font-variant-numeric: tabular-nums; letter-spacing: .02em; }
    .note-box { margin: 0; }
    form { display: grid; gap: .9rem; } .fld { display: grid; gap: .3rem; label { margin: 0; } }
    .hint { margin: .1rem 0 0; font-size: 13px; color: var(--ag-muted); line-height: 1.45; }
    .eye { justify-self: start; display: inline-flex; align-items: center; gap: .4rem; min-height: 36px; margin: -.2rem 0 0 -.55rem; ag-icon { font-size: 17px; } }
    .err, form > .note-box { margin: 0; }
    .submit { display: flex; padding-top: .9rem; border-top: 1px solid var(--ag-line); @media (max-width: 560px) { .btn { width: 100%; justify-content: center; } } }
    .privacy { list-style: none; margin: 0; padding: 0; display: grid; gap: 1rem 1.5rem; grid-template-columns: repeat(3, minmax(0, 1fr)); @media (max-width: 900px) { grid-template-columns: 1fr; }
      li { display: flex; gap: .75rem; align-items: flex-start; min-width: 0; } .tile-ico { width: 34px; height: 34px; font-size: 17px; }
      b { display: block; font-size: 14px; } small { display: block; margin-top: .15rem; color: var(--ag-muted); font-size: 13px; line-height: 1.45; } }`,
})
export class Profile {
  auth = inject(AuthService); private fb = inject(FormBuilder); min = PW_MIN; max = PW_MAX;
  role = computed(() => this.auth.role() ?? '');
  label = computed(() => (this.auth.role() ? ROLE_LABEL[this.auth.role()!] : ''));
  /** Account status from the signed-in session (ACTIVE → Active); nothing is shown if the session did not include it. */
  status = computed(() => { const v = this.auth.user()?.accountStatus; return v ? v.charAt(0) + v.slice(1).toLowerCase().replace(/_/g, ' ') : ''; });
  show = signal(false); err = signal(''); info = signal('');
  f = this.fb.nonNullable.group({ cur: ['', Validators.required], next: ['', [Validators.required, passwordPolicy]], confirm: ['', Validators.required] }, { validators: passwordsMatch });
  busy = signal(false);
  vBusy = signal(false); vMsg = signal('');
  ef = this.fb.nonNullable.group({ cur: ['', Validators.required], gmail: ['', [Validators.required, Validators.pattern(GMAIL)]] });
  eBusy = signal(false); eErr = signal(''); eInfo = signal('');
  async correctEmail() {
    this.eErr.set(''); this.eInfo.set('');
    if (this.ef.invalid) { this.ef.markAllAsTouched(); this.eErr.set(this.ef.controls.cur.value ? 'Enter a valid Gmail address (name@gmail.com).' : 'Fill in every field.'); return; }
    const v = this.ef.getRawValue(); this.eBusy.set(true);
    try { await this.auth.correctEmail(v.cur, v.gmail.trim()); this.ef.reset(); this.vMsg.set(''); this.eInfo.set('Address saved. It is not verified yet.'); }
    catch (e) { this.eErr.set(problemText(e)); }
    finally { this.eBusy.set(false); }
  }
  cf = this.fb.nonNullable.group({ cur: ['', Validators.required], gmail: ['', [Validators.required, Validators.pattern(GMAIL)]] });
  cBusy = signal(false); cErr = signal('');
  async requestChange() {
    this.cErr.set('');
    if (this.cf.invalid) { this.cf.markAllAsTouched(); this.cErr.set(this.cf.controls.cur.value ? 'Enter a valid Gmail address (name@gmail.com).' : 'Fill in every field.'); return; }
    const v = this.cf.getRawValue(); this.cBusy.set(true);
    try { await this.auth.requestEmailChange(v.cur, v.gmail.trim()); this.cf.reset(); }
    catch (e) { this.cErr.set((e as { status?: number })?.status === 429 ? 'Too many attempts. Try again later.' : problemText(e)); }
    finally { this.cBusy.set(false); }
  }
  emailRecovery = signal(false);
  constructor() { this.auth.recoveryAvailable().then(v => this.emailRecovery.set(v), () => undefined); }
  async sendVerification() {
    this.vBusy.set(true); this.vMsg.set('');
    try { await this.auth.sendEmailVerification(); this.vMsg.set('Verification link sent. Open it from your Gmail inbox within 30 minutes.'); }
    catch (e) {
      const x = e as { status?: number; error?: { detail?: unknown } };
      this.vMsg.set(x.status === 409 && typeof x.error?.detail === 'string' ? x.error.detail : x.status === 429 ? 'Too many attempts. Try again later.' : 'The verification link could not be sent.');
    } finally { this.vBusy.set(false); }
  }
  async submit() {
    this.err.set(''); this.info.set('');
    const v0 = this.f.getRawValue();
    if (this.f.invalid || v0.next === v0.cur) {
      this.f.markAllAsTouched();
      this.err.set(!v0.cur || !v0.next || !v0.confirm ? 'Fill in every field.'
        : passwordPolicyError(v0.next) ?? (this.f.hasError('mismatch') ? 'New password and confirmation do not match.' : 'The new password must differ from the current one.'));
      return;
    }
    const v = this.f.getRawValue(); this.busy.set(true);
    try {
      await this.auth.changeOwnPassword(v.cur, v.next);
      this.f.reset(); this.info.set('Password changed. Other signed-in sessions of this account have ended.');
    } catch (e) { this.err.set(problemText(e)); }
    finally { this.busy.set(false); }
  }
}
