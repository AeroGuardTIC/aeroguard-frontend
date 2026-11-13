import { Component, signal } from '@angular/core';
import { Hero } from '../shared/state';
import { validateImages } from './validate';

@Component({
  selector: 'app-upload',
  imports: [Hero],
  template: `
    <app-hero title="Upload evidence" sub="Post-flight images (JPEG/PNG, up to 25 MB each, 100 per upload). Video upload follows the same flow." />
    <div class="card">
      <label for="files">Select images</label>
      <input id="files" type="file" multiple accept="image/jpeg,image/png" (change)="pick($event)" />
      @for (e of errors(); track e) { <p class="err" role="alert">{{ e }}</p> }
      @if (valid().length) { <p role="status">{{ valid().length }} file(s) passed client checks.</p> }
      <p class="held">Transfer to the server is pending: the backend upload endpoint is not yet available, so nothing is sent.</p>
      <button class="btn" type="button" disabled aria-disabled="true">Upload (pending backend)</button>
    </div>`,
})
export class Upload {
  valid = signal<string[]>([]); errors = signal<string[]>([]);
  pick(ev: Event) {
    const files = Array.from((ev.target as HTMLInputElement).files ?? []);
    const r = validateImages(files); this.valid.set(r.valid); this.errors.set(r.errors);
  }
}
