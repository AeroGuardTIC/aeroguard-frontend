import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AuthService, safeReturnUrl } from '../../core/auth.service';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule],
  template: `
    <div class="split">
      <section class="hero" aria-label="AeroGuard Phase 2">
        <p class="phase">AeroGuard – Phase 2</p>
        <h1>Drone-Assisted Mosquito <em>Breeding-Risk Monitoring</em></h1>
        <p class="lead">AI-powered analysis of post-flight drone imagery to identify potential mosquito breeding environments and support public health inspections.</p>
        <ul class="feat">
          <li>Aerial Survey</li><li>AI Detection</li><li>GPS Mapping</li><li>Inspection Reports</li>
        </ul>
      </section>
      <main class="panel">
        <div class="card box">
          <h2 class="welcome">Welcome to <span>AeroGuard</span></h2>
          <p class="sub">Mosquito Breeding-Risk Monitoring System</p>
          <h3>Sign in to your account</h3>
          <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
            <label for="identifier">Username / Email</label>
            <input id="identifier" formControlName="identifier" autocomplete="username" [attr.aria-invalid]="touched('identifier')" />
            <label for="password">Password</label>
            <div class="pw">
              <input id="password" formControlName="password" [type]="show() ? 'text' : 'password'" autocomplete="current-password" [attr.aria-invalid]="touched('password')" />
              <button type="button" class="eye" (click)="show.set(!show())" [attr.aria-label]="show() ? 'Hide password' : 'Show password'">{{ show() ? 'Hide' : 'Show' }}</button>
            </div>
            @if (touched('identifier') || touched('password')) { <p class="err" role="alert">Enter your username/email and password.</p> }
            @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
            <a class="forgot" href="#" (click)="$event.preventDefault(); recovery.set(true)">Forgot password?</a>
            @if (recovery()) { <p class="note" role="status">Account recovery is handled by your supervisor or Super Admin. Contact them to reset access.</p> }
            <button class="btn signin" type="submit" [disabled]="busy()">{{ busy() ? 'Signing in…' : 'Sign In' }}</button>
          </form>
          <p class="auth-only">Authorized Access Only</p>
          <div class="roles"><div><b>SA</b><span>Super Admin</span></div><div><b>SPHI</b><span>Supervising PHI</span></div><div><b>PHI</b><span>Public Health Inspector</span></div></div>
          @if (mock) { <p class="badge mock demo">MOCK · dev accounts: sa-0001 · sphi&#64;demo.mock · phi-0001 / Demo#12345</p> }
        </div>
      </main>
    </div>`,
  styles: `
    .split { display: grid; grid-template-columns: 1.1fr 1fr; min-height: 100vh; }
    .hero { color: #fff; padding: 4rem 3rem; background: radial-gradient(circle at 30% 70%, #1c8a3e 0%, #0b4a30 45%, #052b1b 100%); }
    .phase { font-weight: 600; font-size: 20px; margin: 0 0 1rem; } .hero h1 { font-size: clamp(32px, 4vw, 52px); line-height: 1.1; font-style: italic; margin: 0 0 1.5rem; }
    .hero em { color: var(--ag-lime); } .lead { border-left: 4px solid var(--ag-lime); padding-left: 1rem; max-width: 460px; opacity: .95; }
    .feat { display: flex; gap: .75rem; list-style: none; padding: 0; margin-top: 2rem; flex-wrap: wrap; } .feat li { border: 1px solid #3a9b66; border-radius: 12px; padding: .6rem .9rem; font-size: 14px; }
    .panel { display: grid; place-items: center; padding: 2rem; background: linear-gradient(160deg, #fff, #e7f4ec); } .box { width: min(480px, 100%); padding: 2rem; border-radius: 24px; }
    .welcome { font-size: 26px; margin: 0; span { display: block; font-size: 46px; font-style: italic; color: var(--ag-primary); } } .sub { color: var(--ag-muted); margin: 0 0 1.25rem; }
    .pw { position: relative; } .eye { position: absolute; right: 8px; top: 6px; min-height: 32px; border: 0; background: none; color: var(--ag-primary); font-weight: 600; cursor: pointer; }
    .forgot { display: block; text-align: right; margin: .5rem 0 1rem; color: var(--ag-primary); font-weight: 600; } .note { font-size: 14px; color: var(--ag-muted); }
    .signin { width: 100%; justify-content: center; font-size: 18px; border-radius: 999px; min-height: 52px; }
    .auth-only { text-align: center; color: var(--ag-muted); font-size: 14px; margin: 1.25rem 0 .75rem; }
    .roles { display: grid; grid-template-columns: repeat(3, 1fr); gap: .5rem; text-align: center; div { border: 1px solid var(--ag-border); border-radius: 10px; padding: .5rem; display: grid; } span { font-size: 12px; color: var(--ag-muted); } }
    .demo { margin-top: 1rem; white-space: normal; }
    @media (max-width: 860px) { .split { grid-template-columns: 1fr; } .hero { padding: 2rem 1.25rem; } }`,
})
export class LoginPage {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  readonly mock = environment.apiMode === 'mock' && !environment.production;
  show = signal(false); busy = signal(false); error = signal(''); recovery = signal(false);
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
      this.error.set((e as { status?: number })?.status === 429 ? 'Too many attempts. Try again later.' : (e as { status?: number })?.status === 401 ? 'Invalid username/email or password.' : 'Sign-in is unavailable right now. Try again later.');
    } finally { this.busy.set(false); }
  }
}
