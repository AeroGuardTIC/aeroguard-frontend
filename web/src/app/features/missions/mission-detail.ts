import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { loader, problemText } from '../../core/load';
import { MissionDto } from '../../core/models';
import { Hero, StateView } from '../shared/state';

@Component({
  selector: 'app-mission-detail',
  imports: [ReactiveFormsModule, Hero, StateView, RouterLink],
  template: `
    <app-hero [title]="'Mission ' + code" sub="Details, lifecycle and flights. Sharing and activity history have no backend endpoint yet." />
    @if (api.isMock) { <p><span class="badge mock">MOCK DATA</span></p> }
    <app-state [loading]="m.loading()" [error]="m.error()" (retry)="m.retry()">
      @if (m.data(); as x) {
        <div class="grid cols-2">
          <form class="card" [formGroup]="f" (ngSubmit)="save(x)" novalidate>
            <h2>Details <span class="badge">{{ x.state }}</span> <span class="badge">{{ x.isOwner ? 'OWNED' : 'UNIT' }}</span></h2>
            <label for="name">Name</label><input id="name" formControlName="name" />
            <label for="loc">Location</label><input id="loc" formControlName="locationName" />
            <label for="date">Date</label><input id="date" type="date" formControlName="missionDate" />
            <label for="notes">Notes</label><textarea id="notes" rows="2" formControlName="notes"></textarea>
            @if (msg()) { <p [class]="ok() ? 'badge' : 'err'" role="status">{{ msg() }}</p> }
            <p><button class="btn" type="submit" [disabled]="f.invalid">Save changes</button></p>
            <h3>Lifecycle</h3>
            <label for="target">Move to</label>
            <select id="target" #t><option>Draft</option><option>Active</option><option>Completed</option><option>Archived</option></select>
            <label for="reason">Reason (required for some transitions)</label><input id="reason" #r />
            <p><button class="btn outline" type="button" (click)="move(x, t.value, r.value)">Apply transition</button></p>
          </form>
          <div class="card"><h2>Flights ({{ flights.data()?.length ?? 0 }})</h2>
            <app-state [loading]="flights.loading()" [error]="flights.error()" [empty]="flights.data()?.length === 0" (retry)="flights.retry()">
              <ul class="fl">@for (fl of flights.data(); track fl.code) { <li><b>{{ fl.code }}</b> <span class="badge">{{ fl.state }}</span><br>
                <a [routerLink]="['/flights', fl.code, 'upload']">Upload</a> · <a [routerLink]="['/flights', fl.code, 'media']">Evidence</a> · <a [routerLink]="['/flights', fl.code, 'analysis']">AI analysis</a></li> }</ul>
            </app-state>
            <label for="fnotes">New flight notes (optional)</label><input id="fnotes" #fn />
            <p><button class="btn outline" type="button" (click)="addFlight(fn.value)">Add flight</button></p>
          </div>
        </div>
      }
    </app-state>`,
  styles: `.fl { list-style: none; padding: 0; li { padding: .5rem 0; border-top: 1px solid var(--ag-border); } }`,
})
export class MissionDetail {
  api = inject(DataApi); private fb = inject(FormBuilder);
  code = inject(ActivatedRoute).snapshot.paramMap.get('code')!;
  msg = signal(''); ok = signal(true);
  f = this.fb.nonNullable.group({ name: ['', Validators.required], locationName: ['', Validators.required], missionDate: ['', Validators.required], notes: [''] });
  m = loader(() => { const o = this.api.mission(this.code); o.subscribe({ next: x => this.patch(x), error: () => undefined }); return o; });
  flights = loader(() => this.api.flights(this.code));
  private patch(x: MissionDto) { this.f.setValue({ name: x.name, locationName: x.locationName, missionDate: x.missionDate, notes: x.notes ?? '' }); }
  private done(x: MissionDto, text: string) { this.m.data.set(x); this.patch(x); this.msg.set(text); this.ok.set(true); }
  private fail(e: unknown) { this.msg.set(problemText(e)); this.ok.set(false); }
  save(x: MissionDto) { this.api.updateMission(x.code, this.f.getRawValue(), x.version).subscribe({ next: r => this.done(r, 'Saved.'), error: e => this.fail(e) }); }
  move(x: MissionDto, target: string, reason: string) { this.api.transitionMission(x.code, target, reason, x.version).subscribe({ next: r => this.done(r, 'State updated.'), error: e => this.fail(e) }); }
  addFlight(notes: string) { this.api.createFlight(this.code, notes).subscribe({ next: () => this.flights.retry(), error: e => this.fail(e) }); }
}
