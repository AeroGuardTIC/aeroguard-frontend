# Visual QA: Angular vs approved references

Reference set: `D:\AeroGuard\frontend\UI&UX-Design` (45 PNGs, read-only, never committed). Screenshots come from a static development build with mock adapters, viewed in the in-app browser. Because the pane is small, desktop shots are emulated at 1280x800 and scaled; mobile/tablet geometry was also verified numerically (see below).

Status vocabulary: **COMPARED** (my screenshot was looked at against the reference, differences listed), **IMPLEMENTED, NOT COMPARED** (built from the reference, no side-by-side screenshot yet), **NOT INSPECTED** (reference image not opened), **HELD** (no active feature).

## Inventory: 45 references to route, component and status

| # | Reference | Route / component | Status |
| --- | --- | --- | --- |
| 1 | AeroGuard Drone Monitoring Login-1 | `/login` LoginPage | COMPARED (`login-v2-desktop-1280.jpg`) |
| 2 | 01_First_Login_Password_Setup | `/first-login` FirstLogin | IMPLEMENTED, NOT COMPARED after the status-bar change (older shot `first-login-desktop-1280.jpg`) |
| 3 | 03_Account_Recovery | `/recovery` Recovery (honest unavailable) | IMPLEMENTED, NOT COMPARED |
| 4 | 02_SPHI_Account_Activation | `/activate` Activate (mock only) | IMPLEMENTED, NOT COMPARED |
| 5 | 04_Verify_Gmail | `/verify-email` VerifyEmail (mock only) | NOT INSPECTED (built from the written spec) |
| 6 | 05_One_Time_Credential_Modal | `TempSecret` dialog (no route) | NOT INSPECTED; reference `02_SA_One_Time_Reset` viewed |
| 7 | 02_SA_One_Time_Reset | `/admin/accounts/:uid/reset` AccountReset | IMPLEMENTED, NOT COMPARED |
| 8 | 01_SA_Account_Status | `/admin/accounts/:uid/status` AccountStatusPage | COMPARED (`sa-account-status.jpg`, `sa-account-status-tablet-820.jpg`) |
| 9 | 03_SPHI_PHI_Security | `/sphi/phis/:uid/security` AccountStatusPage (SPHI mode) | IMPLEMENTED, NOT COMPARED |
| 10 | 04_SPHI_PHI_Management | `/sphi/phis` PhiDirectory | IMPLEMENTED, NOT COMPARED |
| 11 | 04_SPHI_Dispute_Resolution | `/sphi/work-center` WorkCenter (unavailable state) | NOT INSPECTED |
| 12 | Mosquito Risk Dashboard-2 | `/dashboard` Dashboard | COMPARED (`dashboard-phi.jpg`) |
| 13 | 01_Mission_Details | `/missions/:code` MissionDetail | COMPARED (`mission-detail-phi-v2.jpg`) |
| 14 | 04_PHI_Create_Mission | `/missions/new` MissionNew | IMPLEMENTED, NOT COMPARED |
| 15 | 02_Mission_Sharing | `/missions/:code/shares` MissionShares | IMPLEMENTED, NOT COMPARED |
| 16 | 05_PHI_Mission_Flights | `/missions/:code/flights` MissionFlights | IMPLEMENTED, NOT COMPARED |
| 17 | 04_Mission_Activity_Audit | `/missions/:code/activity` MissionActivity | IMPLEMENTED, NOT COMPARED (see differences) |
| 18 | 01_Image_Upload_Queue | `/flights/:code/upload` Upload | IMPLEMENTED, NOT COMPARED |
| 19 | Image Analysis Dashboard-3 | `/flights/:code/upload` (earlier concept of the same flow) | NOT COMPARED; superseded by 18 |
| 20 | 03_Manual_AI_Analysis | `/flights/:code/analysis` Analysis | IMPLEMENTED, NOT COMPARED |
| 21 | 02_AI_Job_Status | `/flights/:code/analysis` Analysis (job table, progress) | IMPLEMENTED, NOT COMPARED |
| 22 | AI Detection Results Dashboard-4 | `/flights/:code/analysis` detection list + overlays | IMPLEMENTED, NOT COMPARED |
| 23 | Human Review Dashboard-5 | `/flights/:code/review` Review | COMPARED (`review-multiframe-phi.jpg`) |
| 24 | 03_Review_Queue | `/flights/:code/review` Review | COMPARED (earlier shot, layout since reworked) |
| 25 | 03_Original_Annotated_Compare | Review "Compare side by side" mode | IMPLEMENTED, NOT COMPARED |
| 26 | 01_Inspection_Reports | `/reports` Reports | IMPLEMENTED, NOT COMPARED |
| 27 | 05_Report_Readiness | `/reports` Reports (readiness panel) | IMPLEMENTED, NOT COMPARED |
| 28 | 05_Report_Versions_Downloads | `/reports` versions table | NOT INSPECTED |
| 29 | 02_Mission_Analytics | `/analytics` Analytics | IMPLEMENTED, NOT COMPARED (no donut or filter bar) |
| 30 | 05_Profile_Security | `/profile` Profile | IMPLEMENTED, NOT COMPARED |
| 31 | 05_UI_Design_System | tokens in `styles.scss`, `ui.ts` | COMPARED (token values match) |
| 32-41 | ChatGPT Image Nov 12, 2026 x10 (`02_39_26`..`02_39_31`, `03_50_22`..`03_50_28`) | earlier concept sheets for the above screens | NOT INSPECTED |
| 42 | 01_Field_Inspection_Planned | none | HELD (no route, no actions) |
| 43 | 02_Corrective_Actions_Planned | none | HELD |
| 44 | 03_Reinspection_Planned | none | HELD |
| 45 | 04_Case_Closure_Planned | none | HELD |

Counts: 27 images opened and read; 18 not opened (4 HELD, 10 concept sheets, 4 others). Only 7 screens have screenshot comparisons. Nothing here may be called visually verified beyond those.

## Differences recorded on compared screens

- **Login**: hero photo is a crop of the approved image (not full-bleed with glowing swoosh curves); no field icons; the hero headline wraps differently; a dev hint badge appears only in mock builds.
- **Dashboard**: no donut "Breeding-Risk Summary" or "Recent Activity" or "Latest AI Detections" panels, because those need data the server does not supply (they would be invented numbers). Counts shown are server-supplied only.
- **Mission detail**: hero has less photographic background than the reference; the sample aerial image panel is intentionally omitted (it would be demo imagery presented as evidence).
- **Review**: frame images are a labelled synthetic placeholder in mock mode; real frames load through the authorized blob endpoint when integrated.
- **SA account status**: very close; reference shows a sample table of recent history, which lives on the audit page here.
- **Mission activity**: reference shows a sample "EXAMPLE" timeline; this build shows an honest unavailable state instead.

## Responsive evidence

| Check | Result |
| --- | --- |
| Phone 375px, 15 PHI screens | `scrollWidth == innerWidth` on all 15 (no horizontal overflow) after the grid `min-width` fix |
| Phone 375px, 6 SA screens | no overflow |
| Tablet 820px, SA screens | icon rail (76px) with accessible link names; two-column KPI grid; no overflow |
| Desktop 1280px | permanent 260px sidebar, topbar in one row |
| Screenshots | desktop and tablet saved here; the phone screenshot tool crops the right edge, so phone results are numeric, not pictorial |

## Contrast

Colour contrast is **not** machine-checked (axe under jsdom cannot compute it). Token pairs follow the blueprint's recalculated ratios (input edge 3.54:1 on white, primary text on soft 4.54:1); a real-browser contrast pass is still open.
