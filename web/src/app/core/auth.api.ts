import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthResponseDto, Session, User, UserProfileDto, roleFromKey } from './models';

export abstract class AuthApi {
  abstract login(identifier: string, password: string): Observable<Session>;
  abstract refresh(): Observable<Session>;
  abstract logout(): Observable<void>;
  abstract firstLogin(identifier: string, temporaryPassword: string, newPassword: string): Observable<void>;
  /** From a temporary-password session: replaces the password, records the Gmail address and returns the new, unrestricted session. */
  abstract changePassword(currentPassword: string, newPassword: string, email: string): Observable<Session>;
  /** Profile & Security: a normal session changes its own password; the server ends other sessions and opens a new one. */
  abstract changeOwnPassword(currentPassword: string, newPassword: string): Observable<Session>;
  /** No verified backend endpoint: real adapter reports BLOCKED; mock adapter simulates for UI development. */
  abstract activateSphi(identifier: string, temporaryPassword: string, gmail: string): Observable<void>;
  /** AUTH-SMTP: always answers the same way (anti-enumeration); a verified PHI/SPHI address receives a one-time link. */
  /** Server configuration only: is e-mail recovery switched on (SMTP configured)? */
  abstract recoveryAvailable(): Observable<boolean>;
  abstract requestPasswordReset(identifier: string): Observable<void>;
  abstract resetPassword(publicUid: string, token: string, newPassword: string): Observable<void>;
  /** Signed-in user: send a verification link to the account's own address. */
  abstract sendEmailVerification(): Observable<void>;
  abstract confirmEmail(publicUid: string, token: string): Observable<void>;
  /** F-plan #8: correct the account's own still-unverified address (current password required); returns the updated profile. */
  abstract correctEmail(currentPassword: string, email: string): Observable<User>;
  /** F4 (M16): verified account asks to move to a new address; a link goes to the new one. Returns the profile (with pendingEmail). */
  abstract requestEmailChange(currentPassword: string, email: string): Observable<User>;
  abstract confirmEmailChange(publicUid: string, token: string): Observable<void>;
}

/** Backend CSRF double-submit: readable cookie echoed in X-CSRF-Token (refresh/logout). */
export const CSRF_COOKIE = '__Secure-ag_csrf';
export const CSRF_HEADER = 'X-CSRF-Token';
export function readCsrf(cookies: string = document.cookie): string {
  const m = cookies.split('; ').find(c => c.startsWith(CSRF_COOKIE + '='));
  return m ? decodeURIComponent(m.slice(CSRF_COOKIE.length + 1)) : '';
}
export function toUser(p: UserProfileDto): User {
  const role = roleFromKey(p.roleKey);
  if (!role) throw { status: 401, code: 'UNKNOWN_ROLE' };
  return { uid: p.publicUid, displayName: p.displayName, role, mustChangePassword: p.mustChangePassword === true, email: p.email ?? null, emailVerified: p.emailVerified === true, pendingEmail: p.pendingEmail ?? null, accountStatus: p.accountStatus };
}
export function toSession(r: AuthResponseDto): Session { return { accessToken: r.accessToken, user: toUser(r.user) }; }

/** Real adapter: POST /api/v1/auth/{login,refresh,logout,first-login} per AuthController (BE-1). Refresh token is an HttpOnly cookie. */
@Injectable()
export class HttpAuthApi extends AuthApi {
  private http = inject(HttpClient);
  private base = environment.apiBaseUrl + '/auth';
  private csrf = () => ({ [CSRF_HEADER]: readCsrf() });
  login(identifier: string, password: string) { return this.http.post<AuthResponseDto>(`${this.base}/login`, { identifier, password }, { withCredentials: true }).pipe(map(toSession)); }
  // No CSRF cookie means no session: the backend would answer 403 and the call would spend a login rate-limit permit.
  refresh(): Observable<Session> {
    if (!readCsrf()) return throwError(() => ({ status: 401, code: 'NO_SESSION' }));
    return this.http.post<AuthResponseDto>(`${this.base}/refresh`, {}, { withCredentials: true, headers: this.csrf() }).pipe(map(toSession));
  }
  logout() { return this.http.post<void>(`${this.base}/logout`, {}, { withCredentials: true, headers: this.csrf() }); }
  firstLogin(identifier: string, temporaryPassword: string, newPassword: string) { return this.http.post<void>(`${this.base}/first-login`, { identifier, temporaryPassword, newPassword }); }
  changePassword(currentPassword: string, newPassword: string, email: string) { return this.http.post<AuthResponseDto>(`${this.base}/change-password`, { currentPassword, newPassword, email }, { withCredentials: true }).pipe(map(toSession)); }
  changeOwnPassword(currentPassword: string, newPassword: string) { return this.http.post<AuthResponseDto>(`${this.base}/password`, { currentPassword, newPassword }, { withCredentials: true }).pipe(map(toSession)); }
  activateSphi() { return throwError(() => ({ status: 501, code: 'BLOCKED' })); }
  recoveryAvailable() { return this.http.get<{ emailRecovery?: boolean }>(`${this.base}/recovery`).pipe(map(r => r.emailRecovery === true)); }
  requestPasswordReset(identifier: string) { return this.http.post<void>(`${this.base}/password-reset/request`, { identifier }).pipe(map(() => void 0)); }
  resetPassword(publicUid: string, token: string, newPassword: string) { return this.http.post<void>(`${this.base}/password-reset/confirm`, { publicUid, token, newPassword }); }
  sendEmailVerification() { return this.http.post<void>(`${this.base}/email/verification`, {}).pipe(map(() => void 0)); }
  confirmEmail(publicUid: string, token: string) { return this.http.post<void>(`${this.base}/email/confirm`, { publicUid, token }); }
  correctEmail(currentPassword: string, email: string) { return this.http.post<UserProfileDto>(`${this.base}/email`, { currentPassword, email }).pipe(map(toUser)); }
  requestEmailChange(currentPassword: string, email: string) { return this.http.post<UserProfileDto>(`${this.base}/email/change`, { currentPassword, email }).pipe(map(toUser)); }
  confirmEmailChange(publicUid: string, token: string) { return this.http.post<void>(`${this.base}/email/change/confirm`, { publicUid, token }); }
}
