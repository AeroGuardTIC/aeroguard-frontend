import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthSplit } from './auth-split';

/** BLOCKED: the backend has no self-service recovery endpoint (AuthController: login/refresh/logout/first-login/me only). */
@Component({
  selector: 'app-recovery',
  imports: [RouterLink, AuthSplit],
  template: `
    <app-auth-split icon="key" [steps]="['Identify account', 'Follow instructions', 'Sign in']" [step]="1">
      <p class="eyebrow">SECURE ACCOUNT RECOVERY</p>
      <h2>Recover Account Access</h2>
      <p class="sub">Use the approved recovery process without exposing private account status.</p>
      <div class="note" role="status"><b>Self-service recovery is not available yet.</b><br>No recovery endpoint exists in the backend. This page sends nothing and does not confirm whether any account exists.</div>
      <div class="help"><h3>Need help with access?</h3><p>Your designated account administrator can assist through the approved reset process. Do not share passwords, OTPs, recovery codes or access tokens.</p></div>
      <a class="btn back" routerLink="/login">Back to Sign In</a>
    </app-auth-split>`,
  styles: `.eyebrow { letter-spacing: .15em; font-size: 12px; color: var(--ag-primary-hover); font-weight: 700; margin: 0 } h2 { font-size: 32px; margin: .2rem 0; } .sub { color: var(--ag-muted); }
    .note { background: var(--ag-primary-soft); border: 1px solid var(--ag-border); border-radius: 10px; padding: .75rem 1rem; margin: 1rem 0; font-size: 14px; }
    .help { border: 1px solid var(--ag-border); border-radius: 10px; padding: .75rem 1rem; p { color: var(--ag-muted); font-size: 14px; margin: .25rem 0 0; } } .back { margin-top: 1.25rem; }`,
})
export class Recovery {}
