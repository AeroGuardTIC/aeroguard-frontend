import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader } from '../../core/load';
import { StateView } from '../shared/state';
import { Hero, Kpi, MockNote, Panel } from '../shared/ui';

/** Super Admin home: account-only KPIs. Never mission, evidence or AI data. */
@Component({
  selector: 'app-sa-home',
  imports: [Hero, Kpi, Panel, StateView, RouterLink, MockNote],
  template: `
    <ag-hero eyebrow="Super Admin · Account administration" title="Account Administration" sub="Provision SPHI accounts and manage account status. Mission, evidence and AI data are not available to this role." tag="SA account scope" link="/admin/accounts" linkLabel="Account Directory" />
    <ag-mock />
    <app-state [loading]="a.loading()" [error]="a.error()" (retry)="a.retry()">
      @if (a.data(); as rows) {
        <div class="kpis">
          <ag-kpi icon="users" label="Accounts" [value]="rows.length" note="In the directory" />
          <ag-kpi icon="shield" label="Active" [value]="count(rows, 'ACTIVE')" note="Can sign in" />
          <ag-kpi icon="clock" label="Onboarding pending" [value]="count(rows, 'PENDING')" note="Initial credential issued" />
          <ag-kpi icon="lock" label="Disabled" [value]="count(rows, 'DISABLED')" note="Sessions revoked" />
        </div>
      }
    </app-state>
    <div class="split3">
      <ag-panel title="Accounts" tag="Directory"><p>Search, filter and review every account's status.</p><a class="btn sm" routerLink="/admin/accounts">Open directory</a></ag-panel>
      <ag-panel title="SPHI provisioning" tag="SA action"><p>Create SPHI accounts and promote existing PHIs. UserIDs are permanent.</p><a class="btn sm" routerLink="/admin/sphi">Manage SPHI</a></ag-panel>
      <ag-panel title="Account audit" tag="Account-only"><p>Account security events only. Mission activity is never shown to SA.</p><a class="btn sm" routerLink="/admin/audit">View audit</a></ag-panel>
    </div>`,
})
export class SaHome {
  api = inject(DataApi); a = loader(() => this.api.accountDirectory());
  count = (r: { status: string }[], s: string) => r.filter(x => x.status === s).length;
}
