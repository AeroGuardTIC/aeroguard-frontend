import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../../core/auth.service';
import { User } from '../../core/models';
import { Profile } from './profile';

// F-plan #8: the correction form exists only while the address is unverified.
function render(user: User) {
  const correctEmail = vi.fn().mockResolvedValue(undefined);
  TestBed.configureTestingModule({ providers: [{ provide: AuthService, useValue: {
    user: signal(user), role: signal(user.role), recoveryAvailable: () => Promise.resolve(false), correctEmail,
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
  it('verified address: no correction form', () => {
    const { el } = render({ ...phi, emailVerified: true });
    expect(el.textContent).toContain('Verified');
    expect(el.querySelector('#egm')).toBeNull();
  });
});
