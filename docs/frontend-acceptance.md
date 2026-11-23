# Frontend-only acceptance report

Scope: the Angular frontend running on development mock adapters. **This is not full-system completion or production readiness.** Backend integration is DEFERRED by project sequence; the backend was never started, modified or contacted.

## Commands and results

Run from `web/`. Exit codes were read from the commands themselves or from log files, never from a piped command.

| Check | Command | Result |
| --- | --- | --- |
| Production build | `npm run build` (inside `check:prod`) | PASS (about 281 kB initial) |
| Unit/component/axe(jsdom)/workflow tests | `npm test -- --watch=false` | **108 passed, 0 failed** |
| Production bundle security | `node scripts-check-prod.mjs` | PASS: no mock adapters, demo credentials, browser storage or `demo/` assets in `dist` |
| Branding | `node scripts-check-brand.mjs` | PASS (105 files): no "Phase 2" or "AeroguardWeb" in sources or bundle |
| Browser E2E (real Chrome, mock mode) | `npm run e2e` | **33 passed, 0 failed, 0 skipped, exit 0** (4.2 min) |
| Responsive/axe sweep (part of E2E) | `e2e/a11y-responsive.spec.ts` | 32 screens x 1440/820/375px: 0 axe violations incl. contrast, 0 overflow |

E2E counts: 5 notification RBAC tests + 22 workflow tests (authentication, branding, role boundaries, held routes, Super Admin, SPHI, mission create/edit/search/sharing, upload validation/cancel/retry/failure, AI selection, multi-frame review, reports, notifications, dispute resolution, mobile drawer) + 3 viewport sweeps + keyboard + touch targets + demonstration frames + credential modal.

Not available: ESLint (no lint configuration exists; none was added), a screen-reader run, and automated testing against any real backend.

## Acceptance criteria

| Criterion | Status |
| --- | --- |
| All approved non-HELD screens implemented | VERIFIED FRONTEND IMPLEMENTED (route table in `app.routes.ts`) |
| Mock workflows work and are labelled | VERIFIED MOCK WORKFLOW (unit + E2E) |
| Role-aware navigation and route guards | VERIFIED (Super Admin account-only; PHI cannot reach SA/SPHI pages; E2E + unit) |
| Official branding is AeroGuard only | VERIFIED (check:brand + E2E) |
| Visual QA against approved references | VISUAL QA VERIFIED for 22 screens (see `visual-qa/README.md`); remaining differences documented and accepted; Original/Annotated compare mode implemented but not screenshot-compared |
| Responsive (desktop/tablet/mobile) | VERIFIED in real Chrome |
| Accessibility | VERIFIED by axe in real Chrome incl. contrast, keyboard and touch-target checks; no screen-reader testing |
| Production mock isolation | VERIFIED (bundle scan; adapters.prod.ts replaces adapters.ts; demo assets only in development builds) |
| Tokens in memory only | VERIFIED (no localStorage/sessionStorage; bundle scan) |
| HELD workflows inactive | VERIFIED / HELD (no routes, nav or API calls) |
| Browser E2E | VERIFIED (28/28) |
| Backend integration | BACKEND INTEGRATION DEFERRED |

## Notification RBAC (defect found in manual QA, fixed)

Defect: as Super Admin the Notifications page showed mission, AI-job and review notifications, and their Open links led to Access Denied. Root causes: one global role-agnostic mock list, a single static link per item (one pointed at a non-existent route), badge and page loading separately, and global read state.

Fix: notifications carry category, audience, optional recipients and mission; a shared NotificationsService feeds the page, badge and bell; role categories (Super Admin: account and security only), recipient and mission-level checks are applied by the mock and re-applied defensively by the service; links are per role and Open is replaced by "Not available for your role" when the role cannot open the target; per-user read state; state clears on user change. Route guards and the Access Denied page are unchanged.

Regression coverage: 9 unit tests (`src/app/notifications.spec.ts`) and 5 browser tests (`e2e/notifications.spec.ts`), plus `check:prod` now fails if notification fixtures reach production.

| Scenario | Result |
| --- | --- |
| Manual: Super Admin sees only account/security notifications, no mission/AI/review items, Open on the PHI-0003 notification goes to `/admin/accounts/PHI-0003/status`, no Access Denied, mock data labelled | **PASS (manual, reported by the frontend owner)** |
| Automated screenshots of the same flow | `visual-qa/shots/notifications-sa-desktop.jpg`, `visual-qa/shots/notifications-sa-open-account-status-desktop.jpg` |
| SA / SPHI / PHI scope, mission-level scope, Open never leads to Access Denied, badge = list = chip, unauthorized URLs still blocked, no state leak on user switch | PASS (unit + E2E) |

Note: an automated fresh session shows 3 unread; the manual run showed 3 total, 0 unread because the items had already been read.

## Mock-only features (development builds, labelled MOCK DATA / SYNTHETIC DEMONSTRATION)

Account directory, status change, reset and credential dialog; SPHI activation and email verification; mission sharing; review decisions; dispute resolution; reports and downloads (text files, never PDFs); analytics; notifications; account audit; mission-activity sample timeline; dashboard donut and activity; all frame images (four watermarked synthetic frames) and AI detections (provenance Mock).
Real mode (`npm run build` / `start:real`) shows "BACKEND INTEGRATION DEFERRED" for each, never fake data, and never falls back to mock.

## Security notes

Access token held in memory; refresh via HttpOnly cookie with CSRF double-submit header (per backend source); mock accounts exist only in `src/app/mock/` and are excluded from production; all user content rendered as text (XSS test); open-redirect guard on return URLs; the one-time credential is masked by default and never stored.

## Known limitations

- Review frame images are synthetic drawings; real frames load through an authenticated blob request that has not been run against a backend.
- Per-file upload progress is indeterminate.
- Mock review/dispute/sharing results live in tab memory only and are lost on reload.
- Fifteen reference differences remain (listed in the visual QA doc).
- Dev-server hot reload (`ng serve`) was unstable in the review environment; E2E uses a static build.
- Source-verified backend contract only (`backend-contract-evidence.md`); never run.

## Git history of this branch (feature/fe-foundation)

7b81892 foundation · afc5bc5 contract adapters · 3948703 auth screens · ebd05be mission/media/AI screens · a7cb02d SA/SPHI screens · bc316dd shell and auth · c5ad835 tests · 90c4f4b responsive fixes · f0b1a28 axe tests · 4db7c87 docs · ee7382a branding · f834894 Playwright E2E, followed by the final QA commits recorded in the delivery report.
