import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { DataApi, HttpDataApi } from '../../core/data.api';
import { identityOk } from './identity-check';
import { resetRefusal } from './account-status';

describe('assisted reset identity check (Decision 3, F-plan #3)', () => {
  it('needs a method and a 3–64 character safe reference (same rule as the backend)', () => {
    expect(identityOk('', 'REQ-1')).toBe(false);
    expect(identityOk('PHONE', 'x')).toBe(false);
    expect(identityOk('PHONE', 'REQ<script>')).toBe(false);
    expect(identityOk('PHONE', 'a'.repeat(65))).toBe(false);
    expect(identityOk('IN_PERSON', ' MOH-REQ/2026-12-09#7 ')).toBe(true);
  });
  it('sends the method and the trimmed reference with the reset', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), { provide: DataApi, useClass: HttpDataApi }] });
    const done = firstValueFrom(TestBed.inject(DataApi).resetAccount('PHI-0002', 'PHONE', ' REQ-1 '));
    const req = TestBed.inject(HttpTestingController).expectOne(r => r.url.endsWith('/accounts/PHI-0002/reset'));
    expect(req.request.body).toEqual({ verificationMethod: 'PHONE', reference: 'REQ-1' });
    req.flush({ publicUid: 'PHI-0002', roleKey: 'PHI', temporaryPassword: 'synthetic' });
    await done;
  });
  it('Decision 5: a generic 403 tells an unverified officer to verify their own Gmail first; others keep the server text', () => {
    const forbidden = { status: 403, error: { code: 'FORBIDDEN' } };
    expect(resetRefusal(forbidden, false)).toContain('Verify your own Gmail address');
    expect(resetRefusal(forbidden, true)).not.toContain('Verify your own Gmail address');
    expect(resetRefusal({ status: 409, error: { code: 'CONFLICT' } }, false)).not.toContain('Verify your own Gmail address');
  });
});
