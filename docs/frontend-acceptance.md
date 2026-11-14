# Frontend-only acceptance checklist

Status: **frontend-only milestone, NOT full-system completion.** Backend integration is DEFERRED by project sequence and has not been started. No backend file was started, modified or configured, and no live frontend-backend test was run.

Verification commands (run from `web/`):

```bash
npm run build                      # production build
npm run check:prod                 # production build + bundle scan (no mock code, demo credentials or browser storage)
npm test -- --watch=false          # 93 unit/component/accessibility/workflow tests
```

Not available (reported, not claimed): ESLint (no lint configuration), Playwright/Cypress browser E2E (not installed; "smoke" journeys are router-level component tests), real-browser colour-contrast audit.

| # | Criterion | Status | Evidence |
| --- | --- | --- | --- |
| 1 | All approved non-HELD screens implemented | VERIFIED FRONTEND IMPLEMENTED (some NOT visually compared) | route table in `app.routes.ts`; matrix in `docs/visual-qa/README.md` |
| 2 | Functional mock workflows | VERIFIED MOCK WORKFLOW | `workflows.spec.ts`: review, status change, sharing, reports, AI jobs, upload queue |
| 3 | Role-specific navigation and security | VERIFIED | `shell/shell.spec.ts`, guard tests in `app.spec.ts` |
| 4 | Desktop, tablet, mobile responsiveness | PARTIAL | numeric overflow checks on 21 screens at 375px, tablet rail verified; see visual QA doc |
| 5 | Visual QA against approved references | VISUAL QA PENDING | 7 of ~41 screens compared |
| 6 | Reusable Angular components | VERIFIED | `features/shared/ui.ts` (Icon, Hero, Kpi, Panel, ConfirmDialog, MockNote), `state.ts` |
| 7 | Unit/component/E2E tests | PARTIAL | 93 tests; no browser E2E runner |
| 8 | Production build | VERIFIED | `npm run build` passes (280 kB initial) |
| 9 | Production-bundle security check | VERIFIED | `npm run check:prod` passes |
| 10 | Reproducible evidence | VERIFIED | commands above; screenshots in `docs/visual-qa/` |
| 11 | Mock-only and deferred features documented | VERIFIED | tables below |
| 12 | Pushed to `feature/fe-foundation` | VERIFIED | see Git log |
| 13 | HELD features inactive | VERIFIED | only `/held` information page; no routes/actions/API calls |

## Mock-only (dev builds only, labelled MOCK DATA)

Account directory/status/reset, mission sharing, human-review decisions, reports and report download (text placeholder), analytics, notifications, account audit, SPHI activation, email verification, all frame previews and AI detections (synthetic, provenance Mock).

## BACKEND INTEGRATION DEFERRED (real mode shows a deferred message, never fake data)

The same list as above. Real mode also has no recovery endpoint, no password-change endpoint, no mission audit (held), no dispute/work-center queue.

## HELD / OUT OF SCOPE

Field inspection, corrective actions, reinspection, case closure, farming AI, paddy monitoring.

## Known limitations

- Review screen is multi-frame but its frame images are placeholders in mock mode.
- Mock sharing grants nothing; mock review verdicts live in tab memory only.
- Per-file upload progress is indeterminate (no byte progress).
- jsdom accessibility scan excludes colour contrast.
