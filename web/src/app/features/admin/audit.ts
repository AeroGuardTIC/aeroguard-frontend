import { Component, inject } from '@angular/core';
import { DataApi } from '../../core/data.api';
import { loader } from '../../core/load';
import { StateView } from '../shared/state';
import { Hero, MockNote, Panel } from '../shared/ui';

/** Account-only security audit for Super Admin (GET /account-audit). Never mission activity. */
@Component({
  selector: 'app-account-audit',
  imports: [Hero, Panel, StateView, MockNote],
  template: `
    <ag-hero eyebrow="Super Admin · Account audit" title="Account Audit Trail" sub="Account security events only. Mission and inspection activity is never shown to Super Admin." tag="Account-only" />
    <ag-mock text="Entries are illustrative examples." />
    <ag-panel title="Recent account-only history" tag="No operational records">
      <app-state [loading]="r.loading()" [error]="r.error()" [empty]="r.data()?.length === 0" (retry)="r.retry()">
        <div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table><caption class="sr-only">Account audit</caption><thead><tr><th>Time (your local time)</th><th>Actor</th><th>Target UID</th><th>Account action</th><th>Detail</th></tr></thead>
          <tbody>@for (x of r.data(); track $index) { <tr><td class="nw" [attr.title]="x.utc ? 'UTC ' + x.utc : null">{{ x.time }}</td><td>{{ x.actor }}</td><td class="nw">{{ x.target }}</td><td>{{ x.action }}</td><td class="det">{{ x.detail || x.status }}</td></tr> }</tbody></table></div>
        <p class="muted">Hover a time for the exact UTC instant. "not recorded" means the event has no in-app actor (for example a self-service sign-in or an offline recovery).</p>
      </app-state>
    </ag-panel>`,
  styles: `.nw { white-space: nowrap; } .det { white-space: normal; overflow-wrap: anywhere; min-width: 16rem; }`,
})
export class AccountAudit { api = inject(DataApi); r = loader(() => this.api.accountAudit()); }
