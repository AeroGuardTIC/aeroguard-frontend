import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { PasswordChecklist } from './features/auth/password-checklist';
import { PW_MAX, PW_MIN, PW_SPECIAL, passwordChecks, passwordPolicyError } from './features/auth/password-policy';
import { MockAuthApi } from './mock/mock-auth';

describe('D56-A1 password policy (mirrors backend PasswordRules.cs)', () => {
  it('uses the same limits and the same 32-character special set as the backend', () => {
    expect([PW_MIN, PW_MAX]).toEqual([8, 128]);
    expect(PW_SPECIAL).toBe('!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~'); // = PasswordRules.SpecialCharacters
    expect(new Set(PW_SPECIAL).size).toBe(32);
    for (const c of PW_SPECIAL) expect(passwordPolicyError('Vq7zmbt' + c)).toBeNull();
  });

  it('reports the first broken rule with the backend wording', () => {
    expect(passwordPolicyError('Vq7!zmb')).toBe('Password must be at least 8 characters.');
    expect(passwordPolicyError('vq7!zmbt')).toBe('Password must contain an uppercase letter (A–Z).');
    expect(passwordPolicyError('VQ7!ZMBT')).toBe('Password must contain a lowercase letter (a–z).');
    expect(passwordPolicyError('Vqx!zmbt')).toBe('Password must contain a number (0–9).');
    expect(passwordPolicyError('Vq7 zmbt')).toMatch(/^Password must contain a special character/); // a space is not special
    expect(passwordPolicyError('Vq7!' + 'zmbtkr'.repeat(21) + 'zm')).toBe('Password must be at most 128 characters.'); // 130
    expect(passwordPolicyError('Vq7!' + 'zmbtkr'.repeat(20) + 'zmbt')).toBeNull(); // exactly 128
    expect(passwordPolicyError('Vq7!zmbt')).toBeNull();
  });

  it('checklist rows follow the typed password, plus match and "different from" rows', () => {
    expect(passwordChecks('Vq7!').map(c => c.met)).toEqual([false, true, true, true, true, true]);
    const f = TestBed.createComponent(PasswordChecklist);
    f.componentRef.setInput('password', 'Vq7!zmbt'); f.componentRef.setInput('confirm', 'Vq7!zmbX'); f.componentRef.setInput('other', 'Temp-1234abcd');
    f.componentRef.setInput('otherLabel', 'temporary password'); f.componentRef.setInput('listId', 'x-req'); f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    const rows = [...el.querySelectorAll('li')].map(li => [li.textContent!.replace(/\s+/g, ' ').trim(), li.classList.contains('met')]);
    expect(el.querySelector('ul')!.id).toBe('x-req');
    expect(rows.slice(-3)).toEqual([
      ['Matches the confirmation: not met yet', false],
      ['Different from your temporary password: met', true],
      ['Not a common or compromised password (checked when you save)', false],
    ]);
    expect(rows.slice(0, 6).every(r => r[1])).toBe(true);
  });

  it('the mock first-login applies the same rules and answers like the backend', async () => {
    const api = new MockAuthApi();
    await expect(firstValueFrom(api.firstLogin('PHI-1', 'temp', 'vq7!zmbt'))).rejects.toMatchObject({ status: 400, error: { code: 'VALIDATION_FAILED', detail: 'Password must contain an uppercase letter (A–Z).' } });
    await expect(firstValueFrom(api.firstLogin('PHI-1', 'temp', 'Vq7!zmbt'))).resolves.toBeUndefined();
  });
});
