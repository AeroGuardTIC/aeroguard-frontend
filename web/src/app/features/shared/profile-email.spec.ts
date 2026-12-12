import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../../core/auth.service';
import { User } from '../../core/models';
import { Profile } from './profile';

// F-plan #8: the correction form exists only while the address is unverified.
function render(user: User, gated = false) {
  const correctEmail = vi.fn().mockResolvedValue(undefined);
  TestBed.configureTestingModule({ providers: [{ provide: AuthService, useValue: {
    user: signal(user), role: signal(user.role), emailVerificationRequired: signal(gated), recoveryAvailable: () => Promise.resolve(false), correctEmail,
  } }] });
  const f = TestBed.createComponent(Profile); f.detectChanges();
  return { el: f.nativeElement as HTMLElement, f, correctEmail };
}
const phi: User = { uid: 'AG-000000001', displayName: 'P', role: 'PHI', email: 'typo@gmail.com', emailVerified: false };

describe('Profile e-mail correction (F-plan #8)', () => {
  it('unverified address: Not verified pill and the correction form, which posts current password + Gmail', async () => {
    const { el, f, correctEmail } = render(phi);
    expect(el.textContent).toContain('Not verified');
    const cur = el.querySelector<HTMLInputElement>('#ecur')!, gm = el.querySelector<HTMLInputElement>('#egm')!;
    cur.value = 'Current-pass-123'; cur.dispatchEvent(new Event('input'));
    gm.value = ' fixed.name@gmail.com '; gm.dispatchEvent(new Event('input'));
    el.querySelector<HTMLFormElement>('details form')!.dispatchEvent(new Event('submit'));
    await f.whenStable(); f.detectChanges();
    expect(correctEmail).toHaveBeenCalledWith('Current-pass-123', 'fixed.name@gmail.com');
    expect(el.textContent).toContain('Address saved. It is not verified yet.');
  });
  it('UI-02: a verified address shows a green outlined "Change email address" button (icon, same form and sign-out warning)', async () => {
    TestBed.configureTestingModule({ providers: [{ provide: AuthService, useValue: {
      user: signal({ ...phi, emailVerified: true }), role: signal('PHI'), emailVerificationRequired: signal(false), recoveryAvailable: () => Promise.resolve(true), correctEmail: vi.fn(),
    } }] });
    const f = TestBed.createComponent(Profile); await f.whenStable(); f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    const s = el.querySelector<HTMLElement>('details.fix > summary.btn.outline')!;
    expect(s.textContent!.trim()).toBe('Change email address');
    expect(s.querySelector('ag-icon svg')).not.toBeNull();
    expect(el.textContent).not.toContain('Change verified address');
    expect(el.textContent).toContain('Confirming the new address signs this account out everywhere.');
    expect(el.querySelector('details.fix #cgm')).not.toBeNull();
  });
  it('verified address: no correction form', () => {
    const { el } = render({ ...phi, emailVerified: true });
    expect(el.textContent).toContain('Verified');
    expect(el.querySelector('#egm')).toBeNull();
  });
  it('I-F4: after the backend gate refused a call, the profile says why and keeps the verify/correct actions', () => {
    expect(render(phi).el.querySelector('[role=alert]')).toBeNull();
    TestBed.resetTestingModule();
    const { el } = render(phi, true);
    expect(el.querySelector('[role=alert]')!.textContent).toContain('Verify your Gmail address to continue');
    expect(el.querySelector('#egm')).not.toBeNull();
  });
  it('I-F4: an account with no address can add one (stays unverified)', async () => {
    const { el, f, correctEmail } = render({ ...phi, email: null }, true);
    expect(el.textContent).toContain('Not set');
    const cur = el.querySelector<HTMLInputElement>('#ecur')!, gm = el.querySelector<HTMLInputElement>('#egm')!;
    cur.value = 'Current-pass-123'; cur.dispatchEvent(new Event('input'));
    gm.value = 'first.name@gmail.com'; gm.dispatchEvent(new Event('input'));
    el.querySelector<HTMLFormElement>('.verify form')!.dispatchEvent(new Event('submit'));
    await f.whenStable(); f.detectChanges();
    expect(correctEmail).toHaveBeenCalledWith('Current-pass-123', 'first.name@gmail.com');
  });
});
