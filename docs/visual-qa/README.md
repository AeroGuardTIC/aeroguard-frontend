# Visual QA: Angular vs approved references

Reference set: `D:\AeroGuard\frontend\UI&UX-Design` (45 PNGs, read-only, never committed or modified). All 45 images and the README were opened.
Evidence: real Chrome screenshots at 1440px (desktop), 820px (tablet) and 375px (mobile) for 32 screens, in `shots/`; side-by-side reference|screenshot images in `compare/` (left = approved reference, right = Angular). All screenshots come from the mock-mode development build and show synthetic data labelled MOCK.

Status vocabulary: **COMPARED** (updated screenshot directly viewed beside its reference), **IMPLEMENTED, NOT COMPARED**, **CONCEPT-ONLY** (variant sheet, not a requirement), **HELD** (design kept for traceability, no routes/actions).

Branding rule: the product is **AeroGuard**. The references contain "Phase 2" in their sidebars and headers; that text is intentionally NOT reproduced (enforced by `npm run check:brand`).

## Operational references (30) mapped to routes

| Reference | Route / component | Screenshot | Status |
| --- | --- | --- | --- |
| AeroGuard Drone Monitoring Login-1 | `/login` LoginPage | `shots/login-*` | COMPARED |
| 01_First_Login_Password_Setup | `/first-login` | `shots/first-login-*` | COMPARED (latest build) |
| 03_Account_Recovery | `/recovery` | `shots/recovery-*` | COMPARED (before step-position fix; same shared layout as first-login, rechecked there) |
| 02_SPHI_Account_Activation | `/activate` | `shots/activate-*` | COMPARED (same note) |
| 04_Verify_Gmail | `/verify-email` | `shots/verify-email-*` | COMPARED (same note) |
| 01_SA_Account_Status | `/admin/accounts/:uid/status` | `shots/sa-status-*` | COMPARED |
| 02_SA_One_Time_Reset (+ 05_One_Time_Credential_Modal) | `/admin/accounts/:uid/reset` + TempSecret dialog | `shots/sa-reset-modal-desktop.jpg` | COMPARED (modal) |
| 04_SPHI_PHI_Management | `/sphi/phis` | `shots/sphi-phis-*` | COMPARED |
| 03_SPHI_PHI_Security | `/sphi/phis/:uid/security` | `shots/sphi-security-*` | COMPARED |
| 04_SPHI_Dispute_Resolution | `/sphi/work-center` | `shots/sphi-work-center-*` | COMPARED |
| AeroGuard Mosquito Risk Dashboard-2 | `/dashboard` | `shots/phi-dashboard-*` | COMPARED |
| 01_Mission_Details | `/missions/:code` | `shots/mission-detail-*` | COMPARED |
| 04_PHI_Create_Mission | `/missions/new` | `shots/mission-new-*` | COMPARED |
| 02_Mission_Sharing | `/missions/:code/shares` | `shots/mission-shares-*` | COMPARED |
| 05_PHI_Mission_Flights | `/missions/:code/flights` | `shots/mission-flights-*` | COMPARED (latest) |
| 04_Mission_Activity_Audit | `/missions/:code/activity` | `shots/mission-activity-*` | COMPARED (latest) |
| 01_Image_Upload_Queue + Image Analysis Dashboard-3 | `/flights/:code/upload` | `shots/upload-*` | COMPARED (Upload Queue) |
| 03_Manual_AI_Analysis + 02_AI_Job_Status + AI Detection Results Dashboard-4 | `/flights/:code/analysis` | `shots/analysis-*` | COMPARED (Manual AI Analysis); Job Status and Detection Results covered by the jobs table and detections panel, not separately compared |
| AeroGuard Human Review Dashboard-5 + 03_Review_Queue | `/flights/:code/review` | `shots/review-*` | COMPARED |
| 03_Original_Annotated_Compare | review "Compare side by side" mode | not captured | IMPLEMENTED, NOT COMPARED (E2E-tested) |
| 01_Inspection_Reports + 05_Report_Readiness + 05_Report_Versions_Downloads | `/reports` | `shots/reports-*` | COMPARED (Inspection Reports); readiness and versions are panels on the same page |
| 02_Mission_Analytics | `/analytics` | `shots/analytics-*` | COMPARED (latest) |
| 05_Profile_Security | `/profile` | `shots/profile-*` | COMPARED |
| 05_UI_Design_System | tokens in `styles.scss`, `features/shared/ui.ts` | n/a | COMPARED (token values match) |

22 side-by-side comparisons were made (login through profile above). Notifications and the account directory/SPHI-management/audit pages have no dedicated reference in this set (the concept sheets cover them) and were built from the blueprint.

## Notifications (no dedicated reference)

Notifications were built from the blueprint. Evidence of the role-scoped behaviour: `shots/notifications-sa-desktop.jpg` (Super Admin: three account/security items, mock data labelled) and `shots/notifications-sa-open-account-status-desktop.jpg` (Open lands on the Account Status page). Cosmetic note: the Open links use the default link colour and are not yet themed.

## HELD references (4): inventoried, NOT active requirements

01_Field_Inspection_Planned, 02_Corrective_Actions_Planned, 03_Reinspection_Planned, 04_Case_Closure_Planned. No routes, navigation, actions or API calls exist; `/held` lists them as "Planned, not enabled". Verified by E2E ("held workflows have no routes or actions").

## Concept-only sheets (10 "ChatGPT Image Nov 12, 2026"): not requirements

Earlier concept variants of the missions list, flight details, evidence gallery, SPHI dashboard and SA account/directory/groups/transfers screens. They show invented telemetry (altitude, wind, coordinates), "SPHI Admin" labels and Groups/Transfers screens that are outside the approved functional scope. They informed visuals only (hero imagery, donut/activity panels); no functionality was derived from them.

## Differences fixed during this QA

Hero drone imagery made visible; login field icons; auth step indicators moved above the form and spaced clear of the hexagon badge; Reports auto-selects a mission and the dropdown reflects it; upload "Mission, flight & capture context" panel with working Validate; review workflow and report-generation panels; dashboard donut and recent-activity panels (mock: labelled SYNTHETIC DEMONSTRATION; real: honest empty state); SA reset KPI row; SPHI "Authorized account actions" panel; mission-activity labelled sample timeline (mock only); analytics "Evidence interpretation" panel; flights context preselects the first flight; one-time credential modal redesigned (masked by default, reveal, handover checklist).

## Differences remaining (accepted, with reason)

- Login/auth: no card glow or decorative swoosh curves; generic drone mark in the logo; hero is a photo crop; feature tiles lack icons.
- Dashboard: no "Latest AI Detections" thumbnails; KPI set differs (only server-supplied counts are shown, no invented percentages).
- Mission create: no category or GPS reference fields (the backend has none); no sample preview image (would be demo imagery).
- Upload: mission/flight are read-only context, not selects; no capture-source dropdown (no backend field); "up to 100 files" is not shown (backend has no such limit).
- AI analysis: records are chosen with a checklist, not image tiles.
- Review: workflow and report panels sit below the first screen; no "Save as Draft" (nothing is persisted anywhere).
- Analytics: no filter bar or donut; bars and a table instead.
- Reports: sample PDF preview is a concept panel; downloads are marked MOCK text files.
- Sidebar: no sub-menus or "Settings / Help" entries (not in approved scope).

## Responsive and accessibility evidence (real Chrome)

`e2e/a11y-responsive.spec.ts`: for each of 32 screens at 1440, 820 and 375px: axe-core with colour contrast enabled (serious, critical and moderate must be zero) and no horizontal overflow. All three viewport sweeps pass. Also: keyboard (skip link, visible 2px focus ring, dialog opens by keyboard and closes with Escape), touch targets at least 36px tall on mobile, frames render and are labelled synthetic with GPS uncertainty, credential modal masked by default. One mobile run once failed because a login wait (5s) timed out under heavy machine load; the same sweep passes alone, and the wait now allows 20s.

Defects found by this QA and fixed: sidebar section-label contrast, detection-label contrast (4.3:1 to above 4.5:1), unnamed user-menu button on mobile, non-focusable scrollable tables, development notice outside a landmark, 37px horizontal overflow on mobile auth pages, wide tables forcing 675px layouts, frame preview re-fetch loop.
