import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/**
 * D56-A1 password policy (25 Nov 2026), the same rules and messages as backend PasswordRules.cs. The server is the authority:
 * it re-checks everything, including the offline common/compromised-password list, which is not shipped to the browser.
 */
export const PW_MIN = 8;
export const PW_MAX = 128;
export const PW_MIN_DISTINCT = 4;
/** The supported special characters: the 32 printable ASCII punctuation characters (= PasswordRules.SpecialCharacters). */
export const PW_SPECIAL = '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~';

export interface PasswordCheck { key: 'length' | 'upper' | 'lower' | 'digit' | 'special' | 'distinct'; label: string; met: boolean }

export const distinctChars = (s: string) => new Set(s.split('')).size;

/** The live checklist rows, in the order the backend checks them. */
export function passwordChecks(pw: string): PasswordCheck[] {
  return [
    { key: 'length', label: `${PW_MIN}–${PW_MAX} characters`, met: pw.length >= PW_MIN && pw.length <= PW_MAX },
    { key: 'upper', label: 'An uppercase letter (A–Z)', met: /[A-Z]/.test(pw) },
    { key: 'lower', label: 'A lowercase letter (a–z)', met: /[a-z]/.test(pw) },
    { key: 'digit', label: 'A number (0–9)', met: /[0-9]/.test(pw) },
    { key: 'special', label: 'A special character, e.g. ! @ # $ % & * - _ ?', met: [...pw].some(c => PW_SPECIAL.includes(c)) },
    { key: 'distinct', label: `At least ${PW_MIN_DISTINCT} different characters`, met: distinctChars(pw) >= PW_MIN_DISTINCT },
  ];
}

/** The first rule the password breaks, worded as the backend words it (the common-password check is server-side only). */
export function passwordPolicyError(pw: string | null | undefined): string | null {
  const p = pw ?? '';
  if (p.length < PW_MIN) return `Password must be at least ${PW_MIN} characters.`;
  if (p.length > PW_MAX) return `Password must be at most ${PW_MAX} characters.`;
  if (!/[A-Z]/.test(p)) return 'Password must contain an uppercase letter (A–Z).';
  if (!/[a-z]/.test(p)) return 'Password must contain a lowercase letter (a–z).';
  if (!/[0-9]/.test(p)) return 'Password must contain a number (0–9).';
  if (![...p].some(c => PW_SPECIAL.includes(c))) return 'Password must contain a special character, for example ! @ # $ % & * - _ ?';
  if (distinctChars(p) < PW_MIN_DISTINCT) return `Password must use at least ${PW_MIN_DISTINCT} different characters.`;
  return null;
}

/** Reactive-forms validator for a new-password control. */
export const passwordPolicy: ValidatorFn = (c: AbstractControl): ValidationErrors | null => (passwordPolicyError(c.value) ? { policy: true } : null);

/** Group validator: `next` and `confirm` must match. */
export const passwordsMatch = (g: AbstractControl): ValidationErrors | null =>
  g.get('next')?.value === g.get('confirm')?.value ? null : { mismatch: true };
