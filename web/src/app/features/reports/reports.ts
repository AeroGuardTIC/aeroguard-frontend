import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Hero } from '../shared/state';

/** Reports, analytics and audit: no backend endpoints exist (BE-4). This page is an honest BLOCKED state, not a mock. */
@Component({
  selector: 'app-reports',
  imports: [Hero],
  template: `
    <app-hero [title]="d['title']" [sub]="d['intro']" />
    <div class="card"><h2>Not available yet</h2>
      <p class="held"><b>BLOCKED:</b> the backend exposes no reporting, analytics or audit endpoint, so no figures or documents are shown. This avoids presenting unverified numbers as real.</p>
      <button class="btn" type="button" disabled aria-disabled="true">Download PDF (unavailable)</button></div>`,
})
export class Reports { d = inject(ActivatedRoute).snapshot.data; }
