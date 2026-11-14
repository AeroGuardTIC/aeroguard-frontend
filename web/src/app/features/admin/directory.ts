import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader } from '../../core/load';
import { AccountRow } from '../../core/models';
import { StateView } from '../shared/state';
import { Hero, Icon, MockNote, Panel } from '../shared/ui';

export const statusTone = (s: string) => (s === 'ACTIVE' ? '' : s === 'PENDING' ? 'warn' : 'bad');

@Component({
  selector: 'app-directory',
  imports: [Hero, Panel, StateView, RouterLink, MockNote, Icon],
  template: `
    <ag-hero eyebrow="Super Admin · Accounts" title="Account Directory" sub="Every account with its permanent UserID. Status changes are audited and revoke sessions." tag="SA account scope" link="/admin/sphi" linkLabel="Provision SPHI" />
    <ag-mock />
    <ag-panel title="Accounts" [tag]="shown().length + ' shown'">
      <div class="toolbar"><div><label for="q">Search UID, name or email</label><div class="ico-input"><ag-icon name="search" /><input id="q" #q (input)="query.set(q.value)" placeholder="UID, name or email" /></div></div>
        <div><label for="s">Status</label><select id="s" (change)="status.set($any($event.target).value)"><option value="">All statuses</option><option>ACTIVE</option><option>PENDING</option><option>DISABLED</option></select></div></div>
      <app-state [loading]="a.loading()" [error]="a.error()" [empty]="shown().length === 0" (retry)="a.retry()">
        <div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table><caption class="sr-only">Accounts</caption>
          <thead><tr><th>UserID (permanent)</th><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Last login</th><th>Actions</th></tr></thead>
          <tbody>@for (r of shown(); track r.uid) { <tr><td><b>{{ r.uid }}</b></td><td>{{ r.name }}</td><td>{{ r.email }}</td><td>{{ r.role }}</td>
            <td><span [class]="'pill ' + tone(r.status)">{{ r.status }}</span></td><td>{{ r.lastLogin ?? 'Not yet' }}</td>
            <td><a [routerLink]="['/admin/accounts', r.uid, 'status']">Status</a> · <a [routerLink]="['/admin/accounts', r.uid, 'reset']">Reset</a></td></tr> }</tbody></table></div>
      </app-state>
    </ag-panel>`,
})
export class Directory {
  api = inject(DataApi); a = loader(() => this.api.accountDirectory()); tone = statusTone;
  query = signal(''); status = signal('');
  shown = computed<AccountRow[]>(() => (this.a.data() ?? []).filter(r => (!this.status() || r.status === this.status()) && (r.uid + r.name + r.email).toLowerCase().includes(this.query().toLowerCase())));
}
