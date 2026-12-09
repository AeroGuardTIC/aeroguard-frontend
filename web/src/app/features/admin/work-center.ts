import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader, problemText } from '../../core/load';
import { DetectionDto, DisputeDto, Verdict } from '../../core/models';
import { VERDICT_LABEL, isMockProvenance } from '../evidence/findings';
import { fmtMs } from '../evidence/gallery';
import { classChoices } from '../../core/classes';
import { BoxedFrame } from '../evidence/video-analysis';
import { StateView } from '../shared/state';
import { Time } from '../shared/time';
import { ConfirmDialog, Hero, Icon, Kpi, MockNote, Panel } from '../shared/ui';

/** An SPHI resolution must pick a definite outcome; UNSURE is not a resolution. */
export const OUTCOMES: Verdict[] = ['CORRECT', 'FALSE_POSITIVE', 'WRONG_CLASS'];

/** SPHI work center: review disputes in the SPHI's unit (S09 §09.8). Only an SPHI who did not review the detection resolves it. */
@Component({
  selector: 'app-work-center',
  imports: [Hero, Kpi, Panel, StateView, MockNote, Icon, ConfirmDialog, BoxedFrame, RouterLink, Time],
  template: `
    <ag-hero eyebrow="SPHI work center · Human-review disputes" title="Dispute Resolution & Evidence Comparison" sub="Reviewers disagreed on an AI detection. Compare the evidence and record the outcome; the reviewers' own verdicts stay unchanged." tag="SPHI supervised scope" />
    <ag-mock text="Disputes and detections here are synthetic. Resolutions are kept in this tab only." />
    <app-state [loading]="d.loading()" [error]="d.error()" [empty]="d.data()?.length === 0" (retry)="d.retry()">
      <div class="kpis">
        <ag-kpi icon="alert" label="Open disputes" [value]="count('Open')" note="Your unit" />
        <ag-kpi icon="check" label="Resolved" [value]="count('Resolved')" note="Shown in this list" />
        <ag-kpi icon="review" label="You reviewed" [value]="(d.data() ?? []).filter(x => x.callerReviewed).length" note="Another SPHI must resolve" />
      </div>
      <div class="chips" role="group" aria-label="Show disputes">
        @for (v of views; track v.v) { <button class="chipbtn" type="button" [attr.aria-pressed]="view() === v.v" (click)="view.set(v.v)">{{ v.label }} ({{ v.v ? count(v.v) : (d.data()?.length ?? 0) }})</button> }</div>
      @if (!shown().length) { <p class="note-box">{{ view() === 'Open' ? 'No open disputes. Nothing waits for an SPHI decision.' : 'Nothing to show for this filter.' }}</p> }
      <div class="chips" role="group" aria-label="Disputes">@for (x of shown(); track x.id) {
        <button class="chipbtn" type="button" [attr.aria-pressed]="x.id === sel()?.id" (click)="pick(x.id)">{{ x.flightCode }} · {{ x.className }} · {{ x.state }}</button> }</div>
      @if (sel(); as s) {
        <div class="split2">
          <ag-panel title="Evidence & AI detection" [tag]="s.missionCode + ' · ' + s.flightCode">
            @if (s.sourceFrameId) { <ag-boxed-frame [frameId]="s.sourceFrameId" [boxes]="[asDetection(s)]" [alt]="'Disputed detection: ' + s.className" /> }
            @else { <p class="note-box"><ag-icon name="evidence" /><span>Still image detection. Open it from the flight's AI analysis page.</span></p> }
            <p><span class="pill" [class.info]="mock(s)">{{ s.provenance }}</span> {{ s.className }} · confidence {{ s.confidence.toFixed(2) }} (raw score)
              @if (s.timestampMs !== null) { · at {{ fmt(s.timestampMs) }} in the video }</p>
            <p class="acts">
              @if (s.videoMediaId) { <a class="btn outline" [routerLink]="['/flights', s.flightCode, 'media', s.videoMediaId, 'analysis']"><ag-icon name="drone" /> Open video analysis</a> }
              @else { <a class="btn outline" [routerLink]="['/flights', s.flightCode, 'analysis']"><ag-icon name="ai" /> Open AI analysis</a> }
              <a class="btn outline" [routerLink]="['/flights', s.flightCode, 'media']"><ag-icon name="evidence" /> Flight evidence</a>
            </p>
          </ag-panel>
          <ag-panel title="Dispute decision" tag="SPHI only" tone="blue">
            <p><span [class]="'pill ' + (s.state === 'Open' ? 'bad' : '')">{{ s.state === 'Open' ? 'DISPUTED' : 'RESOLVED · ' + label(s.effectiveVerdict) }}</span></p>
            <div class="rv">@for (r of s.currentVerdicts; track r.reviewerPublicUid) {
              <div><b>{{ r.reviewerPublicUid }} · v{{ r.versionNo }} · {{ label(r.verdict) }}{{ r.correctedClassName ? ' → ' + r.correctedClassName : '' }}</b><small>{{ r.comment || 'No comment' }}</small></div> }</div>
            @if (s.state === 'Open') {
              @if (s.callerReviewed) {
                <p class="note-box warn" role="note"><ag-icon name="alert" /><span>You reviewed this detection, so another SPHI must resolve it (conflict of interest).</span></p>
              } @else {
                <fieldset><legend>Outcome</legend>@for (o of outcomes; track o) {
                  <label class="opt"><input type="radio" name="oc" [checked]="outcome() === o" (change)="outcome.set(o)" /> {{ label(o) }}</label> }</fieldset>
                @if (outcome() === 'WRONG_CLASS') {
                  <label for="rcls">Effective corrected class (required)</label>
                  <select id="rcls" (change)="cls.set($any($event.target).value === '' ? undefined : +$any($event.target).value)"><option value="" [selected]="cls() === undefined" disabled>Choose the class…</option>
                    @for (c of choices(s.className); track c.id) { <option [value]="c.id" [selected]="cls() === c.id">{{ c.name }}</option> }</select> }
                <label for="rr">Reason (required, 3–500 characters)</label>
                <textarea id="rr" rows="3" maxlength="500" [value]="reason()" (input)="reason.set($any($event.target).value)"></textarea>
                <p class="acts"><button class="btn" type="button" [disabled]="!canSave()" (click)="ask.set(true)"><ag-icon name="check" /> Save resolution</button></p>
              }
            }
            @if (msg()) { <p [class]="ok() ? 'pill' : 'err'" role="status">{{ msg() }}</p> }
          </ag-panel>
        </div>
        <ag-panel title="Dispute history" tag="Append-only">
          <div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table><caption class="sr-only">History</caption>
            <thead><tr><th>Time (Sri Lanka)</th><th>Actor</th><th>Event</th><th>Reason</th></tr></thead>
            <tbody>@for (h of s.history; track $index) { <tr><td><ag-time [utc]="h.occurredAtUtc" /></td><td>{{ h.actorPublicUid }}</td>
              <td>{{ h.action }}{{ h.effectiveVerdict ? ' · ' + label(h.effectiveVerdict) : '' }}{{ h.effectiveCorrectedClassName ? ' → ' + h.effectiveCorrectedClassName : '' }}</td><td>{{ h.reason ?? '—' }}</td></tr> }</tbody></table></div>
        </ag-panel>
      }
    </app-state>
    <ag-confirm [open]="ask()" title="Save this resolution?" [message]="'Outcome: ' + label(outcome() || null) + '. The reviewers keep their own verdicts; this records your decision.'" confirmLabel="Save" (confirmed)="save()" (cancelled)="ask.set(false)" />`,
  styles: `.rv { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem; margin: .5rem 0; div { background: #f3f8f4; border: 1px solid var(--ag-border); border-radius: 10px; padding: .5rem .7rem; display: grid; } small { color: var(--ag-muted); } }
    @media (max-width: 600px) { .rv { grid-template-columns: 1fr; } }
    fieldset { border: 1px solid var(--ag-border); border-radius: 10px; } .opt { display: flex; gap: .5rem; align-items: center; font-weight: 500; } .opt input { width: 24px; height: 24px; min-height: 0; flex: none; }`,
})
export class WorkCenter {
  api = inject(DataApi); outcomes = OUTCOMES; fmt = fmtMs; mock = (s: DisputeDto) => isMockProvenance(s.provenance);
  d = loader(() => this.api.disputes());
  selId = signal(''); outcome = signal<Verdict | ''>(''); reason = signal(''); ask = signal(false); msg = signal(''); ok = signal(true);
  views: { v: 'Open' | 'Resolved' | ''; label: string }[] = [{ v: 'Open', label: 'Open' }, { v: 'Resolved', label: 'Resolved' }, { v: '', label: 'All' }];
  /** Open first: that is the SPHI's queue. A just-resolved dispute stays on screen until another is picked. */
  view = signal<'Open' | 'Resolved' | ''>('Open');
  shown = computed(() => (this.d.data() ?? []).filter(x => !this.view() || x.state === this.view()));
  sel = computed(() => this.d.data()?.find(x => x.id === this.selId()) ?? this.shown().at(0) ?? null);
  /** R4b (D13.2 a): a Wrong-class resolution names the effective class. */
  cls = signal<number | undefined>(undefined); choices = classChoices;
  canSave = computed(() => !!this.outcome() && this.reason().trim().length >= 3 && (this.outcome() !== 'WRONG_CLASS' || this.cls() !== undefined));
  count = (s: string) => (this.d.data() ?? []).filter(x => x.state === s).length;
  label = (v: Verdict | null) => (v ? VERDICT_LABEL[v] : '—');
  asDetection = (s: DisputeDto) => ({ id: s.detectionId, className: s.className, confidence: s.confidence, xMin: s.xMin, yMin: s.yMin, xMax: s.xMax, yMax: s.yMax, imageWidth: s.imageWidth, imageHeight: s.imageHeight } as DetectionDto);
  pick(id: string) { this.selId.set(id); this.outcome.set(''); this.reason.set(''); this.cls.set(undefined); this.msg.set(''); }
  save() {
    this.ask.set(false); const s = this.sel(); if (!s || !this.canSave()) return;
    this.api.resolveDispute(s.id, this.outcome() as Verdict, this.reason().trim(), s.version, this.cls()).subscribe({
      // Pin the resolved dispute: it leaves the Open filter, but the SPHI should still see what was recorded.
      next: r => { this.selId.set(r.id); this.d.data.update(l => (l ?? []).map(x => (x.id === r.id ? r : x))); this.msg.set('Resolution saved.'); this.ok.set(true); this.outcome.set(''); this.reason.set(''); this.cls.set(undefined); },
      error: e => { this.msg.set(e?.status === 409 ? 'This dispute changed meanwhile. The list was reloaded; check it again.' : problemText(e)); this.ok.set(false); if (e?.status === 409) this.d.retry(); },
    });
  }
}
