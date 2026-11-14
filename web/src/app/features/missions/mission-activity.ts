import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Hero, Panel } from '../shared/ui';

/** Mission activity/audit: the backend endpoint is HELD (CR-AUDIT-01). Honest unavailable state, no fabricated history. */
@Component({
  selector: 'app-mission-activity',
  imports: [Hero, Panel],
  template: `
    <ag-hero eyebrow="Mission activity · Redacted audit" title="Mission Activity" sub="Redacted mission activity for authorized readers." [tag]="'Mission ' + code" link="/missions/{{ code }}" linkLabel="Back to Mission" />
    <ag-panel title="Activity history" tag="Endpoint held">
      <p class="note-box warn">BACKEND INTEGRATION DEFERRED: the mission audit endpoint is held independently of account security logs, so no history is shown rather than inventing one.</p>
    </ag-panel>`,
})
export class MissionActivity { code = inject(ActivatedRoute).snapshot.paramMap.get('code')!; }
