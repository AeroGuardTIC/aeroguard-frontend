import { APIRequestContext, APIResponse, Page, expect, request } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Real backend (AeroGuard_E2E). API tests call it directly; the browser reaches it through the 4501 proxy. */
export const BACKEND = 'http://localhost:5281';
export const API = `${BACKEND}/api/v1`;
export const RUN_FILE = join(__dirname, '.auth', 'run.json');
/** Synthetic media made by ffmpeg in global setup (test pattern, not drone footage). */
export const MEDIA_DIR = join(__dirname, '.auth');

export type Role = 'SA' | 'SPHI' | 'PHI';
export interface Account { uid: string; password: string; role: Role; name: string }
export interface RunData {
  runId: string; unit: string; otherUnit: string;
  sa: Account; sphi: Account; sphi2: Account; sphiOther: Account; phi: Account; phi2: Account; phiOther: Account; phiUi: Account;
}

export const run = (): RunData => JSON.parse(readFileSync(RUN_FILE, 'utf8'));

export const api = () => request.newContext({ baseURL: BACKEND });

export async function token(ctx: APIRequestContext, a: Account): Promise<string> {
  const r = await ctx.post('/api/v1/auth/login', { data: { identifier: a.uid, password: a.password } });
  expect(r.status(), `login ${a.uid}`).toBe(200);
  return (await r.json()).accessToken;
}

export const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });

/** Problem-details error code of a non-2xx response. */
export async function code(r: APIResponse): Promise<string | undefined> {
  try { return (await r.json()).code; } catch { return undefined; }
}

/** Signs in through the real login form and waits for the app shell. */
export async function uiLogin(page: Page, a: Account) {
  await page.goto('/login');
  await page.getByLabel('Username / Email').fill(a.uid);
  await page.getByLabel('Password', { exact: true }).fill(a.password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page.locator('.top h1')).toBeVisible({ timeout: 20_000 });
}

/** Creates an Active mission with one Planned flight for the given PHI token. */
export async function activeFlight(ctx: APIRequestContext, t: string, name = 'E2E mission') {
  const m = await ctx.post('/api/v1/missions', { headers: { ...bearer(t), 'Idempotency-Key': crypto.randomUUID() },
    data: { name, locationName: 'Synthetic ward', missionDate: '2026-11-20' } });
  expect(m.status()).toBe(201);
  const mission = await m.json();
  const act = await ctx.post(`/api/v1/missions/${mission.code}/transitions`, { headers: bearer(t), data: { targetState: 'Active', expectedVersion: mission.version } });
  expect(act.status()).toBe(200);
  const f = await ctx.post(`/api/v1/missions/${mission.code}/flights`, { headers: { ...bearer(t), 'Idempotency-Key': crypto.randomUUID() }, data: { notes: 'e2e' } });
  expect(f.status()).toBe(201);
  return { mission: await act.json(), flight: await f.json() };
}

export async function upload(ctx: APIRequestContext, t: string, flightCode: string, file: string, name: string, mime: string) {
  return ctx.post(`/api/v1/flights/${flightCode}/media`, {
    headers: { ...bearer(t), 'Idempotency-Key': crypto.randomUUID() },
    multipart: { file: { name, mimeType: mime, buffer: readFileSync(join(MEDIA_DIR, file)) } },
  });
}

/** Polls until fn() returns a truthy value (backend workers are asynchronous). */
export async function until<T>(fn: () => Promise<T | undefined | null | false>, ms = 60_000, every = 1000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error('condition not met in time');
    await new Promise(r => setTimeout(r, every));
  }
}
