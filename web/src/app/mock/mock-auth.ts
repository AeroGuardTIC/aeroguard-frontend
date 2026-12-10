import { Injectable } from '@angular/core';
import { Observable, delay, of, throwError } from 'rxjs';
import { AuthApi } from '../core/auth.api';
import { Session, User } from '../core/models';
import { passwordPolicyError } from '../features/auth/password-policy';

/** DEV-ONLY. This folder is excluded from production bundles via the adapters file replacement. */
export const MOCK_ACCOUNTS: Record<string, { password: string; user: User }> = {
  'sa-0001': { password: 'Demo#12345-mock', user: { uid: 'SA-0001', displayName: 'Demo Super Admin', role: 'SA' } },
  'sphi@demo.mock': { password: 'Demo#12345-mock', user: { uid: 'SPHI-0001', displayName: 'Demo SPHI', role: 'SPHI' } },
  'phi-0001': { password: 'Demo#12345-mock', user: { uid: 'PHI-0001', displayName: 'Demo PHI', role: 'PHI' } },
};

@Injectable()
export class MockAuthApi extends AuthApi {
  login(identifier: string, password: string): Observable<Session> {
    const a = MOCK_ACCOUNTS[identifier.trim().toLowerCase()];
    if (!a || a.password !== password) return throwError(() => ({ status: 401, error: { code: 'LOGIN_INVALID' } }));
    return of({ accessToken: 'mock-' + a.user.uid, user: a.user }).pipe(delay(200));
  }
  refresh(): Observable<Session> { return throwError(() => ({ status: 401 })); }
  logout() { return of(void 0); }
  /** Simulated only (no backend contract): accepts any identifier with a temporary password of 8+ chars and a Gmail address. */
  activateSphi(_i: string, t: string, gmail: string) { return t.length >= 8 && /@gmail\.com$/i.test(gmail) ? of(void 0).pipe(delay(200)) : throwError(() => ({ status: 400, error: { code: 'VALIDATION_FAILED' } })); }
  /** MOCK: nothing is sent; the answer is the same for every identifier, like the backend. */
  recoveryAvailable() { return of(true); }
  requestPasswordReset(_identifier: string) { return of(void 0).pipe(delay(200)); }
  /** MOCK: the token "mock-token" is valid once per page load; the password rules are the backend's (minus the common-password list). */
  resetPassword(_uid: string, token: string, next: string) {
    const e = passwordPolicyError(next);
    if (e) return throwError(() => ({ status: 400, error: { code: 'VALIDATION_FAILED', detail: e } }));
    return token === 'mock-token' ? of(void 0).pipe(delay(200)) : throwError(() => ({ status: 400, error: { code: 'VALIDATION_FAILED', detail: 'This link is invalid or has expired. Request a new one.' } }));
  }
  sendEmailVerification() { return of(void 0).pipe(delay(200)); }
  confirmEmail(_uid: string, token: string) { return token === 'mock-token' ? of(void 0).pipe(delay(200)) : throwError(() => ({ status: 400, error: { code: 'VALIDATION_FAILED' } })); }
  /** Mock accounts never hold a temporary password, so the dialog that calls this never opens in mock mode. */
  changePassword(_current: string, _next: string, _email: string): Observable<Session> { return throwError(() => ({ status: 501, code: 'BLOCKED' })); }
  /** Mock: nothing is stored, so the address cannot really change either. */
  correctEmail(_current: string, _email: string): Observable<User> { return throwError(() => ({ status: 501, code: 'BLOCKED' })); }
  requestEmailChange(_current: string, _email: string): Observable<User> { return throwError(() => ({ status: 501, code: 'BLOCKED' })); }
  confirmEmailChange(_uid: string, _token: string): Observable<void> { return throwError(() => ({ status: 501, code: 'BLOCKED' })); }
  /** Mock: nothing is stored, so the password cannot really change. */
  changeOwnPassword(_current: string, _next: string): Observable<Session> { return throwError(() => ({ status: 501, code: 'BLOCKED' })); }
  /** Same D56-A1 rules as the backend (minus the server-side common-password list), with the backend's 400 shape and message. */
  firstLogin(_i: string, _t: string, n: string) { const e = passwordPolicyError(n); return !e ? of(void 0).pipe(delay(200)) : throwError(() => ({ status: 400, error: { code: 'VALIDATION_FAILED', detail: e } })); }
}
