import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader } from '../../core/load';
import { StateView } from './state';
import { Hero, Icon, MockNote, Panel } from './ui';

@Component({
  selector: 'app-notifications',
  imports: [Hero, Panel, StateView, MockNote, RouterLink, Icon],
  template: `
    <ag-hero eyebrow="Account · Updates" title="Notifications" sub="Mission-scoped, authorized updates only." tag="Authorized updates" />
    <ag-mock />
    <ag-panel title="Inbox" [tag]="unread() + ' unread'">
      <div class="chips"><button class="chipbtn" type="button" [attr.aria-pressed]="!onlyNew()" (click)="onlyNew.set(false)">All</button><button class="chipbtn" type="button" [attr.aria-pressed]="onlyNew()" (click)="onlyNew.set(true)">Unread</button></div>
      <app-state [loading]="n.loading()" [error]="n.error()" [empty]="shown().length === 0" (retry)="n.retry()">
        <div class="list-rows">@for (x of shown(); track x.id) { <div><span class="tile-ico"><ag-icon name="bell" /></span><span><b>{{ x.text }} @if (!x.read) { <span class="pill">NEW</span> }</b>
          <a [routerLink]="x.link" (click)="read(x.id)">Open</a> · @if (!x.read) { <button class="rowbtn" type="button" (click)="read(x.id)">Mark read</button> }</span></div> }</div>
      </app-state>
    </ag-panel>`,
})
export class Notifications {
  api = inject(DataApi); n = loader(() => this.api.notifications()); onlyNew = signal(false);
  shown = () => (this.n.data() ?? []).filter(x => !this.onlyNew() || !x.read);
  unread = () => (this.n.data() ?? []).filter(x => !x.read).length;
  read(id: string) { this.api.markRead(id).subscribe({ next: () => this.n.retry(), error: () => undefined }); }
}
