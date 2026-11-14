import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader } from '../../core/load';
import { FrameDto, MediaDto } from '../../core/models';
import { Hero, StateView } from '../shared/state';

export const fmtMs = (ms: number) => { const s = Math.floor(ms / 1000); return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

@Component({
  selector: 'app-gallery',
  imports: [Hero, StateView, RouterLink],
  template: `
    <app-hero [title]="'Evidence · ' + code" sub="Uploaded media and extracted video frames with timestamps. GPS is shown only when the server supplies it." />
    @if (api.isMock) { <p><span class="badge mock">MOCK DATA</span></p> }
    <p><a class="btn outline" [routerLink]="['/flights', code, 'upload']">Upload more</a></p>
    <app-state [loading]="media.loading()" [error]="media.error()" [empty]="media.data()?.length === 0" (retry)="media.retry()">
      <div class="grid cols-2">
        @for (m of media.data(); track m.id) {
          <div class="card"><h3>{{ m.originalFileName }}</h3>
            <p><span class="badge">{{ m.kind }}</span> <span class="badge" [class.warn]="m.processingState !== 'Completed' && m.processingState !== 'NotRequired'">{{ m.processingState }}</span> <span class="badge warn">GPS unverified</span></p>
            @if (m.processingError) { <p class="err">{{ m.processingError }}</p> }
            @if (m.kind.toLowerCase() === 'video') {
              <button class="btn outline" type="button" (click)="open(m)">Show {{ m.frameCount }} frame(s)</button>
              @if (opened() === m.id) {
                <div class="frames">@for (f of frames(); track f.id) { <figure><div class="ph" role="img" [attr.aria-label]="'Frame ' + f.frameIndex"></div><figcaption>#{{ f.frameIndex }} · t = {{ fmt(f.timestampMs) }}</figcaption></figure> }
                  @if (!frames().length) { <p>No frames extracted yet.</p> }</div> }
            }
          </div> }
      </div>
    </app-state>`,
  styles: `.frames { display: grid; grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)); gap: .5rem; margin-top: .75rem; } figure { margin: 0; font-size: 12px; } .ph { aspect-ratio: 4/3; border-radius: 8px; background: linear-gradient(135deg, #2f7d46, #98c9a2); }`,
})
export class Gallery {
  api = inject(DataApi); code = inject(ActivatedRoute).snapshot.paramMap.get('code')!;
  media = loader(() => this.api.media(this.code));
  opened = signal(''); frames = signal<FrameDto[]>([]); fmt = fmtMs;
  open(m: MediaDto) { this.opened.set(m.id); this.api.frames(m.id).subscribe({ next: f => this.frames.set(f), error: () => this.frames.set([]) }); }
}
