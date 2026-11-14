export type Role = 'PUBLIC' | 'SA' | 'SPHI' | 'PHI';
export interface Screen { role: Role; url: string; name: string }

/** Every implemented operational/auth screen. Names are used for screenshot files. */
export const SCREENS: Screen[] = [
  { role: 'PUBLIC', url: '/login', name: 'login' },
  { role: 'PUBLIC', url: '/first-login', name: 'first-login' },
  { role: 'PUBLIC', url: '/recovery', name: 'recovery' },
  { role: 'PUBLIC', url: '/activate', name: 'activate' },
  { role: 'PUBLIC', url: '/verify-email', name: 'verify-email' },
  { role: 'PUBLIC', url: '/session-expired', name: 'session-expired' },
  { role: 'SA', url: '/admin', name: 'sa-home' },
  { role: 'SA', url: '/admin/accounts', name: 'sa-directory' },
  { role: 'SA', url: '/admin/accounts/PHI-0002/status', name: 'sa-status' },
  { role: 'SA', url: '/admin/accounts/PHI-0002/reset', name: 'sa-reset' },
  { role: 'SA', url: '/admin/sphi', name: 'sa-sphi' },
  { role: 'SA', url: '/admin/audit', name: 'sa-audit' },
  { role: 'SPHI', url: '/dashboard', name: 'sphi-dashboard' },
  { role: 'SPHI', url: '/sphi/phis', name: 'sphi-phis' },
  { role: 'SPHI', url: '/sphi/phis/PHI-0002/security', name: 'sphi-security' },
  { role: 'SPHI', url: '/sphi/work-center', name: 'sphi-work-center' },
  { role: 'PHI', url: '/dashboard', name: 'phi-dashboard' },
  { role: 'PHI', url: '/missions', name: 'missions' },
  { role: 'PHI', url: '/missions/new', name: 'mission-new' },
  { role: 'PHI', url: '/missions/AG-2026-017', name: 'mission-detail' },
  { role: 'PHI', url: '/missions/AG-2026-017/shares', name: 'mission-shares' },
  { role: 'PHI', url: '/missions/AG-2026-017/flights', name: 'mission-flights' },
  { role: 'PHI', url: '/missions/AG-2026-017/activity', name: 'mission-activity' },
  { role: 'PHI', url: '/flights/AG-FLT-034/upload', name: 'upload' },
  { role: 'PHI', url: '/flights/AG-FLT-034/media', name: 'gallery' },
  { role: 'PHI', url: '/flights/AG-FLT-034/analysis', name: 'analysis' },
  { role: 'PHI', url: '/flights/AG-FLT-034/review', name: 'review' },
  { role: 'PHI', url: '/reports', name: 'reports' },
  { role: 'PHI', url: '/analytics', name: 'analytics' },
  { role: 'PHI', url: '/notifications', name: 'notifications' },
  { role: 'PHI', url: '/profile', name: 'profile' },
  { role: 'PHI', url: '/held', name: 'held' },
];
export const VIEWPORTS = { desktop: { width: 1440, height: 900 }, tablet: { width: 820, height: 1100 }, mobile: { width: 375, height: 812 } } as const;
