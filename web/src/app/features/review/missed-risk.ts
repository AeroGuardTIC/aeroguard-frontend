import { Component, computed, inject, input, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader, problemText } from '../../core/load';
import { APPROVED_CLASSES } from '../../core/classes';
import { MissedRiskRecordDto, MissedRiskSourceDto } from '../../core/models';
import { Time } from '../shared/time';

export const MISSED_MIN = 3, MISSED_MAX = 1000;
export const OTHER = 'OTHER';
/** Optional class of a missed risk: an approved class-map name, or OTHER (the server checks the same list). */
export const MISSED_CLASSES: readonly { v: string; label: string }[] = [...APPROVED_CLASSES.map(c => ({ v: c.name, label: c.name })), { v: OTHER, label: 'Other' }];

/** Pure rule: the comment says what and where (3–1000 characters after trimming). */
export const canSaveMissed = (comment: string) => comment.trim().length >= MISSED_MIN && comment.trim().length <= MISSED_MAX;
export const classText = (c: string | null) => c === null ? 'Class not specified' : c === OTHER ? 'Other' : c;

/**
 * R4c (D12, I-7.6): "+ Mark missed risk" on an image/frame whose current AI run HAS boxes. Optional: nobody has to affirm
 * "no missed risk", and a record never blocks FINAL (it is disclosed and listed in the report). Each record keeps its
 * history; only its author edits or withdraws it. Human-marked, never AI output. No box drawing in this release (the API
 * accepts an optional box).
 */
@Component({
  selector: 'app-missed-risk',
  imports: [Time],
  template: `
    @if (target(); as t) {
      <section class="mr" aria-labelledby="mr-h">
        <h3 id="mr-h">Human-marked missed risks (not AI) <span class="pill mute">{{ active(t) }}</span></h3>
        <p class="hint">Optional. If you see a potential risk the AI did not box on this image/frame, record what and where. It is listed in the report as human-marked and does not block FINAL.</p>
        @for (r of pending(t); track r.recordKey) {
          <p class="note-box warn" role="note"><span>A missed-risk record exists on an earlier run — re-confirm on this run: <b>{{ r.isMine ? 'You' : r.reviewerPublicUid }}</b> · {{ classText(r.current.riskClass) }} · {{ r.current.comment }}</span>
            <button class="btn outline sm" type="button" (click)="copy(t, r)" [disabled]="busy()">Copy to this run</button></p>
        }
        @for (r of t.records; track r.recordKey) {
          <article class="rec" [class.gone]="r.current.isWithdrawn">
            <p><b>{{ r.isMine ? 'You' : r.reviewerPublicUid }}</b> · {{ classText(r.current.riskClass) }} · v{{ r.current.versionNo }}
              @if (r.current.isWithdrawn) { <span class="pill mute">Withdrawn</span> }</p>
            <p class="txt">{{ r.current.comment }}</p>
            @if (r.versions.length > 1) {
              <details><summary>History ({{ r.versions.length }} versions)</summary>
                <ul>@for (v of r.versions; track v.versionNo) { <li>v{{ v.versionNo }} · <ag-time [utc]="v.createdAtUtc" /> · {{ v.isWithdrawn ? 'withdrawn' : classText(v.riskClass) + ': ' + v.comment }}</li> }</ul></details>
            }
            @if (r.isMine && !r.current.isWithdrawn && editing() !== r.recordKey) {
              <p class="acts"><button class="btn outline sm" type="button" (click)="startEdit(r)" [disabled]="busy()">Edit</button>
                <button class="btn outline sm" type="button" (click)="withdraw(r)" [disabled]="busy()">Withdraw</button></p>
            }
          </article>
        }
        @if (formOpen()) {
          <form class="mr-form" (submit)="$event.preventDefault(); save(t)" [attr.aria-label]="editing() ? 'Edit missed risk' : 'Mark missed risk'">
            <label for="mr-class">Class (optional)</label>
            <select id="mr-class" (change)="cls.set($any($event.target).value)">
              <option value="" [selected]="cls() === ''">Not specified</option>
              @for (c of classes; track c.v) { <option [value]="c.v" [selected]="cls() === c.v">{{ c.label }}</option> }
            </select>
            <label for="mr-note">What and where (required, {{ min }}–{{ max }} characters)</label>
            <textarea id="mr-note" rows="3" [maxLength]="max" [value]="note()" (input)="note.set($any($event.target).value)"></textarea>
            <small>{{ note().length }} / {{ max }}</small>
            <p class="acts"><button class="btn sm" type="submit" [disabled]="!canSave(note()) || busy()">{{ busy() ? 'Saving…' : 'Save record' }}</button>
              <button class="btn outline sm" type="button" (click)="close()">Cancel</button></p>
          </form>
        } @else {
          <p><button class="btn outline" type="button" aria-keyshortcuts="M" (click)="open()">+ Mark missed risk on this frame</button></p>
        }
        @if (msg()) { <p [class]="ok() ? 'pill' : 'err'" role="status">{{ msg() }}</p> }
      </section>
    }
    @if (f.error()) { <p class="err" role="alert">Missed-risk records: {{ f.error() }} <button class="btn outline sm" type="button" (click)="f.retry()">Retry</button></p> }`,
  styles: `.mr { border-top: 1px solid var(--ag-border); margin-top: 1rem; padding-top: .6rem; } .mr h3 { font-size: 15px; margin: 0 0 .3rem; }
    .hint { font-size: 13px; color: var(--ag-muted); margin: 0 0 .5rem; } .rec { border: 1px dashed var(--ag-border); border-radius: 10px; padding: .4rem .6rem; margin: .4rem 0; }
    .rec p { margin: .15rem 0; } .txt { overflow-wrap: anywhere; } .rec ul { margin: .3rem 0 0; padding-left: 1.1rem; font-size: 13px; }
    .mr-form { display: grid; gap: .3rem; } .acts { display: flex; gap: .5rem; flex-wrap: wrap; }`,
})
export class MissedRisk {
  api = inject(DataApi); code = inject(ActivatedRoute).snapshot.paramMap.get('code') ?? '';
  /** The review page's current frame id (image id, or frame id of a video). */
  frameId = input.required<string>();
  classes = MISSED_CLASSES; min = MISSED_MIN; max = MISSED_MAX; canSave = canSaveMissed; classText = classText;
  f = loader(() => this.api.missedRisks(this.code));
  target = computed(() => (this.f.data() ?? []).find(t => (t.frameId ?? t.mediaId) === this.frameId()) ?? null);
  formOpen = signal(false); editing = signal<string | null>(null); cls = signal(''); note = signal('');
  busy = signal(false); msg = signal(''); ok = signal(true);

  active = (t: MissedRiskSourceDto) => t.records.filter(r => !r.current.isWithdrawn).length;
  /** Earlier-run records not yet re-confirmed on this run (same class and text as an active record here counts as re-confirmed). */
  pending = (t: MissedRiskSourceDto) => (t.earlierRuns ?? []).filter(e => !t.records.some(r => !r.current.isWithdrawn
    && r.current.comment === e.current.comment && r.current.riskClass === e.current.riskClass));
  /** One click: a NEW record by the caller on the current run, with the earlier record's class and text. */
  copy(t: MissedRiskSourceDto, e: MissedRiskRecordDto) {
    this.busy.set(true);
    this.api.createMissedRisk(t.attemptId, e.current.riskClass, e.current.comment).subscribe({
      next: s => { this.merge(s); this.done('Re-confirmed on this run as your record.'); },
      error: x => this.fail(x),
    });
  }
  /** The M shortcut and the button: opens an empty form when this frame is a target. Returns whether it opened. */
  open(): boolean {
    if (!this.target()) return false;
    this.editing.set(null); this.cls.set(''); this.note.set(''); this.msg.set(''); this.formOpen.set(true);
    setTimeout(() => document.getElementById('mr-note')?.focus());
    return true;
  }
  startEdit(r: MissedRiskRecordDto) {
    this.editing.set(r.recordKey); this.cls.set(r.current.riskClass ?? ''); this.note.set(r.current.comment); this.msg.set(''); this.formOpen.set(true);
  }
  close() { this.formOpen.set(false); this.editing.set(null); }

  save(t: MissedRiskSourceDto) {
    if (!canSaveMissed(this.note())) return;
    const key = this.editing(); const rec = t.records.find(r => r.recordKey === key);
    const riskClass = this.cls() || null;
    this.busy.set(true);
    (rec ? this.api.missedRiskVersion(rec.recordKey, rec.current.versionNo, { riskClass, comment: this.note() })
         : this.api.createMissedRisk(t.attemptId, riskClass, this.note())).subscribe({
      next: s => { this.merge(s); this.close(); this.done(rec ? 'Record updated (new version).' : 'Missed risk recorded. It will be listed in the report as human-marked, not AI.'); },
      error: e => this.fail(e),
    });
  }
  withdraw(r: MissedRiskRecordDto) {
    this.busy.set(true);
    this.api.missedRiskVersion(r.recordKey, r.current.versionNo, 'WITHDRAW').subscribe({
      next: s => { this.merge(s); this.done('Record withdrawn. Its history is kept.'); },
      error: e => this.fail(e),
    });
  }

  private merge(s: MissedRiskSourceDto) { this.f.data.update(l => (l ?? []).map(x => x.attemptId === s.attemptId ? s : x)); }
  private done(text: string) { this.busy.set(false); this.ok.set(true); this.msg.set(text); }
  private fail(e: unknown) {
    this.busy.set(false); this.ok.set(false);
    const status = (e as { status?: number })?.status;
    this.msg.set(status === 409 ? 'This changed elsewhere, or the mission is no longer Active. The records were reloaded.' : problemText(e));
    if (status === 409) this.f.retry();
  }
}
