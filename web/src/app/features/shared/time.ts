import { Component, booleanAttribute, computed, input } from '@angular/core';
import { slStamp, timeTip } from '../../core/format-time';
import { asUtc } from '../../core/models';
import { Tip } from './tip';

/**
 * R1: a server UTC time shown in Sri Lanka time. The UTC instant is in the styled tooltip, which opens on hover and on
 * keyboard focus (hence tabindex). Date-only or unparseable values are shown as given, without a tooltip.
 */
@Component({
  selector: 'ag-time',
  imports: [Tip],
  template: `@if (tip(); as t) {<time [attr.datetime]="iso()" tabindex="0" [agTip]="t">{{ text() }}</time>} @else {<ng-container>{{ text() ?? empty() }}</ng-container>}`,
})
export class Time {
  utc = input<string | null | undefined>();
  /** Shown when there is no value; each screen keeps its own wording. */
  empty = input('—');
  /** Calendar date only: the Sri Lanka day of the instant. */
  day = input(false, { transform: booleanAttribute });
  text = computed(() => slStamp(this.utc(), this.day()));
  tip = computed(() => timeTip(this.utc()));
  iso = computed(() => asUtc(this.utc()!.trim()));
}
