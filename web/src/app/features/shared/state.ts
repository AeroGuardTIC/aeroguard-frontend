import { Component, input, output } from '@angular/core';

/** Shared loading / error / empty / mock indicators. */
@Component({
  selector: 'app-state',
  template: `
    @if (loading()) { <p class="card" role="status">Loading…</p> }
    @else if (error()) { <div class="card held" role="alert">{{ error() }} <button class="btn outline" type="button" (click)="retry.emit()">Retry</button></div> }
    @else if (empty()) { <p class="card" role="status">Nothing to show yet.</p> }
    @else { <ng-content /> }`,
})
export class StateView {
  loading = input(false); error = input(''); empty = input(false);
  retry = output();
}

@Component({ selector: 'app-hero', template: `<div class="banner"><h1>{{ title() }}</h1><p>{{ sub() }}</p></div>` })
export class Hero { title = input.required<string>(); sub = input(''); }
