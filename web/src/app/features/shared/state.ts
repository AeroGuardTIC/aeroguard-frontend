import { Component, input, output } from '@angular/core';
import { Icon } from './ui';
export { Hero } from './ui';

/** Shared loading / error / empty / mock indicators. */
@Component({
  selector: 'app-state',
  imports: [Icon],
  template: `
    @if (loading()) { <p class="card ag-loading" role="status"><span class="ag-spin" aria-hidden="true"></span>Loading…</p> }
    @else if (error()) { <div class="ag-error" role="alert"><ag-icon name="alert" />{{ error() }} <button class="btn outline" type="button" (click)="retry.emit()">Retry</button></div> }
    @else if (empty()) { <div class="empty-state" role="status"><span class="tile-ico"><ag-icon name="info" /></span><h2>Nothing to show yet</h2><p>{{ emptyText() }}</p></div> }
    @else { <ng-content /> }`,
})
export class StateView {
  loading = input(false); error = input(''); empty = input(false); emptyText = input('No records are available in your scope.');
  retry = output();
}

