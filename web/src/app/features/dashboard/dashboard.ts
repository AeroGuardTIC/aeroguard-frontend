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
    <app-hero [title]="role() === 'SPHI' ? 'Supervisory Dashboard' : 'My Missions Dashboard'" sub="Counts of existing records within your scope. Panels without data are marked unavailable, never zero." />
    @if (api.isMock) { <p><span class="badge mock">MOCK DATA</span></p> }
    <app-state [loading]="d.loading()" [error]="d.error()" (retry)="d.retry()">
      @if (d.data(); as x) {
        <div class="grid cols-4">
          <div class="card"><h3>Missions</h3><div class="kpi">{{ sum(x.missionsByState) }}</div><small>{{ pairs(x.missionsByState) }}</small></div>
          <div class="card"><h3>Flights</h3><div class="kpi">{{ sum(x.flightsByState) }}</div><small>{{ pairs(x.flightsByState) }}</small></div>
          <div class="card"><h3>Media</h3><div class="kpi">{{ x.images + x.videos }}</div><small>{{ x.images }} images · {{ x.videos }} videos · {{ x.extractedFrames }} frames</small></div>
          <div class="card"><h3>Detections</h3><div class="kpi">{{ x.realDetections + x.mockDetections }}</div><small>{{ x.realDetections }} real · {{ x.mockDetections }} <span class="badge mock">MOCK</span> synthetic</small></div>
        </div>
        @if (x.notAvailable.length) { <p class="held">Not available from the server: {{ x.notAvailable.join(', ') }}</p> }
      }
      <div class="card"><h2>Post-flight workflow</h2><p>Drone Video → Post-flight Transfer → Frame Extraction → YOLO11 Inference → PHI/SPHI Review → Reporting</p>
        <a class="btn" routerLink="/missions">Open missions</a></div>
    </app-state>`,
})
export class Dashboard {
  api = inject(DataApi); role = inject(AuthService).role; d = loader(() => this.api.dashboard());
  sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);
  pairs = (r: Record<string, number>) => Object.entries(r).map(([k, v]) => `${k} ${v}`).join(' · ') || '—';
}
