import { Routes } from '@angular/router';
import { authGuard, roleGuard } from './core/guards';

const ops = [roleGuard('SPHI', 'PHI')];
const page = (title: string, intro: string) => ({ title, intro });

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./features/auth/login').then(m => m.LoginPage), title: 'Sign in · AeroGuard' },
  { path: 'first-login', loadComponent: () => import('./features/auth/first-login').then(m => m.FirstLogin), title: 'First login · AeroGuard' },
  { path: 'recovery', loadComponent: () => import('./features/auth/recovery').then(m => m.Recovery), title: 'Recovery · AeroGuard' },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./shell/shell').then(m => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', canActivate: ops, loadComponent: () => import('./features/dashboard/dashboard').then(m => m.Dashboard) },
      { path: 'admin', canActivate: [roleGuard('SA')], loadComponent: () => import('./features/admin/accounts').then(m => m.SaAccounts) },
      { path: 'sphi/phis', canActivate: [roleGuard('SPHI')], loadComponent: () => import('./features/admin/phi-directory').then(m => m.PhiDirectory) },
      { path: 'missions', canActivate: ops, loadComponent: () => import('./features/missions/missions').then(m => m.Missions) },
      { path: 'missions/new', canActivate: ops, loadComponent: () => import('./features/missions/mission-new').then(m => m.MissionNew) },
      { path: 'missions/:code', canActivate: ops, loadComponent: () => import('./features/missions/mission-detail').then(m => m.MissionDetail) },
      { path: 'flights/:code/upload', canActivate: ops, loadComponent: () => import('./features/evidence/upload').then(m => m.Upload) },
      { path: 'flights/:code/media', canActivate: ops, loadComponent: () => import('./features/evidence/gallery').then(m => m.Gallery) },
      { path: 'flights/:code/analysis', canActivate: ops, loadComponent: () => import('./features/review/analysis').then(m => m.Analysis) },
      { path: 'evidence', canActivate: ops, loadComponent: () => import('./features/evidence/pick-flight').then(m => m.PickFlight), data: { to: 'media', title: 'Evidence' } },
      { path: 'analysis', canActivate: ops, loadComponent: () => import('./features/evidence/pick-flight').then(m => m.PickFlight), data: { to: 'analysis', title: 'AI Analysis' } },
      { path: 'review', canActivate: ops, loadComponent: () => import('./features/review/review').then(m => m.Review) },
      { path: 'reports', canActivate: ops, loadComponent: () => import('./features/reports/reports').then(m => m.Reports), data: page('Inspection Reports', 'Reports are built from reviewed records only.') },
      { path: 'analytics', canActivate: ops, loadComponent: () => import('./features/reports/reports').then(m => m.Reports), data: page('Analytics', 'Mission analytics from reviewed detections.') },
      { path: 'audit', canActivate: [roleGuard('SA')], loadComponent: () => import('./features/reports/reports').then(m => m.Reports), data: page('Account Audit', 'Account security log (account events only).') },
      { path: 'notifications', loadComponent: () => import('./features/shared/notifications').then(m => m.Notifications) },
      { path: 'profile', loadComponent: () => import('./features/shared/profile').then(m => m.Profile) },
      { path: 'held', loadComponent: () => import('./features/shared/held').then(m => m.Held) },
      { path: 'forbidden', loadComponent: () => import('./features/shared/held').then(m => m.Forbidden) },
    ],
  },
  { path: '**', redirectTo: 'dashboard' },
];
