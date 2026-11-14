import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Hero } from '../shared/state';

/** Evidence/AI are flight-scoped; open them from a mission's flight list or enter a flight code. */
@Component({
  selector: 'app-pick-flight',
  imports: [Hero, RouterLink],
  template: `
    <app-hero [title]="d['title']" sub="These screens are scoped to one flight. Choose a flight from a mission, or enter a flight code." />
    <div class="card"><label for="c">Flight code</label><input id="c" #c (keyup.enter)="go(c.value)" />
      <p><button class="btn" type="button" (click)="go(c.value)">Open</button> <a class="btn outline" routerLink="/missions">Browse missions</a></p></div>`,
})
export class PickFlight {
  d = inject(ActivatedRoute).snapshot.data; private r = inject(Router);
  go(code: string) { const v = code.trim(); if (v) this.r.navigate(['/flights', v, this.d['to']]); }
}
