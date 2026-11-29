import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MEDIA_DIR, activeFlight, api, run, token, uiLogin } from './fixtures';

/**
 * The main workflow end to end on a still image (handover acceptance: upload → inference → human review → report):
 * upload → AI (MOCK) → Human Review → flight Reviewed (system-derived) → flight Completed → DRAFT PDF → mission Completed.
 * C-04 4.3 (Abi, 27 Nov): MOCK output is DRAFT only, so this run checks that FINAL stays locked; FINAL needs non-MOCK AI.
 */
test('PHI takes an image from upload to a DRAFT inspection report (FINAL locked for MOCK) and a completed mission', async ({ page }) => {
  test.setTimeout(180_000);
  const r = run();
  // Mission + flight through the API (the UI path is covered by the video journey); the UI sign-in below ends this session.
  const { mission, flight } = await activeFlight(await api(), await token(await api(), r.phiUi), 'E2E image journey');

  await uiLogin(page, r.phiUi);
  await page.goto(`/flights/${flight.code}/upload`);
  await page.locator('input[type=file]').setInputFiles(join(MEDIA_DIR, 'e2e-image.jpg'));
  await page.getByRole('button', { name: /Upload 1 file/ }).click();
  await expect(page.locator('td .pill').first()).toHaveText('DONE');

  await page.goto(`/flights/${flight.code}/analysis`);
  await page.getByRole('button', { name: 'Run AI' }).click();
  await expect(page.getByText('Analysis requested.')).toBeVisible();

  // The worker is asynchronous: reload the review page until the image's findings are in the queue.
  await page.goto(`/flights/${flight.code}/review`);
  await expect(async () => {
    await page.reload();
    await expect(page.locator('.film .th')).toHaveCount(1, { timeout: 3_000 });
  }).toPass({ timeout: 60_000 });
  const card = page.locator('.film .th').first();
  await expect(card).toHaveAttribute('aria-label', /, e2e-image\.jpg, /); // the frame name moved from a title to the card's tooltip (24 Nov)
  await expect(card.locator('.pill')).toHaveText('PENDING');
  await expect(page.getByText('SYNTHETIC DEMONSTRATION · MOCK')).toBeVisible();

  for (const g of await page.locator('fieldset').all()) await g.getByLabel('Correct detection').check();
  await page.getByRole('button', { name: 'Save review' }).click();
  await expect(page.getByText('Review saved.')).toBeVisible();
  await expect(card.locator('.pill')).toHaveText('REVIEWED');
  await page.reload(); // server truth, not tab memory
  await expect(page.locator('.film .th').first().locator('.pill')).toHaveText('REVIEWED', { timeout: 30_000 });

  // OPS-G19: the server derived Reviewed from the evidence; completing the flight stays a manual step.
  await page.goto(`/missions/${mission.code}/flights`);
  await expect(page.getByRole('cell', { name: 'Reviewed' })).toBeVisible();
  await page.getByRole('button', { name: 'Mark flight completed' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Complete flight' }).click();
  await expect(page.getByText(`Flight ${flight.code} completed.`)).toBeVisible();

  // Inspection report: every finding is reviewed, but the server keeps FINAL locked because the AI output is MOCK.
  await page.goto('/reports');
  await page.locator('#ms').selectOption(mission.code);
  await expect(page.getByText('FINAL is not ready.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Generate FINAL report/ })).toBeDisabled();
  await page.getByRole('button', { name: /Generate DRAFT report/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Generate' }).click();
  await expect(page.getByText(`DRAFT ${mission.code}-R01 created.`)).toBeVisible({ timeout: 60_000 });
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: /Download PDF/ }).first().click();
  const file = await dl;
  expect(file.suggestedFilename()).toBe(`AeroGuard-${mission.code}-R01.pdf`);
  expect(readFileSync((await file.path())!).subarray(0, 4).toString('ascii')).toBe('%PDF');

  // Every flight is Completed, so the mission can now be completed.
  await page.goto(`/missions/${mission.code}`);
  await page.getByRole('button', { name: 'Mark mission completed' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByText('State updated.')).toBeVisible();
});
