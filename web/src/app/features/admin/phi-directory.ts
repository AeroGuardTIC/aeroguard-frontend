import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader, problemText } from '../../core/load';
import { CreatedAccountDto } from '../../core/models';
import { StateView } from '../shared/state';
import { Time } from '../shared/time';
import { Hero, Icon, Kpi, MockNote, Panel } from '../shared/ui';
import { statusTone } from './directory';
import { TempSecret } from './temp-secret';

/** SPHI: PHI directory and provisioning, scoped to the supervisor's own group. */
@Component({
  selector: 'app-phi-directory',
  imports: [ReactiveFormsModule, Hero, Kpi, Panel, StateView, RouterLink, TempSecret, MockNote, Icon, Time],
  template: `
    <ag-hero eyebrow="SPHI · Supervised account administration" title="PHI Directory & Account Provisioning" sub="Manage individual PHI accounts only within your assigned group." tag="Supervisor scope" link="/sphi/work-center" linkLabel="View Work Center" />
    <ag-mock />
    <!-- Only the directory depends on the list endpoint; provisioning must stay usable while that endpoint is missing. -->
    <app-state [loading]="d.loading()" [error]="d.error()" (retry)="d.retry()">
      <div class="kpis">
        <ag-kpi icon="users" label="Assigned PHIs" [value]="phis().length" note="Current group" />
        <ag-kpi icon="shield" label="Active accounts" [value]="n('ACTIVE')" note="Enabled" />
        <ag-kpi icon="clock" label="Onboarding pending" [value]="n('PENDING')" note="Initial credential" />
        <ag-kpi icon="lock" label="Disabled accounts" [value]="n('DISABLED')" note="Managed with audit record" />
      </div>
    </app-state>
      <div class="split2">
        <ag-panel title="Assigned PHI accounts" [tag]="shown().length + ' scoped accounts'">
          @if (!d.data()) { <p class="muted">The account list is not available.</p> } @else {
          <div class="toolbar"><div><label for="q">Search UID, name or email</label><div class="ico-input"><ag-icon name="search" /><input id="q" #q (input)="query.set(q.value)" placeholder="UID, name or email" /></div></div></div>
          <div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table><caption class="sr-only">PHI accounts</caption>
            <thead><tr><th>UID</th><th>Name</th><th>Email</th><th>Status</th><th>Last login</th><th>Action</th></tr></thead>
            <tbody>@for (r of shown(); track r.uid) { <tr><td><b>{{ r.uid }}</b></td><td>{{ r.name }}</td><td>{{ r.email }}</td><td><span [class]="'pill ' + tone(r.status)">{{ r.status }}</span></td><td><ag-time [utc]="r.lastLogin" empty="Not yet" /></td>
              <td><a [routerLink]="['/sphi/phis', r.uid, 'security']">Security</a></td></tr> }</tbody></table></div>
          }
        </ag-panel>
        <div class="stack">
          <ag-panel title="Provision PHI" tag="SPHI only" tone="blue">
            <form [formGroup]="f" (ngSubmit)="create()" novalidate>
              <label for="fn">Full name</label><input id="fn" formControlName="fullName" placeholder="Enter legal name" />
              <label for="em">Gmail / approved email (optional)</label><input id="em" type="email" formControlName="email" placeholder="name@gmail.com" />
              <label for="gr">Supervisor group</label><input id="gr" value="Server-confirmed group (read only)" disabled />
              @if (f.touched && f.invalid) { <p class="err" role="alert">Enter a full name and, if given, a valid email.</p> }
              @if (err()) { <p class="err" role="alert">{{ err() }}</p> }
              <p><button class="btn" type="submit"><ag-icon name="plus" /> Create PHI account</button></p>
            </form>
          </ag-panel>
          <ag-panel title="Supervisory security rules">
            <div class="list-rows"><div><span class="tile-ico"><ag-icon name="shield" /></span><span><b>Individual identities</b><small>PHI UID is unique; an office or team ID is never a login.</small></span></div>
              <div><span class="tile-ico"><ag-icon name="lock" /></span><span><b>Group-scoped permissions</b><small>No cross-office PHI directory exposure.</small></span></div></div>
          </ag-panel>
        </div>
      </div>
    @if (created(); as c) { <app-temp-secret [uid]="c.publicUid" [secret]="c.temporaryPassword" [mock]="api.isMock" (closed)="created.set(null)" /> }`,
  styles: `.stack { display: grid; gap: 1rem; }`,
})
export class PhiDirectory {
  api = inject(DataApi); private fb = inject(FormBuilder); tone = statusTone;
  d = loader(() => this.api.accountDirectory());
  query = signal(''); created = signal<CreatedAccountDto | null>(null); err = signal('');
  phis = computed(() => (this.d.data() ?? []).filter(r => r.role === 'PHI'));
  shown = computed(() => this.phis().filter(r => (r.uid + r.name + r.email).toLowerCase().includes(this.query().toLowerCase())));
  n = (s: string) => this.phis().filter(r => r.status === s).length;
  f = this.fb.nonNullable.group({ fullName: ['', Validators.required], email: ['', Validators.email] });
  create() {
    if (this.f.invalid) { this.f.markAllAsTouched(); return; }
    this.err.set(''); const v = this.f.getRawValue();
    this.api.createPhi(v.fullName, v.email).subscribe({ next: c => { this.created.set(c); this.f.reset(); this.d.retry(); }, error: e => this.err.set(problemText(e)) });
  }
}
