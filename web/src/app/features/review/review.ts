import { Component, inject, signal } from '@angular/core';
import { DataApi } from '../../core/data.api';
import { loader } from '../../core/load';
import { Verdict } from '../../core/models';
import { Hero, StateView } from '../shared/state';
import { boxStyle } from './analysis';

const VERDICTS: { v: Verdict; label: string }[] = [
  { v: 'CORRECT', label: 'Correct candidate label' }, { v: 'FALSE_POSITIVE', label: 'False positive' },
  { v: 'WRONG_CLASS', label: 'Wrong class' }, { v: 'UNSURE', label: 'Unsure / needs follow-up' }];

/** The backend (BE-4) has no review/verdict endpoint. Real mode shows BLOCKED; mock mode is a local-only preview. */
@Component({
  selector: 'app-review',
  imports: [Hero, StateView],
  template: `
    <app-hero title="Review candidate evidence" sub="Compare the source image and AI annotation; record PHI judgments." />
    @if (!api.isMock) {
      <p class="held" role="status"><b>BLOCKED:</b> the backend has no human-review endpoint yet, so verdicts cannot be saved. Nothing is shown as reviewed.</p>
    } @else {
      <p><span class="badge mock">MOCK PREVIEW</span> <span class="badge warn">LOCAL ONLY — verdicts are NOT saved anywhere</span></p>
      <app-state [loading]="d.loading()" [error]="d.error()" [empty]="!d.data()?.length" (retry)="d.retry()">
        <div class="grid cols-2">
          <div class="card"><h2>Evidence comparison</h2>
            <div class="img" role="img" aria-label="Annotated frame (synthetic)">
              @for (x of d.data(); track x.id) { <span class="box" [style.left.%]="box(x).left" [style.top.%]="box(x).top" [style.width.%]="box(x).width" [style.height.%]="box(x).height"><b>{{ x.className }} {{ x.confidence }}</b></span> }
            </div>
            <p><span class="badge warn">GPS: camera location unverified</span></p></div>
          <div class="card"><h2>PHI detection review <span class="badge warn">UNSAVED</span></h2>
            @for (x of d.data(); track x.id) {
              <fieldset><legend>{{ x.className }} · {{ x.confidence }} · AI candidate ({{ x.provenance.toUpperCase() }})</legend>
                @for (o of verdicts; track o.v) { <label class="opt"><input type="radio" [name]="'d' + x.id" [checked]="choice()[x.id] === o.v" (change)="pick(x.id, o.v)" /> {{ o.label }}</label> }
              </fieldset> }
            <label for="note">Reviewer note</label><textarea id="note" rows="3"></textarea>
            <p><button class="btn" type="button" (click)="preview.set(true)" [disabled]="!ready()">Preview review</button></p>
            @if (preview()) { <p class="badge warn" role="status">Preview only — not persisted. No backend record was created.</p> }</div>
        </div>
      </app-state>
    }`,
  styles: `.img { position: relative; aspect-ratio: 16/9; background: linear-gradient(135deg, #2f7d46, #98c9a2); border-radius: 10px; }
    .box { position: absolute; border: 3px solid #e5352b; b { background: #e5352b; color: #fff; font-size: 12px; padding: 0 .3rem; } }
    fieldset { border: 1px solid var(--ag-border); border-radius: 10px; margin: 0 0 .75rem; } .opt { font-weight: 400; display: flex; gap: .5rem; align-items: center; } .opt input { width: auto; min-height: 0; }`,
})
export class Review {
  api = inject(DataApi); verdicts = VERDICTS; box = boxStyle;
  d = loader(() => this.api.detections('job-1'));
  choice = signal<Record<number, Verdict>>({}); preview = signal(false);
  pick(id: number, v: Verdict) { this.choice.update(c => ({ ...c, [id]: v })); this.preview.set(false); }
  ready() { return !!this.d.data()?.length && Object.keys(this.choice()).length === this.d.data()!.length; }
}
