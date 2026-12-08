import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { DataApi } from '../../core/data.api';
import { NotificationsService, canOpen } from '../../core/notifications';
import { StateView } from './state';
import { Hero, Icon, MockNote, Panel } from './ui';

/** Shows only notifications the signed-in role/user is authorized to see; Open is disabled when the target is not available to the role. */
@Component({
  selector: 'app-notifications',
  imports: [Hero, Panel, StateView, MockNote, RouterLink, Icon],
  template: `
    <ag-hero eyebrow="Account · Updates" title="Notifications" [sub]="scope()" tag="Authorized updates" />
    <ag-mock />
    <ag-panel title="Inbox" [tag]="svc.unread() + ' unread'">
      <div class="chips"><button class="chipbtn" type="button" [attr.aria-pressed]="!onlyNew()" (click)="onlyNew.set(false)">All ({{ svc.items().length }})</button><button class="chipbtn" type="button" [attr.aria-pressed]="onlyNew()" (click)="onlyNew.set(true)">Unread ({{ svc.unread() }})</button></div>
      <app-state [loading]="svc.loading()" [error]="svc.error()" [empty]="shown().length === 0" (retry)="svc.load()">
        <div class="list-rows">@for (x of shown(); track x.id) { <div><span class="tile-ico"><ag-icon name="bell" /></span><span><b>{{ x.text }} @if (!x.read) { <span class="pill">NEW</span> }</b>
          <span class="nacts">@if (open(x.link)) { <a class="rowlink" [routerLink]="x.link" [queryParams]="query(x)" (click)="svc.markRead(x.id)">Open <ag-icon name="arrow" /></a> } @else { <span class="muted">Not available for your role</span> }
          @if (!x.read) { <button class="chipbtn" type="button" (click)="svc.markRead(x.id)">Mark read</button> }</span></span></div> }</div>
      </app-state>
    </ag-panel>`,
  styles: `.nacts { display: flex; align-items: center; gap: .6rem; flex-wrap: wrap; margin-top: .15rem; } .nacts .chipbtn { min-height: 32px; font-size: 13px; } .muted { color: var(--ag-muted); font-size: 13px; }`,
})
export class Notifications {
  api = inject(DataApi); svc = inject(NotificationsService); private auth = inject(AuthService);
  onlyNew = signal(false);
  shown = computed(() => this.svc.items().filter(x => !this.onlyNew() || !x.read));
  open = (link: string) => canOpen(this.auth.role(), link);
  /** N1: only the AI review-ready notification opens the first outstanding required finding (Decision A landing); every
   *  other notification keeps its plain link. Never sets a verdict. */
  query = (x: { category: string; link: string }) => (x.category === 'AI' && /^\/flights\/[^/]+\/review$/.test(x.link) ? { start: 'required' } : null);
  scope = computed(() => (this.auth.role() === 'SA' ? 'Account administration and security updates only.' : this.auth.role() === 'SPHI' ? 'Supervisory, account and authorized mission updates.' : 'Updates for missions you own or are shared on.'));
}
