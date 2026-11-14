import { Component, computed, inject, signal } from '@angular/core';
import { DataApi } from '../../core/data.api';
import { loader, problemText } from '../../core/load';
import { DisputeOutcome, DisputeRow } from '../../core/models';
import { FrameImg } from '../evidence/frame-img';
import { boxStyle } from '../review/analysis';
import { StateView } from '../shared/state';
import { ConfirmDialog, Hero, Icon, Kpi, MockNote, Panel } from '../shared/ui';

export const OUTCOMES: { v: DisputeOutcome; label: string }[] = [
  { v: 'CONFIRM_RISK', label: 'Confirm candidate risk' }, { v: 'NO_SUPPORTED_CANDIDATE', label: 'No supported candidate' }, { v: 'KEEP_PENDING', label: 'Keep disputed · more evidence' }];

/** SPHI work center: dispute resolution. No backend endpoint, so real mode shows a deferred state; mock outcomes are never saved. */
@Component({
  selector: 'app-work-center',
  imports: [Hero, Kpi, Panel, StateView, MockNote, Icon, FrameImg, ConfirmDialog],
  template: `
    <ag-hero eyebrow="SPHI work center · Human-review disputes" title="Dispute Resolution & Evidence Comparison" sub="Assess disputed reviewer outcomes against the original imagery, analysis provenance and version history." tag="SPHI supervised scope" />
    <ag-mock text="Disputes, evidence and outcomes are synthetic. Resolutions are NOT saved anywhere." />
    <app-state [loading]="d.loading()" [error]="d.error()" [empty]="d.data()?.length === 0" (retry)="d.retry()">
      <div class="kpis">
        <ag-kpi icon="alert" label="Open disputes" [value]="count('OPEN')" note="Assigned supervised scope" />
        <ag-kpi icon="evidence" label="Awaiting evidence" value="—" note="Not reported" />
        <ag-kpi icon="clock" label="Resolution pending" [value]="count('OPEN')" note="SPHI-authorized actions" />
        <ag-kpi icon="check" label="Resolved (this tab)" [value]="count('RESOLVED')" note="Not persisted" />
      </div>
      <div class="chips" role="group" aria-label="Disputes">@for (x of d.data(); track x.id) { <button class="chipbtn" type="button" [attr.aria-pressed]="x.id === selId()" (click)="selId.set(x.id)">{{ x.id }} · {{ x.status }}</button> }</div>
      @if (sel(); as s) {
        <div class="split2">
          <ag-panel title="Original evidence & detection" tag="Compare · versions">
            <ag-frame [frameId]="s.frameId" alt="Disputed frame"><span class="box" [style.left.%]="b(s).left" [style.top.%]="b(s).top" [style.width.%]="b(s).width" [style.height.%]="b(s).height"><b>{{ s.claim }} {{ s.confidence }}</b></span></ag-frame>
            <p><span class="pill info">ANNOTATED · DEMO MOCK</span> <span class="pill warn">GPS: camera position only · target unlocated</span></p>
          </ag-panel>
          <ag-panel title="Dispute decision" tag="SPHI only" tone="blue">
            <p><span class="pill bad">{{ s.status === 'OPEN' ? 'DISPUTED' : 'RESOLVED' }}</span> <b>{{ s.id }}</b> · Claim: {{ s.claim }} · confidence {{ s.confidence }}</p>
            <div class="rv">@for (r of s.reviews; track r.phi) { <div><b>{{ r.phi }} · review {{ r.version }}</b><small>{{ r.note }}</small></div> }</div>
            <fieldset><legend>SPHI resolution outcome</legend>@for (o of outcomes; track o.v) { <label class="opt"><input type="radio" name="oc" [checked]="outcome() === o.v" (change)="outcome.set(o.v)" /> {{ o.label }}</label> }</fieldset>
            <label for="rr">Resolution reason (required)</label><textarea id="rr" rows="3" (input)="reason.set($any($event.target).value)"></textarea>
            @if (msg()) { <p [class]="ok() ? 'pill' : 'err'" role="status">{{ msg() }}</p> }
            <p class="acts"><button class="btn" type="button" [disabled]="!outcome() || !reason().trim()" (click)="ask.set(true)"><ag-icon name="check" /> Save resolution (mock)</button></p>
          </ag-panel>
        </div>
        <ag-panel title="Versioned dispute history" tag="Immutable records">
          <div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table><caption class="sr-only">History</caption><thead><tr><th>Time</th><th>Actor</th><th>Recorded event</th></tr></thead><tbody>@for (h of s.history; track $index) { <tr><td>{{ h.time }}</td><td>{{ h.actor }}</td><td>{{ h.event }}</td></tr> }</tbody></table></div>
        </ag-panel>
      }
    </app-state>
    <ag-confirm [open]="ask()" title="Save this resolution?" message="The outcome is simulated and is not saved to any server." confirmLabel="Save (mock)" (confirmed)="save()" (cancelled)="ask.set(false)" />`,
  styles: `.box { position: absolute; border: 3px solid #c62820; b { position: absolute; top: -1.4em; left: -3px; background: #c62820; color: #fff; font-size: 11px; padding: 0 .3rem; white-space: nowrap; } }
    .rv { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem; margin: .5rem 0; div { background: #f3f8f4; border: 1px solid var(--ag-border); border-radius: 10px; padding: .5rem .7rem; display: grid; } small { color: var(--ag-muted); } }
    fieldset { border: 1px solid var(--ag-border); border-radius: 10px; } .opt { display: flex; gap: .5rem; align-items: center; font-weight: 500; } .opt input { width: auto; min-height: 0; }`,
})
export class WorkCenter {
  api = inject(DataApi); outcomes = OUTCOMES; b = (s: DisputeRow) => boxStyle({ xMin: 150, yMin: 330, xMax: 700, yMax: 690, imageWidth: 1280, imageHeight: 720 });
  d = loader(() => this.api.disputes());
  selId = signal(''); outcome = signal<DisputeOutcome | ''>(''); reason = signal(''); ask = signal(false); msg = signal(''); ok = signal(true);
  sel = computed(() => this.d.data()?.find(x => x.id === this.selId()) ?? this.d.data()?.[0] ?? null);
  count = (s: string) => (this.d.data() ?? []).filter(x => x.status === s).length;
  save() {
    this.ask.set(false); const s = this.sel(); if (!s || !this.outcome()) return;
    this.api.resolveDispute(s.id, this.outcome() as DisputeOutcome, this.reason()).subscribe({
      next: r => { this.d.data.update(l => (l ?? []).map(x => (x.id === r.id ? r : x))); this.msg.set('Resolution recorded in this tab only (mock). Not saved.'); this.ok.set(true); },
      error: e => { this.msg.set(problemText(e)); this.ok.set(false); },
    });
  }
}
