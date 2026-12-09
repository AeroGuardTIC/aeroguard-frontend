import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { DataApi } from '../../core/data.api';
import { AuthSplit } from './auth-split';
import { Icon } from '../shared/ui';
import { linkParams } from './link-params';

/** AUTH-SMTP: confirms the address from the verification e-mail link (#uid=…&token=…). Send a link from Profile & Security. */
@Component({
  selector: 'app-verify-email',
  imports: [RouterLink, AuthSplit, Icon],
  template: `
    <app-auth-split icon="mail" [steps]="['Prove credential', 'Verify email', 'Sign in']" [step]="done() ? 3 : 2">
      <p class="eyebrow">EMAIL VERIFICATION</p>
      <h2>Verify your Gmail</h2>
      <div class="vs"><span class="envl"><ag-icon name="mail" /></span><b>Verification link</b>
        <small>A verified Gmail address is needed for password recovery by e-mail.</small></div>
      @if (api.isMock) { <p class="badge mock">MOCK — nothing is sent; the link token "mock-token" verifies</p> }
      @if (done()) { <p class="note-box" role="status">✓ Email verified. Password recovery by e-mail is now available for this account.</p><a class="btn" routerLink="/login">Go to Sign In</a> }
      @else if (!link()) { <p class="note-box" role="status">Open the link from your verification e-mail. Signed-in users can send a new link from Profile &amp; Security.</p><a class="btn" routerLink="/login">Go to Sign In</a> }
      @else {
        <p class="sub">Account <b>{{ link()!.uid }}</b></p>
        @if (err()) { <p class="err" role="alert">{{ err() }}</p> }
        <button class="btn go" type="button" (click)="go()" [disabled]="busy()">{{ busy() ? 'Verifying…' : 'Verify email' }}</button>
      }
    </app-auth-split>`,
  styles: `.eyebrow { letter-spacing: .15em; font-size: 12px; color: var(--ag-primary-hover); font-weight: 700; margin: 0 } h2 { font-size: 30px; margin: .2rem 0; } .sub { color: var(--ag-muted); } .vs { display: grid; justify-items: center; text-align: center; gap: .3rem; margin: .5rem 0 1rem; small { color: var(--ag-muted); } } .envl { font-size: 38px; color: var(--ag-primary); background: var(--ag-primary-soft); border-radius: 18px; width: 72px; height: 72px; display: grid; place-items: center; } .go { width: 100%; justify-content: center; margin-top: .75rem; border-radius: 999px; min-height: 48px; }`,
})
export class VerifyEmail {
  api = inject(DataApi); private auth = inject(AuthService);
  readonly link = linkParams();
  busy = signal(false); done = signal(false); err = signal('');
  async go() {
    const link = this.link(); if (!link) return;
    this.busy.set(true); this.err.set('');
    try { await this.auth.confirmEmail(link.uid, link.token); this.done.set(true); }
    catch (e) { this.err.set((e as { status?: number })?.status === 429 ? 'Too many attempts. Try again later.' : 'This link is invalid or has expired. Send a new one from Profile & Security.'); }
    finally { this.busy.set(false); }
  }
}
