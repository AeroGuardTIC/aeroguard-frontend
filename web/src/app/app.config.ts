import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, RouteReuseStrategy } from '@angular/router';
import { routes } from './app.routes';
import { adapterProviders } from './core/adapters';
import { authInterceptor } from './core/auth.interceptor';
import { AuthService } from './core/auth.service';
import { ParamAwareReuseStrategy } from './core/param-reuse';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    { provide: RouteReuseStrategy, useClass: ParamAwareReuseStrategy },
    provideHttpClient(withInterceptors([authInterceptor])),
    ...adapterProviders(),
    // Restore the session from the HttpOnly refresh cookie on reload (fails silently when signed out).
    provideAppInitializer(() => inject(AuthService).restore().then(() => undefined)),
  ],
};
