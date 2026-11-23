import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthSplit } from './auth-split';

@Component({
  selector: 'app-session-expired',
  imports: [RouterLink, AuthSplit],
  template: `
    <app-auth-split icon="lock">
      <p class="eyebrow">SESSION</p>
      <h2>Your session has ended</h2>
      <p class="sub">For your security you were signed out. Protected data is no longer shown. Sign in again to continue.</p>
      <a class="btn go" routerLink="/login">Sign in again</a>
    </app-auth-split>`,
  styles: `.eyebrow { letter-spacing: .15em; font-size: 12px; color: var(--ag-primary-hover); font-weight: 700; margin: 0 } h2 { font-size: 30px; margin: .2rem 0; } .sub { color: var(--ag-muted); } .go { margin-top: 1rem; }`,
})
export class SessionExpired {}
