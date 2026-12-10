import { Routes } from '@angular/router';
import { authGuard, roleGuard } from './core/guards';

const ops = [roleGuard('SPHI', 'PHI')];
const sa = [roleGuard('SA')];
const sphi = [roleGuard('SPHI')];
const d = (t: string, ...c: string[]) => ({ t, c: c.length ? c : [t] });

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./features/auth/login').then(m => m.LoginPage), title: 'Sign in · AeroGuard' },
  { path: 'first-login', loadComponent: () => import('./features/auth/first-login').then(m => m.FirstLogin), title: 'First login · AeroGuard' },
  { path: 'recovery', loadComponent: () => import('./features/auth/recovery').then(m => m.Recovery), title: 'Recovery · AeroGuard' },
  { path: 'reset-password', loadComponent: () => import('./features/auth/reset-password').then(m => m.ResetPassword), title: 'Reset password · AeroGuard' },
  { path: 'activate', loadComponent: () => import('./features/auth/activate').then(m => m.Activate), title: 'Account activation · AeroGuard' },
  { path: 'verify-email', loadComponent: () => import('./features/auth/verify-email').then(m => m.VerifyEmail), title: 'Verify email · AeroGuard' },
  { path: 'confirm-email-change', loadComponent: () => import('./features/auth/confirm-email-change').then(m => m.ConfirmEmailChange), title: 'Confirm new email · AeroGuard' },
  { path: 'session-expired', loadComponent: () => import('./features/auth/session-expired').then(m => m.SessionExpired), title: 'Session ended · AeroGuard' },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./shell/shell').then(m => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', canActivate: ops, data: d('Dashboard'), loadComponent: () => import('./features/dashboard/dashboard').then(m => m.Dashboard) },
      // Super Admin: account administration only
      { path: 'admin', canActivate: sa, data: d('Account Home', 'Super Admin', 'Account Home'), loadComponent: () => import('./features/admin/sa-home').then(m => m.SaHome) },
      { path: 'admin/accounts', canActivate: sa, data: d('Account Directory', 'Super Admin', 'Accounts'), loadComponent: () => import('./features/admin/directory').then(m => m.Directory) },
      { path: 'admin/accounts/:uid/status', canActivate: sa, data: d('Account Status', 'Super Admin', 'Accounts', 'Status'), loadComponent: () => import('./features/admin/account-status').then(m => m.AccountStatusPage) },
      { path: 'admin/accounts/:uid/reset', canActivate: sa, data: d('Reset Account', 'Super Admin', 'Accounts', 'Reset'), loadComponent: () => import('./features/admin/account-reset').then(m => m.AccountReset) },
      { path: 'admin/sphi', canActivate: sa, data: d('SPHI Management', 'Super Admin', 'SPHI Management'), loadComponent: () => import('./features/admin/accounts').then(m => m.SaAccounts) },
      { path: 'admin/audit', canActivate: sa, data: d('Account Audit', 'Super Admin', 'Account Audit'), loadComponent: () => import('./features/admin/audit').then(m => m.AccountAudit) },
      // SPHI supervision
      { path: 'sphi/phis', canActivate: sphi, data: d('PHI Management', 'SPHI', 'PHI Directory'), loadComponent: () => import('./features/admin/phi-directory').then(m => m.PhiDirectory) },
      { path: 'sphi/phis/:uid/security', canActivate: sphi, data: d('PHI Security', 'SPHI', 'PHI Directory', 'Security'), loadComponent: () => import('./features/admin/account-status').then(m => m.AccountStatusPage) },
      { path: 'sphi/work-center', canActivate: sphi, data: d('Work Center', 'SPHI', 'Work Center'), loadComponent: () => import('./features/admin/work-center').then(m => m.WorkCenter) },
      // Missions and flights
      { path: 'missions', canActivate: ops, data: d('Missions'), loadComponent: () => import('./features/missions/missions').then(m => m.Missions) },
      { path: 'missions/new', canActivate: ops, data: d('Create Mission', 'Missions', 'New Mission'), loadComponent: () => import('./features/missions/mission-new').then(m => m.MissionNew) },
      { path: 'missions/:code', canActivate: ops, data: d('Mission Details', 'Missions', 'Details'), loadComponent: () => import('./features/missions/mission-detail').then(m => m.MissionDetail) },
      { path: 'missions/:code/shares', canActivate: ops, data: d('Mission Sharing', 'Missions', 'Sharing'), loadComponent: () => import('./features/missions/mission-shares').then(m => m.MissionShares) },
      { path: 'missions/:code/flights', canActivate: ops, data: d('Mission Flight Records', 'Missions', 'Flights'), loadComponent: () => import('./features/missions/mission-flights').then(m => m.MissionFlights) },
      { path: 'missions/:code/activity', canActivate: ops, data: d('Mission Activity', 'Missions', 'Activity'), loadComponent: () => import('./features/missions/mission-activity').then(m => m.MissionActivity) },
      { path: 'flights', canActivate: ops, data: { ...d('Flights'), to: 'flights' }, loadComponent: () => import('./features/evidence/pick-flight').then(m => m.PickFlight) },
      { path: 'evidence', canActivate: ops, data: { ...d('Evidence'), to: 'media' }, loadComponent: () => import('./features/evidence/pick-flight').then(m => m.PickFlight) },
      { path: 'analysis', canActivate: ops, data: { ...d('AI Analysis'), to: 'analysis' }, loadComponent: () => import('./features/evidence/pick-flight').then(m => m.PickFlight) },
      { path: 'review', canActivate: ops, data: { ...d('Human Review'), to: 'review' }, loadComponent: () => import('./features/evidence/pick-flight').then(m => m.PickFlight) },
      { path: 'flights/:code/upload', canActivate: ops, data: d('Image & Video Upload', 'Flights', 'Upload'), loadComponent: () => import('./features/evidence/upload').then(m => m.Upload) },
      { path: 'flights/:code/media', canActivate: ops, data: d('Evidence Gallery', 'Flights', 'Evidence'), loadComponent: () => import('./features/evidence/gallery').then(m => m.Gallery) },
      { path: 'flights/:code/media/:id/analysis', canActivate: ops, data: d('Video Analysis', 'Flights', 'Evidence', 'Video Analysis'), loadComponent: () => import('./features/evidence/video-analysis').then(m => m.VideoAnalysis) },
      { path: 'flights/:code/analysis', canActivate: ops, data: d('AI Analysis', 'Flights', 'AI Analysis'), loadComponent: () => import('./features/review/analysis').then(m => m.Analysis) },
      { path: 'flights/:code/review', canActivate: ops, data: d('Human Review', 'Flights', 'Human Review'), loadComponent: () => import('./features/review/review').then(m => m.Review) },
      { path: 'reports', canActivate: ops, data: d('Inspection Reports', 'Reports'), loadComponent: () => import('./features/reports/reports').then(m => m.Reports) },
      { path: 'analytics', canActivate: ops, data: d('Mission Analytics', 'Analytics'), loadComponent: () => import('./features/reports/analytics').then(m => m.Analytics) },
      { path: 'notifications', data: d('Notifications'), loadComponent: () => import('./features/shared/notifications').then(m => m.Notifications) },
      { path: 'profile', data: d('Profile & Security', 'Profile', 'Security'), loadComponent: () => import('./features/shared/profile').then(m => m.Profile) },
      { path: 'held', data: d('Held Features'), loadComponent: () => import('./features/shared/held').then(m => m.Held) },
      { path: 'forbidden', data: d('Access Denied'), loadComponent: () => import('./features/shared/held').then(m => m.Forbidden) },
    ],
  },
  { path: '**', redirectTo: 'dashboard' },
];
