import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { DataApi } from '../../core/data.api';
import { problemText } from '../../core/load';
import { Hero } from '../shared/state';

@Component({
  selector: 'app-mission-new',
  imports: [ReactiveFormsModule, Hero, RouterLink],
  template: `
    <app-hero title="Create mission" sub="Name, location and date are required. GPS is never asserted as confirmed here." />
    @if (api.isMock) { <p><span class="badge mock">MOCK DATA — nothing is saved to a server</span></p> }
    <form class="card" [formGroup]="f" (ngSubmit)="save()" novalidate>
      <label for="name">Mission name</label><input id="name" formControlName="name" maxlength="200" />
      <label for="loc">Location name</label><input id="loc" formControlName="locationName" maxlength="200" />
      <label for="date">Mission date</label><input id="date" type="date" formControlName="missionDate" />
      <label for="notes">Notes (optional)</label><textarea id="notes" rows="3" formControlName="notes"></textarea>
      @if (f.touched && f.invalid) { <p class="err" role="alert">Name, location and date are required.</p> }
      @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
      <p><button class="btn" type="submit" [disabled]="busy()">{{ busy() ? 'Saving…' : 'Create mission' }}</button> <a class="btn outline" routerLink="/missions">Cancel</a></p>
    </form>`,
})
export class MissionNew {
  api = inject(DataApi); private router = inject(Router); private fb = inject(FormBuilder);
  busy = signal(false); error = signal('');
  f = this.fb.nonNullable.group({ name: ['', [Validators.required, Validators.maxLength(200)]], locationName: ['', Validators.required], missionDate: ['', Validators.required], notes: [''] });
  save() {
    if (this.f.invalid) { this.f.markAllAsTouched(); return; }
    this.busy.set(true); this.error.set('');
    this.api.createMission(this.f.getRawValue()).subscribe({
      next: m => this.router.navigate(['/missions', m.code]),
      error: e => { this.error.set(problemText(e)); this.busy.set(false); },
    });
  }
}
