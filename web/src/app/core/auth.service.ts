import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthApi } from './auth.api';
import { Role, Session, User } from './models';

/** Session lives in memory only: the access token is never written to localStorage/sessionStorage. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private api = inject(AuthApi);
  private router = inject(Router);
  private session = signal<Session | null>(null);
  private inflight: Promise<boolean> | null = null;
  readonly user = computed<User | null>(() => this.session()?.user ?? null);
  readonly role = computed<Role | null>(() => this.user()?.role ?? null);
  readonly token = computed(() => this.session()?.accessToken ?? null);
  readonly isAuthenticated = computed(() => this.session() !== null);
  /** Signed in with a temporary password: every screen is replaced by the password-change dialog. */
  readonly mustChangePassword = computed(() => this.user()?.mustChangePassword === true);
  /** I-F4: the backend refused a call with EMAIL_VERIFICATION_REQUIRED; the profile page explains what to do. */
  readonly emailVerificationRequired = signal(false);

  login(identifier: string, password: string) {
    return new Promise<void>((ok, fail) => this.api.login(identifier, password).subscribe({ next: s => { this.session.set(s); ok(); }, error: fail }));
  }
  firstLogin(identifier: string, temp: string, next: string) {
    return new Promise<void>((ok, fail) => this.api.firstLogin(identifier, temp, next).subscribe({ next: () => ok(), error: fail }));
  }
  changeOwnPassword(current: string, next: string) {
    return new Promise<void>((ok, fail) => this.api.changeOwnPassword(current, next).subscribe({ next: s => { this.session.set(s); ok(); }, error: fail }));
  }
  changePassword(current: string, next: string, email: string) {
    return new Promise<void>((ok, fail) => this.api.changePassword(current, next, email).subscribe({ next: s => { this.session.set(s); ok(); }, error: fail }));
  }
  activateSphi(id: string, temp: string, gmail: string) { return new Promise<void>((ok, fail) => this.api.activateSphi(id, temp, gmail).subscribe({ next: () => ok(), error: fail })); }
  recoveryAvailable() { return firstValueFrom(this.api.recoveryAvailable(), { defaultValue: false }); }
  requestPasswordReset(identifier: string) { return firstValueFrom(this.api.requestPasswordReset(identifier), { defaultValue: undefined }); }
  resetPassword(uid: string, token: string, next: string) { return firstValueFrom(this.api.resetPassword(uid, token, next), { defaultValue: undefined }); }
  async correctEmail(current: string, email: string) {
    const user = await firstValueFrom(this.api.correctEmail(current, email));
    this.session.update(s => s && { ...s, user });
  }
  async requestEmailChange(current: string, email: string) {
    const user = await firstValueFrom(this.api.requestEmailChange(current, email));
    this.session.update(s => s && { ...s, user });
  }
  confirmEmailChange(uid: string, token: string) { return firstValueFrom(this.api.confirmEmailChange(uid, token), { defaultValue: undefined }); }
  sendEmailVerification() { return firstValueFrom(this.api.sendEmailVerification(), { defaultValue: undefined }); }
  confirmEmail(uid: string, token: string) { return firstValueFrom(this.api.confirmEmail(uid, token), { defaultValue: undefined }); }
  /** Single-flight refresh from the HttpOnly cookie (concurrent callers share one request). */
  restore(): Promise<boolean> {
    this.inflight ??= new Promise<boolean>(res => this.api.refresh().subscribe({
      next: s => { this.session.set(s); res(true); },
      error: () => res(false),
    })).finally(() => { this.inflight = null; });
    return this.inflight;
  }
  logout() { this.api.logout().subscribe({ error: () => undefined }); this.clear(); this.router.navigateByUrl('/login'); }
  clear() { this.session.set(null); }
}

/** Only same-origin relative app paths are valid post-login targets (no open redirect). */
export function safeReturnUrl(u: string | null | undefined): string {
  return u && /^\/(?![/\\])[\w\-./?=&%]*$/.test(u) && !u.includes('..') ? u : '/dashboard';
}
