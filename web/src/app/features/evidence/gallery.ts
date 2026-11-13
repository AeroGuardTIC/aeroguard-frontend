import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader } from '../../core/load';
import { Hero, StateView } from '../shared/state';

@Component({
  selector: 'app-gallery',
  imports: [Hero, StateView],
  template: `
    <app-hero title="Extracted frames" sub="Frames extracted from post-flight video, with timestamps. Annotations are AI candidates, not confirmed findings." />
    @if (api.isMock) { <p><span class="badge mock">MOCK DATA</span></p> }
    <app-state [loading]="f.loading()" [error]="f.error()" [empty]="f.data()?.length === 0" (retry)="f.retry()">
      <div class="grid cols-4">
        @for (i of f.data(); track i.id) {
          <figure class="card"><div class="ph" role="img" [attr.aria-label]="'Frame ' + i.name"></div>
            <figcaption><b>{{ i.name }}</b><br>t = {{ i.timestamp }}<br><span class="badge warn">GPS unverified</span> <span class="badge">{{ i.detections.length }} detection(s)</span></figcaption></figure> }
      </div>
    </app-state>`,
  styles: `.ph { aspect-ratio: 4/3; border-radius: 10px; background: linear-gradient(135deg, #2f7d46, #98c9a2); } figure { margin: 0; }`,
})
export class Gallery { api = inject(DataApi); id = inject(ActivatedRoute).snapshot.paramMap.get('flightId')!; f = loader(() => this.api.frames(this.id)); }
