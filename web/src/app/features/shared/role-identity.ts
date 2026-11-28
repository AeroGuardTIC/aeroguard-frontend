import { Component, computed, input } from '@angular/core';
import { Role } from '../../core/models';

/**
 * Role credentials (redesign, Thikal 25 Nov): a calm rounded-square tile in the role's colour with one precise line glyph,
 * and, at the large size, a faint topographic contour taken from drone survey mapping. No glow, no rings, no initials.
 * SA  System Authority  slate navy  shield with keyhole
 * SPHI Unit Supervision deep teal   one supervisor node over a unit of three
 * PHI Field Inspection  AeroGuard green  inspection lens with a check (refined 25 Nov: reads as inspection, not targeting)
 */
export const ROLE_IDENTITY: Record<Role, { key: string; title: string; sub: string; base: string; tint: string; line: string }> = {
  SA: { key: 'SA', title: 'Super Admin', sub: 'System Authority', base: '#22324a', tint: '#f1f4f9', line: '#c9d5e7' },
  SPHI: { key: 'SPHI', title: 'SPHI', sub: 'Unit Supervision', base: '#0d5559', tint: '#eef7f6', line: '#bfe0dd' },
  PHI: { key: 'PHI', title: 'PHI', sub: 'Field Inspection', base: '#146c47', tint: '#eff7f2', line: '#c5e5d2' },
};

let seq = 0;

/**
 * `sm` header tile (34 px) · `md` account menu (40 px tile + name, role, UserID) · `lg` profile credential band
 * (64 px tile + name, role label, scope). The tile is decorative; the role is always also given as text.
 */
@Component({
  selector: 'ag-role-identity',
  template: `
    <span [class]="'ri ' + size()" [style.--ri-base]="m().base" [style.--ri-tint]="m().tint" [style.--ri-line]="m().line">
      <svg class="tile" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
        <defs><clipPath [attr.id]="'c' + id"><rect width="48" height="48" rx="13" /></clipPath></defs>
        <rect width="48" height="48" rx="13" [attr.fill]="m().base" />
        @if (size() === 'lg') {
          <g [attr.clip-path]="'url(#c' + id + ')'" fill="none" stroke="#fff" stroke-opacity=".1" stroke-width="1"><path [attr.d]="contour" /></g>
        }
        <rect x=".75" y=".75" width="46.5" height="46.5" rx="12.25" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="1.5" />
        <g [attr.transform]="size() === 'sm' ? 'translate(10.56 10.56) scale(1.12)' : 'translate(12 12)'" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
          @switch (role()) {
            @case ('SA') { <path d="M12 2.8l7.2 2.9v5.6c0 4.7-3 8.4-7.2 9.9-4.2-1.5-7.2-5.2-7.2-9.9V5.7z" /><circle cx="12" cy="10.4" r="2" /><path d="M12 12.4v3.6" /> }
            @case ('SPHI') { <circle cx="12" cy="5.4" r="2.3" /><circle cx="4.8" cy="18.6" r="2.3" /><circle cx="12" cy="18.6" r="2.3" /><circle cx="19.2" cy="18.6" r="2.3" /><path d="M12 7.7v8.6M4.8 16.3v-3.4h14.4v3.4" /> }
            @default { <circle cx="10.4" cy="10.4" r="7" /><path d="M15.4 15.4l5.6 5.6M7.2 10.6l2.2 2.2 3.9-4.1" /> }
          }
        </g>
      </svg>
      @if (size() === 'md') {
        <span class="txt"><b>{{ name() }}</b><span class="line"><b class="k">{{ m().key }}</b> · {{ m().sub }}</span>@if (uid()) { <small>UserID <span class="mono">{{ uid() }}</span></small> }</span>
      }
      @if (size() === 'lg') {
        <span class="txt"><b class="nm">{{ name() }}</b>@if (label()) { <span class="lbl">{{ label() }}</span> }<span class="scope">{{ m().sub }}</span></span>
        <svg class="topo" viewBox="0 0 220 120" aria-hidden="true" focusable="false"><path [attr.d]="bandContour" fill="none" stroke-width="1.1" /></svg>
      }
    </span>`,
  styles: `:host { display: inline-flex; min-width: 0; }
    .ri { display: inline-flex; align-items: center; min-width: 0; }
    .tile { display: block; flex: none; }
    .sm .tile { width: 34px; height: 34px; }
    .md { gap: .75rem; align-items: flex-start; } .md .tile { width: 40px; height: 40px; margin-top: 1px; }
    .txt { display: grid; min-width: 0; line-height: 1.35; }
    .md .txt { b { font-size: 14.5px; font-weight: 650; overflow-wrap: anywhere; } small { color: var(--ag-muted); font-size: 13px; } }
    .line { font-size: 13px; color: var(--ag-muted); } .k { color: var(--ri-base); font-weight: 700; letter-spacing: .02em; }
    .mono { font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace; font-size: 12.5px; color: var(--ag-ink-2, #33423a); font-variant-numeric: tabular-nums; }
    .lg { position: relative; overflow: hidden; display: flex; align-items: flex-start; width: 100%; gap: .9rem; padding: .85rem 1rem; border-radius: var(--ag-r-lg, 12px); background: var(--ri-tint); border: 1px solid var(--ri-line); }
    .lg .tile { width: 52px; height: 52px; }
    .lg .txt { position: relative; z-index: 1; gap: .1rem; }
    .nm { font-size: 18px; font-weight: 700; letter-spacing: -.015em; line-height: 1.25; overflow-wrap: anywhere; color: var(--ag-text); }
    .lbl { font-size: 13.5px; line-height: 1.35; color: var(--ag-ink-2, #33423a); overflow-wrap: anywhere; }
    .scope { justify-self: start; margin-top: .2rem; display: inline-flex; align-items: center; gap: .4rem; font-size: 13px; font-weight: 600; color: var(--ri-base);
      &::before { content: ''; width: 14px; height: 2px; border-radius: 2px; background: var(--ri-base); } }
    .topo { position: absolute; right: -16px; top: 50%; translate: 0 -50%; width: 200px; height: 110px; stroke: var(--ri-base); opacity: .12; pointer-events: none; }
    @media (max-width: 560px) { .lg { gap: .75rem; padding: .8rem .85rem; } .lg .tile { width: 44px; height: 44px; } .nm { font-size: 17px; } .topo { opacity: .08; } }`,
})
export class RoleIdentity {
  role = input.required<Role>();
  size = input<'sm' | 'md' | 'lg'>('sm');
  /** md/lg: the signed-in user's own name and permanent UID; lg: the role's full label. All from the session. */
  name = input(''); uid = input(''); label = input('');
  readonly id = `ri${++seq}`;
  m = computed(() => ROLE_IDENTITY[this.role()] ?? ROLE_IDENTITY.PHI);
  /** Topographic contour lines (drone survey mapping motif), clipped to the tile. */
  readonly contour = 'M26 48c1-8 7-12 13-12s9-4 9-9M16 48c1-12 10-19 19-19s13-5 13-14M6 48c1-16 14-27 27-27s15-7 15-19';
  /** The same motif, wider, behind the profile band. */
  readonly bandContour = 'M40 120c8-26 30-34 52-34s38-14 46-38 26-34 52-34M62 120c7-18 22-24 38-24s30-11 36-29 20-26 40-26M84 120c6-11 14-15 24-15s22-7 26-20 14-19 28-19M106 120c4-5 8-7 13-7s14-3 17-11 8-12 16-12';
}
