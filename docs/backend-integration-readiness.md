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

## Newly mock-only screens added during final QA (all need endpoints that do not exist yet)

Dispute resolution (SPHI work center), SPHI account actions, mission-activity timeline, report readiness criteria and PDF, analytics, dashboard risk summary and recent activity. In real mode each shows BACKEND INTEGRATION DEFERRED. Each corresponding mock method in `src/app/mock/mock-data.ts` is the contract sketch to replace.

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
| Human review verdicts, disputes | missing | needs review and dispute endpoints (versioned, per detection) |
| Reports/PDF, analytics | missing | needs endpoints |
| Notifications | missing | needs an endpoint that applies audience, recipient and mission-level scoping SERVER-side (Super Admin: account/security only); the frontend filters defensively but is not the authority; per-user read state |
| Recovery, SPHI activation, email verification, password change | missing | needs contracts |
| Mission activity audit | held | held until released |

## Integration tests to add then

Login/refresh/logout against the real API; 401 to refresh to retry; 403/404 handling per role; upload of a real JPEG/PNG/MP4 within and over limits; AI job lifecycle; role boundaries (SA sees no mission data); production build served behind the real origin with no mock fallback.

## Production-safety checks to keep green during integration

- `npm run check:prod` (bundle scan, branding) must keep passing; it fails if mock code, demo credentials or `demo/` assets ship.
- `src/app/core/adapters.prod.ts` must stay mock-free; real mode must never fall back to mock data.
- Frame previews call `GET frames/{id}/content` with the bearer token and fall back to a placeholder; verify against real images.
- Re-run `npm run e2e` (mock mode) after each adapter change; add real-backend E2E only in the integration phase.
