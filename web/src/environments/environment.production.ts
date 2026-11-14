// Production NEVER uses mock data and ships no demo credentials.
export const environment = { production: true, apiMode: 'http' as 'mock' | 'http', apiBaseUrl: '/api/v1', devHint: '' };
