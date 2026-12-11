import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { DataApi } from '../../core/data.api';
import { loader, problemText } from '../../core/load';
import { AccountRow } from '../../core/models';
import { StateView } from '../shared/state';
import { ConfirmDialog, Hero, Icon, Kpi, MockNote, Panel } from '../shared/ui';
import { slStamp, timeTip } from '../../core/format-time';
import { statusTone } from './directory';
import { IdentityCheck, identityOk } from './identity-check';
import { TempSecret } from './temp-secret';
import { CreatedAccountDto } from '../../core/models';

export const REASONS = ['Role or office change', 'Security concern reported', 'Account no longer required', 'Access restored after review'];

/** Account status & session revocation: used by SA (/admin/accounts/:uid/status) and SPHI (/sphi/phis/:uid/security). */
@Component({
  selector: 'app-account-status',
  imports: [Hero, Kpi, Panel, StateView, ConfirmDialog, MockNote, Icon, TempSecret, IdentityCheck],
  template: `
    <ag-hero [eyebrow]="sa ? 'Super Admin · Account status controls' : 'SPHI · PHI security'" [title]="sa ? 'Account Status & Session Revocation' : 'PHI Security Controls'" sub="Account-only status changes with a recorded reason. Backend authorization remains authoritative." [tag]="sa ? 'SA account scope' : 'SPHI group scope'" [link]="sa ? '/admin/accounts' : '/sphi/phis'" [linkLabel]="sa ? 'Back to Directory' : 'Back to PHI Directory'" />
    <ag-mock text="Status changes are simulated and are not saved to a server." />
    <app-state [loading]="a.loading()" [error]="a.error()" (retry)="a.retry()">
      @if (acc(); as x) {
        <div class="kpis">
          <ag-kpi icon="shield" label="Account state" [value]="x.status" note="Current state" />
          <ag-kpi icon="lock" label="Sessions" [value]="x.status === 'ACTIVE' ? 'Allowed' : 'Revoked'" note="Per account state" />
          <ag-kpi icon="user" label="Target role" [value]="x.role" note="Identity, not mission access" />
          <ag-kpi icon="clock" label="Last login (Sri Lanka)" [value]="slStamp(x.lastLogin) ?? 'Never'" [tip]="timeTip(x.lastLogin)" note="Account-only history" />
        </div>
        <div class="split3">
          <ag-panel title="Selected account" tag="Account-only details">
            <p><b class="uid">{{ x.uid }}</b> <span [class]="'pill ' + tone(x.status)">{{ x.status }}</span></p>
            <dl><dt>Account UID (permanent)</dt><dd>{{ x.uid }}</dd><dt>Name</dt><dd>{{ x.name }}</dd><dt>Email</dt><dd>{{ x.email }}</dd><dt>Role</dt><dd>{{ x.role }}</dd><dt>Unit</dt><dd>{{ x.unit }}</dd></dl>
          </ag-panel>
          <ag-panel title="Change status" tag="Authorized action" tone="blue">
            <div class="note-box warn"><ag-icon name="alert" /><span>Protected action. A reason is required, and the server decides whether it is allowed.</span></div>
            <fieldset><legend>New status</legend>
              @for (o of options; track o) { <label class="opt"><input type="radio" name="st" [checked]="target() === o" (change)="target.set(o)" /> {{ o }}</label> }</fieldset>
            <label for="rs">Reason for change</label>
            <select id="rs" (change)="reason.set($any($event.target).value)"><option value="">Select approved reason…</option>@for (r of reasons; track r) { <option>{{ r }}</option> }</select>
            @if (msg()) { <p [class]="ok() ? 'pill' : 'err'" role="status">{{ msg() }}</p> }
            <p><button class="btn" type="button" [disabled]="!canSubmit()" (click)="confirm.set(true)">Submit status change</button></p>
          </ag-panel>
          @if (!sa) { <ag-panel title="Authorized account actions" tag="SPHI-assigned target only"><div class="list-rows"><div><span class="tile-ico"><ag-icon name="key" /></span><span><b>Reset PHI password</b><small>One-time credential shown only in the authorized originating response.</small></span></div><div><span class="tile-ico"><ag-icon name="lock" /></span><span><b>Disable / reactivate</b><small>Capture a reason; sessions are revoked when appropriate (use Change status).</small></span></div></div>
            <app-identity-check [(method)]="vMethod" [(reference)]="vRef" />
            <p><button class="btn" type="button" (click)="askReset.set(true)" [disabled]="!identityOk(vMethod(), vRef())">Reset PHI password…</button></p>
            @if (made(); as c) { <app-temp-secret [uid]="c.publicUid" [secret]="c.temporaryPassword" [mock]="api.isMock" (closed)="made.set(null)" /> }<p class="note-box warn">Account management only. Permissions are evaluated by the API; this is not another PHI's operational record.</p></ag-panel> }
          @if (!sa) {
            <ag-panel title="Transfer PHI to another unit" tag="D22 · old-group approval">
              <p class="note-box"><ag-icon name="info" /><span>Your transfer is the old group's approval. Missions, flights, reviews, reports and AI jobs stay with this unit; the PHI loses access to them at once and their sessions end.</span></p>
              <label for="tu">New unit</label>
              <select id="tu" (change)="toUnit.set($any($event.target).value)"><option value="">Select unit…</option>@for (u of units.data() ?? []; track u.code) { @if (u.code !== x.unit) { <option [value]="u.code">{{ u.code }} · {{ u.name }}</option> } }</select>
              <label for="tr">Reason</label><input id="tr" [value]="tReason()" (input)="tReason.set($any($event.target).value)" maxlength="300" />
              @if (tMsg()) { <p [class]="tOk() ? 'pill' : 'err'" role="status">{{ tMsg() }}</p> }
              <p><button class="btn" type="button" [disabled]="!toUnit() || tReason().trim().length < 3" (click)="askTransfer.set(true)">Transfer PHI…</button></p>
            </ag-panel>
          }
          <ag-panel title="Correct unverified e-mail" tag="Identity check required">
            <p class="note-box"><ag-icon name="info" /><span>Only an address that is not verified yet can be corrected here. It stays unverified until the account holder opens their own verification link.</span></p>
            <label for="ofm">Correct Gmail address</label><input id="ofm" type="email" placeholder="name@gmail.com" [value]="fixMail()" (input)="fixMail.set($any($event.target).value)" />
            <app-identity-check [(method)]="eMethod" [(reference)]="eRef" />
            @if (eMsg()) { <p [class]="eOk() ? 'pill' : 'err'" role="status">{{ eMsg() }}</p> }
            <p><button class="btn outline" type="button" (click)="correctEmail()" [disabled]="!fixMail().trim() || !identityOk(eMethod(), eRef())">Save corrected address</button></p>
          </ag-panel>
          <ag-panel title="Session & security impact" tag="Read-only guidance">
            <div class="list-rows"><div><span class="tile-ico"><ag-icon name="lock" /></span><span><b>Active session revocation</b><small>Disabling or resetting revokes existing sessions per backend rules.</small></span></div>
              <div><span class="tile-ico"><ag-icon name="shield" /></span><span><b>Backend authorization stays authoritative</b><small>Frontend visibility never grants permission to change another account.</small></span></div>
              <div><span class="tile-ico"><ag-icon name="reports" /></span><span><b>Account-only audit trail</b><small>Mission or inspection activity is never shown here.</small></span></div></div>
          </ag-panel>
        </div>
      }
    </app-state>
    <ag-confirm [open]="askReset()" title="Reset this PHI's password?" [message]="'A new one-time temporary password will be generated for ' + uid + '. Their sessions end now.'" confirmLabel="Generate temporary password" [danger]="true" (confirmed)="reset()" (cancelled)="askReset.set(false)" />
    <ag-confirm [open]="askTransfer()" title="Transfer this PHI?" [message]="'Move ' + uid + ' to ' + toUnit() + '? They lose access to the missions of this unit now and are signed out.'" confirmLabel="Transfer" [danger]="true" (confirmed)="transfer()" (cancelled)="askTransfer.set(false)" />
    <ag-confirm [open]="confirm()" title="Confirm status change" [message]="'Set ' + uid + ' to ' + target() + '? Sessions may be revoked.'" confirmLabel="Apply change" [danger]="target() === 'DISABLED'" (confirmed)="apply()" (cancelled)="confirm.set(false)" />`,
  styles: `.uid { font-size: 22px; } dl { display: grid; grid-template-columns: 1fr 1.4fr; gap: .3rem 1rem; margin: 0; } dt { color: var(--ag-muted); font-size: 13px; } dd { margin: 0; font-weight: 600; }
    fieldset { border: 1px solid var(--ag-border); border-radius: 10px; margin: .7rem 0; } .opt { display: flex; gap: .5rem; align-items: center; font-weight: 500; } .opt input { width: 24px; height: 24px; min-height: 0; flex: none; }`,
})
export class AccountStatusPage {
  api = inject(DataApi); uid = inject(ActivatedRoute).snapshot.paramMap.get('uid')!;
  sa = inject(AuthService).role() === 'SA';
  a = loader(() => this.api.accountDirectory()); local = signal<AccountRow | null>(null);
  acc = computed(() => this.local() ?? this.a.data()?.find(r => r.uid === this.uid) ?? null);
  reasons = REASONS; tone = statusTone; slStamp = slStamp; timeTip = timeTip;
  options: ('ACTIVE' | 'DISABLED')[] = ['ACTIVE', 'DISABLED'];
  target = signal<'ACTIVE' | 'DISABLED'>('ACTIVE'); reason = signal(''); confirm = signal(false); msg = signal(''); ok = signal(true);
  canSubmit = () => !!this.reason() && !!this.acc() && this.target() !== this.acc()!.status;
  apply() {
    this.confirm.set(false);
    this.api.setAccountStatus(this.uid, this.target(), this.reason()).subscribe({ next: r => { this.local.set(r); this.msg.set(this.api.isMock ? 'Status updated (mock, not saved).' : `Status is now ${r.status}.${r.status === 'DISABLED' ? ' Their sessions ended.' : ''}`); this.ok.set(true); }, error: e => { this.msg.set(problemText(e)); this.ok.set(false); } });
  }
  units = loader(() => this.api.orgUnits());
  toUnit = signal(''); tReason = signal(''); tMsg = signal(''); tOk = signal(true); askTransfer = signal(false);
  transfer() {
    this.askTransfer.set(false);
    this.api.transferPhi(this.uid, this.toUnit(), this.tReason()).subscribe({
      next: r => { this.local.set(r); this.tMsg.set(`Transferred to ${r.unit}. Their sessions ended.`); this.tOk.set(true); },
      error: e => { this.tMsg.set(problemText(e)); this.tOk.set(false); } });
  }
  askReset = signal(false); made = signal<CreatedAccountDto | null>(null);
  vMethod = signal(''); vRef = signal(''); identityOk = identityOk;
  fixMail = signal(''); eMethod = signal(''); eRef = signal(''); eMsg = signal(''); eOk = signal(true);
  correctEmail() {
    this.api.correctAccountEmail(this.uid, this.fixMail(), this.eMethod(), this.eRef()).subscribe({
      next: r => { this.local.set(r); this.fixMail.set(''); this.eMsg.set('Address corrected. It is not verified.'); this.eOk.set(true); },
      error: e => { this.eMsg.set(problemText(e)); this.eOk.set(false); } });
  }
  private me = inject(AuthService).user;
  reset() { this.askReset.set(false); this.api.resetAccount(this.uid, this.vMethod(), this.vRef()).subscribe({ next: c => this.made.set(c), error: e => { this.msg.set(resetRefusal(e, this.me()?.emailVerified)); this.ok.set(false); } }); }
}

/** Decision 5: the server answers a generic 403; an officer whose own address is unverified is told what to do. */
export function resetRefusal(e: any, ownEmailVerified: boolean | undefined): string {
  return e?.status === 403 && ownEmailVerified === false
    ? 'Verify your own Gmail address in Profile & Security before resetting another account\'s password.'
    : problemText(e);
}
