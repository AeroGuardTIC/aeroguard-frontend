import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader } from '../../core/load';
import { activityMeta } from '../dashboard/dashboard';
import { StateView } from '../shared/state';
import { Time } from '../shared/time';
import { Hero, MockNote, Panel } from '../shared/ui';

/**
 * CR-AUDIT-01 mission activity (approval relayed by Thikal 2026-11-21): a redacted, read-only list for the mission's current
 * readers (Owner, supervising SPHI, Editor, Viewer). The server sends only allowlisted fields; no reasons, hashes or paths.
 */
@Component({
  selector: 'app-mission-activity',
  imports: [Hero, Panel, StateView, MockNote, Time],
  template: `
    <ag-hero [subject]="'Mission ' + code" eyebrow="Mission activity · Redacted audit" title="Mission Activity" sub="Redacted mission activity for authorized readers." [tag]="'Mission ' + code" link="/missions/{{ code }}" linkLabel="Back to Mission" />
    <ag-mock text="Illustrative rows only. The real list comes from the redacted mission audit." />
    <ag-panel title="Mission-scoped audit timeline" [tag]="(a.data()?.length ?? 0) + ' events · read-only'">
      <app-state [loading]="a.loading()" [error]="a.error()" [empty]="a.data()?.length === 0" emptyText="No activity recorded for this mission yet." (retry)="a.retry()">
        <div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table><caption class="sr-only">Mission activity</caption>
          <thead><tr><th>When (Sri Lanka)</th><th>Actor</th><th>Event</th><th>Flight</th><th>Change</th></tr></thead>
          <tbody>@for (x of a.data(); track $index) { <tr><td class="nw"><ag-time [utc]="x.occurredAtUtc" /></td><td>{{ x.actorUid }}</td><td>{{ label(x.action) }}</td><td>{{ x.flightCode ?? '—' }}</td><td>{{ x.summary?.replace('->', ' → ') ?? '—' }}</td></tr> }</tbody></table></div>
        <p class="muted">Newest first, up to 300 events. Account and security events are never part of mission activity.</p>
      </app-state>
    </ag-panel>
    <ag-panel title="Read access policy" tag="Read-only"><div class="list-rows"><div><span><b>Current mission readers only</b><small>Owner, supervising SPHI, and current Editor/Viewer grants. A revoked grant loses access at once.</small></span></div><div><span><b>Sensitive fields redacted</b><small>No reasons, file hashes, private paths, credentials or unrelated data.</small></span></div></div></ag-panel>`,
  styles: `.muted { color: var(--ag-muted); font-size: 13px; margin: .6rem 0 0; } small { display: block; color: var(--ag-muted); }`,
})
export class MissionActivity {
  api = inject(DataApi); code = inject(ActivatedRoute).snapshot.paramMap.get('code')!;
  a = loader(() => this.api.missionActivity(this.code)); label = (a: string) => activityMeta(a).label;
}
