import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth.service';

/** Adds the in-memory bearer token. On a 401 it refreshes once (cookie) and retries; if that fails the session is cleared. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const api = req.url.startsWith('/api/');
  const isAuthCall = req.url.includes('/auth/');
  // change-password (temporary-password popup) and password (Profile & Security) are made from inside a session, so they
  // carry the token. They stay out of the refresh-and-retry branch below, like every other /auth/ call.
  const sessionAuthCall = req.url.endsWith('/auth/change-password') || req.url.endsWith('/auth/password');
  const withToken = (t: string | null) => (t && api && (!isAuthCall || sessionAuthCall) ? req.clone({ setHeaders: { Authorization: `Bearer ${t}` } }) : req);
  return next(withToken(auth.token())).pipe(catchError(e => {
    if (e?.status !== 401 || !api || isAuthCall) return throwError(() => e);
    return from(auth.restore()).pipe(switchMap(ok => {
      if (!ok) { auth.clear(); router.navigateByUrl('/session-expired'); return throwError(() => e); }
      return next(withToken(auth.token()));
    }));
  }));
};
