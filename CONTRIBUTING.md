# Contributing to the AeroGuard frontend

1. Start from the latest `main`. Create a focused branch such as `docs/frontend-integration`, `feature/phi-review`, or `fix/evidence-display`.
2. Link the related issue or approved decision when available. Coordinate any change to a shared contract with the backend and AI service teams before relying on it.
3. Open a pull request into `main`. Describe the change, impacted roles and workflows, related contracts, and verification results.
4. Ask someone other than the author to review. Resolve feedback, complete the relevant checks, and obtain Abi's approval before merging.
5. Use the pull request to merge routine changes. The team follows this review policy on GitHub Free.

## Review checks

- Verify documentation paths and links. For application changes, include the relevant test evidence.
- Verify role and access assumptions against the approved Master Prompt v0.8 and API contracts.
- Use synthetic imagery, coordinates, and user data in examples and fixtures. Keep real field evidence, private PHI records, credentials, and confidential documents out of Git.
