import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { AuthService } from './auth.service';
import { DataApi } from './data.api';
import { NotificationCategory, NotificationRow, Role, User } from './models';
import { problemText } from './load';

/** Categories each role may ever see. Super Admin is account administration only. */
export const ROLE_CATEGORIES: Record<Role, NotificationCategory[]> = {
  SA: ['ACCOUNT', 'SECURITY'],
  SPHI: ['ACCOUNT', 'SECURITY', 'SUPERVISION', 'MISSION', 'FLIGHT', 'AI', 'REVIEW', 'REPORT'],
  PHI: ['MISSION', 'FLIGHT', 'AI', 'REVIEW', 'REPORT'],
};

/** Route prefixes each role can open (mirrors the route guards; a test proves they agree). */
export const ROLE_ROUTES: Record<Role, string[]> = {
  SA: ['/admin', '/notifications', '/profile'],
  SPHI: ['/dashboard', '/sphi', '/missions', '/flights', '/evidence', '/analysis', '/review', '/reports', '/analytics', '/notifications', '/profile'],
  PHI: ['/dashboard', '/missions', '/flights', '/evidence', '/analysis', '/review', '/reports', '/analytics', '/notifications', '/profile'],
};
export const canOpen = (role: Role | null, link: string) => !!role && !!link && ROLE_ROUTES[role].some(p => link === p || link.startsWith(p + '/'));

/**
 * Defence in depth: whatever the adapter returns, only rows for this role, this user and (for mission-level
 * items) a mission the user can access are shown. Role alone is not enough where mission authorization applies.
 */
export function isVisible(n: NotificationRow, user: User, accessibleMissions: ReadonlySet<string> | null): boolean {
  if (!n.audience.includes(user.role)) return false;
  if (!ROLE_CATEGORIES[user.role].includes(n.category)) return false;
  if (n.recipients && !n.recipients.includes(user.uid)) return false;
  if (n.missionCode && accessibleMissions && !accessibleMissions.has(n.missionCode)) return false;
  return true;
}

/** One source of truth for the notifications page, the sidebar badge and the bell dot. Cleared on sign-out/user change. */
@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private api = inject(DataApi);
  private auth = inject(AuthService);
  readonly all = signal<NotificationRow[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly items = computed(() => { const u = this.auth.user(); return u ? this.all().filter(n => isVisible(n, u, null)) : []; });
  readonly unread = computed(() => this.items().filter(n => !n.read).length);
  private uid = '';

  constructor() {
    effect(() => {
      const u = this.auth.user();
      untracked(() => {
        if (u?.uid === this.uid) return;
        this.uid = u?.uid ?? ''; this.all.set([]); this.error.set('');   // never expose the previous user's state
        if (u) this.load();
      });
    });
  }
  load() {
    this.loading.set(true); this.error.set('');
    this.api.notifications().subscribe({ next: n => { this.all.set(n); this.loading.set(false); }, error: e => { this.all.set([]); this.error.set(problemText(e, 'Could not load notifications.')); this.loading.set(false); } });
  }
  markRead(id: string) { this.api.markRead(id).subscribe({ next: () => this.all.update(l => l.map(n => (n.id === id ? { ...n, read: true } : n))), error: () => undefined }); }
}
