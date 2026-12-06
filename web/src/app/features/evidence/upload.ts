import { Component, ElementRef, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { DataApi } from '../../core/data.api';
import { problemText } from '../../core/load';
import { MediaDto } from '../../core/models';
import { Tip } from '../shared/tip';
import { Hero, Icon, Kpi, MockNote, Panel } from '../shared/ui';
import { validateFiles } from './validate';

/** R6a: the server flagged this upload as byte-identical to an earlier one in the same flight. name = that original's file name, or null when this flight's list does not show it. */
export interface Dup { name: string | null; kept: boolean }
export interface QItem { file: File; status: 'READY' | 'UPLOADING' | 'DONE' | 'FAILED' | 'CANCELLED'; note: string; dup?: Dup }
export const dupText = (d: Dup) => 'Duplicate of ' + (d.name ? `"${d.name}"` : 'an earlier upload in this flight (original not available)') + ': the same file is already in this flight.';

@Component({
  selector: 'app-upload',
  imports: [Hero, Kpi, Panel, RouterLink, MockNote, Icon, Tip],
  template: `
    <ag-hero [subject]="'Flight ' + code" eyebrow="Post-flight · Evidence upload" [title]="'Upload evidence · ' + code" sub="Upload private drone video (MP4/MOV) and images (JPEG/PNG) to an authorized flight. Uploading never triggers AI." tag="MOV · MP4 · JPG · PNG" [link]="'/flights/' + code + '/media'" linkLabel="View evidence" />
    <ag-mock text="Files are validated here but NOT transferred anywhere." />
    <div class="kpis">
      <ag-kpi icon="flights" label="Selected flight" [value]="code" note="Authorized flight" />
      <ag-kpi icon="evidence" label="Queued files" [value]="items().length" note="Passed client checks" />
      <ag-kpi icon="check" label="Accepted" [value]="n('DONE')" note="Upload completed" />
      <ag-kpi icon="alert" label="Needs attention" [value]="n('FAILED') + errors().length" note="Failed or rejected" />
    </div>
    <div class="split2">
      <ag-panel title="Add evidence" tag="Images and video" tone="blue">
        <div class="drop" [class.over]="over()" aria-describedby="drop-help" (dragover)="$event.preventDefault(); over.set(true)" (dragleave)="leave($event)" (drop)="drop($event)">
          <span class="ico"><ag-icon name="upload" /></span>
          <b>{{ over() ? 'Release to add these files' : 'Drag & drop drone files here' }}</b><span id="drop-help" class="help">or choose from your device. JPEG, PNG, MP4 or MOV.</span>
          <button class="btn pick" type="button" (click)="fi.click()"><ag-icon name="evidence" /> Select files</button>
          <input id="files" #fi class="sr-only" type="file" multiple tabindex="-1" aria-hidden="true" accept="image/jpeg,image/png,video/mp4,video/quicktime" (change)="pick($event)" />
        </div>
        <p class="chips rules"><span class="pill">JPEG / PNG up to 25 MB</span><span class="pill">MP4 / MOV up to 2 GB</span><span class="pill info">One file per request</span></p>
        <div aria-live="polite">@for (e of errors(); track e) { <p class="note-box bad" role="alert"><ag-icon name="alert" /><span>{{ e }}</span></p> }</div>
      </ag-panel>
      <ag-panel title="Mission, flight & capture context" tag="PHI / authorized editor">
        <dl class="ctx"><dt>Flight (required)</dt><dd>{{ code }}</dd><dt>Evidence source</dt><dd>Post-flight transfer (recorded by the server)</dd><dt>Mission</dt><dd>Resolved from the flight by the server</dd></dl>
        <div class="note-box"><ag-icon name="shield" /><span><b>Private evidence custody.</b> Original files are preserved. GPS is not imported in this release; no coordinates are derived or invented.</span></div>
        <p class="acts"><button class="btn outline" type="button" (click)="validate()"><ag-icon name="check" /> Validate selection</button></p>
        @if (vmsg()) { <p class="pill" role="status">{{ vmsg() }}</p> }
      </ag-panel>
      <ag-panel title="Processing & validation rules" tag="Backend-aligned">
        <div class="list-rows"><div><span class="tile-ico"><ag-icon name="alert" /></span><span><b>Per-file outcomes</b><small>One failed file never invalidates accepted files.</small></span></div>
          <div><span class="tile-ico"><ag-icon name="ai" /></span><span><b>AI is started separately</b><small>After upload, choose records and start analysis manually.</small></span></div>
          <div><span class="tile-ico"><ag-icon name="pin" /></span><span><b>No GPS is invented</b><small>GPS import is not part of this release.</small></span></div></div>
      </ag-panel>
    </div>
    <ag-panel title="Upload queue" [tag]="items().length + ' file(s)'">
      @if (!items().length) { <div class="empty-state"><span class="tile-ico"><ag-icon name="evidence" /></span><h2>No files selected yet</h2><p>Files you add appear here so you can check them before uploading. Nothing starts until you press Upload, and AI analysis is never started automatically.</p></div> } @else {
        <div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table><caption class="sr-only">Upload queue</caption><thead><tr><th>File</th><th>Type</th><th>Size</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>@for (i of items(); track $index) { <tr><td class="fname"><span [agTip]="i.file.name">{{ i.file.name }}</span></td><td>{{ i.file.type.split('/')[1] }}</td><td class="nw">{{ size(i.file.size) }}</td>
            <td><span class="pill" [class.bad]="i.status === 'FAILED'" [class.mute]="i.status === 'CANCELLED'" [class.info]="i.status === 'UPLOADING'">{{ i.status }}</span> {{ i.note }}
              @if (i.status === 'UPLOADING') { <progress aria-label="Uploading"></progress> }
              @if (i.dup; as d) { <p class="note-box warn dup" [id]="'dup-' + $index" tabindex="-1"><ag-icon name="alert" /><span><b>{{ dupText(d) }}</b>
                @if (d.kept) { Both copies kept. } Removing a duplicate is not available yet.</span></p> }</td>
            <td>@if (i.status === 'READY' || i.status === 'UPLOADING') { <button class="btn sm outline" type="button" (click)="cancel($index)">Cancel</button> }
                @if (i.status === 'FAILED' || i.status === 'CANCELLED') { <button class="btn sm outline" type="button" (click)="retry($index)">Retry</button> }
                @if (i.dup && !i.dup.kept) { <button class="btn sm outline" type="button" [attr.aria-describedby]="'dup-' + $index" (click)="keep($index)"><ag-icon name="check" /> Keep both</button> }</td></tr> }</tbody></table></div>
        <p class="sr-only" role="status">{{ announce() }}</p>
        <p><button class="btn" type="button" (click)="start()" [disabled]="busy() || !pending()"><ag-icon name="upload" /> {{ busy() ? 'Uploading…' : 'Upload ' + pending() + ' file(s)' }}</button> <a class="btn outline" [routerLink]="['/flights', code, 'media']">Back to evidence</a></p>
      }
    </ag-panel>`,
  styles: `.ctx { display: grid; grid-template-columns: 1fr 1.5fr; gap: .4rem 1rem; margin: 0 0 .75rem; } .ctx dt { color: var(--ag-muted); font-size: 13px; } .ctx dd { margin: 0; font-weight: 600; } .acts { margin: .5rem 0 0; } .drop { border: 2px dashed #8fbea3; border-radius: 16px; background: linear-gradient(180deg, #fbfdfb, #f1f8f3); padding: 2rem 1.25rem; display: grid; justify-items: center; gap: .5rem; text-align: center; transition: border-color var(--ag-t-fast) var(--ag-ease-out), background-color var(--ag-t-fast) ease, box-shadow var(--ag-t-fast) var(--ag-ease-out);
      .ico { display: grid; place-items: center; width: 60px; height: 60px; border-radius: 16px; background: var(--ag-primary-soft); color: var(--ag-primary); font-size: 30px; transition: transform var(--ag-t-base) var(--ag-ease-out); } b { font-size: 17px; } .help { color: var(--ag-muted); font-size: 14px; max-width: 40ch; } .pick { min-height: 48px; padding: 0 1.4rem; border-radius: 12px; margin-top: .4rem; } }
    .drop.over { border-color: var(--ag-primary); border-style: solid; background: var(--ag-primary-soft); box-shadow: 0 0 0 4px rgb(22 125 82 / 14%); .ico { transform: translateY(calc(var(--ag-shift) * -.5)); } }
    .dup { margin: .4rem 0 0; max-width: 46ch; white-space: normal; } .dup ag-icon { flex: none; }
    .rules { margin: .75rem 0 .25rem; } .note-box.bad { background: #fde8e6; border-color: #f3c5c0; color: #8f1d14; margin-top: .5rem; }
    .fname span { display: block; max-width: 22ch; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; } progress { width: 100px; vertical-align: middle; display: block; margin-top: .3rem; }
    @media (pointer: coarse), (max-width: 767px) { .pick, td .btn.sm { min-height: 44px; } .pick { width: 100%; justify-content: center; } }`,
})
export class Upload {
  api = inject(DataApi); code = inject(ActivatedRoute).snapshot.paramMap.get('code')!; host = inject<ElementRef<HTMLElement>>(ElementRef);
  vmsg = signal(""); announce = signal(''); dupText = dupText;
  validate() { const n = this.items().filter(i => i.status === "READY").length; this.vmsg.set(n ? n + " file(s) passed the client checks and are ready to upload." : "No valid files queued. Select files first."); }
  items = signal<QItem[]>([]); errors = signal<string[]>([]); busy = signal(false); over = signal(false);
  size = (n: number) => (n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB');
  /** dragleave also fires when moving over child elements; only clear when the pointer really left the zone. */
  leave(ev: DragEvent) { const z = ev.currentTarget as HTMLElement; if (!ev.relatedTarget || !z.contains(ev.relatedTarget as Node)) this.over.set(false); }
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
  retry(i: number) { this.set(i, { status: 'READY', note: '', dup: undefined }); }
  /** Keep both is an acknowledgement only: the server already stored both copies, so nothing is sent. */
  keep(i: number) {
    const d = this.items()[i].dup; if (!d) return;
    this.set(i, { dup: { ...d, kept: true } }); this.announce.set(`Kept both copies of ${this.items()[i].file.name}.`);
    setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>('#dup-' + i)?.focus()); // the button is gone; keep focus in the row
  }
  /** Looks the original up in this flight's own media list only, so nothing from another flight is ever named. */
  private async originalName(id: string): Promise<string | null> {
    try { return (await firstValueFrom(this.api.media(this.code))).find(m => m.id === id)?.originalFileName ?? null; } catch { return null; }
  }
  async start() {
    this.busy.set(true);
    for (let i = 0; i < this.items().length; i++) {
      if (this.items()[i].status !== 'READY') continue;
      this.set(i, { status: 'UPLOADING', note: '' });
      const m = await new Promise<MediaDto | null>(res => this.api.uploadMedia(this.code, this.items()[i].file).subscribe({
        next: m => { if (this.items()[i].status === 'UPLOADING') { this.set(i, { status: 'DONE', note: this.api.isMock ? 'mock only, not sent to a server' : '' }); res(m); } else res(null); },
        error: e => { this.set(i, { status: 'FAILED', note: problemText(e, 'Upload failed.') }); res(null); },
      }));
      if (m?.duplicateOfMediaId) {
        const dup: Dup = { name: await this.originalName(m.duplicateOfMediaId), kept: false };
        this.set(i, { dup }); this.announce.set(`${this.items()[i].file.name} uploaded. ${dupText(dup)}`);
      }
    }
    this.busy.set(false);
  }
}
