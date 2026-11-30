import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Panel } from './ui';

/** HELD workflows: references stay for traceability; there are no routes, actions or API calls for them. */
@Component({
  selector: 'app-held',
  imports: [Panel],
  template: `
    <ag-panel title="Feature held — approval required" tag="Planned · not enabled">
      <ul>@for (h of held; track h) { <li>{{ h }} <span class="pill warn">HELD</span></li> }</ul>
      <p class="note-box warn">No active controls, routes or API requests exist for these workflows until a separate scope release.</p>
      <!-- Farming is cancelled, not held (project scope), so it is not listed as a planned feature. -->
      <p class="muted-note">Farming AI and paddy monitoring are cancelled and are not part of AeroGuard.</p>
      <p class="muted-note">GPS integration (drone GPS telemetry, GPS metadata import, GPS-video synchronization and GPS-based tracking) is outside the approved scope of this release. Missions use their recorded location.</p>
    </ag-panel>`,
})
export class Held { held = ['Field Inspection', 'Corrective Actions', 'Reinspection', 'Case Closure']; }

/** The page heading lives in the content (the image banner was removed, 2026-11-20). */
@Component({
  selector: 'app-forbidden',
  imports: [RouterLink],
  template: `<div class="empty-state">
      <h2>Access denied</h2><p>Your role cannot open this page.</p>
      <p><a class="btn" routerLink="/">Back to start</a></p></div>`,
})
export class Forbidden {}
