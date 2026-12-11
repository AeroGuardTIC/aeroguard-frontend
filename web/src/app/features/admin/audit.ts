import { Component, inject } from '@angular/core';
import { DataApi } from '../../core/data.api';
import { loader } from '../../core/load';
import { StateView } from '../shared/state';
import { Time } from '../shared/time';
import { Hero, MockNote, Panel } from '../shared/ui';

/** Account-only security audit for Super Admin (GET /account-audit). Never mission activity. */
@Component({
  selector: 'app-account-audit',
  imports: [Hero, Panel, StateView, MockNote, Time],
  template: `
    <ag-hero eyebrow="Super Admin · Account audit" title="Account Audit Trail" sub="Account security events only. Mission and inspection activity is never shown to Super Admin." tag="Account-only" />
    <ag-mock text="Entries are illustrative examples." />
    <ag-panel title="Recent account-only history" tag="No operational records">
      <app-state [loading]="r.loading()" [error]="r.error()" [empty]="r.data()?.length === 0" (retry)="r.retry()">
        <div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table><caption class="sr-only">Account audit</caption><thead><tr><th>Time (Sri Lanka)</th><th>Actor</th><th>Target UID</th><th>Account action</th><th>Detail</th><th>Changed fields</th></tr></thead>
          <tbody>@for (x of r.data(); track $index) { <tr><td class="nw"><ag-time [utc]="x.utc" [empty]="x.time" /></td><td>{{ x.actor }}@if (x.actorKind) { <small class="kind">{{ x.actorKind }}</small> }</td><td class="nw">{{ x.target }}</td><td>{{ x.action }}</td><td class="det">{{ x.detail || x.status }}</td><td class="det">@for (c of x.changes ?? []; track $index) { <div>{{ c }}</div> } @empty { — }</td></tr> }</tbody></table></div>
        <p class="muted">Hover or focus a time for the exact UTC instant. "not recorded" means the event has no in-app actor (an anonymous request, or an older row). Newer rows name the account for self-service, the officer for assisted actions, and the maintainer for console recovery. E-mail addresses in changed fields are masked; secrets are never recorded.</p>
      </app-state>
    </ag-panel>`,
  styles: `.kind { display: block; color: var(--ag-muted); font-size: 12px; letter-spacing: .04em; } .nw { white-space: nowrap; } .det { white-space: normal; overflow-wrap: anywhere; min-width: 16rem; }`,
})
export class AccountAudit { api = inject(DataApi); r = loader(() => this.api.accountAudit()); }
