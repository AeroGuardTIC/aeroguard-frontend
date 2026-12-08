import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import axe from 'axe-core';
import { App } from './app';
import { routes } from './app.routes';
import { AuthApi } from './core/auth.api';
import { AuthService } from './core/auth.service';
import { DataApi } from './core/data.api';
import { MockAuthApi } from './mock/mock-auth';
import { MockDataApi } from './mock/mock-data';

/** Automated accessibility check (axe-core under jsdom). Colour contrast needs a real renderer, so it is excluded here and covered by token maths in docs. */
async function scan(login: string | null, url: string) {
  TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: AuthApi, useClass: MockAuthApi }, { provide: DataApi, useClass: MockDataApi }] });
  if (login) await TestBed.inject(AuthService).login(login, 'Demo#12345-mock');
  const f = TestBed.createComponent(App); f.detectChanges();
  await TestBed.inject(Router).navigateByUrl(url); await f.whenStable(); f.detectChanges();
  await new Promise(r => setTimeout(r, 400)); f.detectChanges();
  const r = await axe.run(f.nativeElement, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
  TestBed.resetTestingModule();
  return r.violations.filter(v => v.impact === 'serious' || v.impact === 'critical' || v.impact === 'moderate').map(v => `${v.id} (${v.impact}): ${v.nodes.map(n => n.target.join(' ')).slice(0, 3).join(' | ')}`);
}

const PUBLIC = ['/login', '/first-login', '/recovery', '/reset-password', '/activate', '/verify-email', '/session-expired'];
const SA = ['/admin', '/admin/accounts', '/admin/accounts/PHI-0002/status', '/admin/accounts/PHI-0002/reset', '/admin/sphi', '/admin/audit', '/notifications', '/profile'];
const OPS = ['/dashboard', '/missions', '/missions/new', '/missions/AG-2026-017', '/missions/AG-2026-017/shares', '/missions/AG-2026-017/flights', '/missions/AG-2026-017/activity',
  '/flights', '/evidence', '/flights/AG-FLT-034/upload', '/flights/AG-FLT-034/media', '/flights/AG-FLT-034/analysis', '/flights/AG-FLT-034/review', '/reports', '/analytics', '/notifications', '/profile', '/held'];

describe('accessibility (axe-core)', () => {
  for (const u of PUBLIC) it(`public ${u} has no axe violations`, async () => expect(await scan(null, u)).toEqual([]));
  for (const u of SA) it(`SA ${u} has no axe violations`, async () => expect(await scan('sa-0001', u)).toEqual([]));
  for (const u of OPS) it(`PHI ${u} has no axe violations`, async () => expect(await scan('phi-0001', u)).toEqual([]));
  for (const u of ['/sphi/phis', '/sphi/phis/PHI-0002/security', '/sphi/work-center']) it(`SPHI ${u} has no axe violations`, async () => expect(await scan('sphi@demo.mock', u)).toEqual([]));
});
