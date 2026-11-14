// Development default: explicit MOCK adapters. Use `npm run start:real` to hit the real backend via the dev proxy.
export const environment = { production: false, apiMode: 'mock' as 'mock' | 'http', apiBaseUrl: '/api/v1', devHint: 'MOCK · dev accounts: sa-0001 · sphi@demo.mock · phi-0001 / Demo#12345-mock' };
