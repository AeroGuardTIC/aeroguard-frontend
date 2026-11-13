import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader } from '../../core/load';
import { Hero, StateView } from '../shared/state';

@Component({
  selector: 'app-missions',
  imports: [Hero, StateView, RouterLink],
  template: `
    <app-hero title="Missions" sub="Owned and shared missions. Access is enforced by the server." />
    @if (api.isMock) { <p><span class="badge mock">MOCK DATA</span></p> }
    <app-state [loading]="m.loading()" [error]="m.error()" [empty]="m.data()?.length === 0" (retry)="m.retry()">
      <div class="card table-wrap"><table>
        <caption class="sr-only">Missions</caption>
        <thead><tr><th>Mission</th><th>Name</th><th>Location</th><th>Date</th><th>Access</th><th>Flights</th><th>Actions</th></tr></thead>
        <tbody>@for (x of m.data(); track x.id) { <tr><td>{{ x.id }}</td><td>{{ x.name }}</td><td>{{ x.location }}</td><td>{{ x.date }}</td><td><span class="badge">{{ x.access }}</span></td><td>{{ x.flights }}</td>
          <td>
            @if (x.access !== 'SHARED · VIEWER' && x.status === 'ACTIVE') { <a routerLink="/flights/AG-FLT-034/upload">Upload</a> · }
            <a routerLink="/review">Review</a></td></tr> }</tbody>
      </table></div>
    </app-state>`,
})
export class Missions { api = inject(DataApi); m = loader(() => this.api.missions()); }
