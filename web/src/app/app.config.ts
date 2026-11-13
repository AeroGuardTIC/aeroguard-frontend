import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { environment } from '../environments/environment';
import { routes } from './app.routes';
import { AuthApi, HttpAuthApi, MockAuthApi } from './core/auth.api';
import { DataApi, MockDataApi, UnavailableDataApi } from './core/data.api';
import { authInterceptor } from './core/auth.interceptor';

// Mock adapters are selected ONLY in non-production builds with apiMode 'mock'; production never falls back to mock.
const useMock = environment.apiMode === 'mock' && !environment.production;

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(withInterceptors([authInterceptor])),
    { provide: AuthApi, useClass: useMock ? MockAuthApi : HttpAuthApi },
    { provide: DataApi, useClass: useMock ? MockDataApi : UnavailableDataApi },
  ],
};
