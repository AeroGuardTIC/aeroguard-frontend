import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { NotificationsService } from '../core/notifications';
import { ROLE_LABEL, Role } from '../core/models';
import { Icon } from '../features/shared/ui';
import { ChangePasswordDialog } from '../features/auth/change-password-dialog';

export interface NavItem { label: string; link: string; icon: string; roles: Role[]; section: 'MAIN' | 'ADMINISTRATION' | 'ACCOUNT' }
/** Role-aware navigation. SA sees account administration only; mission/evidence/AI screens never appear for SA. */
export const NAV: NavItem[] = [
  { label: 'Account Home', link: '/admin', icon: 'dashboard', roles: ['SA'], section: 'ADMINISTRATION' },
  { label: 'Accounts', link: '/admin/accounts', icon: 'users', roles: ['SA'], section: 'ADMINISTRATION' },
  { label: 'SPHI Management', link: '/admin/sphi', icon: 'user', roles: ['SA'], section: 'ADMINISTRATION' },
  { label: 'Account Audit', link: '/admin/audit', icon: 'reports', roles: ['SA'], section: 'ADMINISTRATION' },
  { label: 'Dashboard', link: '/dashboard', icon: 'dashboard', roles: ['SPHI', 'PHI'], section: 'MAIN' },
  { label: 'PHI Directory', link: '/sphi/phis', icon: 'users', roles: ['SPHI'], section: 'MAIN' },
  { label: 'Work Center', link: '/sphi/work-center', icon: 'list', roles: ['SPHI'], section: 'MAIN' },
  { label: 'Missions', link: '/missions', icon: 'missions', roles: ['SPHI', 'PHI'], section: 'MAIN' },
  { label: 'Flights', link: '/flights', icon: 'flights', roles: ['SPHI', 'PHI'], section: 'MAIN' },
  { label: 'Evidence', link: '/evidence', icon: 'evidence', roles: ['SPHI', 'PHI'], section: 'MAIN' },
  { label: 'AI Analysis', link: '/analysis', icon: 'ai', roles: ['SPHI', 'PHI'], section: 'MAIN' },
  { label: 'Human Review', link: '/review', icon: 'review', roles: ['SPHI', 'PHI'], section: 'MAIN' },
  { label: 'Reports', link: '/reports', icon: 'reports', roles: ['SPHI', 'PHI'], section: 'MAIN' },
  { label: 'Analytics', link: '/analytics', icon: 'analytics', roles: ['SPHI', 'PHI'], section: 'MAIN' },
  { label: 'Notifications', link: '/notifications', icon: 'bell', roles: ['SA', 'SPHI', 'PHI'], section: 'ACCOUNT' },
  { label: 'Profile & Security', link: '/profile', icon: 'user', roles: ['SA', 'SPHI', 'PHI'], section: 'ACCOUNT' },
];
export const navFor = (role: Role | null) => NAV.filter(n => !!role && n.roles.includes(role));
/** Which sidebar item owns a URL (flight-scoped screens belong to Evidence / AI / Review, not Flights). */
export function navActive(link: string, url: string): boolean {
  const u = url.split('?')[0];
  const flightScoped = /^\/flights\/[^/]+\/(media|upload|analysis|review)$/.exec(u)?.[1];
  const missionFlights = /^\/missions\/[^/]+\/flights$/.test(u);
  if (link === '/flights') return u === '/flights' || missionFlights;
  if (link === '/evidence') return u === '/evidence' || flightScoped === 'media' || flightScoped === 'upload';
  if (link === '/analysis') return u === '/analysis' || flightScoped === 'analysis';
  if (link === '/review') return u === '/review' || flightScoped === 'review';
  if (link === '/missions') return u.startsWith('/missions') && !missionFlights;
  if (link === '/admin') return u === '/admin';
  return u === link || u.startsWith(link + '/');
}
export const initials = (s: string) => s.split(/[\s-]+/).filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase() || '?';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, Icon, ChangePasswordDialog],
  template: `
    <a class="skip" href="#main">Skip to content</a>
    <div class="app" [class.rail]="rail()">
      <aside class="side" [class.open]="open()" aria-label="Primary">
        <div class="brand"><span class="logo"><ag-icon name="drone" /></span><span><b>AeroGuard<sup>™</sup></b></span>
          <button class="rail-btn" type="button" (click)="toggleRail()" [attr.aria-expanded]="!rail()" [attr.aria-label]="rail() ? 'Expand navigation' : 'Collapse navigation'" [attr.title]="rail() ? 'Expand navigation' : 'Collapse navigation'"><ag-icon name="chevron" [style.rotate]="rail() ? '-90deg' : '90deg'" /></button></div>
        <nav>
          @for (sec of sections(); track sec.name) {
            <p class="sec">{{ sec.name }}</p>
            @for (n of sec.items; track n.link) {
              <a [routerLink]="n.link" [class.active]="isActive(n.link)" [attr.aria-current]="isActive(n.link) ? 'page' : null" [attr.title]="rail() ? n.label : null" (click)="open.set(false)"><ag-icon [name]="n.icon" />{{ n.label }}
                @if (n.link === '/notifications' && unread() > 0) { <span class="count" [attr.aria-label]="unread() + ' unread'">{{ unread() }}</span> }</a>
            }
          }
        </nav>
        <div class="foot"><span class="mq"><ag-icon name="drone" /></span><p>DRONE · AI · PUBLIC HEALTH</p><small>Frontend build · v0.1</small></div>
      </aside>
      @if (open()) { <button class="scrim" type="button" aria-label="Close navigation" (click)="open.set(false)"></button> }
      <div class="main">
        <header class="top">
          <button class="menu" type="button" (click)="open.set(!open())" [attr.aria-expanded]="open()" aria-label="Toggle navigation"><ag-icon name="list" /></button>
          <div class="ttl"><h1>{{ title() }}</h1><nav class="crumbs" aria-label="Breadcrumb">@for (c of crumbs(); track $index) { <span>{{ c }}</span> }</nav></div>
          @if (role() !== 'SA') { <form class="search" role="search" (submit)="$event.preventDefault(); find(q.value)"><ag-icon name="search" /><label class="sr-only" for="gs">Search missions</label><input id="gs" #q placeholder="Search missions…" /></form> }
          <a routerLink="/notifications" class="bell" aria-label="Notifications"><ag-icon name="bell" />@if (unread() > 0) { <i class="dot"></i> }</a>
          <span class="dt"><ag-icon name="calendar" />{{ now() }}</span>
          <div class="usr"><button type="button" class="chip" (click)="menu.set(!menu())" [attr.aria-expanded]="menu()" aria-haspopup="menu" [attr.aria-label]="'Account menu for ' + user()?.displayName + ', ' + label()">
            <span class="avatar" aria-hidden="true">{{ ini() }}</span><span class="nm"><b>{{ user()?.displayName }}</b><small>{{ label() }}</small></span><ag-icon name="chevron" /></button>
            @if (menu()) { <div class="drop" role="menu"><a role="menuitem" routerLink="/profile" (click)="menu.set(false)">Profile & Security</a><button role="menuitem" type="button" (click)="logout()">Sign out</button></div> }</div>
        </header>
        <!-- No page mounts while a temporary password is in use: its API calls would only be refused. -->
        <main id="main" tabindex="-1">@if (mustChange()) { <ag-change-password /> } @else { <router-outlet /> }</main>
      </div>
    </div>`,
  styles: `
    .skip { position: absolute; left: -999px; } .skip:focus { left: 8px; top: 8px; z-index: 60; background: #fff; padding: .5rem; }
    .app { display: grid; grid-template-columns: 260px 1fr; min-height: 100vh; } .main { min-width: 0; }
    .side { background: #0a3d28 linear-gradient(180deg, #0b4a30, #06311f 70%); color: #fff; padding: 1rem .8rem; display: flex; flex-direction: column; position: sticky; top: 0; height: 100vh; overflow-y: auto; }
    .brand { display: flex; gap: .6rem; align-items: center; margin: 0 .3rem 1rem; b { font-size: 22px; display: block; line-height: 1.1; } small { color: var(--ag-lime); font-size: 14px; font-weight: 600; } }
    .logo { font-size: 32px; display: inline-flex; } .sec { font-size: 11px; letter-spacing: .15em; color: #cfe6d8; margin: 1rem .6rem .3rem; }
    nav a { display: flex; align-items: center; gap: .75rem; color: #fff; text-decoration: none; padding: .6rem .8rem; border-radius: 10px; font-weight: 500; font-size: 15px; transition: background-color var(--ag-t-fast) ease, box-shadow var(--ag-t-fast) ease; } nav a:active { transform: scale(var(--ag-press-nav)); } .side a:focus-visible, .side button:focus-visible { outline-color: #fff; }
    @media (hover: hover) and (pointer: fine) { nav a:hover { background: rgb(255 255 255 / 10%); } } nav a.active { background: linear-gradient(90deg, #1f9d52, #26b45f); font-weight: 700; box-shadow: inset 3px 0 0 rgb(255 255 255 / 55%), 0 2px 8px rgb(0 0 0 / 25%); }
    .count { margin-left: auto; background: #26b45f; border-radius: 999px; padding: 0 .5rem; font-size: 12px; font-weight: 700; }
    .foot { margin-top: auto; text-align: center; padding-top: 1rem; p { font-size: 11px; letter-spacing: .12em; margin: .4rem 0 0; color: #d7eadf; } small { color: #b9d4c4; font-size: 11px; } } .mq { font-size: 44px; opacity: .85; display: inline-flex; }
    .top { display: flex; align-items: center; gap: 1rem; padding: .6rem 1.5rem; background: #fff; border-bottom: 1px solid var(--ag-line); box-shadow: 0 4px 14px rgb(16 56 38 / 4%); position: sticky; top: 0; z-index: 20; flex-wrap: nowrap; }
    .ttl { flex: 1; min-width: 160px; h1 { font-size: 22px; line-height: 1.2; } } .crumbs { font-size: 13px; color: var(--ag-primary-hover); span + span::before { content: ' › '; color: var(--ag-muted); } }
    .search { position: relative; display: flex; align-items: center; flex: 0 1 320px; min-width: 180px; height: 42px; border: 1px solid var(--ag-border-input); border-radius: 12px; background: #fff; transition: border-color var(--ag-t-fast) var(--ag-ease-out), box-shadow var(--ag-t-fast) var(--ag-ease-out);
      > ag-icon { position: absolute; left: .8rem; font-size: 18px; color: var(--ag-muted); pointer-events: none; display: inline-flex; transition: color var(--ag-t-fast) ease; }
      input { border: 0; box-shadow: none; border-radius: inherit; background: transparent; width: 100%; height: 100%; min-height: 0; padding: 0 .9rem 0 2.55rem; font-size: 14.5px; }
      input::placeholder { color: #66746b; opacity: 1; }
      /* one ring only: the wrapper shows it, the inner input must not draw its own */
      input:focus, input:focus-visible { outline: none; box-shadow: none; }
      &:focus-within { border-color: var(--ag-primary); box-shadow: 0 0 0 3px rgb(22 125 82 / 22%); > ag-icon { color: var(--ag-primary); } } }
    @media (hover: hover) and (pointer: fine) { .search:hover:not(:focus-within) { border-color: #4f6157; } }
    .bell { position: relative; font-size: 22px; color: var(--ag-text); display: inline-flex; } .dot { position: absolute; top: -2px; right: -2px; width: 9px; height: 9px; background: #e5352b; border-radius: 50%; }
    .dt { display: inline-flex; gap: .4rem; align-items: center; font-size: 13px; font-weight: 600; white-space: nowrap; }
    .usr { position: relative; } .chip { display: flex; align-items: center; gap: .6rem; border: 0; background: none; cursor: pointer; font: inherit; color: inherit; min-height: 44px; border-radius: 12px; padding: 0 .4rem; transition: background-color var(--ag-t-fast) ease; } @media (hover: hover) and (pointer: fine) { .chip:hover { background: var(--ag-primary-soft); } }
    .avatar { background: linear-gradient(145deg, #2faa63, var(--ag-primary)); color: #fff; border-radius: 50%; width: 42px; height: 42px; display: grid; place-items: center; font-size: 13px; font-weight: 700; }
    .nm { display: grid; text-align: left; line-height: 1.2; b { white-space: nowrap; } small { color: var(--ag-muted); font-size: 12px; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } }
    .drop { position: absolute; right: 0; top: 110%; background: #fff; border: 1px solid var(--ag-border); border-radius: 10px; box-shadow: var(--ag-shadow); min-width: 190px; display: grid; z-index: 30; a, button { padding: .7rem 1rem; text-align: left; background: none; border: 0; font: inherit; color: var(--ag-text); text-decoration: none; cursor: pointer; } a:hover, button:hover { background: var(--ag-primary-soft); } }
    main { padding: 1.25rem 1.5rem; display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; align-content: start; min-width: 0; } .menu, .scrim { display: none; }
    .menu { background: #fff; border: 1px solid var(--ag-border-input); border-radius: 10px; min-height: 44px; min-width: 44px; font-size: 20px; cursor: pointer; align-items: center; justify-content: center; }
    @media (max-width: 1399px) { .dt { display: none; } }
    /* short viewports (e.g. 200% browser zoom): a tall sticky header would cover a quarter of the screen, so let it scroll away */
    @media (max-height: 560px) { .top { position: static; } }
    /* Icon rail: tablets always, desktop when the user collapses it. One container query serves both, keyed on the sidebar's own width. */
    .side { container-type: inline-size; }
    @container (max-width: 120px) {
      .brand { flex-direction: column; gap: .7rem; } .rail-btn { margin-left: 0; }
      .brand span:last-of-type, .sec, .foot p, .foot small, .count { display: none; }
      nav a { justify-content: center; font-size: 0; gap: 0; padding: .7rem 0; ag-icon { font-size: 22px; } } }
    @media (min-width: 1200px) {
      .rail-btn { display: inline-grid; }
      .app.rail { grid-template-columns: 76px 1fr; } .app.rail .side { padding: 1rem .4rem; } }
    @media (max-width: 1199px) and (min-width: 768px) {
      .app { grid-template-columns: 76px 1fr; } .side { padding: 1rem .4rem; } .dt, .nm small { display: none; } }
    @media (max-width: 767px) {
      .app { grid-template-columns: 1fr; } .menu { display: inline-flex; }
      .side { position: fixed; inset: 0 auto 0 0; width: 270px; z-index: 40; transform: translateX(-100%); transition: transform .2s; } .side.open { transform: none; }
      .scrim { display: block; position: fixed; inset: 0; z-index: 35; background: rgb(0 0 0 / 40%); border: 0; }
      .top { padding: .6rem 1rem; gap: .5rem; flex-wrap: wrap; } .ttl { min-width: 0; h1 { font-size: 19px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } } .crumbs { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .chip { padding: 0 .15rem; gap: .3rem; } .search { order: 9; flex: 1 0 100%; width: 100%; } .dt, .nm { display: none; } main { padding: 1rem; } }`,
})
export class Shell {
  private auth = inject(AuthService);
  private router = inject(Router);
  private notes = inject(NotificationsService);
  open = signal(false); menu = signal(false); unread = this.notes.unread; url = signal("");
  /** Desktop sidebar collapsed to icons; kept while the app is open, not stored (the prod bundle check bans browser storage). */
  rail = signal(false);
  toggleRail() { this.rail.update(v => !v); }
  isActive = (link: string) => navActive(link, this.url());
  title = signal('AeroGuard'); crumbs = signal<string[]>([]);
  now = signal(this.stamp());
  user = this.auth.user; role = this.auth.role; mustChange = this.auth.mustChangePassword;
  ini = computed(() => initials(this.user()?.displayName ?? ''));
  label = computed(() => (this.role() ? ROLE_LABEL[this.role()!] : ''));
  sections = computed(() => {
    const items = navFor(this.role());
    return (['MAIN', 'ADMINISTRATION', 'ACCOUNT'] as const).map(name => ({ name, items: items.filter(i => i.section === name) })).filter(s => s.items.length);
  });
  constructor() {
    const sync = () => { let r = this.router.routerState.snapshot.root; while (r.firstChild) r = r.firstChild; const d = r.data; this.title.set(d['t'] ?? 'AeroGuard'); this.crumbs.set(['AeroGuard', ...((d['c'] as string[]) ?? [d['t'] ?? ''])].filter(Boolean)); };
    this.url.set(this.router.url); this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(e => { this.url.set((e as NavigationEnd).urlAfterRedirects); sync(); }); sync();
    const id = setInterval(() => this.now.set(this.stamp()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
  }
  private stamp() { return new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  find(q: string) { this.router.navigate(['/missions'], { queryParams: q.trim() ? { q: q.trim() } : {} }); }
  logout() { this.menu.set(false); this.auth.logout(); }
}
