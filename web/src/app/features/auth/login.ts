import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService, safeReturnUrl } from '../../core/auth.service';
import { AuthSplit } from './auth-split';
import { Icon } from '../shared/ui';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, AuthSplit, Icon],
  template: `
    <app-auth-split [features]="['Aerial Survey', 'AI Detection', 'Human Review', 'Inspection Reports']">
      <h2 class="welcome">Welcome to <span>AeroGuard</span></h2>
      <p class="sub">Mosquito Breeding-Risk Monitoring System</p>
      <h3>Sign in to your account</h3>
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <label for="identifier">Username / Email</label>
        <div class="fld"><ag-icon name="user" /><input id="identifier" formControlName="identifier" autocomplete="username" aria-describedby="identifier-help" [attr.aria-invalid]="touched('identifier')" /></div>
        <p id="identifier-help" class="identifier-help">PHIs sign in with their UserID. A PHI’s verified Gmail is used for password recovery.</p>
        <label for="password">Password</label>
        <div class="pw fld"><ag-icon name="lock" />
          <input id="password" formControlName="password" [type]="show() ? 'text' : 'password'" autocomplete="current-password" [attr.aria-invalid]="touched('password')" />
          <button type="button" class="eye" (click)="show.set(!show())" [attr.aria-label]="show() ? 'Hide password' : 'Show password'">{{ show() ? 'Hide' : 'Show' }}</button>
        </div>
        @if (touched('identifier') || touched('password')) { <p class="err" role="alert">Enter your username/email and password.</p> }
        @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
        <a class="forgot" routerLink="/recovery">Forgot password?</a>
        <button class="btn signin" type="submit" [disabled]="busy()">{{ busy() ? 'Signing in…' : 'Sign In' }}</button>
      </form>
    </app-auth-split>`,
  styles: `
    .welcome { font-size: 26px; margin: 0; span { display: block; font-size: 46px; font-style: italic; color: var(--ag-primary); } } .sub { color: var(--ag-muted); margin: 0 0 1.25rem; }
    .fld { position: relative; ag-icon { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: var(--ag-primary); font-size: 20px; pointer-events: none; } input { padding-left: 42px; } } .pw { position: relative; } .eye { position: absolute; right: 8px; top: 6px; min-height: 32px; border: 0; background: none; color: var(--ag-primary); font-weight: 600; cursor: pointer; }
    .forgot { display: block; text-align: right; margin: .5rem 0 1rem; color: var(--ag-primary); font-weight: 600; }
    .identifier-help { margin: .25rem 0 0; font-size: .8125rem; color: var(--ag-muted); }
    .signin { width: 100%; justify-content: center; font-size: 16px; min-height: 48px; }
    /* Revision 04: upright brand word (no synthetic italic), 13px labels from the global scale */
    .welcome { font-size: 20px; font-weight: 600; color: var(--ag-ink-2, #33423a); letter-spacing: -.01em; span { font-size: 40px; font-style: normal; font-weight: 750; letter-spacing: -.03em; line-height: 1.1; margin-top: .1rem; } }
    .sub { font-size: 15px; } h3 { font-size: 15px; font-weight: 650; margin: .25rem 0 .25rem; }
    .demo { margin-top: 1rem; white-space: normal; }`,
})
export class LoginPage {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  show = signal(false); busy = signal(false); error = signal('');
  form = this.fb.nonNullable.group({ identifier: ['', Validators.required], password: ['', Validators.required] });
  touched(c: 'identifier' | 'password') { const x = this.form.controls[c]; return x.invalid && x.touched; }

  async submit() {
    this.error.set('');
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.busy.set(true);
    try {
      const { identifier, password } = this.form.getRawValue();
      await this.auth.login(identifier, password);
      const dest = this.auth.role() === 'SA' ? '/admin' : safeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl'));
      await this.router.navigateByUrl(dest);
    } catch (e) {
      // Generic message for every failure cause (no account-state disclosure).
      const s = (e as { status?: number })?.status;
      this.error.set(s === 429 ? 'Too many attempts. Try again later.' : s === 401 ? 'Invalid username/email or password.' : 'Sign-in is unavailable right now. Try again later.');
    } finally { this.busy.set(false); }
  }
}
