# Angular ignore review

The existing root `.gitignore` covers dependencies, build output, Angular cache, coverage, TypeScript build metadata, logs, and a root `.env` file. Its contents are preserved in this preparation.

## Proposed changes for Angular initialization

| Existing rule or gap | Proposed change | Reason |
| --- | --- | --- |
| `/package-lock.json` and `/yarn.lock` are ignored | Once the team selects a package manager, remove the ignore rule for its lockfile and track that lockfile | Reproducible local and CI installs |
| Only the root `.env` is ignored | Keep `/.env`, add `/.env.*`, and add `!/.env.example` if the team needs a checked-in example with placeholders | Covers local variants without excluding a safe template |
| Both `/.angular/` and `.angular/` are listed | Remove the redundant root-only rule and retain `.angular/` | Keeps cache coverage |
| Legacy `/.angular-cli.json` rule | Remove it after the scaffold confirms the configuration layout. Track the generated `angular.json` | Keeps shared workspace configuration in version control |

Angular bundle configuration is visible to browser users. Keep service credentials and other secrets in the backend or the approved secret store. Use only public configuration values in the frontend.
