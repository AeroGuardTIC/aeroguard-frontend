import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { problemText } from '../../core/load';
import { Hero } from '../shared/state';
import { validateFiles } from './validate';

interface Item { file: File; status: 'READY' | 'UPLOADING' | 'DONE' | 'FAILED'; note: string }

@Component({
  selector: 'app-upload',
  imports: [Hero, RouterLink],
  template: `
    <app-hero [title]="'Upload evidence · ' + code" sub="Drone video (MP4/MOV, up to 2 GB) and images (JPEG/PNG, up to 25 MB). Files upload one at a time; frames are extracted after upload." />
    @if (api.isMock) { <p><span class="badge mock">MOCK — files are NOT sent to a server</span></p> }
    <div class="card">
      <label for="files">Select files</label>
      <input id="files" type="file" multiple accept="image/jpeg,image/png,video/mp4,video/quicktime" (change)="pick($event)" />
      @for (e of errors(); track e) { <p class="err" role="alert">{{ e }}</p> }
      @if (items().length) {
        <div class="table-wrap"><table><caption class="sr-only">Upload queue</caption><thead><tr><th>File</th><th>Size</th><th>Status</th></tr></thead>
          <tbody>@for (i of items(); track i.file.name) { <tr><td>{{ i.file.name }}</td><td>{{ mb(i.file.size) }} MB</td><td><span class="badge" [class.bad]="i.status === 'FAILED'">{{ i.status }}</span> {{ i.note }}</td></tr> }</tbody></table></div>
        <p><button class="btn" type="button" (click)="start()" [disabled]="busy()">{{ busy() ? 'Uploading…' : 'Upload ' + items().length + ' file(s)' }}</button></p>
      }
      <p><a routerLink="/flights/{{ code }}/media">View evidence</a></p>
    </div>`,
})
export class Upload {
  api = inject(DataApi); code = inject(ActivatedRoute).snapshot.paramMap.get('code')!;
  items = signal<Item[]>([]); errors = signal<string[]>([]); busy = signal(false);
  mb = (n: number) => (n / 1_000_000).toFixed(1);
  pick(ev: Event) {
    const files = Array.from((ev.target as HTMLInputElement).files ?? []);
    const r = validateFiles(files);
    this.errors.set(r.errors);
    this.items.set(r.valid.map(i => ({ file: files[i], status: 'READY', note: '' })));
  }
  private set(i: number, p: Partial<Item>) { this.items.update(l => l.map((x, k) => (k === i ? { ...x, ...p } : x))); }
  async start() {
    this.busy.set(true);
    for (let i = 0; i < this.items().length; i++) {
      if (this.items()[i].status === 'DONE') continue;
      this.set(i, { status: 'UPLOADING', note: '' });
      await new Promise<void>(res => this.api.uploadMedia(this.code, this.items()[i].file).subscribe({
        next: m => { this.set(i, { status: 'DONE', note: m.duplicateOfMediaId ? 'duplicate of an earlier upload' : '' }); res(); },
        error: e => { this.set(i, { status: 'FAILED', note: problemText(e, 'Upload failed — retry.') }); res(); },
      }));
    }
    this.busy.set(false);
  }
}
