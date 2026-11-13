// Development: mock adapters are explicit and labelled in the UI. Switch to 'http' to test a real API.
export const environment = { production: false, apiMode: 'mock' as 'mock' | 'http', apiBaseUrl: '/api/v1' };
