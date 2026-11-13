import { Component, inject } from '@angular/core';
import { DataApi } from '../../core/data.api';
import { loader } from '../../core/load';
import { Hero, StateView } from '../shared/state';

@Component({
  selector: 'app-accounts',
  imports: [Hero, StateView],
  template: `
    <app-hero title="Account Administration" sub="Super Admin: accounts only. Mission, evidence and AI data are not available to this role." />
    @if (api.isMock) { <p><span class="badge mock">MOCK DATA</span></p> }
    <app-state [loading]="a.loading()" [error]="a.error()" [empty]="a.data()?.length === 0" (retry)="a.retry()">
      <div class="card table-wrap"><table>
        <caption class="sr-only">Accounts</caption>
        <thead><tr><th>UserID (permanent)</th><th>Name</th><th>Role</th><th>Status</th></tr></thead>
        <tbody>@for (r of a.data(); track r.uid) { <tr><td>{{ r.uid }}</td><td>{{ r.name }}</td><td>{{ r.role }}</td><td><span class="badge" [class.warn]="r.status !== 'ACTIVE'">{{ r.status }}</span></td></tr> }</tbody>
      </table></div>
      <p class="held">Provisioning, reset, disable and role changes require the verified backend account contract (pending).</p>
    </app-state>`,
})
export class Accounts { api = inject(DataApi); a = loader(() => this.api.accounts()); }
