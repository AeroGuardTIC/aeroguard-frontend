import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { DataApi } from '../../core/data.api';
import { loader } from '../../core/load';
import { Hero, StateView } from '../shared/state';

@Component({
  selector: 'app-dashboard',
  imports: [Hero, StateView, RouterLink],
  template: `
    <app-hero [title]="role() === 'SPHI' ? 'Supervisory Dashboard' : 'My Missions Dashboard'" sub="Scoped to the missions you own, share or supervise. Server-confirmed counts only." />
    @if (api.isMock) { <p><span class="badge mock">MOCK DATA</span></p> }
    <app-state [loading]="m.loading()" [error]="m.error()" (retry)="m.retry()">
      <div class="grid cols-4">
        <div class="card"><h3>Missions</h3><div class="kpi">{{ m.data()?.length }}</div><small>In your scope</small></div>
        <div class="card"><h3>Pending reviews</h3><div class="kpi">—</div><small>Not verified</small></div>
        <div class="card"><h3>AI jobs</h3><div class="kpi">—</div><small>Not verified</small></div>
        <div class="card"><h3>Reports</h3><div class="kpi">—</div><small>Not verified</small></div>
      </div>
      <div class="card"><h2>Post-flight workflow</h2><p>Drone Video → Post-flight Transfer → Frame Extraction → YOLO11 Inference → PHI/SPHI Review → Reporting</p>
        <a class="btn" routerLink="/missions">Open missions</a></div>
    </app-state>`,
})
export class Dashboard { api = inject(DataApi); role = inject(AuthService).role; m = loader(() => this.api.missions()); }
