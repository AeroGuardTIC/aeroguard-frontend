import { Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { DataApi } from '../../core/data.api';

/** Frame preview. Fetches the protected image as a blob (bearer-authenticated); falls back to a labelled placeholder. */
@Component({
  selector: 'ag-frame',
  template: `<div class="f" [attr.role]="'img'" [attr.aria-label]="alt()">
      @if (url()) { <img [src]="url()" [alt]="alt()" /> } @else { <span class="ph">No preview image{{ api.isMock ? ' (synthetic placeholder)' : '' }}</span> }
      <ng-content /></div>`,
  styles: `.f { position: relative; aspect-ratio: 16/9; border-radius: 10px; overflow: hidden; background: linear-gradient(135deg, #2f7d46, #98c9a2); } img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .ph { position: absolute; left: .6rem; bottom: .5rem; font-size: 11px; color: #fff; background: rgb(0 0 0 / 45%); padding: .1rem .5rem; border-radius: 6px; }`,
})
export class FrameImg {
  api = inject(DataApi); frameId = input.required<string>(); alt = input('Frame');
  url = signal('');
  constructor() {
    effect(() => {
      const id = this.frameId(); untracked(() => this.revoke());
      this.api.frameBlob(id).subscribe({ next: b => b.size > 0 && untracked(() => this.url.set(URL.createObjectURL(b))), error: () => undefined });
    });
    inject(DestroyRef).onDestroy(() => this.revoke());
  }
  private revoke() { if (this.url()) URL.revokeObjectURL(this.url()); this.url.set(''); }
}
