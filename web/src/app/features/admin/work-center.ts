import { Component } from '@angular/core';
import { Hero, Panel } from '../shared/ui';

/** SPHI work center (archive/reopen/dispute queue). No backend endpoint: shown as an honest unavailable state. */
@Component({
  selector: 'app-work-center',
  imports: [Hero, Panel],
  template: `
    <ag-hero eyebrow="SPHI · Supervisory queue" title="Work Center" sub="Dispute resolution and archive/reopen requests for your group." tag="SPHI group scope" />
    <ag-panel title="Queue" tag="Backend deferred">
      <p class="note-box warn">BACKEND INTEGRATION DEFERRED: dispute resolution, archive and reopen queues have no backend endpoint yet, so no items are shown. Transfer and custody actions are HELD.</p>
    </ag-panel>`,
})
export class WorkCenter {}
