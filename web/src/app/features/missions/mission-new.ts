import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { DataApi } from '../../core/data.api';
import { problemText } from '../../core/load';
import { Hero, Icon, Kpi, MockNote, Panel } from '../shared/ui';

@Component({
  selector: 'app-mission-new',
  imports: [ReactiveFormsModule, Hero, Kpi, Panel, RouterLink, MockNote, Icon],
  template: `
    <ag-hero eyebrow="Mission creation · Authorized owner" title="Create New Mission" sub="Record an inspection area and purpose before collecting post-flight evidence. GPS is never fabricated." tag="Owner action" link="/missions" linkLabel="Back to Missions" />
    <ag-mock text="Created missions are simulated and are not saved to a server." />
    <div class="kpis">
      <ag-kpi icon="reports" label="Step 01" value="DETAILS" note="Mission identity and purpose" />
      <ag-kpi icon="pin" label="Step 02" value="AREA" note="Textual site description" />
      <ag-kpi icon="review" label="Step 03" value="REVIEW" note="Confirm scope and ownership" />
      <ag-kpi icon="ai" label="AI analysis" value="LATER" note="Only manually, after upload" />
    </div>
    <div class="split2">
      <ag-panel title="Mission information" tag="Step 1 of 3 · Details" tone="blue">
        <form [formGroup]="f" (ngSubmit)="save()" novalidate>
          <div class="two"><div><label for="name">Mission name *</label><input id="name" formControlName="name" maxlength="200" [attr.aria-invalid]="bad('name')" />@if (bad('name')) { <p class="err" role="alert">Mission name is required.</p> }</div>
            <div><label for="date">Planned survey date *</label><input id="date" type="date" formControlName="missionDate" [attr.aria-invalid]="bad('missionDate')" />@if (bad('missionDate')) { <p class="err" role="alert">Choose a date.</p> }</div></div>
          <label for="loc">Area / site name *</label><input id="loc" formControlName="locationName" maxlength="200" [attr.aria-invalid]="bad('locationName')" />@if (bad('locationName')) { <p class="err" role="alert">Area or site name is required.</p> }
          <label for="notes">Purpose / notes</label><textarea id="notes" rows="3" formControlName="notes" maxlength="1000"></textarea>
          <div class="note-box"><ag-icon name="pin" /><span><b>GPS is optional.</b> A drone or camera location never identifies the ground target or breeding activity, so none is collected here.</span></div>
          @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
          <p class="acts"><a class="btn outline" routerLink="/missions"><ag-icon name="arrow" /> Cancel</a><button class="btn" type="submit" [disabled]="busy()"><ag-icon name="plus" /> {{ busy() ? 'Creating…' : 'Create mission' }}</button></p>
        </form>
      </ag-panel>
      <div class="stack">
        <ag-panel title="Mission preview & ownership" tag="Read-only context">
          <dl><dt>Owner account</dt><dd>{{ uid() }} (you)</dd><dt>Initial state</dt><dd>Draft</dd><dt>Mission ID</dt><dd>Assigned by the backend after creation</dd></dl>
        </ag-panel>
        <ag-panel title="Scope & permission guardrails"><div class="list-rows"><div><span class="tile-ico"><ag-icon name="users" /></span><span><b>Single PHI login role</b><small>Owner, Editor and Viewer are mission grants, not extra identities.</small></span></div></div></ag-panel>
      </div>
    </div>`,
  styles: `.two { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; @media (max-width: 700px) { grid-template-columns: 1fr; } } .acts { display: flex; gap: .6rem; } .stack { display: grid; gap: 1rem; }
    dl { display: grid; grid-template-columns: 1fr 1.5fr; gap: .4rem 1rem; margin: 0; } dt { color: var(--ag-muted); font-size: 13px; } dd { margin: 0; font-weight: 600; }`,
})
export class MissionNew {
  api = inject(DataApi); private router = inject(Router); private fb = inject(FormBuilder);
  private auth = inject(AuthService); uid = () => this.auth.user()?.uid;
  busy = signal(false); error = signal('');
  f = this.fb.nonNullable.group({ name: ['', [Validators.required, Validators.maxLength(200)]], locationName: ['', Validators.required], missionDate: ['', Validators.required], notes: [''] });
  bad(c: 'name' | 'locationName' | 'missionDate') { const x = this.f.controls[c]; return x.invalid && x.touched; }
  save() {
    if (this.f.invalid) { this.f.markAllAsTouched(); return; }
    this.busy.set(true); this.error.set('');
    this.api.createMission(this.f.getRawValue()).subscribe({
      next: m => this.router.navigate(['/missions', m.code]),
      error: e => { this.error.set(problemText(e)); this.busy.set(false); },
    });
  }
}
