import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Hero } from '../shared/state';

@Component({
  selector: 'app-reports',
  imports: [Hero],
  template: `
    <app-hero [title]="d['title']" [sub]="d['intro']" />
    <div class="card"><h2>Readiness</h2>
      <p class="held">Report generation, versions, PDF download and analytics figures need the verified reporting API (pending). No figures are shown rather than showing unverified numbers.</p>
      <button class="btn" type="button" disabled aria-disabled="true">Download PDF (pending backend)</button></div>`,
})
export class Reports { d = inject(ActivatedRoute).snapshot.data; }
