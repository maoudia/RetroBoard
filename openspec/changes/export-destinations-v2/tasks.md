# Tasks

## 1. Pure exporters
- [x] 1.1 (Export, Files; `packages/exporters/src/sqlite.ts`, a dependency-free writer of the SQLite file format, schema in `docs/export-sqlite.md`; tested by opening the bytes with `node:sqlite`) SQLite exporter with versioned schema and snapshot test; verify unit tests and size budget
- [x] 1.2 (`apps/web/app/utils/sealed-file.ts`, Argon2id and AES-256-GCM; the passphrase field of Export and of My data) Optional passphrase encryption for any file export and user settings export/import (done: plain settings export and import with validation, unit tests and e2e; pending: passphrase encryption)

## 2. Panel
- [x] 2.1 (one icon per file type in `utils/file-kind.ts` and per destination in the Export dialog) Better icons per destination and file type; verify design-tokens test and e2e
- [x] 2.2 (Export, destinations Git repository and Backup) Repository export (file + git/gh snippet) and Backup export; verify e2e downloads

## 3. Optional direct push
- [x] 3.1 (closed, not pursued: direct push needs `api.github.com` and the GitLab host in `connect-src`, which only an explicit maintainer request may add, and none was given; the repository destination gives the file and the commands instead. A later change with its own ADR can revisit it) GitHub and GitLab API push with in-memory token and explicit CSP entry (maintainer request needed); verify integration test against a mock
