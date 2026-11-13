import { Component, inject } from '@angular/core';
import { DataApi } from '../../core/data.api';
import { loader } from '../../core/load';
import { Hero, StateView } from './state';

@Component({
  selector: 'app-notifications',
  imports: [Hero, StateView],
  template: `
    <app-hero title="Notifications" sub="Unread and read updates." />
    @if (api.isMock) { <p><span class="badge mock">MOCK DATA</span></p> }
    <app-state [loading]="n.loading()" [error]="n.error()" [empty]="n.data()?.length === 0" (retry)="n.retry()">
      <ul class="card">@for (x of n.data(); track x.id) { <li>{{ x.text }} @if (!x.read) { <span class="badge">NEW</span> }</li> }</ul>
    </app-state>`,
})
export class Notifications { api = inject(DataApi); n = loader(() => this.api.notifications()); }
