import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader, problemText } from '../../core/load';
import { StateView } from '../shared/state';
import { ConfirmDialog, Hero, Icon, Kpi, MockNote, Panel } from '../shared/ui';

/** Mission sharing. No backend endpoint: BLOCKED in real mode. In mock mode a grant changes NOTHING real. */
@Component({
  selector: 'app-mission-shares',
  imports: [Hero, Kpi, Panel, StateView, ConfirmDialog, MockNote, Icon],
  template: `
    <ag-hero [subject]="'Mission ' + code" eyebrow="Mission access · Group-scoped sharing" title="Mission Sharing & Access Controls" sub="Grant access to authorized PHIs within the original group. Every grant is mission-specific." [tag]="'Mission ' + code" link="/missions/{{ code }}" linkLabel="Back to Mission" />
    <ag-mock text="Grants are simulated and give no real permission to anyone." />
    <app-state [loading]="s.loading()" [error]="s.error()" (retry)="s.retry()">
      <div class="kpis">
        <ag-kpi icon="user" label="Mission owner" [value]="n('OWNER')" note="Original PHI owner" />
        <ag-kpi icon="edit" label="Editors" [value]="n('EDITOR')" note="Explicit mission grant" />
        <ag-kpi icon="eye" label="Viewers" [value]="n('VIEWER')" note="Read-only mission grant" />
        <ag-kpi icon="clock" label="Pending invites" value="0" note="No unaccepted grants" />
      </div>
      <div class="split2">
        <ag-panel title="Authorized mission members" tag="Owned · shared access">
          <div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table><caption class="sr-only">Members</caption><thead><tr><th>PHI UID</th><th>Member</th><th>Mission grant</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>@for (r of s.data(); track r.uid) { <tr><td><b>{{ r.uid }}</b></td><td>{{ r.name }}</td><td><span class="pill" [class.info]="r.grant === 'EDITOR'" [class.warn]="r.grant === 'VIEWER'">{{ r.grant }}</span></td><td><span class="pill">{{ r.status }}</span></td>
              <td>@if (r.grant === 'OWNER') { Immutable original owner } @else { <button class="rowbtn" type="button" (click)="toRevoke.set(r.uid)">Revoke</button> }</td></tr> }</tbody></table></div>
        </ag-panel>
        <div class="stack">
          <ag-panel title="Grant access" tag="Owner action" tone="blue">
            <label for="who">Add PHI from authorized group</label>
            <select id="who" (change)="who.set($any($event.target).value)"><option value="">Select PHI UID</option>@for (p of phis.data(); track p.uid) { @if (p.role === 'PHI' && p.status === 'ACTIVE') { <option [value]="p.uid">{{ p.uid }} — {{ p.name }}</option> } }</select>
            <fieldset><legend>Mission access grant</legend>
              <label class="opt"><input type="radio" name="g" [checked]="grant() === 'EDITOR'" (change)="grant.set('EDITOR')" /> <b>Editor</b> — mission editing and review, policy constrained</label>
              <label class="opt"><input type="radio" name="g" [checked]="grant() === 'VIEWER'" (change)="grant.set('VIEWER')" /> <b>Viewer</b> — authorized read-only access</label></fieldset>
            @if (msg()) { <p [class]="ok() ? 'pill' : 'err'" role="status">{{ msg() }}</p> }
            <p><button class="btn" type="button" [disabled]="!who()" (click)="add()"><ag-icon name="plus" /> Grant mission access</button></p>
            <p class="muted">Grant options are not login roles. The server validates same-group membership and per-action access.</p>
          </ag-panel>
          <ag-panel title="Permission boundaries" tag="Security by design"><div class="list-rows"><div><span class="tile-ico"><ag-icon name="shield" /></span><span><b>Cross-office access denied</b><small>Original group custody is preserved.</small></span></div>
            <div><span class="tile-ico"><ag-icon name="lock" /></span><span><b>Immediate revocation</b><small>Sessions lose resource access on the next backend check.</small></span></div></div></ag-panel>
        </div>
      </div>
    </app-state>
    <ag-confirm [open]="!!toRevoke()" title="Revoke access?" [message]="'Remove ' + toRevoke() + ' from this mission?'" confirmLabel="Revoke" [danger]="true" (confirmed)="revoke()" (cancelled)="toRevoke.set('')" />`,
  styles: `.stack { display: grid; gap: 1rem; } fieldset { border: 1px solid var(--ag-border); border-radius: 10px; margin: .7rem 0; } .opt { display: flex; gap: .5rem; align-items: center; font-weight: 400; } .opt input { width: auto; min-height: 0; } .muted { color: var(--ag-muted); font-size: 12px; }`,
})
export class MissionShares {
  api = inject(DataApi); code = inject(ActivatedRoute).snapshot.paramMap.get('code')!;
  s = loader(() => this.api.shares(this.code)); phis = loader(() => this.api.accountDirectory());
  who = signal(''); grant = signal<'EDITOR' | 'VIEWER'>('EDITOR'); toRevoke = signal(''); msg = signal(''); ok = signal(true);
  n = (g: string) => (this.s.data() ?? []).filter(r => r.grant === g).length;
  add() { this.api.grantShare(this.code, this.who(), this.grant()).subscribe({ next: () => { this.msg.set('Grant simulated (mock).'); this.ok.set(true); this.s.retry(); }, error: e => { this.msg.set(problemText(e)); this.ok.set(false); } }); }
  revoke() { const u = this.toRevoke(); this.toRevoke.set(''); this.api.revokeShare(this.code, u).subscribe({ next: () => this.s.retry(), error: e => { this.msg.set(problemText(e)); this.ok.set(false); } }); }
}
