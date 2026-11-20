import { request } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Account, BACKEND, MEDIA_DIR, RUN_FILE, RunData } from './fixtures';

/**
 * Provisions fresh synthetic accounts for this run through the REAL onboarding flow (no DB writes, no mocks):
 * Super Admin creates SPHIs → each signs in with the temporary password and changes it with a Gmail address →
 * SPHIs create PHIs → PHIs do the same. Credentials are synthetic and kept only in e2e-real/.auth (gitignored).
 */
export default async function globalSetup() {
  const secrets = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'E2E-DATA.local.json'), 'utf8').replace(/^﻿/, ''));
  const ctx = await request.newContext({ baseURL: BACKEND });
  const health = await ctx.get('/health');
  if (health.status() !== 200) throw new Error('E2E backend on 5281 is not healthy');

  const runId = Date.now().toString(36);
  const login = async (identifier: string, password: string) => {
    const r = await ctx.post('/api/v1/auth/login', { data: { identifier, password } });
    if (r.status() !== 200) throw new Error(`login ${identifier}: ${r.status()} ${await r.text()}`);
    return (await r.json()).accessToken as string;
  };
  const activate = async (uid: string, temp: string, role: Account['role'], name: string, gmail: string): Promise<Account> => {
    const t = await login(uid, temp);
    const password = `E2e-${runId}-${role}-${uid}-pass`;
    const r = await ctx.post('/api/v1/auth/change-password', { headers: { Authorization: `Bearer ${t}` }, data: { currentPassword: temp, newPassword: password, email: gmail } });
    if (r.status() !== 200) throw new Error(`activate ${uid}: ${r.status()} ${await r.text()}`);
    return { uid, password, role, name };
  };
  const sa = await login(secrets.superAdminEmail, secrets.superAdminPassword);
  const createSphi = async (key: string, unit: string) => {
    const gmail = `e2e.${runId}.${key}@gmail.com`;
    const r = await ctx.post('/api/v1/accounts/sphi', { headers: { Authorization: `Bearer ${sa}` }, data: { fullName: `E2E SPHI ${key}`, email: gmail, organizationUnitCode: unit } });
    if (r.status() !== 201) throw new Error(`create SPHI: ${r.status()} ${await r.text()}`);
    const c = await r.json();
    return activate(c.publicUid, c.temporaryPassword, 'SPHI', `E2E SPHI ${key}`, gmail);
  };
  const createPhi = async (sphi: Account, key: string) => {
    const t = await login(sphi.uid, sphi.password);
    const r = await ctx.post('/api/v1/accounts/phi', { headers: { Authorization: `Bearer ${t}` }, data: { fullName: `E2E PHI ${key}`, email: null } });
    if (r.status() !== 201) throw new Error(`create PHI: ${r.status()} ${await r.text()}`);
    const c = await r.json();
    return activate(c.publicUid, c.temporaryPassword, 'PHI', `E2E PHI ${key}`, `e2e.${runId}.${key}@gmail.com`);
  };

  const unit = 'MOH-DEV-01', otherUnit = 'MOH-E2E-02';
  const sphi = await createSphi('sphi1', unit), sphi2 = await createSphi('sphi2', unit), sphiOther = await createSphi('sphio', otherUnit);
  const data: RunData = {
    runId, unit, otherUnit,
    sa: { uid: 'AG-000001', password: secrets.superAdminPassword, role: 'SA', name: 'Super Administrator' },
    sphi, sphi2, sphiOther,
    phi: await createPhi(sphi, 'phi1'), phi2: await createPhi(sphi, 'phi2'), phiOther: await createPhi(sphiOther, 'phio'),
    phiUi: await createPhi(sphi, 'phiui'),
  };
  mkdirSync(join(__dirname, '.auth'), { recursive: true });
  writeFileSync(RUN_FILE, JSON.stringify(data, null, 2));
  await ctx.dispose();

  // Synthetic media (test pattern), generated once: a 12 s MP4 (6 frames at 2 s) and a 640x360 JPEG.
  const ffmpeg = join(process.env.LOCALAPPDATA ?? '', 'Microsoft', 'WinGet', 'Packages', 'Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe', 'ffmpeg-9.0.2-full_build', 'bin', 'ffmpeg.exe');
  const video = join(MEDIA_DIR, 'e2e-12s.mp4'), image = join(MEDIA_DIR, 'e2e-image.jpg');
  if (!existsSync(video)) execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=25', '-t', '12', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', video]);
  if (!existsSync(image)) execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=640x360', '-frames:v', '1', image]);
}
