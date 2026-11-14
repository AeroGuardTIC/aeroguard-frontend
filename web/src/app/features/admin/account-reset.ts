import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { problemText } from '../../core/load';
import { CreatedAccountDto } from '../../core/models';
import { ConfirmDialog, Hero, MockNote, Panel } from '../shared/ui';
import { TempSecret } from './temp-secret';

@Component({
  selector: 'app-account-reset',
  imports: [Hero, Panel, ConfirmDialog, TempSecret, MockNote, RouterLink],
  template: `
    <ag-hero eyebrow="Super Admin · One-time reset" title="Reset Account Access" sub="Issue a new one-time temporary password. It is shown once, in this response only." tag="SA account scope" link="/admin/accounts" linkLabel="Back to Directory" />
    <ag-mock text="The reset is simulated; the secret shown is a placeholder, not a real credential." />
    <ag-panel [title]="'Reset ' + uid" tag="Protected action">
      <p>Resetting revokes existing sessions and forces a new first-login. The UserID <b>{{ uid }}</b> never changes.</p>
      @if (err()) { <p class="err" role="alert">{{ err() }}</p> }
      <p><button class="btn danger" type="button" (click)="ask.set(true)">Reset account…</button> <a class="btn outline" routerLink="/admin/accounts">Cancel</a></p>
    </ag-panel>
    <ag-confirm [open]="ask()" title="Reset this account?" [message]="'A new temporary password will be generated for ' + uid + '. This cannot be undone.'" confirmLabel="Generate temporary password" [danger]="true" (confirmed)="go()" (cancelled)="ask.set(false)" />
    @if (made(); as c) { <app-temp-secret [uid]="c.publicUid" [secret]="c.temporaryPassword" [mock]="api.isMock" (closed)="made.set(null)" /> }`,
})
export class AccountReset {
  api = inject(DataApi); uid = inject(ActivatedRoute).snapshot.paramMap.get('uid')!;
  ask = signal(false); made = signal<CreatedAccountDto | null>(null); err = signal('');
  go() { this.ask.set(false); this.api.resetAccount(this.uid).subscribe({ next: c => this.made.set(c), error: e => this.err.set(problemText(e)) }); }
}
