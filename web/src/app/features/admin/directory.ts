import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader } from '../../core/load';
import { AccountRow } from '../../core/models';
import { StateView } from '../shared/state';
import { Time } from '../shared/time';
import { Hero, Icon, MockNote, Panel } from '../shared/ui';

export const statusTone = (s: string) => (s === 'ACTIVE' ? '' : s === 'PENDING' ? 'warn' : 'bad');

@Component({
  selector: 'app-directory',
  imports: [Hero, Panel, StateView, RouterLink, MockNote, Icon, Time],
  template: `
    <ag-hero eyebrow="Super Admin · Accounts" title="Account Directory" sub="Every account with its permanent UserID. Status changes are audited and revoke sessions." tag="SA account scope" link="/admin/sphi" linkLabel="Provision SPHI" />
    <ag-mock />
    <ag-panel title="Accounts" [tag]="shown().length + ' shown'">
      <p class="sr-only" aria-live="polite">{{ a.loading() ? '' : shown().length + (shown().length === 1 ? ' account' : ' accounts') + ' shown' }}</p>
      <div class="toolbar"><div><label for="q">Search UID, name or email</label><div class="ico-input"><ag-icon name="search" /><input id="q" #q (input)="query.set(q.value); fx.set(false)" placeholder="UID, name or email" /></div></div>
        <div><label for="s">Status</label><select id="s" (change)="status.set($any($event.target).value); fx.set(true)"><option value="">All statuses</option><option>ACTIVE</option><option>PENDING</option><option>DISABLED</option></select></div>
        <div class="role"><span class="cap" aria-hidden="true">Role</span>
          <div class="chips" role="group" aria-label="Filter by role">@for (c of roles; track c.v) { <button class="chipbtn" type="button" [attr.aria-pressed]="role() === c.v" (click)="role.set(c.v); fx.set(true)">{{ c.label }} <span class="ct">({{ count(c.v) }})</span></button> }</div></div></div>
      <app-state [loading]="a.loading()" [error]="a.error()" [empty]="shown().length === 0" (retry)="a.retry()"
        [emptyText]="query() || status() || role() ? 'No accounts match the selected role, status or search.' : 'No records are available in your scope.'">
        <div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table [class.fx]="fx()"><caption class="sr-only">Accounts</caption>
          <thead><tr><th>UserID (permanent)</th><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Last login</th><th>Actions</th></tr></thead>
          <tbody>@for (r of shown(); track r.uid) { <tr><td><b>{{ r.uid }}</b></td><td>{{ r.name }}</td><td>{{ r.email }}</td><td>{{ r.role }}</td>
            <td><span [class]="'pill ' + tone(r.status)">{{ r.status }}</span></td><td><ag-time [utc]="r.lastLogin" empty="Not yet" /></td>
            <td>@if (r.role === 'SA') { <span class="na" role="img" aria-label="No actions for Super Admin accounts">—</span> }
              @else { <a [routerLink]="['/admin/accounts', r.uid, 'status']">Status</a> · <a [routerLink]="['/admin/accounts', r.uid, 'reset']">Reset</a> }</td></tr> }</tbody></table></div>
      </app-state>
    </ag-panel>`,
  // Phase 02 UI polish: scoped to this page; existing motion tokens; movement and row entry are off under reduced motion.
  styles: `
    .cap { display: block; margin: 0 0 .3rem; font-size: var(--ag-t-label); font-weight: 650; color: var(--ag-ink-2); letter-spacing: .005em; }
    .toolbar .chips { min-height: var(--ag-field-h); align-items: center; }
    .chipbtn { transition: background-color var(--ag-t-fast) ease, color var(--ag-t-fast) ease, border-color var(--ag-t-fast) ease, box-shadow var(--ag-t-fast) ease, transform var(--ag-t-press) var(--ag-ease-out); }
    .chipbtn[aria-pressed='true'] { box-shadow: var(--ag-shadow-1); }
    @media (hover: hover) and (pointer: fine) {
      .chipbtn:hover { border-color: var(--ag-primary); }
      .chipbtn:not([aria-pressed='true']):hover { background: var(--ag-primary-soft); color: var(--ag-primary-hover); }
      .chipbtn[aria-pressed='true']:hover { background: var(--ag-primary-hover); } }
    .ct { font-weight: 500; font-variant-numeric: tabular-nums; }
    .na { color: var(--ag-muted); }
    .fx tbody tr { animation: row-in var(--ag-t-base) var(--ag-ease-out) backwards; }
    @keyframes row-in { from { opacity: 0; transform: translateY(calc(var(--ag-shift) / 3)); } }
    @media (prefers-reduced-motion: reduce) { .fx tbody tr { animation: none; } }
    /* 768-959px: Role chips on their own row; with 17/7/9 counts the Status text was cut below ~848px and the search
       placeholder below ~912px. Desktop (>=960) and mobile (<=767, global one-column toolbar) are unchanged. */
    @media (min-width: 768px) and (max-width: 959.98px) { .toolbar { grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); } .role { grid-column: 1 / -1; } }`,
})
export class Directory {
  api = inject(DataApi); a = loader(() => this.api.accountDirectory()); tone = statusTone;
  query = signal(''); status = signal('');
  /** F1: three role chips; SA rows appear only under All Accounts (no SA chip). */
  readonly roles = [{ v: '', label: 'All Accounts' }, { v: 'SPHI', label: 'SPHI' }, { v: 'PHI', label: 'PHI' }] as const;
  role = signal<'' | 'SPHI' | 'PHI'>('');
  /** Row-entry animation on: set by a chip or status change, cleared while typing a search (no motion per keystroke). */
  fx = signal(false);
  /** Rows matching status and search; chip counts are faceted on this, so each count equals the rows that chip shows. */
  base = computed<AccountRow[]>(() => (this.a.data() ?? []).filter(r => (!this.status() || r.status === this.status()) && (r.uid + r.name + r.email).toLowerCase().includes(this.query().toLowerCase())));
  shown = computed<AccountRow[]>(() => this.base().filter(r => !this.role() || r.role === this.role()));
  count = (v: '' | 'SPHI' | 'PHI') => (v ? this.base().filter(r => r.role === v).length : this.base().length);
}
