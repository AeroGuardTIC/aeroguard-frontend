import { ActivatedRouteSnapshot } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { ParamAwareReuseStrategy } from './core/param-reuse';

const snap = (cfg: object, params: Record<string, string>) => Object.assign(new ActivatedRouteSnapshot(), { routeConfig: cfg, params });

describe('ParamAwareReuseStrategy', () => {
  const s = new ParamAwareReuseStrategy(); const cfg = {};
  it('reuses a route when its parameters are unchanged', () => expect(s.shouldReuseRoute(snap(cfg, { code: 'A' }), snap(cfg, { code: 'A' }))).toBe(true));
  it('recreates the component when a path parameter changes (no cross-record leakage)', () => expect(s.shouldReuseRoute(snap(cfg, { code: 'B' }), snap(cfg, { code: 'A' }))).toBe(false));
  it('never reuses across different route configs', () => expect(s.shouldReuseRoute(snap({}, { code: 'A' }), snap({}, { code: 'A' }))).toBe(false));
});
