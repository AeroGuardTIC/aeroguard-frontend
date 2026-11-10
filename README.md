# AeroGuard Frontend

This repository is for the planned Angular frontend of AeroGuard, an AI-assisted system for detecting potential mosquito breeding-risk environments from post-flight drone imagery. Authorized Public Health Inspectors (PHIs) review AI detections before evidence-based reporting.

## Planned scope

- Role-based views for Super Admin, Supervising Public Health Inspector (SPHI), and PHI, subject to approved permissions.
- Mission, flight, and image workflows with detection overlays and GPS evidence when available.
- Human review and reporting through the ASP.NET Core API. YOLO11 results support the reviewer's judgment.
- Scope is limited to mosquito breeding-risk detection. Farming AI and farmer dashboards are outside the project scope.

## Architecture

Angular communicates with the ASP.NET Core backend. The backend controls access, stores and serves authorized evidence, and integrates with the private Python FastAPI and YOLO11 service. The frontend renders the results and submits review actions through the backend.

The approved Master Prompt v0.8 and API contracts govern implementation. See the [project documentation repository](https://github.com/AeroGuardTIC/aeroguard-project) and the [frontend integration plan](docs/frontend-integration.md).

## Repository status

This is the documentation preparation stage. Angular source, build scripts, and dependencies will be added during application initialization. See [Contributing](CONTRIBUTING.md) and the [Angular ignore review](docs/angular-gitignore-review.md).
