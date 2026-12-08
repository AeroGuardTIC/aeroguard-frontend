import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader, problemText } from '../../core/load';
import { SourceReviewsDto, SourceVerdict } from '../../core/models';
import { fmtMs } from '../evidence/gallery';
import { FrameImg } from '../evidence/frame-img';
import { Icon, Panel } from '../shared/ui';

export const SOURCE_DECISIONS: { v: SourceVerdict; label: string }[] = [
  { v: 'CORRECT', label: 'No potential risk visible' }, { v: 'INCORRECT', label: 'Potential risk missed by AI' }, { v: 'UNSURE', label: 'Unsure' }];
export const BATCH_MAX = 50;
const NOTE_MAX = 500;

/** Pure rule: a decision can be saved when one is picked; "missed by AI" needs a note saying what and where. */
export function canDecide(v: SourceVerdict | undefined, note: string): boolean {
  return !!v && note.length <= NOTE_MAX && (v !== 'INCORRECT' || note.trim().length > 0);
}
/** Pure rule: only images/frames the caller has not decided yet may join a batch (changes go one by one). */
export const batchable = (s: SourceReviewsDto) => s.myCurrentVersion === 0;

/**
 * C-04 4.1 (Abi, Option A): every analysed image/frame without an AI box needs a human decision before an operational
 * FINAL. Each card shows the image at a reviewable size; the batch records "no potential risk visible" only for cards the
 * reviewer ticked one by one (at most 50, no select-all). Every frame keeps its own record on the server.
 */
@Component({
  selector: 'app-no-box-review',
  imports: [Panel, Icon, FrameImg],
  template: `
    @if (f.error()) { <p class="err" role="alert">{{ f.error() }} <button class="btn outline sm" type="button" (click)="f.retry()">Retry</button></p> }
    @if (linkMsg()) { <p class="note-box warn" role="status">{{ linkMsg() }}</p> }
    @if (items().length) {
      <ag-panel title="Images and frames without an AI box" [tag]="open() + ' need a decision'">
        <p class="note-box info" role="note"><ag-icon name="info" /><span>The AI drew no box on these images. That is <b>not</b> proof that there is no risk: look at each one and record a decision. An operational FINAL report needs a definite, agreed decision on every one.</span></p>
        <div class="grid">
          @for (s of items(); track s.attemptId) {
            <article class="card" [id]="'nb-' + s.attemptId" tabindex="-1" [class.done]="!!s.effective" [class.hl]="s.attemptId === linked()" [attr.aria-label]="s.mediaName">
              <ag-frame [frameId]="s.frameId ?? s.mediaId" [source]="s.frameId ? 'frame' : 'image'" [alt]="'No AI box: ' + s.mediaName" />
              <p class="nm">{{ s.mediaName }}@if (s.timestampMs !== null) { · t = {{ fmt(s.timestampMs) }} }</p>
              <p class="st">@if (s.effective) { <span class="pill">Decided: {{ label(s.effective) }}</span> } @else if (s.versions.length) { <span class="pill bad">Unresolved</span> } @else { <span class="pill mute">No decision yet</span> }
                @if (s.provenance === 'MOCK') { <span class="pill info">MOCK</span> }</p>
              @if (mine(s); as m) { <small>Your current decision: {{ label(m) }}</small> }
              @if (batchable(s)) {
                <label class="opt"><input type="checkbox" [checked]="sel().has(s.attemptId)" [disabled]="!sel().has(s.attemptId) && sel().size >= max" (change)="toggle(s.attemptId)" /> I looked at it: add to "no potential risk visible"</label>
              }
              <fieldset><legend>Decision</legend>
                @for (o of options; track o.v) { <label class="opt"><input type="radio" [name]="'nb' + s.attemptId" [checked]="choice()[s.attemptId] === o.v" (change)="pick(s.attemptId, o.v)" /> {{ o.label }}</label> }
              </fieldset>
              <label [for]="'nbn' + s.attemptId">Note {{ choice()[s.attemptId] === 'INCORRECT' ? '(required: what and where)' : '(optional)' }}</label>
              <textarea [id]="'nbn' + s.attemptId" rows="2" [maxLength]="noteMax" [value]="note()[s.attemptId] ?? ''" (input)="setNote(s.attemptId, $any($event.target).value)"></textarea>
              <button class="btn sm" type="button" [disabled]="!canDecide(choice()[s.attemptId], note()[s.attemptId] ?? '') || busy()" (click)="save(s)">Save decision</button>
            </article>
          }
        </div>
        @if (msg()) { <p [class]="ok() ? 'pill' : 'err'" role="status">{{ msg() }}</p> }
        <p class="acts"><button class="btn outline" type="button" [disabled]="!sel().size || busy()" (click)="saveBatch()"><ag-icon name="check" /> Record "no potential risk visible" for the {{ sel().size }} ticked</button>
          <small>Only images you have looked at; at most {{ max }} at a time. There is no "select all".</small></p>
      </ag-panel>
    }`,
  styles: `.grid { display: grid; gap: .8rem; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); margin: .6rem 0; }
    .card { border: 1px solid var(--ag-border); border-radius: 12px; padding: .6rem; display: grid; gap: .35rem; align-content: start; background: #fff; }
    .card.done { border-color: var(--ag-primary); background: #f3faf5; } .nm { margin: 0; font-weight: 650; overflow-wrap: anywhere; } .st { margin: 0; }
    fieldset { border: 1px solid var(--ag-border); border-radius: 10px; margin: 0; } .opt { display: flex; gap: .5rem; align-items: center; font-weight: 500; }
    .opt input { width: auto; min-height: 0; inline-size: 24px; block-size: 24px; margin: 0; accent-color: var(--ag-primary); flex: none; }
    .card.hl { outline: 3px solid var(--ag-primary); outline-offset: 2px; }
    .acts { display: flex; gap: .6rem; align-items: center; flex-wrap: wrap; }`,
})
export class NoBoxReview {
  api = inject(DataApi); private route = inject(ActivatedRoute); code = this.route.snapshot.paramMap.get('code') ?? '';
  /** Follow-up B (Abi V3, 8 Dec): ?attempt=<id> scrolls to and focuses that image/frame card once loaded; selects nothing, saves nothing. */
  linked = signal<string | null>(this.route.snapshot.queryParamMap?.get('attempt') ?? null); linkMsg = signal('');
  options = SOURCE_DECISIONS; max = BATCH_MAX; noteMax = NOTE_MAX; fmt = fmtMs; canDecide = canDecide; batchable = batchable;
  f = loader(() => this.api.noBoxSources(this.code));
  items = computed(() => this.f.data() ?? []);
  open = computed(() => this.items().filter(s => !s.effective).length);
  choice = signal<Record<string, SourceVerdict>>({}); note = signal<Record<string, string>>({}); sel = signal(new Set<string>());
  msg = signal(''); ok = signal(true); busy = signal(false);
  constructor() {
    effect(() => {
      const id = this.linked(); const list = this.f.data(); if (!id || !list) return;
      untracked(() => {
        if (!list.some(s => s.attemptId === id)) { this.linked.set(null); this.linkMsg.set('That image/frame is not in the no-box list of this flight (it may have an AI box now). Showing the full list.'); return; }
        setTimeout(() => { const el = document.getElementById('nb-' + id); el?.scrollIntoView?.({ block: 'center' }); el?.focus({ preventScroll: true }); });
      });
    });
  }
  label = (v: SourceVerdict) => SOURCE_DECISIONS.find(o => o.v === v)?.label ?? v;
  mine = (s: SourceReviewsDto) => s.versions.find(v => v.isMine && v.isCurrent)?.verdict ?? null;
  pick(id: string, v: SourceVerdict) { this.choice.update(m => ({ ...m, [id]: v })); }
  setNote(id: string, v: string) { this.note.update(m => ({ ...m, [id]: v })); }
  toggle(id: string) { this.sel.update(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else if (n.size < BATCH_MAX) n.add(id); return n; }); }

  save(s: SourceReviewsDto) {
    const v = this.choice()[s.attemptId]; if (!v) return;
    this.busy.set(true);
    this.api.submitSourceReview(s.attemptId, v, this.note()[s.attemptId] ?? '', s.myCurrentVersion).subscribe({
      next: r => { this.merge([r]); this.forget([s.attemptId]); this.done(r.effective ? 'Decision saved.' : 'Saved. The reviewers do not agree yet (or it is Unsure), so FINAL stays blocked for this image.'); },
      error: e => this.fail(e),
    });
  }

  saveBatch() {
    const ids = [...this.sel()]; if (!ids.length) return;
    this.busy.set(true);
    this.api.batchSourceReview(ids).subscribe({
      next: r => { this.merge(r.sources); this.forget(ids); this.sel.set(new Set()); this.done(`Recorded "no potential risk visible" for ${r.count} image(s), one record each.`); },
      error: e => this.fail(e),
    });
  }

  private merge(saved: SourceReviewsDto[]) {
    const byId = new Map(saved.map(x => [x.attemptId, x]));
    this.f.data.update(l => (l ?? []).map(x => byId.get(x.attemptId) ?? x));
  }
  private forget(ids: string[]) {
    this.choice.update(m => Object.fromEntries(Object.entries(m).filter(([k]) => !ids.includes(k))));
    this.note.update(m => Object.fromEntries(Object.entries(m).filter(([k]) => !ids.includes(k))));
  }
  private done(text: string) { this.busy.set(false); this.ok.set(true); this.msg.set(text); }
  private fail(e: unknown) {
    this.busy.set(false); this.ok.set(false);
    const status = (e as { status?: number })?.status;
    this.msg.set(status === 409 ? 'This changed elsewhere (or was already decided). The list was reloaded; check it and save again.' : problemText(e));
    if (status === 409) this.f.retry();
  }
}
