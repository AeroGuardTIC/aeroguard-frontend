import { Provider } from '@angular/core';
import { environment } from '../../environments/environment';
import { MockAuthApi } from '../mock/mock-auth';
import { MockDataApi } from '../mock/mock-data';
import { AuthApi, HttpAuthApi } from './auth.api';
import { DataApi, HttpDataApi } from './data.api';

/** Development/test adapters. Replaced by adapters.prod.ts in production builds (angular.json fileReplacements), so mock code and demo accounts never ship. */
export const adapterProviders = (): Provider[] => {
  const mock = environment.apiMode === 'mock' && !environment.production;
  return [{ provide: AuthApi, useClass: mock ? MockAuthApi : HttpAuthApi }, { provide: DataApi, useClass: mock ? MockDataApi : HttpDataApi }];
};
