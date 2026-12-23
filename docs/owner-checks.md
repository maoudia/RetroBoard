# Owner checks

Manual checks only the owner can run. They were moved out of their OpenSpec changes so that the changes could be
archived and the work-in-progress count (`pnpm wip`) stays honest. They are **moved, not completed**: nothing here is
ticked until the owner has run the check. Tick a box in the pull request that records the result, and comment on the epic.

Linked from the [roadmap](roadmap.md) (R1 and R2).

## R1

- [ ] `reliable-board-sync` 4.3: Owner field re-test on real devices (different networks, one phone on mobile data); verify owner sign-off comment on the epic issue.
  Epic: [#169](https://github.com/maoudia/RetroBoard/issues/169). Archived change: `openspec/changes/archive/2026-11-12-reliable-board-sync/`.
- [ ] `stabilise-main` 6: **Pending legal check, not done.** Trademark search for "RetroBoard" at INPI and EUIPO (classes 9 and 42); note the result in the issue. If the name is taken, pick a fallback name: a rename touches three places listed in [`docs/brand.md`](brand.md) ("Renaming") and `pnpm brand:render` regenerates the images. An agent cannot run this check; the brand identity ships with the working name until it is done.
  Epic: [#443](https://github.com/maoudia/RetroBoard/issues/443). Task issue: [#449](https://github.com/maoudia/RetroBoard/issues/449).

## R2

- [ ] `p2p-presence-and-cursors` 4.2: Production check of link success rates behind corporate networks (manual, documented in docs/capacity.md).
  Epic: [#35](https://github.com/maoudia/RetroBoard/issues/35). Archived change: `openspec/changes/archive/2026-11-12-p2p-presence-and-cursors/`.
- [ ] `webmcp-browser-agents` 4.1: Origin trial token served as a Worker response header when configured (env var), documented in docs/webmcp.md with a manual test in Chrome; implemented (tokens in wrangler vars, header served, unit tested, docs/webmcp.md), pending the owner manual test in Chrome and sign-off.
  Epic: [#105](https://github.com/maoudia/RetroBoard/issues/105). Archived change: `openspec/changes/archive/2026-11-12-webmcp-browser-agents/`.
- [ ] `user-drive-storage` 2.7: Live check of folder sync on two real machines. In Chrome or Edge on the first machine, open Preferences > Sync, choose a folder that your own sync client already carries (OneDrive, Dropbox, Google Drive, iCloud, Syncthing or Nextcloud), create the vault, store the recovery key, tick both boxes and see "Synced". On a second machine wait until the sync client has brought the `RetroBoard` folder, open Preferences > Sync, choose the same folder, type the password and see the library appear within a minute. Open a board and see its notes, change a setting on one machine and see it on the other, make one edit on each machine while the sync client is paused, then resume it and see both on both. Also check once that choosing the folder again after moving it asks for the same vault, and that "Allow folder access" appears after restarting the browser when it does not keep the permission. The automated tests cover the engine, the adapter on a fake directory handle and the folder on the origin private file system with the picker stubbed; only a real picker and a real sync client prove the rest.
  Epic: [#429](https://github.com/maoudia/RetroBoard/issues/429). Change: `openspec/changes/archive/2026-12-11-user-drive-storage/`.
- [ ] `user-drive-storage` 3.5: Waived for this release by the captain; not run. Live check of sync with OneDrive, with one Entra registration (docs/storage-onedrive.md, "What the maintainer creates in Microsoft Entra") and one Outlook account. Set `ONEDRIVE_CLIENT_ID` (`wrangler.jsonc` `vars`, or `NUXT_PUBLIC_ONEDRIVE_CLIENT_ID` at build time), open Preferences > Sync on the hosted site (or `pnpm dev:worker` with the redirect URI registered), press "Sign in with Microsoft", create the vault, store the recovery key, tick both boxes and see "Synced" and the `Apps/RetroBoard` folder in OneDrive. In a second browser (a phone if you can) sign in with the same account, type the password, see the library, open a board and see its notes. Then the points the fake cannot prove, listed in docs/storage-onedrive.md ("What only a real account proves"): the CORS headers and the hosts of the upload and the download URLs (the download one decides whether a browser can read files at all), whether a simple `PUT` honours `If-Match` and `conflictBehavior=fail` (then switch the adapter to `conditional: 'simple'`), parent folders created on demand, `Retry-After` readable on a 429, the sign-in expiring after 24 hours and "Sign in again" renewing it silently, and removing the app at https://account.microsoft.com/privacy/app-access. Optional: the same with a work or school account (expected to fail on the app folder). Automated tests cover the adapter, the worker, the sign-in and the screens against a fake Microsoft; only a real account proves the rest. Record what you saw here.
  Epic: [#429](https://github.com/maoudia/RetroBoard/issues/429). Change: `openspec/changes/archive/2026-12-11-user-drive-storage/`.
- [ ] `export-hub` 3.2: One delivery of the Slack webhook to a real Slack workspace from the browser (needs a live incoming-webhook URL; paste it in the export panel, press send, see the message in the channel). The CORS and CSP path is already checked in Chromium and documented in docs/integrations.md; the clipboard stays the default if Slack refuses the browser call. Record the result in docs/integrations.md.
  Archived change: `openspec/changes/archive/2026-11-26-export-hub/`.
- [ ] `publishing-ux-redesign` 2.3: Sign-off of the 5-step publish scenario. The scenario is recorded as a Playwright trace by `tests/e2e/publish-scenario.spec.ts`; review the trace and leave a sign-off comment on the pull request or the epic.
  Archived change: `openspec/changes/archive/2026-11-26-publishing-ux-redesign/`.

## R3

- [ ] `scorecard-hardening` 1.1: After merge, the `Container image on GHCR` job and Trivy are green on the first release that carries the pinned `Dockerfile` (`docker/*` lockfiles, digests; CI is the only place the image is built), and Dependabot opens its first pull requests for the `docker` ecosystem and the three `docker/*` directories.
  Archived change: `openspec/changes/archive/2026-11-29-scorecard-hardening/`.
- [ ] `scorecard-hardening` 2.1, 2.2: Apply in the repository settings, in this order: (1) Actions > General > "Allow GitHub Actions to create and approve pull requests" on; (2) merge this change; (3) open a clean pull request and see `Agent review gate` approve it, then a pull request with a deliberate code-scanning finding and see it request changes; (4) only then set the ruleset of `main` as written in `docs/runbooks/repo-settings.md` (one approval, code-owner review, stale approvals dismissed, no bypass actors); (5) check that an agent pull request auto-merges, and that the release pull request waits for your approval (or set the secret `RELEASE_APPROVER_TOKEN`) and then merges. Applying the ruleset first makes every pull request wait for an approval the workflow cannot give yet.
  Archived change: `openspec/changes/archive/2026-11-29-scorecard-hardening/`.
- [ ] `scorecard-hardening` 3.1: On the first release after the merge, the GitHub Release lists `retroboard-<version>-static.tar.gz`, `.spdx.json`, a `.sigstore.json` and a `.sig` for each, and `.intoto.jsonl`; the `cosign verify-blob` command of `docs/self-hosting.md` ("Verify a release") passes and names `release.yml`. Record the result here.
  Archived change: `openspec/changes/archive/2026-11-29-scorecard-hardening/`.
- [ ] `scorecard-hardening` 4.1: Decide the licence question that blocks the OpenSSF Best Practices badge (`docs/security/best-practices.md`, "Blocker: the licence": PolyForm Noncommercial is not a FLOSS licence, and `floss_license` is a MUST). If the badge is wanted: register the project on https://www.bestpractices.dev, answer from `docs/security/best-practices.md`, and add the badge to the README rows once the site says "passing". If not, say so here and in `docs/quality.md`.
  Archived change: `openspec/changes/archive/2026-11-29-scorecard-hardening/`.
- [ ] `scorecard-hardening` 4.2: Re-run the `Scorecard` workflow on the new head after the steps above and write the score, the date and the checks that stay low into `docs/quality.md` ("OpenSSF Scorecard"). Expected: 9.0 or more; `Maintained` and `Contributors` stay low by design.
  Archived change: `openspec/changes/archive/2026-11-29-scorecard-hardening/`.

- [x] `simple-mode-ux-pass` 6.1 (waived by the captain on 2026-12-10, not run, no results; the toolbar shipped): Five-person usability check of the More-menu toolbar against today's toolbar. Script, tasks, measures, decision rule and the result table are in `openspec/changes/archive/2026-12-11-simple-mode-ux-pass/design.md` ("Usability check protocol (task 6.1)"). Needs a throwaway build with the proposed toolbar (not merged) and five facilitators who never used RetroBoard. Record the result table in the pull request, then decide: ship (do task 6.2) or drop (remove the "Secondary board tools in a More menu" requirement from the spec delta and tick 6.2 as dropped).
  Archived change: `openspec/changes/archive/2026-12-11-simple-mode-ux-pass/`.

## sync-ux

- [ ] `sync-ux` 4.2: Real-device check of the sealed vault file (`.rbv`). On an iPhone: open Preferences > Sync on a device that holds a vault, press "Save a vault file", see the share sheet, save it to Files and send it by AirDrop to a Mac; on the second device press "A file I save myself" (or "Open a vault file"), pick the file, type the password and see the library and a board. Then the same on Android Chrome with the share sheet (a mail app and Drive) and on a desktop browser that has no share sheet (the file downloads). Also see that a file whose name was changed by a mail client still opens, and that choosing a non-`.rbv` file shows the plain refusal. The automated tests stub the share sheet both ways; only real devices prove the system sheet, AirDrop and the file picker of iOS. Record what you saw here.
  Change: `openspec/changes/archive/2026-12-11-sync-ux/`.

## post-quantum-encryption

- [ ] `post-quantum-encryption` 6.4: Decide whether to commission an independent review of the hybrid combiner (`packages/crypto/src/kem.ts`, ADR-0048) and of `@noble/post-quantum` 0.8.0 (no independent audit of that version was found when it was pinned; the security page says so). Blocking for the signature group and for device pairing. Record the outcome on the security page and in `docs/security/post-quantum.md`.
  Change: `openspec/changes/archive/2026-12-19-post-quantum-encryption/`.
- [ ] `post-quantum-encryption` 1.2: Run `quality/pq-benchmark.mjs` bundle in the browser of a real mid-range phone (the throttled Chromium numbers in `quality/pq-benchmark.json` are a stand-in), add a `phone` entry to the file, and compare it with the thresholds (one hand-off under 250 ms, a session key under 100 ms).
  Change: `openspec/changes/archive/2026-12-19-post-quantum-encryption/`.
- [ ] `post-quantum-encryption` 6.1: After the release, read the key-exchange group the connection to the production site negotiates (Chrome DevTools, Security tab, or `curl -v --curves X25519MLKEM768`) and confirm it is the hybrid one on a current Chrome, Firefox and Safari. `node scripts/smoke.mjs https://retroboard.maoudia.com` prints the group a local Chromium negotiates; Firefox and Safari still need a look by hand.
  Change: `openspec/changes/archive/2026-12-19-post-quantum-encryption/`.

## Gravatar picture (change profile-avatars-and-team-space, 1.4)

- [ ] Turn Gravatar on in the profile with a real account: the picture appears in the toolbar, and `gravatar.com` is the only third-party host in the network panel. Waived for this release by the captain; not run.

## Device pairing (change sync-ux, group 5)

- [ ] Independent review of the pairing exchange (CPace layer of `packages/crypto/src/cpace.ts` and the session of `packages/application/src/pairing/`, ADR-0050) before it is advertised. Waived for this release by the captain; not run.
- [ ] Pair a real laptop and a real phone, once with the QR code and once with the typed words, on the same network and on mobile data. Waived for this release by the captain; not run.

## Phone sync (change sync-ux, group 6)

- [ ] OneDrive sign-in in an installed iOS app: the redirect returns and the sign-in completes, or the "sign-in could not be finished" message shows. Waived for this release by the captain; not run.
- [ ] iPhone: save a vault file through the share sheet to Files, then open it from Files on another device. Waived for this release by the captain; not run.
- [ ] Android: share a vault file and open it from the file input. Waived for this release by the captain; not run.
- [ ] iOS storage eviction: after seven days without opening the installed app and the Safari tab, check what is left and that a vault file restores it. Waived for this release by the captain; not run.
- [ ] Register the Microsoft application of `docs/storage-onedrive.md` for the hosted site. Owner step, pending.

## Other places for the vault (change user-drive-storage, groups 4 to 9)

- [ ] GitHub: a fine-grained token on a real private repository, connect, sync two browsers, check the commits and the CORS answers (docs/storage-github.md). Waived for this release by the captain; not run.
- [ ] Register the Dropbox app of docs/storage-dropbox.md and set `DROPBOX_CLIENT_ID`; ask for production status. Owner step, pending.
- [ ] Dropbox: sign in with a real account, sync two browsers, renew after four hours. Waived for this release by the captain; not run.
- [ ] Register the Google OAuth client of docs/storage-gdrive.md and set `GDRIVE_CLIENT_ID`. Owner step, pending.
- [ ] Google Drive: a real sign-in with that client (the go or no-go of task 5.1), sync, and the hour's end. Waived for this release by the captain; not run.
- [ ] WebDAV behind the CORS snippet of docs/storage-webdav.md, and a real S3 or MinIO bucket from a browser. Waived for this release by the captain; not run.
- [ ] Run the adapter contract against WebDAV and MinIO containers in CI (`apps/web/test/remote-live.test.ts`): it needs a workflow change, which only the maintainer may make. Pending.
- [ ] `post-quantum-encryption` 6.2: Add a CI job (a workflow file, which agents may not edit) that compares the `@noble/post-quantum` tarball with its repository tag on a version bump, following the checklist in `docs/security/post-quantum.md`; try it on a dummy bump.
  Change: `openspec/changes/archive/2026-12-19-post-quantum-encryption/`.
