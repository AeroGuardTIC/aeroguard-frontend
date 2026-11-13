import { Component, inject, signal } from '@angular/core';
import { DataApi } from '../../core/data.api';
import { Detection } from '../../core/models';
import { loader } from '../../core/load';
import { Hero, StateView } from '../shared/state';

const VERDICTS: { v: Detection['verdict']; label: string }[] = [
  { v: 'CORRECT', label: 'Correct candidate label' }, { v: 'FALSE_POSITIVE', label: 'False positive' },
  { v: 'WRONG_CLASS', label: 'Wrong class' }, { v: 'UNSURE', label: 'Unsure / needs follow-up' }];

@Component({
  selector: 'app-review',
  imports: [Hero, StateView],
  template: `
    <app-hero title="Review candidate evidence" sub="Compare the source image and AI annotation; record PHI judgments." />
    @if (api.isMock) { <p><span class="badge mock">MOCK DATA</span></p> }
    <app-state [loading]="f.loading()" [error]="f.error()" [empty]="!f.data()?.length" (retry)="f.retry()">
      @if (f.data(); as frames) {
        <div class="grid cols-2">
          <div class="card"><h2>Evidence comparison · {{ frames[0].name }}</h2>
            <div class="img" role="img" aria-label="Annotated frame">
              @for (d of frames[0].detections; track d.id) {
                <span class="box" [style.left.%]="d.box[0]" [style.top.%]="d.box[1]" [style.width.%]="d.box[2]" [style.height.%]="d.box[3]"><b>{{ d.label }} {{ d.confidence }}</b></span> }
            </div>
            <p><span class="badge warn">GPS: camera location unverified</span></p></div>
          <div class="card"><h2>PHI detection review <span class="badge warn">PENDING</span></h2>
            @for (d of frames[0].detections; track d.id) {
              <fieldset><legend>{{ d.label }} · {{ d.confidence }} confidence · AI candidate</legend>
                @for (o of verdicts; track o.v) { <label class="opt"><input type="radio" [name]="d.id" [checked]="choice()[d.id] === o.v" (change)="pick(d.id, o.v)" /> {{ o.label }}</label> }
              </fieldset> }
            <label for="note">Reviewer note</label><textarea id="note" rows="3"></textarea>
            @if (saved()) { <p class="badge" role="status">✓ Saved locally (mock) — not sent to a server</p> }
            <p><button class="btn" type="button" (click)="save()" [disabled]="!ready(frames[0].detections.length)">Save review</button></p>
            <p class="held">Verdict submission to the server is pending the backend review contract.</p></div>
        </div>
      }
    </app-state>`,
  styles: `.img { position: relative; aspect-ratio: 16/9; background: linear-gradient(135deg, #2f7d46, #98c9a2); border-radius: 10px; }
    .box { position: absolute; border: 3px solid #e5352b; b { background: #e5352b; color: #fff; font-size: 12px; padding: 0 .3rem; } }
    fieldset { border: 1px solid var(--ag-border); border-radius: 10px; margin: 0 0 .75rem; } .opt { font-weight: 400; display: flex; gap: .5rem; align-items: center; } .opt input { width: auto; min-height: 0; }`,
})
export class Review {
  api = inject(DataApi); verdicts = VERDICTS;
  f = loader(() => this.api.frames('AG-FLT-034'));
  choice = signal<Record<string, Detection['verdict']>>({}); saved = signal(false);
  pick(id: string, v: Detection['verdict']) { this.choice.update(c => ({ ...c, [id]: v })); this.saved.set(false); }
  ready(n: number) { return Object.keys(this.choice()).length === n; }
  save() { this.saved.set(true); }
}
