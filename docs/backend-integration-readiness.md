# Backend integration readiness checklist (for the LATER integration phase)

Do not start until the backend team confirms completion and integration may begin. Source evidence so far is in `backend-contract-evidence.md` (source-verified only, no runtime test).

## Preconditions

- [ ] Backend completion and verification confirmed in the backend workflow, with a named branch and commit.
- [ ] OpenAPI or contract document for every endpoint below, replacing source reading.
- [ ] Decide refresh transport (cookie vs JSON) and confirm the CSRF double-submit contract (`__Secure-ag_csrf` / `X-CSRF-Token`).
- [ ] Same-site development topology (the refresh cookie is `Secure`, `SameSite=Strict`): dev proxy (`npm run start:real`) or shared origin; CORS origins configured server-side.

## Switch-over steps

1. Run `npm run start:real` (no mock adapters, no demo hint) against the confirmed backend.
2. Replace each `blocked()` method in `core/data.api.ts` (`HttpDataApi`) and `HttpAuthApi.activateSphi/verifyEmail` with the confirmed endpoint, then delete the matching real-mode "deferred" wording.
3. Keep mock adapters in `src/app/mock/` for development only; `adapters.prod.ts` must stay mock-free.

## Endpoint status

| Frontend feature | Backend status at inspection | Integration task |
| --- | --- | --- |
| Login, refresh, logout, first-login | exists (BE-1) | runtime-test cookies, CSRF, `LOGIN_INVALID`, rate limit |
| Accounts: create SPHI/PHI, promote | exists | runtime-test; confirm one-time secret handling |
| Account directory/list, status, reset, audit | missing | needs endpoints |
| Missions, flights | exists (BE-2) | runtime-test list paging (20/50/100), `expectedVersion` 409, idempotency keys |
| Mission sharing | missing | needs endpoints and grant model |
| Media upload, frames, content | exists (BE-3) | runtime-test multipart limits, duplicate handling, blob previews |
| AI jobs, detections | exists (BE-4) | runtime-test selection modes; confirm Mock vs Real provenance |
| Dashboard | uncommitted (BE-6) | re-verify after commit |
| Human review verdicts | missing | needs review endpoints (versioned, per detection) |
| Reports/PDF, analytics, notifications | missing | needs endpoints |
| Recovery, SPHI activation, email verification, password change | missing | needs contracts |
| Mission activity audit | held | held until released |

## Integration tests to add then

Login/refresh/logout against the real API; 401 to refresh to retry; 403/404 handling per role; upload of a real JPEG/PNG/MP4 within and over limits; AI job lifecycle; role boundaries (SA sees no mission data); production build served behind the real origin with no mock fallback.
