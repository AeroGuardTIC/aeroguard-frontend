import { Provider } from '@angular/core';
import { AuthApi, HttpAuthApi } from './auth.api';
import { DataApi, HttpDataApi } from './data.api';

/** Production: real HTTP adapters only. No mock import exists in this module graph. */
export const adapterProviders = (): Provider[] => [{ provide: AuthApi, useClass: HttpAuthApi }, { provide: DataApi, useClass: HttpDataApi }];
