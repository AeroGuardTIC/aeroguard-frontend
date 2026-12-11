import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, switchMap, tap, throwError } from 'rxjs';
import { AuthService } from './auth.service';

/** Adds the in-memory bearer token. On a 401 it refreshes once (cookie) and retries; if that fails the session is cleared. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const api = req.url.startsWith('/api/');
  const isAuthCall = req.url.includes('/auth/');
  // Signed-in account actions need the bearer token without a refresh-and-retry on these POST requests.
  const sessionAuthCall = ['/auth/change-password', '/auth/password', '/auth/email', '/auth/email/verification', '/auth/email/change']
    .some(path => req.url.endsWith(path));
  const withToken = (t: string | null) => (t && api && (!isAuthCall || sessionAuthCall) ? req.clone({ setHeaders: { Authorization: `Bearer ${t}` } }) : req);
  return next(withToken(auth.token())).pipe(tap(r => {
    // A gated call that now succeeds means the address was verified (or an exception applies): drop the notice.
    if (r instanceof HttpResponse && api && !isAuthCall && auth.emailVerificationRequired()) auth.emailVerificationRequired.set(false);
  }), catchError(e => {
    // I-F4 gate (backend, off by default): an unverified account is sent to its profile to verify or correct the address.
    if (e?.status === 403 && api && e?.error?.code === 'EMAIL_VERIFICATION_REQUIRED') {
      auth.emailVerificationRequired.set(true);
      router.navigateByUrl('/profile');
      return throwError(() => e);
    }
    if (e?.status !== 401 || !api || isAuthCall) return throwError(() => e);
    return from(auth.restore()).pipe(switchMap(ok => {
      if (!ok) { auth.clear(); router.navigateByUrl('/session-expired'); return throwError(() => e); }
      return next(withToken(auth.token()));
    }));
  }));
};
