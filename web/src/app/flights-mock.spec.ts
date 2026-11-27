import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { AuthApi } from './core/auth.api';
import { describe, expect, it } from 'vitest';
import { MockAuthApi } from './mock/mock-auth';
import { MockDataApi } from './mock/mock-data';

const make = () => { TestBed.configureTestingModule({ providers: [{ provide: AuthApi, useClass: MockAuthApi }, MockDataApi] }); return TestBed.inject(MockDataApi); };

describe('mock flight records (session-local, dev only)', () => {
  it('creates unique, synthetic, Planned flights in an owned mission and bumps counts', async () => {
    const api = make();
    const a = await firstValueFrom(api.createFlight('AG-2026-017', ' Morning run ', ' first '));
    const b = await firstValueFrom(api.createFlight('AG-2026-017', '', ''));
    expect(a.code).not.toBe(b.code); expect(a.synthetic).toBe(true); expect(a.state).toBe('Planned'); expect(a.notes).toBe('first'); expect(b.notes).toBeNull();
    expect(a.name).toBe('Morning run'); expect(b.name).toBeNull(); // optional, trimmed
    expect((await firstValueFrom(api.flights('AG-2026-017'))).map(f => f.code)).toEqual(['AG-FLT-034', 'AG-FLT-035', a.code, b.code]);
    expect((await firstValueFrom(api.flights('AG-2026-016'))).map(f => f.code)).toEqual(['AG-FLT-033']);   // scoped per mission
    expect((await firstValueFrom(api.mission('AG-2026-017'))).flightCount).toBe(4);
    expect((await firstValueFrom(api.dashboard())).flightsByState['Planned']).toBe(3);
  });
  it('rejects a mission the user does not own, unknown missions and over-long notes', async () => {
    const api = make();
    await expect(firstValueFrom(api.createFlight('AG-2026-016', '', ''))).rejects.toMatchObject({ status: 403 });
    await expect(firstValueFrom(api.createFlight('NOPE', '', ''))).rejects.toMatchObject({ status: 404 });
    await expect(firstValueFrom(api.createFlight('AG-2026-017', '', 'x'.repeat(201)))).rejects.toMatchObject({ status: 400 });
    await expect(firstValueFrom(api.createFlight('AG-2026-017', 'x'.repeat(101), ''))).rejects.toMatchObject({ status: 400 });
  });
});
