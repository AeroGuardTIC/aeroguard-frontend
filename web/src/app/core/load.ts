import { signal } from '@angular/core';
import { Observable } from 'rxjs';

export function problemText(e: any, fallback = 'Request failed. Please retry.'): string {
  const code = e?.error?.code ?? e?.code;
  if (e?.status === 501 || code === 'BLOCKED') return 'BLOCKED: the backend has no endpoint for this feature yet.';
  if (e?.status === 0) return 'Cannot reach the server.';
  if (e?.status === 403) return 'You do not have permission for this action.';
  if (e?.status === 404) return 'Not found, or you do not have access.';
  if (code === 'VERSION_CONFLICT') return 'This record was changed by someone else. Reload and try again.';
  return e?.error?.detail || e?.error?.title || fallback;
}

/** Loading / error / data holder so every screen has loading, empty and error states. */
export function loader<T>(src: () => Observable<T>) {
  const data = signal<T | null>(null);
  const loading = signal(true);
  const error = signal('');
  const run = () => {
    loading.set(true); error.set('');
    src().subscribe({ next: v => { data.set(v); loading.set(false); }, error: e => { error.set(problemText(e, 'Could not load data. Please retry.')); loading.set(false); } });
  };
  run();
  return { data, loading, error, retry: run };
}
