# Visual QA: Angular vs approved references

Reference set: `D:\AeroGuard\frontend\UI&UX-Design` (45 PNGs, read-only, not committed). Screenshots were taken from the dev server (mock adapters) in the in-app browser at 1280x800 unless noted.

## Compared so far

| Screen | Reference | Evidence | Result | Known differences |
| --- | --- | --- | --- | --- |
| Split-screen login | `AeroGuard Drone Monitoring Login-1.png` | `login-desktop-1280.jpg` (and 800px stacked layout checked live) | Close match: green hero with the real drone/mosquito/tyre photo (cropped from the approved image), white card, role tiles, green pill button | No top status bar (Phase 2 / v0.9 / date); no hexagon logo mark on the card; no decorative swoosh curves; hero headline wraps differently; field icons absent; hero photo is a crop, not a full-bleed background |
| First login setup | `01_First_Login_Password_Setup.png` | `first-login-desktop-1280.jpg` | Close match: same hero, eyebrow, requirements panel, full-width pill button | No 3-step progress tabs; no padlock badge; no show/hide eye icons; extra UserID and temporary-password fields (the real API needs them) |
| Account recovery | `03_Account_Recovery.png` | live check only, no screenshot saved | Layout reuses the shared hero | Deliberately has no form: the backend has no recovery endpoint, so the page states that honestly |
| Mission detail (SPHI shell) | `01_Mission_Details.png` (not yet inspected side by side) | `mission-detail-sphi-1280.jpg` | Functional check only: shell, banner, form and flights card render; NOT compared to the reference | Reference not yet viewed |
| Shell + dashboard | `03_Review_Queue.png`, `05_UI_Design_System.png` | earlier screenshot (not saved in repo) | Dark-green sidebar, white topbar, green hero banner, KPI cards | Sidebar uses text labels without icons; no search box or date in topbar; no sidebar background artwork |

## Not yet compared (implemented from the written spec, references not yet inspected side by side)

Mission list/detail/create, flight list, upload, gallery, AI analysis, human review (the Review Queue reference was viewed), reports, analytics, notifications, profile, SA accounts, SPHI PHI accounts, one-time credential modal, and the mobile drawer. They have not had a screenshot comparison and must not be called visually verified.

## Responsive checks done

Login stacked layout at about 800px (live). Desktop 1280px login and first-login. Tablet icon-rail and phone drawer for the shell are implemented in CSS but not yet screenshot-verified.
