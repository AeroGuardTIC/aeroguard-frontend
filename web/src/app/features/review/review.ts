import { Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DataApi } from '../../core/data.api';
import { loader, problemText } from '../../core/load';
import { DisplayFilter, DisplayFilterBar, isVisible } from '../../core/display-filter';
import { Decision, GpsState, ReviewDetection, ReviewFrame } from '../../core/models';
import { GROUP_WINDOW_MS, effectiveVerdict, findingList, groupOf, requiredCount } from '../../core/review-queue';
import { fmtMs } from '../evidence/gallery';
import { FrameImg } from '../evidence/frame-img';
import { StateView } from '../shared/state';
import { Time } from '../shared/time';
import { Tip } from '../shared/tip';
import { Hero, Icon, Kpi, MockNote, Panel } from '../shared/ui';
import { boxStyle } from './analysis';
import { classChoices } from '../../core/classes';
import { NoBoxReview } from './no-box';
import { MissedRisk } from './missed-risk';

export const DECISIONS: { v: Decision; label: string }[] = [
  { v: 'CORRECT', label: 'Correct detection' }, { v: 'FALSE_POSITIVE', label: 'False positive' },
  { v: 'WRONG_CLASS', label: 'Wrong class' }, { v: 'UNSURE', label: 'Unsure' }];
export const NOTE_MAX = 500;
/** GPS availability is never presented as a confirmed ground location. */
export function gpsLabel(g: GpsState): { text: string; tone: string } {
  return g === 'CAMERA_ONLY' ? { text: 'GPS: camera position only (not the target)', tone: 'warn' } : g === 'UNVERIFIED' ? { text: 'GPS: unverified', tone: 'warn' } : { text: 'GPS: not available', tone: 'mute' };
}
export type FrameStatus = 'PENDING' | 'IN_REVIEW' | 'REVIEWED';

/**
 * Pure rule: a frame can be saved when every detection has a decision. The note is optional (S09 §09.3) except for
 * Wrong class, where it must name the class the reviewer sees (there is no verified class map to pick from).
 */
export function canSubmit(f: ReviewFrame, decisions: Record<number, Decision>, note: string, classes: Record<number, number> = {}): boolean {
  // R4b (D13.1 a): every Wrong-class decision names the corrected class.
  const all = f.detections.every(d => !!decisions[d.id] && (decisions[d.id] !== 'WRONG_CLASS' || classes[d.id] !== undefined));
  const needsNote = f.detections.some(d => decisions[d.id] === 'WRONG_CLASS');
  return all && (!needsNote || note.trim().length > 0) && note.length <= NOTE_MAX;
}

/**
 * Multi-frame human review of one flight (S09 V1, real endpoints). The queue holds every image/frame with current AI
 * findings; each decision is saved as a new version of the caller's own review of that detection.
 */
@Component({
  selector: 'app-review',
  imports: [Hero, Kpi, Panel, StateView, MockNote, Icon, FrameImg, RouterLink, Tip, NoBoxReview, MissedRisk, DisplayFilterBar, Time],
  host: { '(document:keydown)': 'shortcut($event)' },
  template: `
    <ag-hero [subject]="'Flight ' + code" eyebrow="Human verification · Flight-scoped" title="Review candidate evidence" sub="Compare the source frame with the AI annotation, then record a reviewer decision for every detection." [tag]="'Flight ' + code" />
      <ag-mock text="Decisions are kept in this tab only. They are NOT saved to any server and are lost on reload." />
      <p class="note-box warn" role="note"><ag-icon name="alert" /><span><b>Potential risks found by AI. Not confirmed.</b> Your decision is a judgement of the AI box, not a field confirmation of a breeding site.</span></p>
      <app-state [loading]="f.loading()" [error]="f.error()" [empty]="!f.data()?.length" emptyText="No AI findings to review on this flight yet. Run an analysis first." (retry)="f.retry()">
        <section class="r4-prog" aria-label="Review progress">
          <p><span><b>Required:</b> @if (recon().state === 'ok' && recon().m !== undefined) { {{ recon().m }} in this mission ({{ api.isMock ? 'MOCK data' : 'server' }}) } @else { {{ requiredHere() }} AI findings on this flight }</span>
            <span><b>Reviewed by you:</b> {{ reviewedDets() }} / {{ totalDets() }} findings <progress [value]="reviewedDets()" [max]="totalDets() || 1" aria-label="Findings reviewed by you"></progress></span>
            @if (noBoxHere() !== undefined) { <span><b>No-box pending:</b> {{ noBoxHere() }}</span> }
            <span><b>Open disputes:</b> {{ disputes() }}</span></p>
          @if (frames().length && !requiredHere()) {
            <p class="note-box ok" role="status"><span>All required AI findings on this flight are reviewed.@if (noBoxHere()) { {{ noBoxHere() }} image(s)/frame(s) without AI boxes still need a decision (below). }</span>
              <a class="btn" routerLink="/reports" [queryParams]="missionCode() ? { mission: missionCode() } : {}">Continue: Report readiness ▶</a></p>
          }
          @if (linkMsg()) { <p class="note-box warn" role="status">{{ linkMsg() }}</p> }
          <details class="kb"><summary>Keyboard shortcuts <span class="pill" [class.mute]="!kb()">{{ kb() ? 'On' : 'Off' }}</span></summary>
            <label class="kb-sw"><input type="checkbox" role="switch" [checked]="kb()" (change)="kb.set($any($event.target).checked)" /> Enable keyboard shortcuts</label>
            <ul class="kb-list"><li><span><kbd>1</kbd>–<kbd>4</kbd></span> Correct / False positive / Wrong class / Unsure for the selected finding</li><li><span><kbd>Ctrl</kbd>+<kbd>Enter</kbd></span> Save review</li><li><span><kbd>N</kbd> / <kbd>P</kbd></span> Next / previous required item</li><li><span><kbd>M</kbd></span> Mark a missed risk on this frame (optional)</li><li><span><kbd>←</kbd> / <kbd>→</kbd></span> Previous / next frame (in the viewer)</li></ul>
            <small>Shortcuts do not act while you type in a field or work in the no-box section.</small></details>
        </section>
        <div class="kpis">
          <ag-kpi icon="evidence" label="Frames in queue" [value]="frames().length" note="Images and video frames" />
          <ag-kpi icon="clock" label="Frames pending" [value]="count('PENDING')" note="Not yet reviewed by you" />
          <ag-kpi icon="check" label="Frames reviewed by you" [value]="count('REVIEWED')" [note]="api.isMock ? 'MOCK session only, not saved to a server' : 'Saved on the server'" />
          <ag-kpi icon="ai" label="AI findings reviewed" [value]="reviewedDets() + ' / ' + totalDets()" note="AI candidates reviewed by you" />
        </div>
        @if (cur(); as fr) {
          <div class="split2">
            <ag-panel [title]="'Evidence comparison · ' + fr.name" [tag]="(idx() + 1) + ' / ' + frames().length">
              <div class="chips" role="group" aria-label="Image view"><button class="chipbtn" type="button" [attr.aria-pressed]="view() === 'annotated'" (click)="view.set('annotated')">Annotated</button><button class="chipbtn" type="button" [attr.aria-pressed]="view() === 'original'" (click)="view.set('original')">Original</button><button class="chipbtn" type="button" [attr.aria-pressed]="view() === 'compare'" (click)="view.set('compare')">Compare side by side</button></div>
              <div class="viewer" role="group" aria-label="Frame viewer. Use the left and right arrow keys to change frame." (keydown)="key($event)">
              <p class="sr-only" aria-live="polite">Frame {{ idx() + 1 }} of {{ frames().length }}: {{ fr.name }}</p>
              <div class="filmhead"><span class="fl">All frames</span><div class="chips" role="group" aria-label="Filter frames"><button class="chipbtn" type="button" [attr.aria-pressed]="filter() === ''" (click)="filter.set('')">All ({{ frames().length }})</button><button class="chipbtn" type="button" [attr.aria-pressed]="filter() === 'PENDING'" (click)="filter.set('PENDING')">Pending ({{ count('PENDING') }})</button><button class="chipbtn" type="button" [attr.aria-pressed]="filter() === 'REVIEWED'" (click)="filter.set('REVIEWED')">Reviewed ({{ count('REVIEWED') }})</button></div></div>
              <div class="film" role="list">@for (x of queue(); track x.f.id) { <button type="button" role="listitem" class="th" [class.cur]="x.i === idx()" [attr.aria-current]="x.i === idx() ? 'true' : null" (click)="open(x.i)" [agTip]="x.f.name" [attr.aria-label]="'Open frame ' + (x.i + 1) + ' of ' + frames().length + ', ' + x.f.name + ', ' + x.s"><ag-frame [frameId]="x.f.id" [source]="x.f.kind ?? 'frame'" [ratio]="ratio(x.f)" [alt]="x.f.name" /><span class="tn"><b>{{ x.i + 1 }}</b> {{ thumb(x.f) }}</span><span class="pill" [class.mute]="x.s === 'PENDING'">{{ x.s }}</span></button> }
                @if (!queue().length) { <p class="muted-note">No frames match this filter.</p> }</div>
              @if (view() === 'compare') {
                <div class="pair"><figure><figcaption>Original source (immutable)</figcaption><ag-frame [frameId]="fr.id" [source]="fr.kind ?? 'frame'" [ratio]="ratio(fr)" [alt]="'Original ' + fr.name" /></figure>
                  <figure><figcaption>AI boxes (derived view)</figcaption><ag-frame [frameId]="fr.id" [source]="fr.kind ?? 'frame'" [ratio]="ratio(fr)" [alt]="'Annotated ' + fr.name">@for (d of boxesOf(fr); track d.id) { <span class="box" [class.below]="!vis(d)" [style.left.%]="box(d).left" [style.top.%]="box(d).top" [style.width.%]="box(d).width" [style.height.%]="box(d).height"><b>{{ d.className }} {{ d.confidence.toFixed(2) }}{{ vis(d) ? '' : ' · ' + belowTag(d) }}</b></span> }</ag-frame></figure></div>
              } @else {
              <div class="stage" tabindex="0" aria-label="Current frame">
                <ag-frame [frameId]="fr.id" [source]="fr.kind ?? 'frame'" [ratio]="ratio(fr)" [alt]="'Frame ' + fr.name">
                  @if (view() === 'annotated') { @for (d of boxesOf(fr); track d.id) { <span class="box" [class.sel]="d.id === selDet()" [class.below]="!vis(d)" [style.left.%]="box(d).left" [style.top.%]="box(d).top" [style.width.%]="box(d).width" [style.height.%]="box(d).height"><b>{{ d.className }} {{ d.confidence.toFixed(2) }}{{ vis(d) ? '' : ' · ' + belowTag(d) }}</b></span> } }
                </ag-frame>
                <button class="nav prev" type="button" aria-label="Previous frame" [disabled]="idx() === 0" (click)="go(-1)"><ag-icon name="arrow" /></button>
                <button class="nav next" type="button" aria-label="Next frame" [disabled]="idx() === frames().length - 1" (click)="go(1)"><ag-icon name="arrow" /></button>
              </div>
              }
              </div>
              <p class="meta">@if (mock(fr)) { <span class="pill info">SYNTHETIC DEMONSTRATION · MOCK</span> } <span [class]="'pill ' + gps(fr.gps).tone">{{ gps(fr.gps).text }}</span>@if (fr.kind !== 'image') { t = {{ fmt(fr.timestampMs) }} }</p>
            </ag-panel>
            <ag-panel title="AI detections" [tag]="fr.detections.length + (fr.detections.length === 1 ? ' candidate' : ' candidates')" tone="blue">
              <section class="r3" aria-label="Display filter and required reviews">
                <ag-display-filter [hidden]="hiddenHere()" />
                @switch (recon().state) {
                  @case ('loading') { <p class="note-box" role="status">Checking the required-review count with the server. All boxes are shown until it matches.</p> }
                  @case ('unavailable') { <p class="note-box warn" role="status">The server's required-review count could not be loaded, so all required items are shown.</p> }
                  @case ('mismatch') { <p class="note-box warn" role="status">Counts are updating — showing all required items. ({{ api.isMock ? 'MOCK data' : 'Server' }}: {{ recon().m }} required in this mission; this page counted {{ recon().client }}.)</p> }
                }
                <p class="r3-req"><span><b>{{ requiredHere() }}</b> AI {{ requiredHere() === 1 ? 'box needs' : 'boxes need' }} review on this flight ({{ hiddenRequired() }} below your display minimum).
                  @if (recon().state === 'ok' && recon().m !== undefined) { Mission total: <b>{{ recon().m }}</b> items need review (server, incl. images/frames without AI boxes). }</span>
                  <button class="btn outline" type="button" (click)="stepRequired(-1)" [disabled]="!requiredHere()">◀ Previous required</button>
                  <button class="btn" type="button" (click)="nextRequired()" [disabled]="!requiredHere()">Review next required item ▶</button></p>
                @if (otherFlights().length) { <p class="r3-req">Other flights with required items: @for (o of otherFlights(); track o.code) { <a [routerLink]="['/flights', o.code, 'review']">{{ o.code }} ({{ o.required }})</a> } </p> }
              </section>
              @if (findings().length) {
                <p class="r4-nav"><button class="btn outline" type="button" (click)="stepFinding(-1)" [disabled]="findingPos() <= 0">◀ Previous finding</button>
                  <span aria-live="polite">Finding <b>{{ findingPos() + 1 }}</b> of {{ findings().length }}</span>
                  <button class="btn outline" type="button" (click)="stepFinding(1)" [disabled]="findingPos() >= findings().length - 1">Next finding ▶</button></p>
              }
              @if (group().length) {
                <section class="grp" aria-label="Possibly the same object">
                  <p><b>Possibly the same object</b> · {{ group().length }} boxes of the same class within {{ windowS }} s in this video. A viewing aid only: review each box separately.</p>
                  <div class="chips">@for (g of group(); track g.id) { <button class="chipbtn" type="button" [attr.aria-pressed]="g.id === sel()" (click)="openDet(g.i, g.id)">{{ fmt(g.ms) }} · {{ g.confidence.toFixed(2) }} · {{ reviewedById(g.id) ? 'reviewed by you' : 'not reviewed by you' }}</button> }</div>
                </section>
              }
              @if (!fr.detections.length) { <p>No detections on this frame. Nothing to decide.</p> }
              @for (d of fr.detections; track d.id) {
                <fieldset [class.on]="d.id === selDet()" [class.cur]="d.id === sel()"><legend><button type="button" class="rowbtn" (click)="selDet.set(d.id)">{{ d.className }} · {{ d.confidence.toFixed(2) }}</button> <span class="pill info">{{ d.provenance.toUpperCase() }}</span>
                    @if (!vis(d)) { <span class="pill warn">{{ belowTag(d) }}</span> }
                    @if (d.dispute === 'Open') { <span class="pill bad">Disputed</span> } @else if (d.myVerdict) { <span class="pill">Saved: {{ label(d.myVerdict) }}</span> }</legend>
                  <small>{{ d.modelName }} {{ d.modelVersion }}</small>
                  @if (d.history?.length) {
                    <details class="hist"><summary>History ({{ d.history!.length }} {{ d.history!.length === 1 ? 'version' : 'versions' }})</summary>
                      <ul>@for (v of d.history!; track v.reviewerPublicUid + v.versionNo) { <li [class.old]="!v.isCurrent"><b>{{ v.isMine ? 'You' : v.reviewerPublicUid }} · v{{ v.versionNo }} · {{ label(v.verdict) }}{{ v.correctedClassName ? ' → ' + v.correctedClassName : '' }}</b> <small><ag-time [utc]="v.createdAtUtc" />{{ v.isCurrent ? ' · current' : ' · earlier' }}</small>@if (v.comment) { <span>{{ v.comment }}</span> }</li> }</ul></details>
                  }
                  @for (o of decisions; track o.v) { <label class="opt"><input type="radio" [name]="'d' + d.id" [checked]="decision(fr, d.id) === o.v" (change)="pick(fr.id, d.id, o.v)" /> {{ o.label }}</label> }
                  @if (decision(fr, d.id) === 'WRONG_CLASS') {
                    <label class="opt cc">Corrected class (required)
                      <select (change)="pickClass(fr.id, d.id, $any($event.target).value)"><option value="" [selected]="clsOf(fr, d) === undefined" disabled>Choose the class…</option>
                        @for (c of choices(d.className); track c.id) { <option [value]="c.id" [selected]="clsOf(fr, d) === c.id">{{ c.name }}</option> }</select></label> }
                </fieldset> }
              <label for="note">Reviewer note {{ needsNote(fr) ? '(required for Wrong class: say why)' : '(optional)' }}</label>
              <textarea id="note" rows="3" [maxLength]="max" [value]="notes()[fr.id] ?? ''" (input)="setNote(fr.id, $any($event.target).value)"></textarea>
              <small>{{ (notes()[fr.id] ?? '').length }} / {{ max }}</small>
              @if (msg()) { <p [class]="ok() ? 'pill' : 'err'" role="status">{{ msg() }}</p> }
              <p class="acts"><button class="btn outline" type="button" (click)="go(1)" [disabled]="idx() === frames().length - 1">Skip</button><button class="btn" type="button" [disabled]="!ready() || saving()" (click)="submit(fr)"><ag-icon name="check" /> {{ saving() ? 'Saving…' : 'Save review' }}</button></p>
              <app-missed-risk [frameId]="fr.id" />
            </ag-panel>
          </div>
        }
        <div class="split2c">
          <ag-panel title="Review workflow" tag="Your progress">
            <ol class="wf"><li class="ok"><b>AI analysis completed</b><small>{{ anyMock() ? 'MOCK engine: synthetic boxes, not AI' : 'Current run per image/frame' }}</small></li>
              <li [class.cur]="count('REVIEWED') < frames().length" [class.ok]="count('REVIEWED') === frames().length"><b>Your review ({{ count('REVIEWED') < frames().length ? 'in progress' : 'complete' }})</b><small>{{ count('REVIEWED') }} of {{ frames().length }} frames reviewed by you</small></li>
              <li [class.cur]="disputes() > 0"><b>SPHI resolution</b><small>{{ disputes() ? disputes() + ' open dispute(s) on this flight' : 'Only when reviewers disagree' }}</small></li><li><b>Review completed</b><small>Closed and ready for reporting (not available)</small></li></ol>
          </ag-panel>
          <ag-panel title="Report generation" tag="Next step">
            <p>After review, generate the inspection report from the Reports screen. It will include:</p>
            <ul class="inc"><li>Reviewed findings ({{ count('REVIEWED') }} frames)</li><li>AI summary ({{ totalDets() }} candidates{{ anyMock() ? ', synthetic' : '' }})</li><li>Original and annotated evidence</li></ul>
            <a class="btn" routerLink="/reports"><ag-icon name="reports" /> Open Reports</a>
          </ag-panel>
        </div>
      </app-state>
      <!-- C-04 4.1: outside the state view, so a flight whose frames all lack AI boxes still shows it. -->
      <app-no-box-review />`,
  styles: `.r4-prog { margin: 0 0 1rem; } .r4-prog > p:first-child { display: flex; flex-wrap: wrap; gap: .4rem 1.2rem; align-items: center; margin: 0 0 .5rem; } .r4-prog progress { vertical-align: middle; inline-size: 8rem; }
    .r4-prog .note-box { display: flex; flex-wrap: wrap; gap: .6rem; align-items: center; justify-content: space-between; } .kb { font-size: 13px; border: 1px solid var(--ag-border); border-radius: 10px; padding: .35rem .75rem; background: #fff; max-inline-size: 52rem; } .kb summary { cursor: pointer; font-weight: 650; padding: .25rem 0; } .kb summary .pill { margin-left: .4rem; vertical-align: middle; }
    .kb-sw { display: inline-flex; align-items: center; gap: .6rem; min-height: 36px; font-weight: 600; cursor: pointer; } .kb-sw input { appearance: none; width: 40px; min-height: 0; block-size: 22px; padding: 0; margin: 0; flex: none; position: relative; border-radius: 999px; border: 1px solid var(--ag-border-input); background: #e3e8e5; cursor: pointer; transition: background-color var(--ag-t-fast) ease; }
    .kb-sw input::before { content: ""; position: absolute; top: 2px; left: 2px; inline-size: 16px; block-size: 16px; border-radius: 50%; background: #fff; border: 1px solid var(--ag-border-input); box-sizing: border-box; transition: translate var(--ag-t-fast) var(--ag-ease-out); } .kb-sw input:checked { background: var(--ag-primary); border-color: var(--ag-primary); } .kb-sw input:checked::before { translate: 18px 0; border-color: #fff; }
    @media (forced-colors: active) { .kb-sw input:checked { background: Highlight; } }
    .kb-list { list-style: none; margin: .2rem 0 .4rem; padding: 0; display: grid; gap: .35rem 1.2rem; grid-template-columns: repeat(auto-fit, minmax(17rem, 1fr)); } .kb-list li { display: flex; gap: .5rem; align-items: baseline; } .kb-list li > span { flex: none; min-inline-size: 6.5rem; }
    kbd { display: inline-block; min-inline-size: 1.5em; padding: 0 .3rem; border: 1px solid var(--ag-border-input); border-bottom-width: 2px; border-radius: 5px; background: var(--ag-primary-soft); color: var(--ag-primary-hover); font: 600 12px/1.5 ui-monospace, Consolas, monospace; text-align: center; }
    .r4-nav { display: flex; flex-wrap: wrap; gap: .6rem; align-items: center; } .grp { border: 1px dashed var(--ag-border); border-radius: 10px; padding: .4rem .6rem; margin: .5rem 0; p { margin: 0 0 .3rem; font-size: 13px; } }
    .hist ul { list-style: none; margin: .3rem 0 0; padding: 0; display: grid; gap: .3rem; } .hist li { display: grid; gap: .1rem; font-size: 13px; } .hist li.old { opacity: .75; } .hist small { color: var(--ag-muted); }
    .r3 { margin: 0 0 1rem; } .r3-req { display: flex; flex-wrap: wrap; gap: .6rem; align-items: center; margin: .3rem 0; } .box.below { border-style: dashed; }
    .split2c { display: grid; gap: 1rem; grid-template-columns: repeat(2, minmax(0, 1fr)); @media (max-width: 1199px) { grid-template-columns: 1fr; } } .wf { list-style: none; margin: 0; padding: 0; li { display: grid; padding: .5rem 0 .5rem 1.4rem; border-left: 3px solid var(--ag-border); position: relative; &::before { content: ""; position: absolute; left: -9px; top: .7rem; width: 15px; height: 15px; border-radius: 50%; background: #fff; border: 3px solid var(--ag-border); } &.ok { border-color: var(--ag-primary); &::before { background: var(--ag-primary); border-color: var(--ag-primary); } } &.cur::before { border-color: var(--ag-primary); } small { color: var(--ag-muted); } } } .inc { margin: .3rem 0 1rem; padding-left: 1.2rem; } .pair { display: grid; grid-template-columns: 1fr 1fr; gap: .6rem; margin: 0; figure { margin: 0; font-size: 12px; } @media (max-width: 700px) { grid-template-columns: 1fr; } } .stage { position: relative; } .box { position: absolute; border: 3px solid #c62820; b { position: absolute; top: -1.4em; left: -3px; background: #c62820; color: #fff; font-size: 11px; padding: 0 .3rem; white-space: nowrap; } } .box.sel { border-color: #3ddc57; b { background: #146c3a; } }
    .nav { position: absolute; top: 45%; background: #fff; border: 1px solid var(--ag-border); border-radius: 50%; width: 40px; height: 40px; cursor: pointer; display: grid; place-items: center; &:disabled { opacity: .4; } } .prev { left: 8px; transform: scaleX(-1); } .next { right: 8px; }
    legend .rowbtn { text-decoration: none; font-weight: 700; } fieldset { border: 1px solid var(--ag-border); border-radius: 10px; margin: .6rem 0; } fieldset.on, fieldset.cur { border-color: var(--ag-primary); background: #f3faf5; } .opt { display: flex; gap: .5rem; align-items: center; font-weight: 500; } .opt input { width: auto; min-height: 0; } .opt input[type=radio], .opt input[type=checkbox] { inline-size: 24px; block-size: 24px; margin: 0; accent-color: var(--ag-primary); flex: none; } .acts { display: flex; gap: .6rem; } .meta { font-size: 13px; }
    .filmhead { margin-bottom: .1rem; display: flex; justify-content: space-between; align-items: center; gap: .5rem; flex-wrap: wrap; margin-top: var(--ag-s-3); .fl { font-size: 13px; font-weight: 650; color: var(--ag-ink-2, #33423a); letter-spacing: 0; } }
    .film { margin-bottom: var(--ag-s-3); display: flex; gap: .65rem; overflow-x: auto; padding: .5rem .25rem .6rem; scroll-snap-type: x proximity; }
    .th { flex: none; width: 118px; scroll-snap-align: start; background: #fff; border: 2px solid var(--ag-line); border-radius: 12px; padding: .35rem; cursor: pointer; display: grid; gap: .3rem; justify-items: start; font: inherit; font-size: 12px; text-align: left; transition: border-color var(--ag-t-fast) ease, box-shadow var(--ag-t-fast) var(--ag-ease-out), transform var(--ag-t-press) var(--ag-ease-out); ag-frame { width: 100%; } .tn { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .tn b { display: inline-grid; place-items: center; min-width: 18px; height: 18px; border-radius: 50%; background: var(--ag-primary-soft); color: var(--ag-primary-hover); font-size: 11px; } }
    .th:active { transform: scale(var(--ag-press)); } .th.cur { border-color: var(--ag-primary); box-shadow: 0 0 0 3px rgb(22 125 82 / 18%); background: #f3faf5; .tn b { background: var(--ag-primary); color: #fff; } }
    @media (hover: hover) and (pointer: fine) { .th:not(.cur):hover { border-color: #9fc9b0; box-shadow: var(--ag-shadow-1); } }
    .stage:focus-visible { outline-offset: 3px; border-radius: 12px; } .nav { transition: background-color var(--ag-t-fast) ease, opacity var(--ag-t-fast) ease, transform var(--ag-t-press) var(--ag-ease-out); box-shadow: var(--ag-shadow-2); } .nav:not(:disabled):active { transform: scale(var(--ag-press)); } .prev:not(:disabled):active { transform: scaleX(-1) scale(var(--ag-press)); }`,
})
export class Review {
  api = inject(DataApi); code = inject(ActivatedRoute).snapshot.paramMap.get('code') ?? ''; decisions = DECISIONS; max = NOTE_MAX; box = boxStyle; fmt = fmtMs; gps = gpsLabel;
  f = loader(() => this.api.reviewFrames(this.code));
  /** R3 (D1): the display filter hides boxes on the image only; every detection stays in the decision list and in the save. */
  df = inject(DisplayFilter);
  recon = signal<Recon>({ state: 'loading' });
  /** Fails visible: until the page's count matches the server's, nothing is hidden. */
  showAllNow = computed(() => this.df.showAll() || this.recon().state !== 'ok');
  vis = (d: ReviewDetection) => isVisible(d.confidence, this.df.min(), this.showAllNow());
  belowTag = (d: ReviewDetection) => `Below display minimum (${this.df.min().toFixed(2)})` + (d.required ? ' — review required' : '');
  /** A hidden box is drawn only while it is the selected detection (reached by "Review next required item" or the list). */
  boxesOf = (f: ReviewFrame) => f.detections.filter(d => this.vis(d) || d.id === this.selDet());
  private allDets = computed(() => this.frames().flatMap(f => f.detections));
  hiddenHere = computed(() => this.allDets().filter(d => !this.vis(d)).length);
  requiredHere = computed(() => this.allDets().filter(d => d.required).length);
  hiddenRequired = computed(() => this.allDets().filter(d => d.required && !this.vis(d)).length);
  otherFlights = computed(() => (this.recon().flights ?? []).filter(o => o.code !== this.code && o.required > 0));
  /** R4: progress, finding navigation, D19a group, deep link and shortcuts; all from the queue already loaded. */
  missionCode = signal('');
  noBoxHere = computed(() => this.recon().flights?.find(o => o.code === this.code)?.noBoxPending);
  reviewedDets = computed(() => this.allDets().filter(d => (d.myCurrentVersion ?? 0) > 0).length);
  findings = computed(() => findingList(this.frames()));
  /** The finding R4 navigation and shortcuts act on: the selected one, else the frame's first (R3 keeps selDet 0 at start). */
  sel = computed(() => (this.cur()?.detections.some(d => d.id === this.selDet()) ? this.selDet() : this.cur()?.detections[0]?.id ?? 0));
  findingPos = computed(() => this.findings().findIndex(x => x.i === this.idx() && x.id === this.sel()));
  group = computed(() => groupOf(this.frames(), this.idx(), this.sel()));
  windowS = GROUP_WINDOW_MS / 1000;
  reviewedById = (id: number) => (this.allDets().find(d => d.id === id)?.myCurrentVersion ?? 0) > 0;
  kb = signal(true); linkMsg = signal('');
  private linkTo = signal<string | null>(null); private startReq = signal(false);
  constructor() {
    this.reconcile();
    // Deep link ?detection=<id> (also when only the query changes on this page): open its frame and select it once the
    // queue has loaded; never hide anything.
    inject(ActivatedRoute).queryParamMap?.pipe(takeUntilDestroyed()).subscribe(q => {
      this.linkTo.set(q.get('detection')); this.startReq.set(q.get('start') === 'required' && !q.get('detection'));
    });
    // Decision A (Abi, 7 Dec 2026): entering from AI Analysis (?start=required) opens the first outstanding required finding once.
    effect(() => { if (this.frames().length && this.startReq()) untracked(() => { this.startReq.set(false); this.openFirstOutstanding(); }); });
    effect(() => {
      const fr = this.frames(); const link = this.linkTo(); if (!link || !fr.length) return;
      const id = Number(link);
      untracked(() => {
        this.linkTo.set(null); this.linkMsg.set('');
        const i = fr.findIndex(f => f.detections.some(d => d.id === id));
        if (i < 0) { this.open(0); this.linkMsg.set(`Finding #${id} is not in this flight's current review queue. Showing the queue from the start.`); return; }
        this.openDet(i, id);
      });
    });
  }
  openDet(i: number, id: number) { this.open(i); this.selDet.set(id); }
  /** The first required finding you have not reviewed yet, else the first required one; selects only, never sets a verdict. */
  private openFirstOutstanding() {
    const items = this.frames().flatMap((f, i) => f.detections.filter(d => d.required).map(d => ({ i, d })));
    const x = items.find(y => !((y.d.myCurrentVersion ?? 0) > 0)) ?? items[0];
    if (x) this.openDet(x.i, x.d.id);
  }
  stepFinding(dir: number) { const x = this.findings()[this.findingPos() + dir]; if (x) this.openDet(x.i, x.id); }
  /** Shortcuts (S4): 1–4 verdict, Ctrl+Enter save, N/P next/previous required. They can be switched off (WCAG 2.1.4). */
  shortcut(e: KeyboardEvent) {
    const fr = this.cur(); const t = e.target as HTMLElement;
    // Never act on the detection review from the no-box section: that is a different, append-only record.
    // ...nor from the missed-risk form (R4c): its own record, its own Save.
    if (!this.kb() || !fr || t.closest?.('app-no-box-review') || t.closest?.('app-missed-risk')) return;
    if (e.key === 'Enter' && e.ctrlKey) { if (this.ready() && !this.saving()) { this.submit(fr); e.preventDefault(); } return; }
    // Digits and N/P never act from a form control (a focused radio of another finding must not move this one's verdict).
    if (e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    const k = Number(e.key);
    if (k >= 1 && k <= DECISIONS.length && this.sel()) { this.pick(fr.id, this.sel(), DECISIONS[k - 1].v); e.preventDefault(); }
    else if (e.key === 'n' || e.key === 'N') { this.stepRequired(1); e.preventDefault(); }
    else if (e.key === 'p' || e.key === 'P') { this.stepRequired(-1); e.preventDefault(); }
    else if ((e.key === 'm' || e.key === 'M') && this.missed()?.open()) e.preventDefault();
  }

  /**
   * R3 / D1.1 (a): readiness M is mission-wide, so the page counts the required items of every flight of the mission
   * from the same existing review lists and compares. shortcut: per-flight requests (the queue composition times the
   * flights); fine for a few flights, D1.1 (b) review-queue endpoint if the baseline shows slow loading.
   */
  reconcile() {
    this.api.jobs(this.code).pipe(
      switchMap(jobs => {
        const mission = jobs[0]?.missionCode; this.missionCode.set(mission ?? '');
        if (!mission) return of<Recon>({ state: 'ok', flights: [] });
        return forkJoin([this.api.reportReadiness(mission), this.api.flights(mission)]).pipe(switchMap(([r, flights]) =>
          (flights.length ? forkJoin(flights.map(x => forkJoin([this.api.reviewFrames(x.code), this.api.noBoxSources(x.code)])
            .pipe(map(([fr, nb]) => ({ code: x.code, required: requiredCount(fr, nb), noBoxPending: nb.filter(s => s.effective === null).length }))))) : of([])).pipe(map(per => {
            const c = r.counts;
            const m = c.detectionsNotReviewed + c.detectionsUnsure + c.openDisputes + (c.noBoxNotReviewed ?? 0) + (c.noBoxUnresolved ?? 0);
            const client = per.reduce((a, p) => a + p.required, 0);
            return { state: client === m ? 'ok' : 'mismatch', m, client, flights: per } as Recon;
          }))));
      }),
      catchError(() => of<Recon>({ state: 'unavailable' })),
    ).subscribe(r => this.recon.set(r));
  }

  /** Walks every required detection of the flight in queue order (source, then detection), hidden ones included. */
  nextRequired() { this.stepRequired(1); }
  /** R4: forward or backward through the required items, wrapping around; from a non-required item it starts at the nearest. */
  stepRequired(dir: 1 | -1) {
    const items = this.frames().flatMap((f, i) => f.detections.filter(d => d.required).map(d => ({ i, id: d.id })));
    if (!items.length) return;
    const at = items.findIndex(x => x.i === this.idx() && x.id === this.selDet());
    const next = items[at < 0 ? (dir > 0 ? 0 : items.length - 1) : (at + dir + items.length) % items.length];
    this.openDet(next.i, next.id);
  }
  frames = computed(() => this.f.data() ?? []);
  missed = viewChild(MissedRisk);
  idx = signal(0); view = signal<'annotated' | 'original' | 'compare'>('annotated'); filter = signal<'' | FrameStatus>(''); selDet = signal(0);
  /** Unsaved local choices only; saved verdicts come from the server (d.myVerdict). */
  dec = signal<Record<string, Record<number, Decision>>>({}); notes = signal<Record<string, string>>({});
  /** R4b: unsaved corrected-class picks per frame; the saved one comes from the caller's current version. */
  cls = signal<Record<string, Record<number, number>>>({}); choices = classChoices;
  clsOf = (f: ReviewFrame, d: ReviewDetection): number | undefined =>
    this.cls()[f.id]?.[d.id] ?? d.history?.find(v => v.isMine && v.isCurrent && v.verdict === 'WRONG_CLASS')?.correctedClassId ?? undefined;
  classesOf = (f: ReviewFrame) => Object.fromEntries(f.detections.flatMap(d => {
    const c = this.decision(f, d.id) === 'WRONG_CLASS' ? this.clsOf(f, d) : undefined; return c === undefined ? [] : [[d.id, c]]; })) as Record<number, number>;
  pickClass(fid: string, did: number, v: string) { if (v !== '') this.cls.update(m => ({ ...m, [fid]: { ...(m[fid] ?? {}), [did]: +v } })); }
  msg = signal(''); ok = signal(true); saving = signal(false);
  cur = computed(() => this.frames()[this.idx()] ?? null);
  /** Effective decision: the local unsaved choice, else the caller's saved verdict. */
  decision = (f: ReviewFrame, id: number): Decision | undefined => this.dec()[f.id]?.[id] ?? f.detections.find(d => d.id === id)?.myVerdict ?? undefined;
  decisionsOf = (f: ReviewFrame) => Object.fromEntries(f.detections.flatMap(d => { const v = this.decision(f, d.id); return v ? [[d.id, v]] : []; })) as Record<number, Decision>;
  /** REVIEWED = every detection has a saved verdict of the caller and nothing local is pending. */
  status = (f: ReviewFrame): FrameStatus => {
    const local = Object.keys(this.dec()[f.id] ?? {}).length > 0;
    if (!local && f.detections.length && f.detections.every(d => (d.myCurrentVersion ?? 0) > 0)) return 'REVIEWED';
    return local || f.detections.some(d => (d.myCurrentVersion ?? 0) > 0) ? 'IN_REVIEW' : 'PENDING';
  };
  ratio = (f: ReviewFrame) => { const d = f.detections[0]; return d ? `${d.imageWidth} / ${d.imageHeight}` : '16 / 9'; };
  mock = (f: ReviewFrame) => f.detections.some(d => d.provenance.toUpperCase() === 'MOCK');
  anyMock = computed(() => this.frames().some(f => this.mock(f)));
  disputes = computed(() => this.frames().reduce((a, f) => a + f.detections.filter(d => d.dispute === 'Open').length, 0));
  label = (v: Decision) => DECISIONS.find(o => o.v === v)?.label ?? v;
  /** Frame cards show only the video time (the panel title names the video); images keep their file name. */
  thumb = (f: ReviewFrame) => (f.kind === 'image' ? f.name : f.name.split(' · ').pop()!);
  needsNote = (f: ReviewFrame) => f.detections.some(d => this.decision(f, d.id) === 'WRONG_CLASS');
  queue = computed(() => this.frames().map((f, i) => ({ f, i, s: this.status(f) })).filter(x => !this.filter() || x.s === this.filter() || (this.filter() === 'PENDING' && x.s === 'IN_REVIEW')));
  count = (s: FrameStatus) => this.frames().filter(f => (s === 'PENDING' ? this.status(f) !== 'REVIEWED' : this.status(f) === s)).length;
  totalDets = () => this.frames().reduce((a, f) => a + f.detections.length, 0);
  ready = () => { const f = this.cur(); return !!f && f.detections.length > 0 && canSubmit(f, this.decisionsOf(f), this.notes()[f.id] ?? '', this.classesOf(f)); };
  open(i: number) { this.msg.set(''); this.idx.set(Math.min(Math.max(i, 0), this.frames().length - 1)); this.selDet.set(this.cur()?.detections[0]?.id ?? 0); }
  /** Arrow keys change frame only when focus is not in a form control, so typing a note never moves the frame. */
  key(e: KeyboardEvent) {
    const t = e.target as HTMLElement; if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowRight') { this.go(1); e.preventDefault(); } else if (e.key === 'ArrowLeft') { this.go(-1); e.preventDefault(); }
    else if (e.key === 'Home') { this.open(0); e.preventDefault(); } else if (e.key === 'End') { this.open(this.frames().length - 1); e.preventDefault(); }
  }
  go(d: number) { this.msg.set(''); this.idx.update(i => Math.min(Math.max(i + d, 0), this.frames().length - 1)); this.selDet.set(this.cur()?.detections[0]?.id ?? 0); }
  pick(fid: string, did: number, v: Decision) { this.dec.update(m => ({ ...m, [fid]: { ...(m[fid] ?? {}), [did]: v } })); }
  setNote(fid: string, v: string) { this.notes.update(m => ({ ...m, [fid]: v })); }
  submit(fr: ReviewFrame) {
    this.saving.set(true);
    this.api.submitReview(fr, this.decisionsOf(fr), this.notes()[fr.id] ?? '', this.classesOf(fr)).subscribe({
      next: saved => {
        this.saving.set(false);
        // Fold the server's answer into the queue so status and "Saved:" pills reflect what was stored.
        const byId = new Map(saved.map(r => [r.detectionId, r]));
        this.f.data.update(list => (list ?? []).map(f => f.id !== fr.id ? f : { ...f, detections: f.detections.map(d => {
          const r = byId.get(d.id); if (!r) return d;
          return { ...d, myCurrentVersion: r.myCurrentVersion, myVerdict: r.versions.find(v => v.isMine && v.isCurrent)?.verdict ?? d.myVerdict, dispute: r.dispute?.state ?? null, required: effectiveVerdict(r) === null, history: r.versions };
        }) }));
        this.dec.update(m => { const { [fr.id]: _, ...rest } = m; return rest; });
        this.cls.update(m => { const { [fr.id]: _, ...rest } = m; return rest; });
        this.notes.update(m => ({ ...m, [fr.id]: '' }));
        const opened = saved.some(r => r.dispute?.state === 'Open');
        this.msg.set(!saved.length ? 'No changes to save.' : opened ? 'Saved. Another reviewer disagrees on a detection, so an SPHI will resolve it.' : 'Review saved.');
        this.ok.set(true);
        if (saved.length) this.reconcile(); // the server total moved; keep the current state until the new one arrives
      },
      error: e => {
        this.saving.set(false); this.ok.set(false);
        this.msg.set(e?.status === 409 ? 'Your review changed elsewhere. The queue was reloaded with the newer version (see History); check it and save again.' : problemText(e));
        if (e?.status === 409) this.f.retry();
      },
    });
  }
}

interface Recon { state: 'loading' | 'ok' | 'mismatch' | 'unavailable'; m?: number; client?: number; flights?: { code: string; required: number; noBoxPending?: number }[] }
