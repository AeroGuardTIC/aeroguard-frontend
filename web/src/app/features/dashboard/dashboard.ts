import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { DataApi } from '../../core/data.api';
import { loader } from '../../core/load';
import { StateView } from '../shared/state';
import { Hero, Icon, Kpi, MockNote, Panel } from '../shared/ui';
import { stateTone } from '../missions/missions';

/** Role dashboard. Shows only server-supplied counts; unavailable panels show a dash, never an invented number. */
@Component({
  selector: 'app-dashboard',
  imports: [Hero, Kpi, Panel, StateView, RouterLink, Icon, MockNote],
  template: `
    <ag-hero eyebrow="AeroGuard · Phase 2" [title]="role() === 'SPHI' ? 'Supervisory Dashboard' : 'Drone-Assisted Mosquito Breeding-Risk Monitoring'" sub="Post-flight evidence analysis, AI detection and professional verification for public health action." [tag]="role() === 'SPHI' ? 'Unit scope' : 'Owned & shared missions'" link="/missions" linkLabel="Open missions" />
    <ag-mock />
    <app-state [loading]="d.loading()" [error]="d.error()" (retry)="d.retry()">
      @if (d.data(); as x) {
        <div class="kpis">
          <ag-kpi icon="missions" label="Total missions" [value]="sum(x.missionsByState)" [note]="pairs(x.missionsByState)" />
          <ag-kpi icon="evidence" label="Evidence items" [value]="x.images + x.videos" [note]="x.images + ' images · ' + x.videos + ' videos'" />
          <ag-kpi icon="ai" label="AI detections" [value]="x.realDetections + x.mockDetections" [note]="x.realDetections + ' real · ' + x.mockDetections + ' mock'" />
          <ag-kpi icon="frame" label="Extracted frames" [value]="x.extractedFrames" note="From completed videos" />
        </div>
        <div class="split3">
          <ag-panel title="Flight state summary" tag="Server counts">
            @for (k of keys(x.flightsByState); track k) { <div class="bar"><span>{{ k }}</span><div class="track"><i [style.width.%]="w(x.flightsByState[k], x.flightsByState)"></i></div><b>{{ x.flightsByState[k] }}</b></div> }
            @if (!keys(x.flightsByState).length) { <p>No flights yet.</p> }
          </ag-panel>
          <ag-panel title="Post-flight processing workflow">
            <ol class="flow"><li><span class="dot ok"><ag-icon name="check" /></span>Upload<small>{{ x.images + x.videos }} items</small></li><li><span class="dot ok"><ag-icon name="frame" /></span>Frames<small>{{ x.extractedFrames }}</small></li>
              <li><span class="dot"><ag-icon name="ai" /></span>AI<small>{{ x.realDetections + x.mockDetections }} candidates</small></li><li><span class="dot"><ag-icon name="review" /></span>Review<small>not reported</small></li><li><span class="dot"><ag-icon name="reports" /></span>Report<small>not reported</small></li></ol>
            @if (x.notAvailable.length) { <p class="note-box warn">Not available from the server: {{ x.notAvailable.join(', ') }}</p> }
          </ag-panel>
          <ag-panel title="Quick actions">
            <div class="qa"><a class="btn" routerLink="/evidence"><ag-icon name="upload" /> Upload evidence</a><a class="btn outline" routerLink="/analysis"><ag-icon name="ai" /> Start AI analysis</a><a class="btn outline" routerLink="/review"><ag-icon name="review" /> Review detections</a><a class="btn outline" routerLink="/reports"><ag-icon name="reports" /> Generate report</a></div>
          </ag-panel>
        </div>
        <ag-panel title="Recent missions" tag="Latest">
          <app-state [loading]="m.loading()" [error]="m.error()" [empty]="m.data()?.items?.length === 0" (retry)="m.retry()">
            <div class="table-wrap"><table><caption class="sr-only">Recent missions</caption><thead><tr><th>Mission ID</th><th>Name</th><th>Date</th><th>State</th><th>Flights</th></tr></thead>
              <tbody>@for (r of m.data()?.items?.slice(0, 4); track r.code) { <tr><td><a [routerLink]="['/missions', r.code]"><b>{{ r.code }}</b></a></td><td>{{ r.name }}</td><td>{{ r.missionDate }}</td><td><span [class]="'pill ' + tone(r.state)">{{ r.state }}</span></td><td>{{ r.flightCount }}</td></tr> }</tbody></table></div>
          </app-state>
        </ag-panel>
      }
    </app-state>`,
  styles: `.bar { display: grid; grid-template-columns: 90px 1fr 30px; gap: .6rem; align-items: center; margin: .5rem 0; } .track { background: #e7efe9; border-radius: 999px; height: 12px; overflow: hidden; } i { display: block; height: 100%; background: var(--ag-primary); }
    .flow { list-style: none; display: grid; grid-template-columns: repeat(5, 1fr); gap: .3rem; padding: 0; margin: 0; text-align: center; font-size: 12px; font-weight: 600; li { display: grid; justify-items: center; gap: .2rem; } small { color: var(--ag-muted); font-weight: 400; } }
    .dot { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: #eef1ef; color: var(--ag-muted); font-size: 18px; } .dot.ok { background: var(--ag-primary); color: #fff; } .qa { display: grid; gap: .5rem; }`,
})
export class Dashboard {
  api = inject(DataApi); role = inject(AuthService).role; tone = stateTone;
  d = loader(() => this.api.dashboard()); m = loader(() => this.api.missions());
  keys = (o: Record<string, number>) => Object.keys(o);
  sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);
  pairs = (r: Record<string, number>) => Object.entries(r).map(([k, v]) => `${k} ${v}`).join(' · ') || '—';
  w = (v: number, o: Record<string, number>) => Math.round((v / Math.max(1, ...Object.values(o))) * 100);
}
