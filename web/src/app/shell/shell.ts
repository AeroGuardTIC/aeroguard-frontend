import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { ROLE_LABEL, Role } from '../core/models';

interface NavItem { label: string; link: string; roles: Role[] }
const NAV: NavItem[] = [
  { label: 'Account Admin', link: '/admin', roles: ['SA'] },
  { label: 'Account Audit', link: '/audit', roles: ['SA'] },
  { label: 'Dashboard', link: '/dashboard', roles: ['SPHI', 'PHI'] },
  { label: 'PHI Accounts', link: '/sphi/phis', roles: ['SPHI'] },
  { label: 'Missions', link: '/missions', roles: ['SPHI', 'PHI'] },
  { label: 'Evidence', link: '/evidence', roles: ['SPHI', 'PHI'] },
  { label: 'AI Analysis', link: '/analysis', roles: ['SPHI', 'PHI'] },
  { label: 'Human Review', link: '/review', roles: ['SPHI', 'PHI'] },
  { label: 'Reports', link: '/reports', roles: ['SPHI', 'PHI'] },
  { label: 'Analytics', link: '/analytics', roles: ['SPHI', 'PHI'] },
  { label: 'Notifications', link: '/notifications', roles: ['SA', 'SPHI', 'PHI'] },
  { label: 'Profile & Security', link: '/profile', roles: ['SA', 'SPHI', 'PHI'] },
];

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <a class="skip" href="#main">Skip to content</a>
    <div class="app">
      <aside class="side" [class.open]="open()" aria-label="Primary">
        <div class="brand">AeroGuard<sup>™</sup><small>Phase 2</small></div>
        <nav>
          @for (n of items(); track n.link) {
            <a [routerLink]="n.link" routerLinkActive="active" [attr.aria-label]="n.label" (click)="open.set(false)">{{ n.label }}</a>
          }
        </nav>
        <p class="foot">DRONE · AI · PUBLIC HEALTH</p>
      </aside>
      <div class="main">
        <header class="top">
          <button class="menu btn outline" type="button" (click)="open.set(!open())" [attr.aria-expanded]="open()" aria-label="Toggle navigation">☰</button>
          <strong class="grow">AeroGuard</strong>
          <a routerLink="/notifications" class="bell" aria-label="Notifications">🔔</a>
          <div class="who"><span class="avatar" aria-hidden="true">{{ role() }}</span><span><b>{{ user()?.uid }}</b><small>{{ label() }}</small></span></div>
          <button class="btn outline" type="button" (click)="logout()">Sign out</button>
        </header>
        <main id="main" tabindex="-1"><router-outlet /></main>
      </div>
    </div>`,
  styles: `
    .skip { position: absolute; left: -999px; } .skip:focus { left: 8px; top: 8px; z-index: 50; background: #fff; padding: .5rem; }
    .app { display: grid; grid-template-columns: 260px 1fr; min-height: 100vh; }
    .side { background: linear-gradient(180deg, var(--ag-sidebar), var(--ag-sidebar-dark)); color: #fff; padding: 1.25rem .9rem; display: flex; flex-direction: column; }
    .brand { font-size: 24px; font-weight: 700; margin-bottom: 1.5rem; small { display: block; color: var(--ag-lime); font-size: 15px; } }
    nav { display: grid; gap: .25rem; } nav a { color: #fff; text-decoration: none; padding: .65rem .8rem; border-radius: 10px; font-weight: 500; }
    nav a:hover { background: rgb(255 255 255 / 10%); } nav a.active { background: #22a855; font-weight: 700; }
    .foot { margin-top: auto; font-size: 12px; letter-spacing: .1em; opacity: .8; }
    .top { display: flex; align-items: center; gap: 1rem; padding: .6rem 1.5rem; background: #fff; border-bottom: 1px solid var(--ag-border); } .grow { flex: 1; font-size: 18px; }
    .menu { display: none; padding: 0 .8rem; } .bell { text-decoration: none; font-size: 20px; }
    .who { display: flex; gap: .6rem; align-items: center; span:last-child { display: grid; line-height: 1.2; } small { color: var(--ag-muted); font-size: 12px; max-width: 200px; } }
    .avatar { background: var(--ag-primary); color: #fff; border-radius: 50%; width: 40px; height: 40px; display: grid; place-items: center; font-size: 11px; font-weight: 700; }
    main { padding: 1.5rem; display: grid; gap: 1rem; align-content: start; }
    @media (max-width: 1199px) and (min-width: 768px) { .app { grid-template-columns: 200px 1fr; } }
    @media (max-width: 767px) {
      .app { grid-template-columns: 1fr; } .menu { display: inline-flex; }
      .side { position: fixed; inset: 0 30% 0 0; z-index: 40; transform: translateX(-100%); transition: transform .2s; } .side.open { transform: none; }
      .who small { display: none; } main { padding: 1rem; } }`,
})
export class Shell {
  private auth = inject(AuthService);
  open = signal(false);
  user = this.auth.user; role = this.auth.role;
  items = computed(() => NAV.filter(n => this.auth.role() && n.roles.includes(this.auth.role()!)));
  label = computed(() => (this.role() ? ROLE_LABEL[this.role()!] : ''));
  logout() { this.auth.logout(); }
}
