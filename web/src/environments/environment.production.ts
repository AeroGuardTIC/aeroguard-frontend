// Production NEVER uses mock data: apiMode is fixed to 'http'.
export const environment = { production: true, apiMode: 'http' as 'mock' | 'http', apiBaseUrl: '/api/v1' };
