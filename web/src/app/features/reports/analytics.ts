import { Component, effect, inject, signal, untracked } from '@angular/core';
import { DataApi } from '../../core/data.api';
import { loader, problemText } from '../../core/load';
import { AnalyticsDto, AnalyticsReportRow, canManageMission } from '../../core/models';
import { StateView } from '../shared/state';
import { Hero, Kpi, MockNote, Panel } from '../shared/ui';

export const pct = (v: number, max: number) => (max ? Math.round((v / max) * 100) : 0);

/** D66 one-mission analytics from the current run per image/frame (same rule as reports). MOCK class names are synthetic. */
@Component({
  selector: 'app-analytics',
  imports: [Hero, Kpi, Panel, StateView, MockNote],
  template: `
    <ag-hero eyebrow="Mission analytics" title="Mission Analytics" sub="AI findings by class and flight, and human-review coverage, for one mission." tag="One mission" />
    <ag-mock text="All figures are synthetic." />
    <ag-panel title="Mission" tag="Select mission">
      <app-state [loading]="m.loading()" [error]="m.error()" (retry)="m.retry()">
        <label for="am">Mission</label>
        <select id="am" (change)="choose($any($event.target).value)"><option value="">Choose a mission…</option>@for (x of m.data()?.items; track x.code) { <option [value]="x.code" [selected]="x.code === mission()">{{ x.code }} — {{ x.name }}</option> }</select>
      </app-state>
    </ag-panel>
    @if (mission()) {
      <app-state [loading]="busy()" [error]="err()" (retry)="choose(mission())">
        @if (d(); as d) {
          <div class="kpis">
            <ag-kpi icon="ai" label="AI findings" [value]="d.findings" [note]="d.mockFindings ? 'MOCK: synthetic, not AI' : 'Current run per image/frame'" />
            <ag-kpi icon="check" label="Human-reviewed" [value]="d.reviewed" [note]="pct(d.reviewed, d.findings) + '% of findings'" />
            <ag-kpi icon="clock" label="Pending" [value]="d.pending" note="No definite verdict yet" />
            <ag-kpi icon="alert" label="Disputed" [value]="d.disputed" note="Waiting for an SPHI" />
          </div>
          @if (!d.findings) { <p class="note-box info">No AI findings in this mission yet. Analysed images/frames: {{ d.sourcesAnalysed }}.</p> } @else {
            <div class="split3">
              <ag-panel title="Findings by class" [tag]="d.mockFindings ? 'MOCK class names' : 'Model classes'">
                @for (k of keys(d.byClass); track k) { <div class="bar"><span>{{ k }}</span><div class="track" role="img" [attr.aria-label]="k + ': ' + d.byClass[k]"><i [style.width.%]="pct(d.byClass[k], max(d.byClass))"></i></div><b>{{ d.byClass[k] }}</b></div> }
              </ag-panel>
              <ag-panel title="Findings by flight">
                <div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table"><table><caption class="sr-only">By flight</caption><thead><tr><th>Flight</th><th>Findings</th></tr></thead><tbody>@for (k of keys(d.byFlight); track k) { <tr><td>{{ k }}</td><td>{{ d.byFlight[k] }}</td></tr> }</tbody></table></div>
              </ag-panel>
              <ag-panel title="Review coverage"><div class="bar"><span>Reviewed</span><div class="track" role="img" [attr.aria-label]="pct(d.reviewed, d.findings) + ' percent reviewed'"><i [style.width.%]="pct(d.reviewed, d.findings)"></i></div><b>{{ pct(d.reviewed, d.findings) }}%</b></div>
                <small>Images/frames analysed {{ d.sourcesAnalysed }} · failed {{ d.sourcesFailed }} (a failure is not "no finding").</small></ag-panel>
            </div>
          }
          @if (manage()) {
          <ag-panel title="Analytics PDF versions" tag="Stored, immutable">
            <p class="actions"><button type="button" class="btn outline" (click)="generate()" [disabled]="pdfBusy()">{{ pdfBusy() ? 'Preparing PDF…' : 'Save new analytics PDF version' }}</button>
              @if (pdfMsg()) { <span class="note-box" [class.warn]="!pdfOk()" [class.info]="pdfOk()" role="status">{{ pdfMsg() }}</span> }</p>
            @if (versions().length) {
              <div class="table-wrap" tabindex="0" role="region" aria-label="Analytics PDF versions"><table><caption class="sr-only">Analytics PDF versions</caption>
                <thead><tr><th>Version</th><th>Created (UTC)</th><th>By</th><th>Source snapshot SHA-256</th><th></th></tr></thead>
                <tbody>@for (v of versions(); track v.versionNo) { <tr><td>{{ v.code }}@if (v.containsMock) { <small> · MOCK</small> }</td><td>{{ v.createdAtUtc.slice(0, 16).replace('T', ' ') }}</td><td>{{ v.createdByUid }}</td><td><code>{{ v.snapshotSha256.slice(0, 12) }}…</code></td>
                  <td><button type="button" class="btn outline sm" (click)="download(v)">Download</button></td></tr> }</tbody></table></div>
            } @else { <p><small>No stored version yet.</small></p> }
          </ag-panel>
          } @else { <p class="note-box info">Analytics PDFs are available to the mission owner and the unit's SPHI only.</p> }
          <ag-panel title="Evidence interpretation"><div class="list-rows"><div><span><b>Potential risk, not confirmed</b><small>An AI finding marks a possible breeding-risk environment for human checking.</small></span></div><div><span><b>Human review ≠ model score</b><small>Only versioned PHI/SPHI verdicts count as reviewed.</small></span></div><div><span><b>GPS is camera position</b><small>Do not derive ground-object coordinates from boxes.</small></span></div></div></ag-panel>
        }
      </app-state>
    }`,
  styles: `.bar { display: grid; grid-template-columns: 110px 1fr 36px; gap: .6rem; align-items: center; margin: .5rem 0; } .bar span { overflow-wrap: anywhere; font-size: 13px; } .track { background: #e7efe9; border-radius: 999px; height: 12px; overflow: hidden; } i { display: block; height: 100%; background: var(--ag-primary); } small { color: var(--ag-muted); }`,
})
export class Analytics {
  api = inject(DataApi); m = loader(() => this.api.missions()); pct = pct;
  mission = signal(''); d = signal<AnalyticsDto | null>(null); busy = signal(false); err = signal(''); pdfBusy = signal(false); pdfMsg = signal(''); pdfOk = signal(false); versions = signal<AnalyticsReportRow[]>([]);
  private first = effect(() => { const x = this.m.data()?.items?.[0]; if (x && !this.mission()) untracked(() => this.choose(x.code)); });
  /** AG-TL-C06-M17-20261211-01: only Owner/SPHI generate, list or download the protected analytics PDF. */
  manage = () => canManageMission(this.m.data()?.items?.find(x => x.code === this.mission()));
  keys = (o: Record<string, number>) => Object.keys(o); max = (o: Record<string, number>) => Math.max(0, ...Object.values(o));
  choose(code: string) {
    this.mission.set(code); this.d.set(null); this.pdfMsg.set(''); this.versions.set([]); if (!code) return;
    if (this.manage()) this.loadVersions(code);
    this.busy.set(true); this.err.set('');
    this.api.analytics(code).subscribe({ next: d => { this.d.set(d); this.busy.set(false); }, error: e => { this.err.set(problemText(e)); this.busy.set(false); } });
  }
  /** C06: stored analytics PDF versions (Owner/SPHI only). */
  loadVersions(code: string) { this.api.analyticsReports(code).subscribe({ next: v => { if (this.mission() === code) this.versions.set(v); }, error: () => this.versions.set([]) }); }
  generate() {
    const code = this.mission(); if (!code) return;
    this.pdfBusy.set(true); this.pdfMsg.set('');
    this.api.generateAnalyticsReport(code).subscribe({
      next: r => { this.pdfBusy.set(false); this.pdfOk.set(true); this.pdfMsg.set(`Saved ${r.code}. Unchanged analytics return the latest version instead of a duplicate.`); this.loadVersions(code); },
      error: e => { this.pdfBusy.set(false); this.pdfOk.set(false); this.pdfMsg.set(problemText(e)); },
    });
  }
  download(v: AnalyticsReportRow) {
    this.api.analyticsReportPdf(this.mission(), v.versionNo).subscribe({
      next: b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `AeroGuard-${v.code}.pdf`; a.click(); URL.revokeObjectURL(a.href); },
      error: e => { this.pdfOk.set(false); this.pdfMsg.set(problemText(e)); },
    });
  }
}
