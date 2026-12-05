import { Component, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader, problemText } from '../../core/load';
import { ReportReadiness, ReportRow } from '../../core/models';
import { StateView } from '../shared/state';
import { Time } from '../shared/time';
import { ConfirmDialog, Hero, Icon, Kpi, MockNote, Panel } from '../shared/ui';

/**
 * S10 Inspection reports V1: one mission, all flights. Readiness, FINAL eligibility and the PDF all come from the server;
 * this page never decides FINAL itself. Reports are generated while the mission is Active (RPT-G08 default).
 */
@Component({
  selector: 'app-reports',
  imports: [Hero, Kpi, Panel, StateView, MockNote, Icon, ConfirmDialog, RouterLink, Time],
  template: `
    <ag-hero eyebrow="Mission reporting · Inspection" title="Evidence-backed inspection reporting" sub="Versioned inspection reports for one mission. FINAL needs complete, human-reviewed, non-MOCK evidence and the sign-off of an SPHI who does not own the mission." tag="Report versions" />
    <ag-mock text="Reports are placeholders. Downloads are text files marked MOCK, never real PDFs." />
    <ag-panel title="Report setup" tag="Select mission">
      <app-state [loading]="m.loading()" [error]="m.error()" (retry)="m.retry()">
        <label for="ms">Mission</label>
        <select id="ms" (change)="choose($any($event.target).value)"><option value="">Choose a mission…</option>@for (x of m.data()?.items; track x.code) { <option [value]="x.code" [selected]="x.code === mission()">{{ x.code }} — {{ x.name }} ({{ x.state }})</option> }</select>
      </app-state>
    </ag-panel>
    @if (mission()) {
      <app-state [loading]="busy()" [error]="err()" (retry)="choose(mission())">
        @if (ready(); as r) {
          <div class="kpis">
            <ag-kpi icon="reports" label="Report versions" [value]="rows().length" note="Selected mission" />
            <ag-kpi icon="review" label="Findings reviewed" [value]="r.counts.detectionsResolved + ' / ' + r.counts.detections" note="Human verdict per AI finding" />
            <ag-kpi icon="alert" label="Pending before FINAL" [value]="r.blockers.length" [note]="r.canGenerateFinal ? 'FINAL is ready' : 'FINAL locked'" />
            <ag-kpi icon="ai" label="AI origin" [value]="r.counts.mockSources ? 'MOCK' : r.counts.realDetections ? 'REAL' : '—'" [note]="r.counts.mockSources ? 'Synthetic, not AI' : 'From the analysis runs'" />
          </div>
          <div class="split2">
            <ag-panel title="Inspection report readiness" [tag]="'Mission ' + r.missionState">
@if (from.flight && from.media) { <p><a class="btn outline sm" [routerLink]="['/flights', from.flight, 'media', from.media, 'analysis']">Back to review</a></p> }
              @if (r.missionState !== 'Active') { <p class="note-box warn"><ag-icon name="lock" /><span><b>Reports are generated while the mission is Active.</b> Reopen a Completed mission to create a new version.</span></p> }
              @else if (!r.canGenerate) { <p class="note-box info"><ag-icon name="lock" /><span><b>Only the mission owner or a supervising SPHI can generate Inspection reports.</b> You can download existing versions.</span></p> }
              @else if (r.canGenerateFinal) { <p class="note-box"><ag-icon name="check" /><span><b>FINAL is ready.</b> Every AI finding has a human review and no dispute is open.</span></p> }
              @else if (!r.blockers.length && !r.canSignOffFinal) { <p class="note-box info"><ag-icon name="lock" /><span><b>The evidence is ready; FINAL needs an SPHI sign-off.</b> FINAL is issued by an SPHI of this unit who does not own the mission. Generate a DRAFT and ask your unit's SPHI to review it and generate FINAL.</span></p> }
              @else { <p class="note-box warn"><ag-icon name="alert" /><span><b>FINAL is not ready.</b> A DRAFT can still be generated; it lists what is pending.</span></p> }
              @if (r.blockers.length) { <h3>Pending before FINAL</h3><ul class="crit">@for (b of r.blockers; track b.code) { <li><span>{{ b.text }}</span><span class="pill warn">PENDING</span></li> }</ul> }
              <h3>Disclosed in every report</h3>
              <ul class="crit">@for (d of r.disclosures; track d.code) { <li><span>{{ d.text }}</span><span class="pill info">DISCLOSED</span></li> }</ul>
              <small>Images/frames: {{ r.counts.sources }} · analysed {{ r.counts.sourcesAnalysed }} · failed {{ r.counts.sourcesFailed }} · open disputes {{ r.counts.openDisputes }}</small>
            </ag-panel>
            <ag-panel title="Generate report" [tag]="r.canGenerateFinal ? 'FINAL available' : 'Draft available'" tone="blue">
              <p class="hint">Each click creates a new immutable version. Later reviews never change an existing version.</p>
              @if (msg()) { <p [class]="ok() ? 'pill' : 'err'" role="status">{{ msg() }}</p> }
              <p><button class="btn" type="button" [disabled]="!r.canGenerateDraft || working()" (click)="ask.set('DRAFT')"><ag-icon name="reports" /> Generate DRAFT report</button></p>
              <p><button class="btn outline" type="button" [disabled]="!r.canGenerateFinal || working()" (click)="ask.set('FINAL')"><ag-icon name="lock" /> Generate FINAL report</button></p>
              @if (working()) { <p role="status">Generating the PDF…</p> }
              <small>An inspection report marks potential breeding-risk findings for follow-up. It is not an official field sign-off.</small>
            </ag-panel>
          </div>
        }
        <ag-panel title="Report versions & downloads" tag="Mission scoped">
          @if (!rows().length) { <p>No reports yet.</p> } @else {
            <div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table><caption class="sr-only">Report versions</caption><thead><tr><th>Report</th><th>Type</th><th>AI origin</th><th>Created (Sri Lanka)</th><th>By</th><th>Actions</th></tr></thead>
              <tbody>@for (x of rows(); track x.id) { <tr><td><b>{{ x.code }}</b> <small>v{{ x.versionNo }}</small></td>
                <td><span class="pill" [class.warn]="x.kind === 'DRAFT'">{{ x.kind }}</span></td><td><span class="pill" [class.info]="x.containsMock">{{ x.containsMock ? 'MOCK' : 'REAL' }}</span></td>
                <td class="nw"><ag-time [utc]="x.createdAtUtc" /></td><td>{{ x.createdByPublicUid }}</td>
                <td><button class="rowbtn" type="button" (click)="download(x)"><ag-icon name="download" /> {{ api.isMock ? 'Download (mock)' : 'Download PDF' }}</button></td></tr> }</tbody></table></div>
          }
        </ag-panel>
      </app-state>
    }
    <ag-confirm [open]="!!ask()" [title]="'Generate ' + ask() + ' report?'" [message]="'Create a new ' + ask() + ' version for ' + mission() + ' from the current evidence and reviews.'" confirmLabel="Generate" (confirmed)="gen()" (cancelled)="ask.set('')" />`,
  styles: `.crit { list-style: none; padding: 0; margin: .4rem 0 .8rem; li { display: flex; justify-content: space-between; align-items: center; gap: 1rem; padding: .45rem 0; border-top: 1px solid var(--ag-border); } }
    h3 { font-size: 14px; margin: .8rem 0 0; } .hint { color: var(--ag-muted); font-size: 14px; margin: 0 0 .6rem; } small { color: var(--ag-muted); }`,
})
export class Reports {
  api = inject(DataApi); m = loader(() => this.api.missions());
  mission = signal(''); rows = signal<ReportRow[]>([]); ready = signal<ReportReadiness | null>(null);
  busy = signal(false); err = signal(''); ask = signal<'' | 'DRAFT' | 'FINAL'>(''); msg = signal(''); ok = signal(true); working = signal(false);
  /** Pre-select the first mission so readiness and versions are visible immediately. */
  private qp = inject(ActivatedRoute).snapshot.queryParamMap; from = { flight: this.qp.get('flight'), media: this.qp.get('media') };
  /** A mission passed by the review screen wins when it is in the list; otherwise the first mission. */
  private first = effect(() => { const items = this.m.data()?.items; const x = items?.find(i => i.code === this.qp.get('mission')) ?? items?.[0]; if (x && !this.mission()) untracked(() => this.choose(x.code)); });
  choose(code: string) {
    this.mission.set(code); this.msg.set(''); this.ready.set(null); this.rows.set([]); if (!code) return;
    this.busy.set(true); this.err.set('');
    this.api.reportReadiness(code).subscribe({
      next: r => { this.ready.set(r); this.api.reports(code).subscribe({ next: l => { this.rows.set(l); this.busy.set(false); }, error: e => this.failed(e) }); },
      error: e => this.failed(e),
    });
  }
  private failed(e: unknown) { this.err.set(problemText(e)); this.busy.set(false); }
  gen() {
    const kind = this.ask(); this.ask.set(''); if (!kind) return;
    this.working.set(true); this.msg.set('');
    this.api.generateReport(this.mission(), kind).subscribe({
      next: r => { this.working.set(false); this.rows.update(l => [r, ...l]); this.msg.set(this.api.isMock ? 'Draft created (mock placeholder).' : `${r.kind} ${r.code} created.`); this.ok.set(true); },
      // 409: readiness changed since it was shown (a new review or dispute); show the server's current answer.
      error: e => { this.working.set(false); this.msg.set(problemText(e)); this.ok.set(false); if (e?.status === 409) this.api.reportReadiness(this.mission()).subscribe(r => this.ready.set(r)); },
    });
  }
  download(r: ReportRow) {
    this.api.reportPdf(r.id).subscribe({
      next: b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = this.api.isMock ? `AeroGuard-MOCK-${r.code}.txt` : `AeroGuard-${r.code}.pdf`; a.click(); URL.revokeObjectURL(a.href); },
      error: e => { this.msg.set(problemText(e)); this.ok.set(false); },
    });
  }
}
