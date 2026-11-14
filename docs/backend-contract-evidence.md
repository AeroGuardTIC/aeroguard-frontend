# Backend contract evidence

Read-only inspection of the official backend checkout. No backend file was modified.

| Item | Value |
| --- | --- |
| Repository | `https://github.com/AeroGuardTIC/aeroguard-backend.git` (local checkout `D:\AeroGuardTIC\aeroguard-backend`) |
| Branch inspected | `feature/be6-dashboard-hardening` (local only, not on origin) |
| HEAD commit | `92217b5` "BE-4: derive job state from latest attempts" |
| Working tree | **Dirty**: BE-6 work in progress is uncommitted (`DashboardController`, `Business/Dashboard`, `AuthService.cs` edits). |
| Verification level | **Source-verified only.** No backend process was started and no request was sent; SQL Server was not available. |

Note: `D:\AeroGuard\backend` (a different repo) contains no controllers and is not the contract source.

## Source-verified endpoints used by the frontend (`/api/v1`)

| Area | Endpoints | Roles |
| --- | --- | --- |
| Auth | `POST auth/login`, `auth/refresh`, `auth/logout`, `auth/first-login`; `GET auth/me` | anonymous / any |
| Accounts | `POST accounts/sphi` (SA), `accounts/phi` (SPHI), `accounts/{uid}/promote-to-sphi` (SA); `GET accounts/{uid}` | see code |
| Missions | `GET/POST missions`, `GET/PATCH missions/{code}`, `POST missions/{code}/transitions`, `GET/POST missions/{code}/flights` | SPHI, PHI |
| Flights | `GET/PATCH flights/{code}`, `POST flights/{code}/transitions` | SPHI, PHI |
| Media | `POST flights/{code}/media` (multipart `file`), `GET flights/{code}/media`, `GET media/{id}`, `/content`, `/frames`, `GET frames/{id}/content`, `POST media/{id}/extract-frames` | SPHI, PHI |
| AI | `POST/GET flights/{code}/ai-jobs`, `GET ai-jobs/{id}`, `/detections`, `POST ai-jobs/{id}/retry-failed` | SPHI, PHI |
| Dashboard | `GET dashboard` (**uncommitted** at inspection) | SPHI, PHI |

Auth transport (from `AuthCookies`): refresh token = HttpOnly `__Secure-ag_rt` cookie (SameSite=Strict, path `/api/v1/auth`); CSRF double-submit cookie `__Secure-ag_csrf` echoed in `X-CSRF-Token` on refresh/logout. Access token is returned in the JSON body and held in memory only. Errors are RFC 7807 with an extension `code` (e.g. `LOGIN_INVALID`, `VERSION_CONFLICT`).
Limits: images JPEG/PNG up to 25,000,000 B; video MP4/MOV up to 2,000,000,000 B; password 15-128 chars; mission page sizes 20/50/100. AI detections currently carry `Provenance: Mock`.

## No backend endpoint (BLOCKED in real mode)

Human-review verdicts, mission sharing, reports/PDF, analytics, notifications, account directory/list/reset/disable, account audit, self-service recovery, SPHI Gmail activation, mission activity history.

## Not verified at runtime

Everything above. Cookies are `Secure`+`SameSite=Strict`, so the dev proxy (`npm run start:real`, `proxy.conf.json` -> `http://localhost:5181`) must be same-site; CORS is configured server-side.
