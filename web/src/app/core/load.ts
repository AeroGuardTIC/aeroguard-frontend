import { signal } from '@angular/core';
import { Observable } from 'rxjs';

/** Tiny loading/error/data holder so every screen has loading, empty and error states. */
export function loader<T>(src: () => Observable<T>) {
  const data = signal<T | null>(null);
  const loading = signal(true);
  const error = signal('');
  const run = () => {
    loading.set(true); error.set('');
    src().subscribe({
      next: v => { data.set(v); loading.set(false); },
      error: e => { error.set(e?.status === 501 ? 'This feature is pending: the backend endpoint is not yet available.' : 'Could not load data. Please retry.'); loading.set(false); },
    });
  };
  run();
  return { data, loading, error, retry: run };
}
