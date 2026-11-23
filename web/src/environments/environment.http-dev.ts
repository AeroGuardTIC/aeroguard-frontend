// Real backend in development (through proxy.conf.json). No mock adapters, no demo hint.
export const environment = { production: false, apiMode: 'http' as 'mock' | 'http', apiBaseUrl: '/api/v1', devHint: '' };
