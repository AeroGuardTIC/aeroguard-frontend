import { Component, Injectable, inject, input, signal } from '@angular/core';

/** D1 (a): the display minimum starts at 0.50 and can only be raised; "Show all raw" is the only way below it. */
export const DISPLAY_MIN = 0.5;

export const isVisible = (confidence: number, min: number, showAll: boolean) => showAll || confidence >= min;
export const hiddenCount = (confidences: number[], min: number, showAll: boolean) => confidences.filter(c => !isVisible(c, min, showAll)).length;

/**
 * R3 (D1): one confidence display filter for Analysis, Video analysis and Review, kept for the browser session.
 * UI state only: it changes no request, no stored detection, no D34 review threshold and no review requirement.
 */
@Injectable({ providedIn: 'root' })
export class DisplayFilter {
  readonly min = signal(DISPLAY_MIN);
  readonly showAll = signal(false);
  readonly visible = (confidence: number) => isVisible(confidence, this.min(), this.showAll());
}

@Component({
  selector: 'ag-display-filter',
  template: `<div class="df" role="group" aria-label="Confidence display filter">
    <label for="df-min">Minimum confidence: {{ f.min().toFixed(2) }}</label>
    <input id="df-min" type="range" min="0.5" max="1" step="0.05" [value]="f.min()" [disabled]="f.showAll()" (input)="f.min.set(+$any($event.target).value)" />
    <label class="inline"><input type="checkbox" [checked]="f.showAll()" (change)="f.showAll.set(!f.showAll())" /> Show all raw detections (includes very low-confidence boxes)</label>
    <p class="df-hidden" role="status">{{ hidden() }} AI {{ hidden() === 1 ? 'box' : 'boxes' }} hidden by display filter</p>
  </div>`,
  styles: `.df { display: grid; gap: .35rem; margin: 0 0 .6rem; } .df-hidden { margin: 0; font-size: 13px; color: var(--ag-ink-2, #33423a); }
    .inline { display: flex; gap: .5rem; align-items: center; font-weight: 500; } .inline input { width: auto; min-height: 0; }`,
})
export class DisplayFilterBar {
  f = inject(DisplayFilter);
  hidden = input(0);
}
