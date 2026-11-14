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
    <ag-hero eyebrow="AeroGuard" [title]="role() === 'SPHI' ? 'Supervisory Dashboard' : 'Drone-Assisted Mosquito Breeding-Risk Monitoring'" sub="Post-flight evidence analysis, AI detection and professional verification for public health action." [tag]="role() === 'SPHI' ? 'Unit scope' : 'Owned & shared missions'" link="/missions" linkLabel="Open missions" />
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
            <div class="qa"><a class="btn" routerLink="/evidence"><ag-icon name="upload" /> Upload evidence <ag-icon class="go" name="arrow" /></a><a class="btn outline" routerLink="/analysis"><ag-icon name="ai" /> Start AI analysis <ag-icon class="go" name="arrow" /></a><a class="btn outline" routerLink="/review"><ag-icon name="review" /> Review detections <ag-icon class="go" name="arrow" /></a><a class="btn outline" routerLink="/reports"><ag-icon name="reports" /> Generate report <ag-icon class="go" name="arrow" /></a></div>
          </ag-panel>
        </div>
        <div class="split2b">
          <ag-panel title="Breeding-risk summary" [tag]="api.isMock ? 'SYNTHETIC DEMONSTRATION' : 'Not available'" [tone]="api.isMock ? 'blue' : 'green'">
            @if (api.isMock) {
              <div class="donut-wrap"><div class="donut" role="img" aria-label="Synthetic risk distribution: high 12 percent, moderate 28, low 52, not assessed 8"><span><b>1,284</b>sites</span></div>
                <ul class="lg"><li><i style="background:#d83a2e"></i>High risk <b>12%</b></li><li><i style="background:#f0b429"></i>Moderate <b>28%</b></li><li><i style="background:#2faa63"></i>Low <b>52%</b></li><li><i style="background:#aab4ac"></i>Not assessed <b>8%</b></li></ul></div>
              <p class="note-box info">Synthetic demonstration values. Real risk statistics need verified, human-reviewed records.</p>
            } @else { <p class="note-box warn">Risk summary is not available from the server yet. No figures are shown.</p> }
          </ag-panel>
          <ag-panel title="Recent activity" [tag]="api.isMock ? 'SYNTHETIC DEMONSTRATION' : 'Not available'">
            @if (api.isMock) { <ul class="act"><li><b>Evidence uploaded</b> · AG-FLT-034 <small>8 minutes ago</small></li><li><b>AI analysis completed</b> · mock job <small>15 minutes ago</small></li><li><b>Review updated</b> · 2 frames <small>32 minutes ago</small></li><li><b>Report generated</b> · MOCK-RPT-002 <small>1 hour ago</small></li></ul> }
            @else { <p class="note-box warn">No activity feed is available from the server yet.</p> }
          </ag-panel>
        </div>
        <ag-panel title="Recent missions" tag="Latest">
          <app-state [loading]="m.loading()" [error]="m.error()" [empty]="m.data()?.items?.length === 0" (retry)="m.retry()">
            <div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table><caption class="sr-only">Recent missions</caption><thead><tr><th>Mission ID</th><th>Name</th><th>Date</th><th>State</th><th>Flights</th></tr></thead>
              <tbody>@for (r of m.data()?.items?.slice(0, 4); track r.code) { <tr><td><a [routerLink]="['/missions', r.code]"><b>{{ r.code }}</b></a></td><td>{{ r.name }}</td><td>{{ r.missionDate }}</td><td><span [class]="'pill ' + tone(r.state)">{{ r.state }}</span></td><td>{{ r.flightCount }}</td></tr> }</tbody></table></div>
          </app-state>
        </ag-panel>
      }
    </app-state>`,
  styles: `.split2b { display: grid; gap: 1rem; grid-template-columns: repeat(2, minmax(0, 1fr)); @media (max-width: 1199px) { grid-template-columns: 1fr; } } .donut-wrap { display: flex; gap: 1.25rem; align-items: center; flex-wrap: wrap; } .donut { width: 150px; height: 150px; border-radius: 50%; box-shadow: 0 2px 8px rgb(16 56 38 / 12%); background: conic-gradient(#d83a2e 0 12%, #f0b429 12% 40%, #2faa63 40% 92%, #aab4ac 92% 100%); display: grid; place-items: center; span { background: #fff; width: 96px; height: 96px; border-radius: 50%; display: grid; place-content: center; text-align: center; font-size: 12px; b { font-size: 20px; } } } .lg { list-style: none; padding: 0; margin: 0; display: grid; gap: .35rem; li { display: flex; gap: .5rem; align-items: center; } i { width: 12px; height: 12px; border-radius: 50%; display: inline-block; } b { margin-left: auto; font-variant-numeric: tabular-nums; } } .act { list-style: none; padding: 0; margin: 0; li { padding: .5rem 0; border-top: 1px solid var(--ag-border); display: flex; gap: .5rem; flex-wrap: wrap; &:first-child { border-top: 0; } } small { color: var(--ag-muted); margin-left: auto; } } .bar { display: grid; grid-template-columns: 90px 1fr 30px; gap: .6rem; align-items: center; margin: .5rem 0; } .track { background: #e7efe9; border-radius: 999px; height: 10px; overflow: hidden; box-shadow: inset 0 1px 1px rgb(16 56 38 / 10%); } i { display: block; height: 100%; border-radius: 999px; background: linear-gradient(90deg, #2faa63, var(--ag-primary)); } .bar b { font-variant-numeric: tabular-nums; text-align: right; } .bar > span { color: var(--ag-muted); font-size: 14px; }
    .flow { list-style: none; display: grid; grid-template-columns: repeat(5, 1fr); gap: .3rem; padding: 0; margin: 0; text-align: center; font-size: 12px; font-weight: 600; li { display: grid; justify-items: center; gap: .2rem; } small { color: var(--ag-muted); font-weight: 400; } }
    .flow li { position: relative; } .flow li:not(:last-child)::after { content: ""; position: absolute; top: 20px; left: calc(50% + 24px); right: calc(-50% + 24px); height: 2px; background: var(--ag-line); } .dot { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: #eef1ef; color: var(--ag-muted); font-size: 18px; box-shadow: inset 0 0 0 1px var(--ag-line); } .dot.ok { background: linear-gradient(145deg, #2faa63, var(--ag-primary)); color: #fff; box-shadow: 0 2px 6px rgb(15 98 65 / 25%); } .qa { display: grid; gap: .6rem; } .qa .btn { justify-content: flex-start; } .qa .go { margin-left: auto; opacity: .7; }`,
})
export class Dashboard {
  api = inject(DataApi); role = inject(AuthService).role; tone = stateTone;
  d = loader(() => this.api.dashboard()); m = loader(() => this.api.missions());
  keys = (o: Record<string, number>) => Object.keys(o);
  sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);
  pairs = (r: Record<string, number>) => Object.entries(r).map(([k, v]) => `${k} ${v}`).join(' · ') || '—';
  w = (v: number, o: Record<string, number>) => Math.round((v / Math.max(1, ...Object.values(o))) * 100);
}
