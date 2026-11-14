import { Component, inject } from '@angular/core';
import { DataApi } from '../../core/data.api';
import { loader } from '../../core/load';
import { StateView } from '../shared/state';
import { Hero, MockNote, Panel } from '../shared/ui';

/** Account-only audit (never mission activity). No backend endpoint yet: BLOCKED in real mode. */
@Component({
  selector: 'app-account-audit',
  imports: [Hero, Panel, StateView, MockNote],
  template: `
    <ag-hero eyebrow="Super Admin · Account audit" title="Account Audit Trail" sub="Account security events only. Mission and inspection activity is never shown to Super Admin." tag="Account-only" />
    <ag-mock text="Entries are illustrative examples." />
    <ag-panel title="Recent account-only history" tag="No operational records">
      <app-state [loading]="r.loading()" [error]="r.error()" [empty]="r.data()?.length === 0" (retry)="r.retry()">
        <div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table><caption class="sr-only">Account audit</caption><thead><tr><th>Time</th><th>Actor</th><th>Target UID</th><th>Account action</th><th>Status</th></tr></thead>
          <tbody>@for (x of r.data(); track $index) { <tr><td>{{ x.time }}</td><td>{{ x.actor }}</td><td>{{ x.target }}</td><td>{{ x.action }}</td><td><span class="pill info">{{ x.status }}</span></td></tr> }</tbody></table></div>
      </app-state>
    </ag-panel>`,
})
export class AccountAudit { api = inject(DataApi); r = loader(() => this.api.accountAudit()); }
