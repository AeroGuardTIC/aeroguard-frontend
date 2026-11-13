import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, delay, of, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { Session, User } from './models';

/** Angular talks to ASP.NET Core only. Paths follow Section 05 blueprint candidates (controllers NOT yet verified). */
export abstract class AuthApi {
  abstract login(identifier: string, password: string): Observable<Session>;
  abstract refresh(): Observable<Session>;
  abstract logout(): Observable<void>;
}

/** Real adapter. UNVERIFIED: backend has no auth controller yet; refresh transport (cookie vs JSON) is OPEN (AUTH-X12), HttpOnly cookie assumed. */
@Injectable()
export class HttpAuthApi extends AuthApi {
  private http = inject(HttpClient);
  private base = environment.apiBaseUrl;
  login(identifier: string, password: string) { return this.http.post<Session>(`${this.base}/auth/login`, { identifier, password }, { withCredentials: true }); }
  refresh() { return this.http.post<Session>(`${this.base}/auth/refresh`, {}, { withCredentials: true }); }
  logout() { return this.http.post<void>(`${this.base}/auth/logout`, {}, { withCredentials: true }); }
}

/** DEV-ONLY mock accounts. Never provided when apiMode is 'http'. */
export const MOCK_ACCOUNTS: Record<string, { password: string; user: User }> = {
  'sa-0001': { password: 'Demo#12345', user: { uid: 'SA-0001', displayName: 'Demo Super Admin', role: 'SA' } },
  'sphi@demo.mock': { password: 'Demo#12345', user: { uid: 'SPHI-0001', displayName: 'Demo SPHI', role: 'SPHI' } },
  'phi-0001': { password: 'Demo#12345', user: { uid: 'PHI-0001', displayName: 'Demo PHI', role: 'PHI' } },
};
@Injectable()
export class MockAuthApi extends AuthApi {
  login(identifier: string, password: string): Observable<Session> {
    const a = MOCK_ACCOUNTS[identifier.trim().toLowerCase()];
    // Identical generic failure for every cause (no account enumeration).
    if (!a || a.password !== password) return throwError(() => ({ status: 401, code: 'LOGIN_INVALID' }));
    return of({ accessToken: 'mock-' + a.user.uid, user: a.user }).pipe(delay(200));
  }
  refresh() { return throwError(() => ({ status: 401 })); }
  logout() { return of(void 0); }
}
