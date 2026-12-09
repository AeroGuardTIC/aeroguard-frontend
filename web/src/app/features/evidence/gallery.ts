import { Component, ElementRef, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader, problemText } from '../../core/load';
import { FrameDto, MediaDto } from '../../core/models';
import { StateView } from '../shared/state';
import { Hero, Icon, Kpi, MockNote, Panel } from '../shared/ui';
import { FrameImg } from './frame-img';

export const fmtMs = (ms: number) => { const s = Math.floor(ms / 1000); return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
/** Server enum to plain words: a still image needs no frame extraction, so it is simply ready. */
export const procLabel = (s: string) => (s === 'NotRequired' ? 'Ready' : s.replace(/([a-z])([A-Z])/g, '$1 $2'));
export const procTone = (s: string) => (s === 'Completed' || s === 'NotRequired' ? '' : s === 'Failed' || s === 'Blocked' ? 'bad' : 'warn');

@Component({
  selector: 'app-gallery',
  imports: [Hero, Kpi, Panel, StateView, MockNote, Icon, FrameImg, RouterLink],
  template: `
    <ag-hero [subject]="'Flight ' + code" eyebrow="Evidence · Media & extracted frames" [title]="'Evidence · ' + code" sub="Uploaded media and frames extracted from video, with timestamps. GPS is not imported in this release." tag="Private evidence" [link]="'/flights/' + code + '/upload'" linkLabel="Upload more" />
    <ag-mock />
    <app-state [loading]="media.loading()" [error]="media.error()" [empty]="media.data()?.length === 0" (retry)="media.retry()">
      <div class="kpis">
        <ag-kpi icon="evidence" label="Images" [value]="count('Image')" note="Original images" />
        <ag-kpi icon="drone" label="Videos" [value]="count('Video')" note="Post-flight video" />
        <ag-kpi icon="frame" label="Extracted frames" [value]="frameTotal()" note="From completed videos" />
        <ag-kpi icon="alert" label="Failed / blocked" [value]="failed()" note="Needs attention" />
      </div>
      <div class="split2">
        <ag-panel title="Media" tag="Select to view details">
          <div class="grid3">@for (m of media.data(); track m.id) {
            <button type="button" class="mc" [attr.data-mid]="m.id" [class.sel]="sel()?.id === m.id" (click)="select(m)"><ag-icon [name]="m.kind === 'Video' ? 'drone' : 'evidence'" /><b>{{ m.originalFileName }}</b>
              <span class="pill" [class]="'pill ' + tone(m.processingState)">{{ procLabel(m.processingState) }}</span>
              @if (m.duplicateOfMediaId) { <span class="pill warn"><ag-icon name="alert" /> Duplicate</span> }</button> }</div>
        </ag-panel>
        <ag-panel title="Media details" tag="Evidence / provenance">
          @if (sel(); as m) {
            <dl><dt>File</dt><dd>{{ m.originalFileName }}</dd><dt>Type</dt><dd>{{ m.kind }} · {{ m.contentType }}</dd><dt>Size</dt><dd>{{ (m.sizeBytes / 1000000).toFixed(1) }} MB</dd>
              <dt>Evidence source</dt><dd>{{ m.evidenceSource }}</dd><dt>GPS</dt><dd><span class="pill">Not imported</span> not in this release</dd><dt>Processing</dt><dd>{{ m.processingState === 'NotRequired' ? 'Not needed (still image)' : procLabel(m.processingState) }}</dd>
              @if (m.duplicateOfMediaId) { <dt>Duplicate of</dt><dd>@if (orig(m); as o) { <button type="button" class="rowbtn" (click)="goTo(o)">{{ o.originalFileName }}</button> } @else { An earlier upload in this flight (original not available) }</dd> }
              @if (copies(m); as cs) { @if (cs.length) { <dt>Duplicate copies</dt><dd>@for (c of cs; track c.id) { <button type="button" class="rowbtn" (click)="goTo(c)">{{ c.originalFileName }}</button> }</dd> } }</dl>
            @if (m.duplicateOfMediaId) { <p class="note-box warn"><ag-icon name="alert" /><span><b>Duplicate:</b> the server found the same file content earlier in this flight. Both copies are kept until the mission owner or a supervising SPHI removes this copy. The original is never removed.</span></p>
              <form class="rm" (submit)="$event.preventDefault(); remove(m)" aria-label="Remove this duplicate permanently">
                <label for="rm-reason">Reason for removal *</label><textarea id="rm-reason" rows="2" maxlength="500" [value]="reason()" (input)="reason.set($any($event.target).value)"></textarea>
                <label for="rm-confirm">Type REMOVE to confirm *</label><input id="rm-confirm" autocomplete="off" [value]="confirm()" (input)="confirm.set($any($event.target).value)" />
                <p><button type="submit" class="btn danger" [disabled]="busy() || reason().trim().length < 3 || confirm() !== 'REMOVE'"><ag-icon name="x" /> Remove duplicate permanently</button></p>
                @if (rmError()) { <p class="err" role="alert">{{ rmError() }}</p> }
              </form> }
            @if (m.processingError) { <p class="err" role="alert">{{ m.processingError }}</p> }
            <p>@if (m.kind === 'Video') { <a class="btn" [routerLink]="['/flights', code, 'media', m.id, 'analysis']"><ag-icon name="ai" /> Open video analysis</a> }
              @else { <a class="btn outline" [routerLink]="['/flights', code, 'analysis']"><ag-icon name="ai" /> AI analysis</a> }</p>
          } @else { @if (removed()) { <p class="note-box" role="status">{{ removed() }}</p> }<div class="empty-state"><span class="tile-ico"><ag-icon name="evidence" /></span><h2>No media selected</h2><p>Choose a file on the left to see its type, size, source and processing state.</p></div> }
        </ag-panel>
      </div>
      @if (sel()?.kind === 'Video') {
        <ag-panel title="Extracted frames" [tag]="frames().length + ' frames'">
          @if (!frames().length) { <p>No frames extracted for this video.</p> }
          <div class="grid3">@for (f of frames(); track f.id) { <figure><ag-frame [frameId]="f.id" [alt]="'Frame ' + f.frameIndex" /><figcaption>#{{ f.frameIndex }} · t = {{ fmt(f.timestampMs) }}</figcaption></figure> }</div>
        </ag-panel>
      }
    </app-state>`,
  styles: `.grid3 { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: .75rem; } figure { margin: 0; font-size: 13px; }
    .mc { display: grid; gap: .3rem; text-align: left; background: #fff; border: 1px solid var(--ag-border); border-radius: 12px; padding: .75rem; cursor: pointer; font: inherit; ag-icon { font-size: 24px; color: var(--ag-primary); } } .mc.sel { border-color: var(--ag-primary); background: var(--ag-primary-soft); }
    dl { display: grid; grid-template-columns: 1fr 1.4fr; gap: .4rem 1rem; margin: 0; } dt { color: var(--ag-muted); font-size: 13px; } dd { margin: 0; font-weight: 600; }`,
})
export class Gallery {
  api = inject(DataApi); code = inject(ActivatedRoute).snapshot.paramMap.get('code')!; host = inject<ElementRef<HTMLElement>>(ElementRef); fmt = fmtMs; tone = procTone; procLabel = procLabel;
  media = loader(() => this.api.media(this.code));
  sel = signal<MediaDto | null>(null); frames = signal<FrameDto[]>([]);
  count = (k: string) => (this.media.data() ?? []).filter(m => m.kind === k).length;
  frameTotal = () => (this.media.data() ?? []).reduce((a, m) => a + m.frameCount, 0);
  failed = () => (this.media.data() ?? []).filter(m => m.processingState === 'Failed' || m.processingState === 'Blocked').length;
  select(m: MediaDto) { this.sel.set(m); this.frames.set([]); if (m.kind === 'Video') this.api.frames(m.id).subscribe({ next: f => this.frames.set(f), error: () => this.frames.set([]) }); }
  /** R6a: duplicates resolve only inside this flight's list, so a hidden or other-flight original is never named. */
  orig = (m: MediaDto) => (this.media.data() ?? []).find(x => x.id === m.duplicateOfMediaId) ?? null;
  copies = (m: MediaDto) => (this.media.data() ?? []).filter(x => x.duplicateOfMediaId === m.id);
  reason = signal(''); confirm = signal(''); busy = signal(false); rmError = signal(''); removed = signal('');
  /** R9: the server checks the role, the original, AI analysis and reports; its refusal is shown as is. */
  remove(m: MediaDto) {
    this.busy.set(true); this.rmError.set('');
    this.api.removeDuplicate(m.id, this.reason().trim(), this.confirm()).subscribe({
      next: () => { this.busy.set(false); this.reason.set(''); this.confirm.set(''); this.sel.set(null); this.removed.set(`${m.originalFileName} was removed permanently.`); this.media.retry(); },
      error: e => { this.busy.set(false); this.rmError.set(problemText(e)); },
    });
  }
  /** Selects the related file and moves keyboard focus to its card. */
  goTo(m: MediaDto) { this.select(m); setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>(`[data-mid="${CSS.escape(m.id)}"]`)?.focus()); }
}
