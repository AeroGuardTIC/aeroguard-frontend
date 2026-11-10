# AeroGuard frontend integration plan

This plan records frontend responsibilities for review. The approved Master Prompt v0.8 and API contracts define the final permissions, payloads, and workflow transitions.

## Service boundary

- Angular calls ASP.NET Core for authentication, authorized mission and flight data, evidence, detections, review actions, and reporting.
- ASP.NET Core validates identity, role, and record-level access. Angular route guards and visibility rules mirror those permissions for usability. The API enforces them.
- ASP.NET Core calls the private FastAPI/YOLO11 service and returns contract-defined results to Angular. Keep AI service addresses and service credentials on the server.

## Role-based views

| Role | Planned frontend view |
| --- | --- |
| Super Admin | Administration and oversight screens within approved permissions |
| SPHI | Supervisory views for the authorized scope |
| PHI | Mission and evidence views, human verification, and reporting actions within assigned scope |

## Evidence and review

1. Open the authorized mission, flight, and image record through ASP.NET Core. Render the evidence reference and provenance fields supplied by the API.
2. Show available YOLO11 results with labels, confidence, and bounding boxes according to the contract. Map box coordinates to the displayed image using the contract-defined coordinate convention and image dimensions.
3. Associate GPS evidence with the record identified by the API. Show coordinates and source details when supplied. Show GPS as unavailable when it is missing and keep image bounding boxes distinct from geographic coordinates.
4. Present AI detections as candidates for PHI verification. Display review state and allowed actions from the API. Submit the PHI decision and permitted notes through ASP.NET Core and show the confirmed result after saving.
5. Build reporting screens around authorized, reviewed records and their evidence links, according to the approved reporting rules.

## Contract checks before implementation

Confirm role and record access, detection status and errors, image and coordinate conventions, GPS provenance and missing-data handling, evidence access, review transitions, and reporting fields. Use synthetic fixtures to verify each contract and permission path.
