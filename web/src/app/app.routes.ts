import { Routes } from '@angular/router';
import { authGuard, roleGuard } from './core/guards';

const page = (title: string, intro: string) => ({ title, intro });

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./features/auth/login').then(m => m.LoginPage), title: 'Sign in · AeroGuard' },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./shell/shell').then(m => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', canActivate: [roleGuard('SPHI', 'PHI')], loadComponent: () => import('./features/dashboard/dashboard').then(m => m.Dashboard) },
      { path: 'admin', canActivate: [roleGuard('SA')], loadComponent: () => import('./features/admin/accounts').then(m => m.Accounts) },
      { path: 'missions', canActivate: [roleGuard('SPHI', 'PHI')], loadComponent: () => import('./features/missions/missions').then(m => m.Missions) },
      { path: 'flights/:flightId/upload', canActivate: [roleGuard('SPHI', 'PHI')], loadComponent: () => import('./features/evidence/upload').then(m => m.Upload) },
      { path: 'flights/:flightId/images', canActivate: [roleGuard('SPHI', 'PHI')], loadComponent: () => import('./features/evidence/gallery').then(m => m.Gallery) },
      { path: 'flights/:flightId/analysis', canActivate: [roleGuard('SPHI', 'PHI')], loadComponent: () => import('./features/review/analysis').then(m => m.Analysis) },
      { path: 'review', canActivate: [roleGuard('SPHI', 'PHI')], loadComponent: () => import('./features/review/review').then(m => m.Review) },
      { path: 'reports', canActivate: [roleGuard('SPHI', 'PHI')], loadComponent: () => import('./features/reports/reports').then(m => m.Reports), data: page('Reports', 'Inspection reports are built from reviewed records only.') },
      { path: 'analytics', canActivate: [roleGuard('SPHI', 'PHI')], loadComponent: () => import('./features/reports/reports').then(m => m.Reports), data: page('Analytics', 'Mission analytics from reviewed detections.') },
      { path: 'notifications', loadComponent: () => import('./features/shared/notifications').then(m => m.Notifications) },
      { path: 'profile', loadComponent: () => import('./features/shared/profile').then(m => m.Profile) },
      { path: 'held', loadComponent: () => import('./features/shared/held').then(m => m.Held) },
      { path: 'forbidden', loadComponent: () => import('./features/shared/held').then(m => m.Forbidden) },
    ],
  },
  { path: '**', redirectTo: 'dashboard' },
];
