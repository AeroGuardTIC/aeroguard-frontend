import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router, TitleStrategy, provideRouter } from '@angular/router';
import { AeroGuardTitleStrategy } from './core/page-title';
import { Subject, of } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from './core/auth.service';
import { DataApi } from './core/data.api';
import { NotificationRow, User } from './core/models';
import { NotificationsService } from './core/notifications';
import { Recovery } from './features/auth/recovery';
import { ago } from './features/dashboard/dashboard';

@Component({ template: '' })
class TitleTestPage {}

describe('relative Dashboard activity age', () => {
  it.each(['2026-12-09T12:37:14Z', '2026-12-09T18:07:14+05:30', '2026-12-09T12:37:14'])(
    'reads %s as the same UTC instant',
    timestamp => expect(ago(timestamp, Date.parse('2026-12-09T12:42:14Z'))).toBe('5 minutes ago'),
  );
});

describe('Recovery delivery availability', () => {
  async function render(available: boolean, isMock = false) {
    const send = vi.fn().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: DataApi, useValue: { isMock } },
        { provide: AuthService, useValue: { recoveryAvailable: async () => available, requestPasswordReset: send } },
      ],
    });
    const fixture = TestBed.createComponent(Recovery);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, send, host: fixture.nativeElement as HTMLElement };
  }

  it('omits email inputs and progress when disabled and offers role-specific assistance', async () => {
    const { fixture, host, send } = await render(false);
    expect(host.querySelector('#identifier')).toBeNull();
    expect(host.querySelector('[aria-label=Progress]')).toBeNull();
    expect(host.textContent).toContain('Contact your assigned SPHI or Super Admin');
    expect(host.textContent).toContain('approved offline recovery');
    fixture.componentInstance.f.controls.identifier.setValue('AG-000005');
    await fixture.componentInstance.go();
    expect(send).not.toHaveBeenCalled();
  });

  it('retains the enabled form and non-enumerating confirmation', async () => {
    const { fixture, host, send } = await render(true);
    expect(host.querySelector('#identifier')).not.toBeNull();
    expect(host.querySelector('[aria-label=Progress]')).not.toBeNull();
    await fixture.componentInstance.go();
    expect(send).not.toHaveBeenCalled();
    fixture.componentInstance.f.controls.identifier.setValue('AG-000005');
    await fixture.componentInstance.go();
    fixture.detectChanges();
    expect(send).toHaveBeenCalledExactlyOnceWith('AG-000005');
    expect(host.textContent).toContain('If this account can be recovered');
  });

  it('identifies the simulated confirmation as a mock', async () => {
    const { fixture, host } = await render(true, true);
    fixture.componentInstance.f.controls.identifier.setValue('AG-000005');
    await fixture.componentInstance.go();
    fixture.detectChanges();
    expect(host.textContent).toContain('No email was sent');
    expect(host.textContent).not.toContain('Check your verified Gmail inbox');
  });
});

describe('notifications after mandatory onboarding', () => {
  it('waits for an unrestricted session, loads once for the same UID and clears at logout', () => {
    const fixtureUser: User = { uid: 'AG-000005', role: 'PHI', displayName: 'Synthetic PHI', mustChangePassword: true };
    const user = signal<User | null>(fixtureUser);
    const response = new Subject<NotificationRow[]>();
    const notifications = vi.fn(() => response);
    const markRead = vi.fn(() => of(undefined));
    TestBed.configureTestingModule({
      providers: [{ provide: AuthService, useValue: { user } }, { provide: DataApi, useValue: { notifications, markRead } }],
    });
    const service = TestBed.inject(NotificationsService);
    TestBed.tick();
    service.load();
    service.markRead('example');
    expect(notifications).not.toHaveBeenCalled();
    expect(markRead).not.toHaveBeenCalled();

    user.set({ ...fixtureUser, mustChangePassword: false });
    TestBed.tick();
    expect(notifications).toHaveBeenCalledTimes(1);
    user.set({ ...fixtureUser, mustChangePassword: false, displayName: 'Updated' });
    TestBed.tick();
    expect(notifications).toHaveBeenCalledTimes(1);
    response.next([{ id: 'example', category: 'MISSION', audience: ['PHI'], text: 'Example', link: '/missions', read: false }]);
    expect(service.unread()).toBe(1);

    user.set(null);
    TestBed.tick();
    response.next([{ id: 'late', category: 'MISSION', audience: ['PHI'], text: 'Late', link: '/missions', read: false }]);
    expect(service.all()).toEqual([]);
    expect(service.unread()).toBe(0);
    expect(service.loading()).toBe(false);
    expect(service.error()).toBe('');
  });
});


describe('browser page titles', () => {
  it('uses route labels for direct entry and navigation and retains explicit public titles', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'login', component: TitleTestPage, title: 'Sign in \u00b7 AeroGuard' },
          {
            path: '', children: [
              { path: 'dashboard', component: TitleTestPage, data: { t: 'Dashboard' } },
              { path: 'admin/audit', component: TitleTestPage, data: { t: 'Account Audit' } },
            ],
          },
        ]),
        { provide: TitleStrategy, useClass: AeroGuardTitleStrategy },
      ],
    });
    const router = TestBed.inject(Router);
    const title = TestBed.inject(Title);
    await router.navigateByUrl('/admin/audit');
    expect(title.getTitle()).toBe('Account Audit \u00b7 AeroGuard');
    await router.navigateByUrl('/dashboard');
    expect(title.getTitle()).toBe('Dashboard \u00b7 AeroGuard');
    await router.navigateByUrl('/login');
    expect(title.getTitle()).toBe('Sign in \u00b7 AeroGuard');
  });
});
