import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { Hero, MockNote, Panel } from '../shared/ui';

/** Mission activity/audit: the backend endpoint is HELD (CR-AUDIT-01). Honest unavailable state, no fabricated history. */
@Component({
  selector: 'app-mission-activity',
  imports: [Hero, Panel, MockNote],
  template: `
    <ag-hero [subject]="'Mission ' + code" eyebrow="Mission activity · Redacted audit" title="Mission Activity" sub="Redacted mission activity for authorized readers." [tag]="'Mission ' + code" link="/missions/{{ code }}" linkLabel="Back to Mission" />
    <ag-mock text="Presentation-only sample. The mission audit endpoint is HELD." />
    <ag-panel title="Mission-scoped audit timeline" tag="Redacted · read-only">
      @if (api.isMock) {
        <p class="note-box warn">DEMO CONTENT: no audit endpoint is connected. Live filtering, export and sensitive-event access remain disabled.</p>
        <div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table><caption class="sr-only">Sample audit</caption><thead><tr><th>When (example)</th><th>Actor</th><th>Mission event</th><th>Access</th><th>State</th></tr></thead>
          <tbody><tr><td>12 Nov · 08:14</td><td>PHI-0001</td><td>Image upload accepted</td><td>Owner</td><td><span class="pill info">EXAMPLE</span></td></tr><tr><td>12 Nov · 09:25</td><td>PHI-0001</td><td>AI attempt requested</td><td>Owner</td><td><span class="pill info">EXAMPLE</span></td></tr><tr><td>12 Nov · 09:31</td><td>PHI-0002</td><td>Review version saved</td><td>Editor</td><td><span class="pill info">EXAMPLE</span></td></tr></tbody></table></div>
      } @else { <p class="note-box warn">BACKEND INTEGRATION DEFERRED: the mission audit endpoint is held independently of account security logs, so no history is shown rather than inventing one.</p> }
    </ag-panel>
    <div class="split2b"><ag-panel title="Read access policy" tag="Read-only design"><div class="list-rows"><div><span><b>Same authorized mission only</b><small>Owner, editor, viewer and supervised scope follow strict server policies.</small></span></div><div><span><b>Immediate revocation</b><small>Access removed mid-session must revoke protected views.</small></span></div><div><span><b>Sensitive fields redacted</b><small>No private paths, credentials or unrelated data.</small></span></div></div></ag-panel>
      <ag-panel title="Implementation gate" tag="Not implemented"><p class="note-box warn">Endpoint rollout: HELD. A hidden menu or button is not server authorization.</p></ag-panel></div>`,
  styles: `.split2b { display: grid; gap: 1rem; grid-template-columns: repeat(2, minmax(0, 1fr)); @media (max-width: 1199px) { grid-template-columns: 1fr; } } small { display: block; color: var(--ag-muted); }`,
})
export class MissionActivity { api = inject(DataApi); code = inject(ActivatedRoute).snapshot.paramMap.get('code')!; }
