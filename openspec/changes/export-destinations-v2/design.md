# Design

## Decisions
- Encryption of exported files reuses the crypto package with a user passphrase (AES-GCM, PBKDF2 or Argon2 per ADR on keys); the file header states the format version.
- No OAuth and no push: the repository destination gives a file and the git commands that commit it. A direct API push was not pursued: it needs third-party origins in the CSP `connect-src`, which only a maintainer's explicit request may add.
- SQLite: a small pure TypeScript writer of the SQLite file format instead of sql.js. WebAssembly would have needed `'wasm-unsafe-eval'` in the CSP and about 1 MB of code, against the strict CSP and the bundle budget. Schema versioned in `user_version`, documented in `docs/export-sqlite.md`.
- Sealed files: a JSON envelope (`retroboard-sealed`, version 1) with the Argon2id parameters, salt and AES-256-GCM data; the name and media type are authenticated. Opened in Profile, My data.
- Doors (change export-consolidation): SQLite, repository, backup and the passphrase are in Export; the settings file is in My data.
