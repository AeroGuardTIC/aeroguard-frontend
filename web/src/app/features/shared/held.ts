import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Hero, Panel } from './ui';

/** HELD workflows: references stay for traceability; there are no routes, actions or API calls for them. */
@Component({
  selector: 'app-held',
  imports: [Hero, Panel],
  template: `
    <ag-hero eyebrow="Held scope" title="Feature held — approval required" sub="These workflows are planned only and are not enabled." tag="Planned · not enabled" />
    <ag-panel title="Held / out of scope" tag="No actions available">
      <ul>@for (h of held; track h) { <li>{{ h }} <span class="pill warn">HELD</span></li> }</ul>
      <p class="note-box warn">No active controls, routes or API requests exist for these workflows until a separate scope release.</p>
    </ag-panel>`,
})
export class Held { held = ['Field Inspection', 'Corrective Actions', 'Reinspection', 'Case Closure', 'Farming AI', 'Paddy monitoring']; }

@Component({
  selector: 'app-forbidden',
  imports: [Hero, RouterLink],
  template: `<ag-hero eyebrow="Unauthorized" title="Access denied" sub="Your role cannot open this page." /><p><a class="btn" routerLink="/">Back to start</a></p>`,
})
export class Forbidden {}
