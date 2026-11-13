import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Hero } from './state';

@Component({
  selector: 'app-held',
  imports: [Hero],
  template: `<app-hero title="Feature held — approval required" sub="Field inspection, corrective actions, reinspection, case closure and farming features are planned only." />
    <p class="held">PLANNED / NOT YET ENABLED. No actions or API requests exist for these workflows.</p>`,
})
export class Held {}

@Component({
  selector: 'app-forbidden',
  imports: [Hero, RouterLink],
  template: `<app-hero title="Access denied" sub="Your role cannot open this page." /><p><a class="btn" routerLink="/">Back to start</a></p>`,
})
export class Forbidden {}
