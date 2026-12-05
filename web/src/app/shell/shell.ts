import { Component, DestroyRef, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { NotificationsService } from '../core/notifications';
import { ROLE_LABEL, Role } from '../core/models';
import { slNow } from '../core/format-time';
import { Tip } from '../features/shared/tip';
import { Icon } from '../features/shared/ui';
import { ChangePasswordDialog } from '../features/auth/change-password-dialog';
import { RoleIdentity } from '../features/shared/role-identity';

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
  imports: [RouterOutlet, RouterLink, Icon, Tip, ChangePasswordDialog, RoleIdentity],
  // R1: Angular adds and removes this document listener with the shell, so nothing leaks.
  host: { '(document:click)': 'outside($event)' },
  template: `
    <a class="skip" href="#main">Skip to content</a>
    <div class="app" [class.rail]="rail()">
      <aside class="side" [class.open]="open()" aria-label="Primary">
        <div class="brand"><span class="logo"><img src="assets/brand/ag-mark-dark.png" alt="" width="52" height="28" /></span><span><b>AeroGuard</b></span>
          <button class="rail-btn" type="button" (click)="toggleRail()" [attr.aria-expanded]="!rail()" [attr.aria-label]="rail() ? 'Expand navigation' : 'Collapse navigation'" [agTip]="rail() ? 'Expand navigation' : 'Collapse navigation'" agTipSide="right"><ag-icon name="chevron" [style.rotate]="rail() ? '-90deg' : '90deg'" /></button></div>
        <nav>
          @for (sec of sections(); track sec.name) {
            <p class="sec">{{ sec.name }}</p>
            @for (n of sec.items; track n.link) {
              <a [routerLink]="n.link" [class.active]="isActive(n.link)" [attr.aria-current]="isActive(n.link) ? 'page' : null" [agTip]="rail() ? n.label : null" agTipSide="right" (click)="open.set(false)"><ag-icon [name]="n.icon" />{{ n.label }}
                @if (n.link === '/notifications' && unread() > 0) { <span class="count" [attr.aria-label]="unread() + ' unread'">{{ unread() }}</span> }</a>
            }
          }
        </nav>
        <div class="foot"><span class="mq"><img src="assets/brand/ag-mark-dark.png" alt="" width="56" height="30" /></span><p>DRONE · AI · PUBLIC HEALTH</p><small>Frontend build · v0.1</small></div>
      </aside>
      @if (open()) { <button class="scrim" type="button" aria-label="Close navigation" (click)="open.set(false)"></button> }
      <div class="main">
        <header class="top">
          <button class="menu" type="button" (click)="open.set(!open())" [attr.aria-expanded]="open()" aria-label="Toggle navigation"><ag-icon name="list" /></button>
          <div class="ttl"><h1>{{ title() }}</h1><nav class="crumbs" aria-label="Breadcrumb">@for (c of crumbs(); track $index) { <span>{{ c }}</span> }</nav></div>
          <a routerLink="/notifications" class="bell" aria-label="Notifications"><ag-icon name="bell" />@if (unread() > 0) { <i class="dot"></i> }</a>
          <span class="dt"><ag-icon name="calendar" />{{ now() }}</span>
          <div class="usr" #usr (keydown.escape)="closeMenu(chip)"><button #chip type="button" class="chip" (click)="menu.set(!menu())" [attr.aria-expanded]="menu()" aria-haspopup="menu" [attr.aria-label]="'Account menu for ' + user()?.displayName + ', ' + label()">
            @if (role(); as r) { <ag-role-identity [role]="r" size="sm" /> }<span class="nm"><b>{{ user()?.displayName }}</b><small [agTip]="label()" agTipSide="top">{{ label() }}</small></span><ag-icon name="chevron" /></button>
            @if (menu()) { <div class="drop">@if (role(); as r) { <div class="me"><ag-role-identity [role]="r" size="md" [name]="user()?.displayName ?? ''" [uid]="user()?.uid ?? ''" /></div> }
              <div class="items" role="menu" aria-label="Account"><a role="menuitem" routerLink="/profile" (click)="menu.set(false)">Profile & Security</a><button role="menuitem" type="button" (click)="logout()">Sign out</button></div></div> }</div>
        </header>
        <!-- No page mounts while a temporary password is in use: its API calls would only be refused. -->
        <main id="main" tabindex="-1">@if (mustChange()) { <ag-change-password /> } @else { <router-outlet /> }</main>
      </div>
    </div>`,
  styles: `
    .app { display: grid; grid-template-columns: 260px 1fr; min-height: 100vh; } .main { min-width: 0; }
    /* Revision 04 (25 Nov): flat sidebar, quiet active state with a lime marker, sentence-case labels, 44px targets, origin-aware menu */
    .side { background: #0a3d28 linear-gradient(180deg, #0b4a30, #06311f 70%); color: #fff; padding: 1rem .8rem; display: flex; flex-direction: column; position: sticky; top: 0; height: 100vh; overflow-y: auto; }
    .brand { display: flex; gap: .6rem; align-items: center; margin: 0 .3rem 1rem; b { font-size: 22px; display: block; line-height: 1.1; } small { color: var(--ag-lime); font-size: 14px; font-weight: 600; } }
    .logo { font-size: 32px; display: inline-flex; } .sec { font-size: 11px; letter-spacing: .15em; color: #cfe6d8; margin: 1rem .6rem .3rem; }
    nav a { display: flex; align-items: center; gap: .75rem; color: #fff; text-decoration: none; padding: .6rem .8rem; border-radius: 10px; font-weight: 500; font-size: 15px; transition: background-color var(--ag-t-fast) ease, box-shadow var(--ag-t-fast) ease; } nav a:active { transform: scale(var(--ag-press-nav)); } .side a:focus-visible, .side button:focus-visible { outline-color: #fff; }
    nav a:active { transform: scale(var(--ag-press-nav)); } .side a:focus-visible, .side button:focus-visible { outline-color: #fff; }
    @media (hover: hover) and (pointer: fine) { nav a:hover { background: rgb(255 255 255 / 10%); } } nav a.active { background: linear-gradient(90deg, #1f9d52, #26b45f); font-weight: 700; box-shadow: inset 3px 0 0 rgb(255 255 255 / 55%), 0 2px 8px rgb(0 0 0 / 25%); }
    .count { margin-left: auto; background: #26b45f; border-radius: 999px; padding: 0 .5rem; font-size: 12px; font-weight: 700; }
    .foot { margin-top: auto; text-align: center; padding-top: 1rem; p { font-size: 11px; letter-spacing: .12em; margin: .4rem 0 0; color: #d7eadf; } small { color: #b9d4c4; font-size: 11px; } } .mq { font-size: 44px; opacity: .85; display: inline-flex; }
    .top { display: flex; align-items: center; gap: 1rem; padding: .6rem 1.5rem; background: #fff; border-bottom: 1px solid var(--ag-line); box-shadow: 0 4px 14px rgb(16 56 38 / 4%); position: sticky; top: 0; z-index: 20; flex-wrap: nowrap; }
    .ttl { flex: 1; min-width: 160px; h1 { font-size: 20px; font-weight: 650; letter-spacing: -.015em; line-height: 1.2; } } .crumbs { font-size: 13px; color: var(--ag-muted); margin-top: .1rem; span + span::before { content: ' › '; } span:last-child { color: var(--ag-ink-2); } }
    .bell { position: relative; width: 44px; height: 44px; display: inline-flex; justify-content: center; align-items: center; border-radius: var(--ag-r-sm); font-size: 20px; color: var(--ag-text); transition: background-color var(--ag-t-fast) ease; }
    .dot { position: absolute; top: 9px; right: 10px; width: 9px; height: 9px; background: #e5352b; border-radius: 50%; box-shadow: 0 0 0 2px #fff; }
    .dt { display: inline-flex; gap: .4rem; align-items: center; font-size: 13px; font-weight: 500; color: var(--ag-muted); white-space: nowrap; }
    .usr { position: relative; } .chip { display: flex; align-items: center; gap: .6rem; border: 0; background: none; cursor: pointer; font: inherit; color: inherit; min-height: 44px; border-radius: var(--ag-r-md); padding: 0 .4rem; transition: background-color var(--ag-t-fast) ease; }
    @media (hover: hover) and (pointer: fine) { .chip:hover, .bell:hover { background: var(--ag-primary-soft); } }
    .nm { display: grid; gap: .1rem; max-width: 220px; text-align: left; line-height: 1.25; > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } small { color: var(--ag-muted); font-size: 12.5px; } }
    .drop { position: absolute; right: 0; top: calc(100% + 6px); background: #fff; border: 1px solid var(--ag-line); border-radius: var(--ag-r-md); box-shadow: 0 12px 32px rgb(6 49 31 / 14%), 0 2px 6px rgb(6 49 31 / 6%); padding: .3rem; min-width: 240px; max-width: min(320px, calc(100vw - 24px)); display: grid; z-index: 30; .me { padding: .45rem .5rem .7rem; border-bottom: 1px solid var(--ag-line); margin-bottom: .3rem; } .items { display: grid; }
      transform-origin: top right; transition: opacity 150ms var(--ag-ease-out), transform 150ms var(--ag-ease-out); @starting-style { opacity: 0; transform: scale(.97) translateY(-4px); }
      a, button { border-radius: 6px; padding: .6rem .8rem; min-height: 40px; text-align: left; background: none; border: 0; font: inherit; color: var(--ag-text); text-decoration: none; cursor: pointer; } a:hover, button:hover { background: var(--ag-primary-soft); } }
    @media (prefers-reduced-motion: reduce) { .drop { transition: opacity 150ms ease; @starting-style { opacity: 0; transform: none; } } }
    main { padding: 1.5rem 1.75rem 2.5rem; display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.25rem; align-content: start; min-width: 0; } .menu, .scrim { display: none; }
    .menu { background: #fff; border: 1px solid var(--ag-border-input); border-radius: var(--ag-r-sm); min-height: 44px; min-width: 44px; font-size: 20px; cursor: pointer; align-items: center; justify-content: center; }
    @media (max-width: 1399px) { .dt { display: none; } }
    /* short viewports (e.g. 200% browser zoom): a tall sticky header would cover a quarter of the screen, so let it scroll away */
    @media (max-height: 560px) { .top { position: static; } }
    /* Icon rail: tablets always, desktop when the user collapses it. One container query serves both, keyed on the sidebar's own width. */
    .side { container-type: inline-size; }
    @container (max-width: 120px) {
      .brand { flex-direction: column; gap: .7rem; } .rail-btn { margin-left: 0; }
      .brand span:last-of-type, .sec, .foot p, .foot small, .count { display: none; }
      nav a { justify-content: center; font-size: 0; gap: 0; padding: .7rem 0; ag-icon { font-size: 22px; } } nav a.active::before { left: -.4rem; } }
    @media (prefers-reduced-motion: reduce) { .side { transition: none !important; } }
    @media (min-width: 1200px) {
      .rail-btn { display: inline-grid; }
      .app.rail { grid-template-columns: 76px 1fr; } .app.rail .side { padding: 1rem .4rem; } }
    @media (max-width: 1199px) and (min-width: 768px) {
      .app { grid-template-columns: 76px 1fr; } .side { padding: 1rem .4rem; } .dt, .nm small { display: none; } }
    @media (max-width: 767px) {
      .app { grid-template-columns: 1fr; } .menu { display: inline-flex; }
      .side { position: fixed; inset: 0 auto 0 0; width: 270px; z-index: 40; transform: translateX(-100%); transition: transform 280ms var(--ag-ease-drawer, ease-out); } .side.open { transform: none; }
      nav a { min-height: 44px; } .scrim { transition: opacity 200ms ease; @starting-style { opacity: 0; } }
      .scrim { display: block; position: fixed; inset: 0; z-index: 35; background: rgb(0 0 0 / 40%); border: 0; }
      .top { padding: .6rem 1rem; gap: .5rem; flex-wrap: wrap; } .ttl { min-width: 0; h1 { font-size: 19px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } } .crumbs { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .chip { padding: 0 .15rem; gap: .3rem; } .dt, .nm { display: none; } main { padding: 1rem; } }`,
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
  /** R1: the header clock shows Sri Lanka time whatever the device time zone. */
  private stamp() { return slNow(); }
  logout() { this.menu.set(false); this.auth.logout(); }
  /** Esc closes the account menu and returns focus to its button. */
  closeMenu(chip: HTMLElement) { if (!this.menu()) return; this.menu.set(false); chip.focus(); }
  private usr = viewChild<ElementRef<HTMLElement>>('usr');
  /** R1: a click anywhere outside the account chip and its menu closes the menu; focus stays where the user clicked. */
  outside(e: Event) { if (this.menu() && !this.usr()?.nativeElement.contains(e.target as Node)) this.menu.set(false); }
}
