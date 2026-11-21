import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader, problemText } from '../../core/load';
import { ShareCandidate, canManageMission } from '../../core/models';
import { StateView } from '../shared/state';
import { ConfirmDialog, Hero, Icon, Kpi, MockNote, Panel } from '../shared/ui';

/**
 * S06 mission sharing (built on Thikal's instruction 2026-11-21). The owner or supervising SPHI grants Editor/Viewer to an
 * active PHI of the same unit; the server enforces every rule. Editors and Viewers see the member list read-only.
 */
@Component({
  selector: 'app-mission-shares',
  imports: [Hero, Kpi, Panel, StateView, ConfirmDialog, MockNote, Icon],
  template: `
    <ag-hero [subject]="'Mission ' + code" eyebrow="Mission access · Group-scoped sharing" title="Mission Sharing & Access Controls" sub="Grant access to authorized PHIs within the original group. Every grant is mission-specific." [tag]="'Mission ' + code" link="/missions/{{ code }}" linkLabel="Back to Mission" />
    <ag-mock text="Grants are simulated and give no real permission to anyone." />
    <app-state [loading]="s.loading()" [error]="s.error()" (retry)="s.retry()">
      <div class="kpis">
        <ag-kpi icon="user" label="Mission owner" [value]="n('OWNER')" note="Original PHI owner" />
        <ag-kpi icon="edit" label="Editors" [value]="n('EDITOR')" note="Upload, analyse, review" />
        <ag-kpi icon="eye" label="Viewers" [value]="n('VIEWER')" note="Read-only" />
        <ag-kpi icon="shield" label="Your access" [value]="mis.data()?.access ?? '—'" note="Checked by the server" />
      </div>
      <div class="split2">
        <ag-panel title="Authorized mission members" tag="Owned · shared access">
          <div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table><caption class="sr-only">Members</caption><thead><tr><th>PHI UID</th><th>Member</th><th>Mission grant</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>@for (r of s.data(); track r.uid) { <tr><td><b>{{ r.uid }}</b></td><td>{{ r.name }}</td><td><span class="pill" [class.info]="r.grant === 'EDITOR'" [class.warn]="r.grant === 'VIEWER'">{{ r.grant }}</span></td><td><span class="pill" [class.bad]="r.status !== 'ACTIVE'">{{ r.status }}</span></td>
              <td>@if (r.grant === 'OWNER') { Immutable original owner } @else if (manage()) { <button class="rowbtn" type="button" (click)="toRevoke.set(r.uid)">Revoke</button> } @else { — }</td></tr> }</tbody></table></div>
        </ag-panel>
        <div class="stack">
          @if (manage()) {
            <ag-panel title="Grant access" tag="Owner / SPHI action" tone="blue">
              <label for="who">Add PHI from this mission's unit</label>
              <select id="who" (change)="who.set($any($event.target).value)"><option value="">Select PHI UID</option>@for (p of phis(); track p.uid) { <option [value]="p.uid">{{ p.uid }} — {{ p.name }}</option> }</select>
              <fieldset><legend>Mission access grant</legend>
                <label class="opt"><input type="radio" name="g" [checked]="grant() === 'EDITOR'" (change)="grant.set('EDITOR')" /> <b>Editor</b> — upload, analyse and review; cannot share or change states</label>
                <label class="opt"><input type="radio" name="g" [checked]="grant() === 'VIEWER'" (change)="grant.set('VIEWER')" /> <b>Viewer</b> — read-only access</label></fieldset>
              @if (msg()) { <p [class]="ok() ? 'pill' : 'err'" role="status">{{ msg() }}</p> }
              <p><button class="btn" type="button" [disabled]="!who()" (click)="add()"><ag-icon name="plus" /> Grant mission access</button></p>
              <p class="muted">Granting again with the other option changes the grant. Grant options are not login roles.</p>
            </ag-panel>
          } @else {
            <ag-panel title="Grant access" tag="Owner / SPHI only"><p class="note-box info"><ag-icon name="info" /><span>Only the mission owner or a supervising SPHI can share this mission.</span></p></ag-panel>
          }
          <ag-panel title="Permission boundaries" tag="Security by design"><div class="list-rows"><div><span class="tile-ico"><ag-icon name="shield" /></span><span><b>Cross-office access denied</b><small>Only PHIs of the mission's unit can be added.</small></span></div>
            <div><span class="tile-ico"><ag-icon name="lock" /></span><span><b>Immediate revocation</b><small>A revoked member loses the mission, its evidence and reports at the next request.</small></span></div></div></ag-panel>
        </div>
      </div>
    </app-state>
    <ag-confirm [open]="!!toRevoke()" title="Revoke access?" [message]="'Remove ' + toRevoke() + ' from this mission?'" confirmLabel="Revoke" [danger]="true" (confirmed)="revoke()" (cancelled)="toRevoke.set('')" />`,
  styles: `.stack { display: grid; gap: 1rem; } fieldset { border: 1px solid var(--ag-border); border-radius: 10px; margin: .7rem 0; } .opt { display: flex; gap: .5rem; align-items: center; font-weight: 400; } .opt input { width: 24px; height: 24px; min-height: 0; flex: none; } .muted { color: var(--ag-muted); font-size: 12px; }`,
})
export class MissionShares {
  api = inject(DataApi); code = inject(ActivatedRoute).snapshot.paramMap.get('code')!;
  s = loader(() => this.api.shares(this.code)); mis = loader(() => this.api.mission(this.code));
  phis = signal<ShareCandidate[]>([]);
  who = signal(''); grant = signal<'EDITOR' | 'VIEWER'>('EDITOR'); toRevoke = signal(''); msg = signal(''); ok = signal(true);
  manage = () => canManageMission(this.mis.data());
  constructor() { this.api.shareCandidates(this.code).subscribe({ next: l => this.phis.set(l), error: () => this.phis.set([]) }); } // 403 for Editor/Viewer: no picker
  n = (g: string) => (this.s.data() ?? []).filter(r => r.grant === g).length;
  add() {
    this.api.grantShare(this.code, this.who(), this.grant()).subscribe({
      next: r => { this.msg.set(this.api.isMock ? 'Grant simulated (mock).' : `${r.uid} is now ${r.grant}.`); this.ok.set(true); this.s.retry(); },
      error: e => { this.msg.set(problemText(e)); this.ok.set(false); },
    });
  }
  revoke() { const u = this.toRevoke(); this.toRevoke.set(''); this.api.revokeShare(this.code, u).subscribe({ next: () => { this.msg.set(`${u} removed.`); this.ok.set(true); this.s.retry(); }, error: e => { this.msg.set(problemText(e)); this.ok.set(false); } }); }
}
