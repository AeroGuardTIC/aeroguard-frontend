import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { problemText } from '../../core/load';
import { Hero, Icon, Kpi, MockNote, Panel } from '../shared/ui';
import { validateFiles } from './validate';

export interface QItem { file: File; status: 'READY' | 'UPLOADING' | 'DONE' | 'FAILED' | 'CANCELLED'; note: string }

@Component({
  selector: 'app-upload',
  imports: [Hero, Kpi, Panel, RouterLink, MockNote, Icon],
  template: `
    <ag-hero eyebrow="Post-flight · Evidence upload" [title]="'Upload evidence · ' + code" sub="Upload private drone video (MP4/MOV) and images (JPEG/PNG) to an authorized flight. Uploading never triggers AI." tag="MOV · MP4 · JPG · PNG" [link]="'/flights/' + code + '/media'" linkLabel="View evidence" />
    <ag-mock text="Files are validated here but NOT transferred anywhere." />
    <div class="kpis">
      <ag-kpi icon="flights" label="Selected flight" [value]="code" note="Authorized flight" />
      <ag-kpi icon="evidence" label="Queued files" [value]="items().length" note="Passed client checks" />
      <ag-kpi icon="check" label="Accepted" [value]="n('DONE')" note="Upload completed" />
      <ag-kpi icon="alert" label="Needs attention" [value]="n('FAILED') + errors().length" note="Failed or rejected" />
    </div>
    <div class="split2">
      <ag-panel title="Add evidence" tag="Images and video" tone="blue">
        <div class="drop" [class.over]="over()" (dragover)="$event.preventDefault(); over.set(true)" (dragleave)="over.set(false)" (drop)="drop($event)">
          <ag-icon name="upload" /><b>Drag & drop drone files here</b><span>or choose from your device</span>
          <label class="btn" for="files"><ag-icon name="evidence" /> Select files</label>
          <input id="files" class="sr-only" type="file" multiple accept="image/jpeg,image/png,video/mp4,video/quicktime" (change)="pick($event)" />
        </div>
        <p class="chips"><span class="pill">JPEG / PNG up to 25 MB</span><span class="pill">MP4 / MOV up to 2 GB</span><span class="pill info">One file per request</span></p>
        <div aria-live="polite">@for (e of errors(); track e) { <p class="err" role="alert">{{ e }}</p> }</div>
      </ag-panel>
      <ag-panel title="Mission, flight & capture context" tag="PHI / authorized editor">
        <dl class="ctx"><dt>Flight (required)</dt><dd>{{ code }}</dd><dt>Evidence source</dt><dd>Post-flight transfer (recorded by the server)</dd><dt>Mission</dt><dd>Resolved from the flight by the server</dd></dl>
        <div class="note-box"><ag-icon name="shield" /><span><b>Private evidence custody.</b> Original files are preserved. GPS and time provenance is captured separately; derived coordinates are not invented.</span></div>
        <p class="acts"><button class="btn outline" type="button" (click)="validate()"><ag-icon name="check" /> Validate selection</button></p>
        @if (vmsg()) { <p class="pill" role="status">{{ vmsg() }}</p> }
      </ag-panel>
      <ag-panel title="Processing & validation rules" tag="Backend-aligned">
        <div class="list-rows"><div><span class="tile-ico"><ag-icon name="alert" /></span><span><b>Per-file outcomes</b><small>One failed file never invalidates accepted files.</small></span></div>
          <div><span class="tile-ico"><ag-icon name="ai" /></span><span><b>AI is started separately</b><small>After upload, choose records and start analysis manually.</small></span></div>
          <div><span class="tile-ico"><ag-icon name="pin" /></span><span><b>No GPS is invented</b><small>Location provenance is shown only when the server supplies it.</small></span></div></div>
      </ag-panel>
    </div>
    <ag-panel title="Upload queue" [tag]="items().length + ' file(s)'">
      @if (!items().length) { <p>No files selected yet.</p> } @else {
        <div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table><caption class="sr-only">Upload queue</caption><thead><tr><th>File</th><th>Type</th><th>Size</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>@for (i of items(); track $index) { <tr><td>{{ i.file.name }}</td><td>{{ i.file.type.split('/')[1] }}</td><td>{{ mb(i.file.size) }} MB</td>
            <td><span class="pill" [class.bad]="i.status === 'FAILED'" [class.mute]="i.status === 'CANCELLED'" [class.info]="i.status === 'UPLOADING'">{{ i.status }}</span> {{ i.note }}
              @if (i.status === 'UPLOADING') { <progress aria-label="Uploading"></progress> }</td>
            <td>@if (i.status === 'READY' || i.status === 'UPLOADING') { <button class="rowbtn" type="button" (click)="cancel($index)">Cancel</button> }
                @if (i.status === 'FAILED' || i.status === 'CANCELLED') { <button class="rowbtn" type="button" (click)="retry($index)">Retry</button> }</td></tr> }</tbody></table></div>
        <p><button class="btn" type="button" (click)="start()" [disabled]="busy() || !pending()"><ag-icon name="upload" /> {{ busy() ? 'Uploading…' : 'Upload ' + pending() + ' file(s)' }}</button> <a class="btn outline" [routerLink]="['/flights', code, 'media']">Back to evidence</a></p>
      }
    </ag-panel>`,
  styles: `.ctx { display: grid; grid-template-columns: 1fr 1.5fr; gap: .4rem 1rem; margin: 0 0 .75rem; } .ctx dt { color: var(--ag-muted); font-size: 13px; } .ctx dd { margin: 0; font-weight: 600; } .acts { margin: .5rem 0 0; } .drop { border: 2px dashed var(--ag-primary); border-radius: 14px; background: #f3faf5; padding: 1.5rem; display: grid; justify-items: center; gap: .4rem; text-align: center; ag-icon { font-size: 44px; color: var(--ag-primary); } span { color: var(--ag-muted); font-size: 14px; } }
    .drop.over { background: var(--ag-primary-soft); border-style: solid; } progress { width: 100px; vertical-align: middle; accent-color: var(--ag-primary); }`,
})
export class Upload {
  api = inject(DataApi); code = inject(ActivatedRoute).snapshot.paramMap.get('code')!;
  vmsg = signal("");
  validate() { const n = this.items().filter(i => i.status === "READY").length; this.vmsg.set(n ? n + " file(s) passed the client checks and are ready to upload." : "No valid files queued. Select files first."); }
  items = signal<QItem[]>([]); errors = signal<string[]>([]); busy = signal(false); over = signal(false);
  mb = (n: number) => (n / 1_000_000).toFixed(1);
  n = (s: string) => this.items().filter(i => i.status === s).length;
  pending = () => this.items().filter(i => i.status === 'READY').length;
  pick(ev: Event) { this.add(Array.from((ev.target as HTMLInputElement).files ?? [])); (ev.target as HTMLInputElement).value = ''; }
  drop(ev: DragEvent) { ev.preventDefault(); this.over.set(false); this.add(Array.from(ev.dataTransfer?.files ?? [])); }
  add(files: File[]) {
    const r = validateFiles(files); this.errors.set(r.errors);
    this.items.update(l => [...l, ...r.valid.map(i => ({ file: files[i], status: 'READY' as const, note: '' }))]);
  }
  private set(i: number, p: Partial<QItem>) { this.items.update(l => l.map((x, k) => (k === i ? { ...x, ...p } : x))); }
  cancel(i: number) { this.set(i, { status: 'CANCELLED', note: 'cancelled' }); }
  retry(i: number) { this.set(i, { status: 'READY', note: '' }); }
  async start() {
    this.busy.set(true);
    for (let i = 0; i < this.items().length; i++) {
      if (this.items()[i].status !== 'READY') continue;
      this.set(i, { status: 'UPLOADING', note: '' });
      await new Promise<void>(res => this.api.uploadMedia(this.code, this.items()[i].file).subscribe({
        next: m => { if (this.items()[i].status === 'UPLOADING') this.set(i, { status: 'DONE', note: m.duplicateOfMediaId ? 'duplicate of an earlier upload' : '' }); res(); },
        error: e => { this.set(i, { status: 'FAILED', note: problemText(e, 'Upload failed.') }); res(); },
      }));
    }
    this.busy.set(false);
  }
}
