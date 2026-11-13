import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { Role } from './models';

export const authGuard: CanActivateFn = (_r, state) =>
  inject(AuthService).isAuthenticated() || inject(Router).createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });

export const roleGuard = (...roles: Role[]): CanActivateFn => () => {
  const r = inject(AuthService).role();
  return (r !== null && roles.includes(r)) || inject(Router).createUrlTree(['/forbidden']);
};
