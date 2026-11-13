import { Component, inject } from '@angular/core';
import { AuthService } from '../../core/auth.service';
import { ROLE_LABEL } from '../../core/models';
import { Hero } from './state';

@Component({
  selector: 'app-profile',
  imports: [Hero],
  template: `
    <app-hero title="Profile & Security" sub="Your permanent UserID stays the same across any authorized role change." />
    <div class="card"><dl>
      <dt>UserID (permanent)</dt><dd>{{ auth.user()?.uid }}</dd>
      <dt>Name</dt><dd>{{ auth.user()?.displayName }}</dd>
      <dt>Role</dt><dd>{{ label() }}</dd></dl>
      <p class="held">Password and Gmail changes need the verified account API (pending).</p>
      <button class="btn outline" type="button" (click)="auth.logout()">Sign out</button></div>`,
})
export class Profile { auth = inject(AuthService); label = () => (this.auth.role() ? ROLE_LABEL[this.auth.role()!] : ''); }
