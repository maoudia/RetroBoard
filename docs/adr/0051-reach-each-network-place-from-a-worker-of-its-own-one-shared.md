---
status: accepted
date: 2026-12-11
decision-makers: Moncef Aoudia
---

# Reach each network place from a worker of its own, one shared worker for typed-in servers

## Context and Problem Statement

Change `user-drive-storage`, groups 4 to 9, adds six places for the vault beyond a folder and OneDrive (ADR-0039): GitHub, Google Drive, Dropbox, WebDAV, S3-compatible and a generic HTTP profile. The page's Content Security Policy must not widen. Where does each network adapter run, what may it reach, and how do the three services with their own rules (a Git history, two redirect sign-ins) fit the engine?

## Decision Drivers

* No third-party origin in the page policy, no server of ours, no secret in a static site.
* Least privilege: each worker reaches only what it must, and a credential only the place it was entered for.
* The engine and the vault format stay the same for every target.

## Considered Options

* One worker per service, one shared `net` worker for typed-in servers
* One worker for every provider with the union of their origins
* The adapters in the page, with `connect-src https:` in the page policy

## Decision Outcome

Chosen option: "One worker per service, one shared `net` worker for typed-in servers", because a service's origins stay with its own script and only the adapters for addresses nobody can know in advance get a broad policy.

* `/sync/github.js`, `/sync/gdrive.js`, `/sync/dropbox.js` and `/sync/onedrive.js` name their service's hosts only. `/sync/net.js` (WebDAV, S3, HTTP) has `default-src 'none'; connect-src https:`.
* **Exposure of `net`.** It can reach any HTTPS origin. It receives no key and no plaintext, only sealed objects, hashed paths and the credentials of the one connection; every address is built from the one the person typed (tested), so a credential is sent nowhere else. A script injected in the page could start it, as it could start any same-origin worker: the defence stays the strict `script-src`.
* **GitHub** writes through the Git Data API: blobs per object, one commit per sync pass (`SyncTargetPort.flush`), a forward-only branch update. The engine forgets a pass whose commit is refused. A fine-grained token typed by the person is the only browser-safe sign-in (the device flow has no CORS, the web flow needs a secret).
* **Dropbox** uses PKCE with a refresh token and no secret. **Google Drive** can only use the implicit redirect (an hour-long token, no refresh): go, hidden until a deployment sets a client id, to be dropped if a real sign-in refuses it.
* Preconditions are probed at connect for WebDAV and S3, whose servers differ; without them the engine merges on the next pass, as on a synced folder.

### Consequences

* Good, because the page policy is unchanged and a person who connects nothing loads none of these scripts.
* Good, because a new target is an adapter, a fake and the contract suite.
* Bad, because `net` can reach any HTTPS origin.
* Bad, because the fakes and the real servers tested locally (`rclone`) do not prove the accounts of GitHub, Dropbox and Google: those checks are the owner's.

## More Information

* ADR-0039 (the vault and the worker policy table), ADR-0033.
* `docs/storage-*.md`, `apps/web/test/remote-targets.test.ts`, `apps/web/test/remote-live.test.ts`.
* Revisit when Google offers a browser flow with refresh and no secret, or if WebDAV or S3 containers can run in CI.
