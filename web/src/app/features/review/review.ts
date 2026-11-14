import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader, problemText } from '../../core/load';
import { Decision, ReviewFrame } from '../../core/models';
import { fmtMs } from '../evidence/gallery';
import { FrameImg } from '../evidence/frame-img';
import { StateView } from '../shared/state';
import { Hero, Icon, Kpi, MockNote, Panel } from '../shared/ui';
import { boxStyle } from './analysis';

export const DECISIONS: { v: Decision; label: string }[] = [
  { v: 'CONFIRM', label: 'Confirm: breeding risk' }, { v: 'NOT_BREEDING', label: 'Not a breeding risk' },
  { v: 'UNCERTAIN', label: 'Uncertain: needs recheck' }, { v: 'ESCALATE', label: 'Escalate to SPHI' }];
export const NOTE_MAX = 500;
export type FrameStatus = 'PENDING' | 'IN_REVIEW' | 'REVIEWED';

/** Pure rule: a frame can be submitted when every detection has a decision and a non-empty note exists. */
export function canSubmit(f: ReviewFrame, decisions: Record<number, Decision>, note: string): boolean {
  return f.detections.every(d => !!decisions[d.id]) && note.trim().length > 0 && note.length <= NOTE_MAX;
}

/**
 * Multi-frame human review. The backend has no review endpoint, so in real mode this is BLOCKED; in mock mode
 * decisions are held in memory only and are NOT persisted anywhere.
 */
@Component({
  selector: 'app-review',
  imports: [Hero, Kpi, Panel, StateView, MockNote, Icon, FrameImg],
  template: `
    <ag-hero eyebrow="Human verification · Flight-scoped" title="Review candidate evidence" sub="Compare the source frame with the AI annotation, then record a reviewer decision for every detection." [tag]="'Flight ' + code" />
    @if (!api.isMock) {
      <p class="note-box warn" role="status"><b>BACKEND INTEGRATION DEFERRED:</b> there is no review endpoint yet, so verdicts cannot be recorded and nothing is shown as reviewed.</p>
    } @else {
      <ag-mock text="Decisions are kept in this tab only. They are NOT saved to any server and are lost on reload." />
      <app-state [loading]="f.loading()" [error]="f.error()" [empty]="!f.data()?.length" (retry)="f.retry()">
        <div class="kpis">
          <ag-kpi icon="evidence" label="Frames in queue" [value]="frames().length" note="Selected flight" />
          <ag-kpi icon="clock" label="Pending" [value]="count('PENDING')" note="Not yet reviewed" />
          <ag-kpi icon="check" label="Reviewed (mock)" [value]="count('REVIEWED')" note="Not persisted" />
          <ag-kpi icon="ai" label="Detections" [value]="totalDets()" note="AI candidates" />
        </div>
        @if (cur(); as fr) {
          <div class="split2">
            <ag-panel [title]="'Evidence comparison · ' + fr.name" [tag]="(idx() + 1) + ' / ' + frames().length">
              <div class="chips" role="group" aria-label="Image view"><button class="chipbtn" type="button" [attr.aria-pressed]="view() === 'annotated'" (click)="view.set('annotated')">Annotated</button><button class="chipbtn" type="button" [attr.aria-pressed]="view() === 'original'" (click)="view.set('original')">Original</button><button class="chipbtn" type="button" [attr.aria-pressed]="view() === 'compare'" (click)="view.set('compare')">Compare side by side</button></div>
              @if (view() === 'compare') {
                <div class="pair"><figure><figcaption>Original source (immutable)</figcaption><ag-frame [frameId]="fr.id" [alt]="'Original ' + fr.name" /></figure>
                  <figure><figcaption>Annotated AI preview (derived, mock)</figcaption><ag-frame [frameId]="fr.id" [alt]="'Annotated ' + fr.name">@for (d of fr.detections; track d.id) { <span class="box" [style.left.%]="box(d).left" [style.top.%]="box(d).top" [style.width.%]="box(d).width" [style.height.%]="box(d).height"><b>{{ d.className }} {{ d.confidence }}</b></span> }</ag-frame></figure></div>
              } @else {
              <div class="stage">
                <ag-frame [frameId]="fr.id" [alt]="'Frame ' + fr.name">
                  @if (view() === 'annotated') { @for (d of fr.detections; track d.id) { <span class="box" [class.sel]="d.id === selDet()" [style.left.%]="box(d).left" [style.top.%]="box(d).top" [style.width.%]="box(d).width" [style.height.%]="box(d).height"><b>{{ d.className }} {{ d.confidence }}</b></span> } }
                </ag-frame>
                <button class="nav prev" type="button" aria-label="Previous frame" [disabled]="idx() === 0" (click)="go(-1)"><ag-icon name="arrow" /></button>
                <button class="nav next" type="button" aria-label="Next frame" [disabled]="idx() === frames().length - 1" (click)="go(1)"><ag-icon name="arrow" /></button>
              </div>
              }
              <p class="meta"><span class="pill info">SYNTHETIC · MOCK</span> <span class="pill warn">GPS unverified</span> t = {{ fmt(fr.timestampMs) }}</p>
            </ag-panel>
            <ag-panel title="AI detections" [tag]="fr.detections.length + ' candidates'" tone="blue">
              @if (!fr.detections.length) { <p>No detections on this frame. Nothing to decide.</p> }
              @for (d of fr.detections; track d.id) {
                <fieldset [class.on]="d.id === selDet()"><legend><button type="button" class="rowbtn" (click)="selDet.set(d.id)">{{ d.className }} · {{ d.confidence }}</button> <span class="pill info">{{ d.provenance.toUpperCase() }}</span></legend>
                  <small>{{ d.modelName }} {{ d.modelVersion }}</small>
                  @for (o of decisions; track o.v) { <label class="opt"><input type="radio" [name]="'d' + d.id" [checked]="dec()[fr.id]?.[d.id] === o.v" (change)="pick(fr.id, d.id, o.v)" /> {{ o.label }}</label> }
                </fieldset> }
              <label for="note">Reviewer note (required)</label>
              <textarea id="note" rows="3" [maxLength]="max" [value]="notes()[fr.id] ?? ''" (input)="setNote(fr.id, $any($event.target).value)"></textarea>
              <small>{{ (notes()[fr.id] ?? '').length }} / {{ max }}</small>
              @if (msg()) { <p [class]="ok() ? 'pill' : 'err'" role="status">{{ msg() }}</p> }
              <p class="acts"><button class="btn outline" type="button" (click)="go(1)" [disabled]="idx() === frames().length - 1">Skip</button><button class="btn" type="button" [disabled]="!ready()" (click)="submit(fr)"><ag-icon name="check" /> Submit review (mock)</button></p>
            </ag-panel>
          </div>
        }
        <ag-panel title="Review queue" [tag]="frames().length + ' frames'">
          <div class="chips"><button class="chipbtn" type="button" [attr.aria-pressed]="filter() === ''" (click)="filter.set('')">All ({{ frames().length }})</button><button class="chipbtn" type="button" [attr.aria-pressed]="filter() === 'PENDING'" (click)="filter.set('PENDING')">Pending ({{ count('PENDING') }})</button><button class="chipbtn" type="button" [attr.aria-pressed]="filter() === 'REVIEWED'" (click)="filter.set('REVIEWED')">Reviewed ({{ count('REVIEWED') }})</button></div>
          <div class="film">@for (x of queue(); track x.f.id) { <button type="button" class="th" [class.cur]="x.i === idx()" (click)="idx.set(x.i)" [attr.aria-label]="'Open frame ' + x.f.name + ', ' + x.s"><ag-frame [frameId]="x.f.id" [alt]="x.f.name" /><span>{{ x.f.name }}</span><span class="pill" [class.mute]="x.s === 'PENDING'">{{ x.s }}</span></button> }</div>
        </ag-panel>
      </app-state>
    }`,
  styles: `.pair { display: grid; grid-template-columns: 1fr 1fr; gap: .6rem; margin: 0; figure { margin: 0; font-size: 12px; } @media (max-width: 700px) { grid-template-columns: 1fr; } } .stage { position: relative; } .box { position: absolute; border: 3px solid #e5352b; b { position: absolute; top: -1.4em; left: -3px; background: #e5352b; color: #fff; font-size: 11px; padding: 0 .3rem; white-space: nowrap; } } .box.sel { border-color: #3ddc57; b { background: #1f9d52; } }
    .nav { position: absolute; top: 45%; background: #fff; border: 1px solid var(--ag-border); border-radius: 50%; width: 40px; height: 40px; cursor: pointer; display: grid; place-items: center; &:disabled { opacity: .4; } } .prev { left: 8px; transform: scaleX(-1); } .next { right: 8px; }
    fieldset { border: 1px solid var(--ag-border); border-radius: 10px; margin: .6rem 0; } fieldset.on { border-color: var(--ag-primary); background: #f3faf5; } .opt { display: flex; gap: .5rem; align-items: center; font-weight: 500; } .opt input { width: auto; min-height: 0; } .acts { display: flex; gap: .6rem; } .meta { font-size: 13px; }
    .film { display: flex; gap: .75rem; overflow-x: auto; padding: .5rem 0; } .th { flex: none; width: 150px; background: #fff; border: 2px solid var(--ag-border); border-radius: 12px; padding: .4rem; cursor: pointer; display: grid; gap: .3rem; font: inherit; font-size: 12px; text-align: left; } .th.cur { border-color: var(--ag-primary); }`,
})
export class Review {
  api = inject(DataApi); code = inject(ActivatedRoute).snapshot.paramMap.get('code') ?? ''; decisions = DECISIONS; max = NOTE_MAX; box = boxStyle; fmt = fmtMs;
  f = loader(() => this.api.reviewFrames(this.code));
  frames = computed(() => this.f.data() ?? []);
  idx = signal(0); view = signal<'annotated' | 'original' | 'compare'>('annotated'); filter = signal<'' | FrameStatus>(''); selDet = signal(0);
  dec = signal<Record<string, Record<number, Decision>>>({}); notes = signal<Record<string, string>>({}); done = signal<string[]>([]);
  msg = signal(''); ok = signal(true);
  cur = computed(() => this.frames()[this.idx()] ?? null);
  status = (f: ReviewFrame): FrameStatus => (this.done().includes(f.id) ? 'REVIEWED' : Object.keys(this.dec()[f.id] ?? {}).length ? 'IN_REVIEW' : 'PENDING');
  queue = computed(() => this.frames().map((f, i) => ({ f, i, s: this.status(f) })).filter(x => !this.filter() || x.s === this.filter() || (this.filter() === 'PENDING' && x.s === 'IN_REVIEW')));
  count = (s: FrameStatus) => this.frames().filter(f => (s === 'PENDING' ? this.status(f) !== 'REVIEWED' : this.status(f) === s)).length;
  totalDets = () => this.frames().reduce((a, f) => a + f.detections.length, 0);
  ready = () => { const f = this.cur(); return !!f && f.detections.length > 0 && canSubmit(f, this.dec()[f.id] ?? {}, this.notes()[f.id] ?? ''); };
  go(d: number) { this.msg.set(''); this.idx.update(i => Math.min(Math.max(i + d, 0), this.frames().length - 1)); this.selDet.set(this.cur()?.detections[0]?.id ?? 0); }
  pick(fid: string, did: number, v: Decision) { this.dec.update(m => ({ ...m, [fid]: { ...(m[fid] ?? {}), [did]: v } })); this.done.update(l => l.filter(x => x !== fid)); }
  setNote(fid: string, v: string) { this.notes.update(m => ({ ...m, [fid]: v })); }
  submit(fr: ReviewFrame) {
    this.api.submitReview(fr.id, this.dec()[fr.id] ?? {}, this.notes()[fr.id] ?? '').subscribe({
      next: () => { this.done.update(l => [...l, fr.id]); this.msg.set('Recorded in this tab only (mock). Not saved to a server.'); this.ok.set(true); },
      error: e => { this.msg.set(problemText(e)); this.ok.set(false); },
    });
  }
}
