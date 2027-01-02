#!/usr/bin/env node
// Bundle budget for the static site (gzip sizes). Fails CI when a budget is exceeded.
// Lazy chunks loaded only on opt-in (the WebMCP polyfill) are reported but not counted.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const dir = process.argv[2] ?? 'apps/web/.output/public'
// 2026-10-25: total raised from 220 to 245 kB for the peer-to-peer mesh, presenter mode, filter,
// retro report, export by destination and talk time (+12 kB measured).
// 2026-10-25: total raised from 245 to 260 kB for sticky notes v2, board lifecycle, keyboard shortcuts
// and the phase-end popup (246.6 kB measured). Splitting chunks does not help: the budget counts all of them.
// 2026-10-30: total raised from 260 to 270 kB for activity rings, results charts, the ROTI vote, the cluster
// peek and the spring animation (260.7 kB measured, 9 kB of headroom kept on purpose). Lazy loading would not
// lower this metric because every chunk is counted. A metric based on the entry's static
// import graph (what really blocks first paint) is planned in quality-gates-v2.
// 2026-10-31: total raised from 270 to 300 kB on the owner's request, for the facilitation and presentation
// features of 1.6 to 1.9 (focus, voted ideas walk-through, phase stepper, key caps, name conflicts; 267.1 kB measured).
// 2026-11-02: entry raised from 40 to 44 kB and total from 300 to 330 kB for the phone layout (one column per
// screen, dots), the resizable columns and writing field, the shared board display and the edit-by-facilitator
// flow (41.3 and 299.3 kB measured). Splitting the board dialogs into lazy chunks is tracked in quality-gates-v2.
// 2026-11-09: total raised from 330 to 335 kB for team sharing (encrypted team link, .retroteam file, join dialog,
// fr/en strings; +4.8 kB measured over 327.3). The entry stays at 43.3 kB: the sharing UI is lazy but every chunk is counted.
// 2026-11-11: total raised from 335 to 337 kB for touch drag and drop (long press lifts a note or a cluster, +1.1 kB
// measured over 334.9, 336 kB after). The base was already within 0.1 kB of the old budget.
// 2026-11-11: total raised from 337 to 342 kB for the export hub: file preview before saving (table, folded JSON,
// Markdown renderer, sandboxed frame), the optional Slack webhook and their fr/en strings (about 336 kB before,
// +3.3 kB for the hub, 340.3 kB measured on top of the composer change). The captain allows up to 400 kB; the entry is unchanged.
// 2026-11-11: entry raised from 44 to 45 kB and total from 342 to 346 kB for the move to a fresh link (remove dialog, signed
// and sealed hand-off, removed and closed pages, fr/en strings; entry 44.6 kB measured).
// 2026-11-12: entry raised from 45 to 48 kB and total from 346 to 352 kB for signed snapshots (ADR-0037): snapshot schemas, the
// verifier, the log base and the transport side of the snapshot join (46.7 kB entry and 347.2 kB total measured on top of the move to a fresh link).
// 2026-11-13: entry raised from 48 to 50 kB for the prerendered landing (ADR-0038): the hydration of the server-rendered hero and the
// post-hydration language and theme settings joined the entry (47.5 to 49.7 kB measured, total 348.6 to 350.9 kB). The first and the
// largest contentful paint no longer wait for it: Lighthouse mobile on the landing went from 90 to 100, LCP from 3.6 s to 1.1 s.
// 2026-11-14: total raised from 352 to 356 kB for the minor-and-patch dependency group (vue 3.5.45, @nuxt/icon 2.6.2, @mcp-b/global 6.2.0):
// 352.8 kB measured, 351.8 kB before, no source change.
// The captain allows up to 400 kB.
// 2026-11-14: entry raised from 50 to 51 kB and total from 356 to 360 kB for the board library (user-drive-storage, group 1): the sealed
// vault object format, the IndexedDB target, the library store and list, the migration and their fr/en strings (50.2 kB entry and
// 359.5 kB total measured, 352.8 kB before). The Argon2id derivation is a lazy import that nothing loads yet, so it is not in these figures.
// 2026-11-14: total raised from 360 to 398 kB for folder sync (user-drive-storage, group 2): the vault engine and its merge rules, the
// folder adapter, the use cases and codecs, the scheduler, the Argon2id derivation (a lazy chunk, now loaded when a password is typed),
// Preferences > Sync, the status chip and their fr/en strings (398.3 kB total measured after the rebase on the landing section, 361.3 kB before). The entry stays under 51 kB
// (50.8 measured): the engine and the interface load only when a folder is connected or chosen.
// Raise it only on purpose.
// 2026-11-19: total raised from 360 to 362 kB for the landing's open-code section and five feature cards (landing-v2-and-product-video,
// tasks 2.1 and 2.3): 26 fr/en strings, +1.8 kB measured over 359.5 (361.3 kB after). The entry stays at 50.2 kB.
// 2026-11-19: entry raised from 51 to 52 kB for OneDrive sync (user-drive-storage, group 3): its English strings and the sign-in route are in the
// entry (51.9 kB measured, 50.8 before). The total stays at the owner's 400 kB cap.
// 2026-11-20: entry raised from 52 to 56 kB for the format pages (public-launch, group 1): four prerendered routes (/formats/, /formats/<id>/ and their
// /en twins) and the shared pieces they pull into the entry (55.2 kB measured, 51.9 before); the total stays far under the owner's 400 kB cap (387.3 kB).
// 2026-11-21: total raised from 400 to 500 kB by decision of the owner, for the poker seam of the shared code (change scrum-poker, task 1.2, ADR-0042)
// and the room of the next groups: the kind-aware ledger fold with the estimation reducer, and the poker command schema of the signed event
// (400.7 kB measured, 399.8 kB before, +0.9 kB; the entry moved from 55.8 to 56.0 kB). The poker pages, strings, decks and statistics are not in
// this figure yet.
// 2026-11-21: entry raised from 56 to 56.5 kB for the launch of Scrum Poker in every build (change scrum-poker, tasks 1.1 and 2.1): the two routes of the
// router table, the redirect of a poker link opened as a board (a notice of the board transport and store) and nothing else (56.3 kB measured, 56.0 before).
// The poker pages, their strings, decks and statistics are lazy chunks counted in the total (414.2 kB of 500 with them); the landing page chunk carries the
// three entry labels. Raise it only on purpose.
// 2026-11-21: entry raised from 56.5 to 56.6 kB (56.5 measured at the limit before) for the help of the profile dialog (change poker-design-v2, the shell of the
// poker pages): the dialog that every page shares gets the guide of the page and the feedback links, and the entry carries only the lazy wrapper of that
// component (about 0.1 kB; the component, the guide link and the feedback links are a lazy chunk). The poker bar reuses the toolbar's mark, its light or dark
// button (which reads the variant from the root, so that the theme store does not move into the entry) and the avatar.
// 2026-11-28: entry raised from 56.6 to 56.8 kB (56.7 measured) for the fr/en strings of the simple creation page (change simple-mode-ux-pass, groups 1 and 2).
// 2026-11-29: entry raised from 56.8 to 57.1 kB (57.0 measured) for the fr/en strings of the options groups, the settings search and the mode escape hatch (change simple-mode-ux-pass, groups 3 and 5.1).
// 2026-11-29 (rebase on release 1.80.0): entry 57.5 kB measured with the settings strings on top of main, budget 57.6.
// 2026-11-29 (simple-mode-ux-pass 4.1): entry 58.0 kB with the simple profile strings (retention summary, Notifications), budget 58.1.
// 2026-12-04 (board-creation-v2): entry 58.2 kB with the stepper, quick start and cap strings, budget 58.3.
// 2026-12-05 (profile-avatars-and-team-space 3.2, 3.3): entry 59.0 kB with the "how others see me" strings, the appearance rules and the persona avatar, budget 59.1.
// 2026-12-05 (design-system-components 3.1): entry raised from 59.1 to 62.9 kB for Reka UI's switch behind every on/off control (ADR-0047,
// which foresaw it): 62.8 kB measured on top of main, total 502.2 kB (budget 500 -> 503).
// 2026-12-07 (retro-mcp-and-agent-sessions 1.1): total 503.1 kB with the agent grant fold and its two event schemas, budget 503 -> 503.3.
// 2026-12-07 (agents-first-class 1): entry 63.0 and total 503.6 kB with the agent kind (signed declaration, peer kind, WebMCP session hook, badges), budget entry 62.9 -> 63.1, total 503.3 -> 503.7.
// 2026-12-10 (post-quantum-encryption group 1): entry raised from 63.1 to 63.5 and total from 503.7 to 517.8 kB for post-quantum key establishment. The key ring parses
// the `q=` link and the protocol and the fold accept a hybrid key and a sealed vote of 2,227 characters (entry 63.4 kB measured, 63.0 before). The hybrid key
// exchange (ML-KEM-1024 from @noble/post-quantum, loaded on first use, none of it in the entry chunk), the SHA-384 key schedule, the security page and its
// strings are lazy chunks counted in the total (517.5 kB measured, 503.6 before). A board of the old syntax requests no ML-KEM code.
// 2026-12-10 (design-system-components 3.2): the IconButton primitive behind the column, note and composer icon controls adds about 0.3 kB, budget 517.8 -> 518.1.
// 2026-12-10 (scrum-poker 4.2): about +1.5 kB of lazy poker chunks for the session summary and the library entry strings, budget 518.1 -> 519.8,
// to confirm by the owner. The entry budget is unchanged.
// 2026-12-10 (batch of design-system-components 3.2 and scrum-poker 4.2 on top of post-quantum-encryption): 519.2 kB measured, entry 63.4, total 519.8 -> 519.4.
// 2026-12-11 (simple-mode-ux-pass 6.2): 520.0 kB measured with the More menu of the simple toolbar, its fr/en strings and the board switcher as its own component, total 519.4 -> 520.2.
// 2026-12-10 (export-consolidation, export-destinations-v2): entry 64.2 kB with the strings of the new destinations, the passphrase and "My data" (63.4 before);
// total +7.8 kB with the shared export action, the sealed file, the SQLite writer and the repository, backup and report panes; 527.2 kB measured on top of scrum-poker 4.2 (519.4 before). No new dependency.
// 2026-12-11 (the same, on top of simple-mode-ux-pass 6.2): 527.7 kB measured, total 527.3 -> 527.8.
// 2026-12-11 (profile-avatars-and-team-space, on top of the export doors): entry 64.3 -> 64.9 and total 527.8 -> 530.6 kB, measured with the
// thirty-two persona avatars, the Gravatar opt-in (picker, hashing, its fr/en strings; the picture is fetched by its own worker).
// 2026-12-11 (sync-ux groups 5 and 6): entry 64.9 -> 65.0 and total 530.6 -> 544.4 kB, measured with device pairing (CPace on ristretto255, the
// handshake, the transfer, the relay and direct channels, the word list, the two screens), "stay unlocked" and their fr/en strings. All of it is in
// lazy chunks; the entry carries only a few strings.
// 2026-12-11 (user-drive-storage groups 4 to 9): total 544.4 -> 549.8 kB, measured with the six network places (the sealed session, the page proxy,
// the two redirects, the forms and their fr/en strings). The adapters themselves run in provider workers under /sync, which are not counted here.
// 2026-12-11 (rebase on release 1.93.0): 549.9 kB measured, total 549.8 -> 550.
// 2026-12-11 (nuxt 4.7.1): entry raised from 65.0 to 332.5 kB by decision of the owner (332.4 measured). Nuxt 4.7 and the Vite 8.4 / Rolldown 1.4
// it requires group the up-front modules into the entry file, so this figure now covers nearly everything the first visit downloads. That
// download barely moves: the static import graph of the landing page is 344.8 kB in 41 files before, 349.7 kB in 10 files after (gzip).
// The total stays at 550 (539.6 measured, 549.9 before).
// 2026-12-11 (brand-identity 2.2): entry 332.5 -> 333.0 kB (332.9 measured) with the four product pictograms of the landing feature grid (`rb:` collection) in the client icon bundle.
// 2026-12-11 (retro-mcp-and-agent-sessions): entry raised from 333.0 to 334.5 kB for the agents dialog, lane and invitation fold (333.8 measured).
// 2026-12-11 (local-ai-companion, funny-local-companion): entry 334.5 -> 340.2 kB (340.1 measured) and total 550 -> 552.9 kB (552.8 measured) with the facilitator bot, the LlmPort and its adapters, the AI helpers and the companion personas with their fr and en strings.
// 2026-12-11 (post-quantum-encryption, groups 2 to 5): entry raised from 340.2 to 343.5 kB and total from 552.9 to 565 kB for the hybrid signature of the facilitator authority (the key ring identity,
// the signing glue and the upgrade dialog; the ML-DSA-87 code is a lazy chunk): 342.6 kB entry and 563.6 kB total measured in CI on top of main (local AI companion); approved by the captain for pull request 933.
// 2026-12-17 (scrum-poker, task 7.1): entry raised from 343.5 to 344 kB (343.8 measured, 343.2 before) for the prerendered public poker page in two languages (`/scrum-poker`, `/en/scrum-poker`: the page, its fr and en words and the schema.org data hydrate like the format pages); the total stays inside 565 kB (550 measured).
// 2026-12-17 (poker-in-retroboard, group 4): entry raised from 344 to 345 kB (344.5 measured) for the session model (buildPokerSession) the room shares with the entry chunk; the writers and the report stay lazy.
// 2026-12-18 (post-quantum-encryption, rebase on the code health pull): entry raised from 345 to 345.2 kB (345.1 measured on top of main) for the vault format upgrade (the version 2 object, the upgrade button and the board link move); the total stays inside 565 kB (563.1 measured).
// 2026-12-18 (post-quantum-encryption 2.3): entry raised from 345.2 to 345.6 kB (345.5 measured) for the event-profile identity (the `&s=3` link, the second signature profile and its proof length); the total stays inside 565 kB (563.5 measured).
// 2026-12-18 (post-quantum-encryption 2.5): the verification worker (marker: its own name) is a script fetched when the first event of a board is verified, with its own copy of the signature code, so it is reported and not counted.
// 2026-12-18 (post-quantum-encryption 2.5): entry raised from 345.6 to 346 kB (345.9 measured) for the install of the verification workers (the pool is a module of its own, loaded with the page; the signature code stays out of the entry); the total stays inside 565 kB (563.9 measured).
// 2026-12-18 (post-quantum-encryption 2.6): entry raised from 346 to 346.4 kB (346.3 measured) for the signature floor (the `crypto.floor` fold rule, the profile the genesis declares and the shield copy that reads it); the total stays inside 565 kB (564.3 measured).
// 2026-12-18 (poker-deck-studio 3, the deck builder): the builder joins the lazy creation form (already opt-in) and its fr/en strings the lazy poker strings,
// +5.9 kB in all (564.8 -> 570.7); the entry grows 0.8 kB (346.4 -> 347.2) only by the preload map of the entry, which names the new lazy chunks. To confirm by the owner.
// 2026-12-18 (poker-in-retroboard 6.1, on top of the deck builder): entry raised from 347.3 to 347.6 kB and total from 571 to 572.6 kB (about +0.3 and +1.6 kB measured) for the room tools in the room:
// the chat source (`useChatSource`, the chat and activity stores reading it), the activity kinds of a room with their fr/en strings. The chat panel is reused, not copied.
// 2026-12-18 (poker-deck-studio 4, the gallery): the fan, the tiles, the sheet and their fr/en strings, +1.0 kB in all (570.7 -> 571.7). To confirm by the owner.
// 2026-12-18 (poker-deck-studio 4, on top of the room tools): total raised from 572.6 to 573.6 kB (573.5 measured) for the gallery. To confirm by the owner.
// 2026-12-18 (poker-deck-studio 5, the in-room deck switch): total raised from 573.6 to 575.5 kB (575.4 measured). To confirm by the owner.
// 2026-12-18 (poker-in-retroboard 6.2): total raised from 575.5 to 576.2 kB (575.8 measured) for the room's tools on the shared widgets: the room snapshot of the tools, the `useRoomBoard` facade, the
// "please explain" button and its turn, the timer and the talk banner in the room page. The widgets are reused, the local explain timer is gone; the entry stays inside 347.6 (347.4 measured).
// 2026-12-18 (poker-in-retroboard 6.3): total raised from 576.2 to 577.0 kB (576.8 measured) for the room's participants menu, the close dialog and their fr/en strings; the menu is reused, not copied.
// 2026-12-18 (poker-in-retroboard 6.4): total raised from 577.0 to 577.7 kB (577.5 measured) for the table's keys (the poker rows of the shortcut table and the help), the room's attention (the round opened and the reveal) and the presenter in the room. A lazy chunk counts in the total, so lazy-loading the help and the join card does not trim it (tried: +1.2 kB).
// 2026-12-18 (brand-identity 1.2, 3.2): entry raised from 347.6 to 347.8 kB and total from 577.7 to 578.4 kB (578.4 measured) for the BrandMark component, the share-meta plugin and their fr/en strings.
// 2026-12-18 (poker-in-retroboard 7.1): entry raised from 347.8 to 348.0 kB (347.9 measured) and total from 578.4 to 579.0 kB (578.8 measured) for "From a retro": the picker, the mapping of a board to stories (`storiesFromBoard`), its fr/en strings, and the board read of `useLiveCarryOver` that the carry-over of a new board now shares.
// 2026-12-18 (poker-in-retroboard 5.5): total raised from 579.0 to 579.6 kB (579.4 measured) for the phone and tablet More menu of the room's bar (`PokerMore`); the entry does not grow.
// 2026-12-18 (board-estimation-phase 1.1 to 1.4): entry raised by 5.9 kB (entry) and 27.0 kB (total) over the poker 7.1 budget, to 353.9 and 606.6 kB (353.8 and 606.6 measured, with the 5.5 and 7.1 budgets of poker) for the estimation reducer and its wire, the ticket import, the starter, the phase view, the estimate badge and the export of the estimates, with their fr/en strings.
// 2026-12-18 (board-estimation-phase 2.1 to 2.4): entry raised from 353.9 to 354.7 kB and total from 606.6 to 610.4 kB (354.6 and 610.3 measured) for the queue panel and its rows, the exits of a revealed round, the leave confirmation, the agenda entry points (the estimate phase in the editor, "Estimate this column", the ticket count in the stepper) and their fr/en strings.
// 2026-12-18 (poker-in-retroboard 8.1): total raised from 610.4 to 610.5 kB (610.5 measured on CI) for the room's save-a-file proposal (`usePokerDurability` and its two strings); the entry does not grow.
// 2026-12-18 (board-estimation-phase 4.1 to 4.3): total raised from 610.5 to 610.8 kB (610.7 measured) for the phase view on every screen (queue sheet, bar).
// 2026-12-18 (poker-in-retroboard 8.2): total raised from 610.5 to 610.7 kB (610.7 measured) for the sync shield in the room's bar; the entry does not grow.
// 2026-12-18 (poker-in-retroboard 8.2, after the rebase on the estimation phase): total raised from 610.8 to 611.1 kB (611.0 measured locally, CI reads 0.1 kB higher) for the sync shield in the room's bar; the entry does not grow.
// 2026-12-18 (board-estimation-phase 5.1 to 5.3): entry raised from 354.7 to 355.9 kB and total from 611.1 to 613.4 kB (355.9 and 613.1 measured locally, CI reads up to 0.1 kB higher) for the summary panel, the "was" badge, the estimates in the feed and the Estimation section of the export formats and of the report, with their fr/en strings.
// 2026-12-19 (release-commit headroom): total raised from 613.4 to 614.4 kB, the release-please commit adds a few bytes (release branch measured 613.6 kB).
// 2026-12-19 (poker-in-retroboard 8.3): entry raised from 355.9 to 356.1 kB (355.9 locally, 356.0 on CI) for the plainCards setting and the privacy strings of the room; the total does not grow.
// 2026-12-19 (poker-in-retroboard 7.3): total raised from 614.4 to 615.1 kB (615.0 measured locally, CI reads 0.1 kB higher) for "Send estimates to the retro": the dialog, the board's lazy receiver, the hand-off and their fr/en strings; the entry does not grow.
// 2026-12-19 (poker-in-retroboard 7.3, after the rebase on 8.3): total raised from 615.1 to 615.3 kB (615.1 measured locally, CI reads up to 0.1 kB higher); the entry stays at 356.1 kB.
// 2026-12-19 (poker-in-retroboard 7.2): entry raised from 356.1 to 356.4 kB and total from 615.3 to 616.0 kB (356.2 and 615.8 locally, CI reads up to 0.1 kB higher) for the two entry points of estimation in the menus of an idea and of an action.
// 2027-01-01 (maoudia-brand-family): total raised from 616.0 to 619.0 kB (618.5 measured) for the brand kit page (`/brand`, `/en/brand`, its fr and en
// strings, a lazy prerendered route) and the shared brand material of the public pages; the entry stays inside 356.4. To confirm by the owner.
// 2027-01-02 (moderator-key-out-of-the-address): total raised from 619.0 to 620.0 kB (619.0 measured locally, CI reads up to 0.1 kB higher) for the key
// of a room kept out of the address and the library that never loses it, and for the poker table (living-visuals); the entry stays inside 356.4.
// 2027-01-02 (living-visuals): total raised from 620.0 to 622.0 kB (621.0 measured) for the bar and the footer of the home page (two logos, the part of
// the page on screen), the gradients of the mark and the solid play and pause icons; the entry stays inside 356.4.
// 2027-01-02 (home-look): total raised from 622.0 to 626.0 kB (625.2 measured) for the three knobs of the home page (a lazy panel); the entry stays inside 356.4.
const BUDGET = { entryKb: 356.4, totalKb: 626.0 }
const OPT_IN = [/initializeWebModelContext/]
// A small chunk is opt-in only by an exact marker (the size guard below protects the big ones from a stray match). 2026-11-19, user-drive-storage:
// the chunks that load only once a person connects a sync target are opt-in like the WebMCP polyfill, so they are reported and not counted: the
// vault runtime (scheduler, engine wiring, folder access; marker: the Web Lock name), the Argon2id worker (marker: its failure code) and the
// OneDrive sign-in with the page side of its worker (marker: the sessionStorage key of a pending sign-in). The Preferences > Sync screen, the
// library and everything the entry imports statically stay counted.
// 2026-11-20, group-colors-menu-and-scope: the colour palette dialog (marker: its "more shades" test id) is a lazy chunk fetched at the first opening;
// the cluster panel (marker: its recolour test id) is lazy too, fetched when a cluster is first opened.
// 2026-12-11, poker-deck-studio: the poker room and start pages are lazy routes fetched only when a poker link is opened (marker: the sessionStorage
// key of the remembered deck), so they are reported and not counted.
// 2026-12-17, poker-in-retroboard: the hand-off key of the deck is gone (the creation page writes `retroboard:init:<roomId>`, which the board page reads too), so the
// poker chunks are told apart by their own markers: the room page (the key of the sealed card), the creation form (its "everyone moderates" test id) and /poker.
const OPT_IN_SMALL = [
  /retroboard:oauth:/,
  /retroboard-vault-/,
  /derivation-failed/,
  /palette-more/,
  /cluster-recolor/,
  /retroboard:poker:card:/,
  /poker-start-everyone/,
  /poker-public/,
  /rb-verify-worker/,
]

const assets = join(dir, '_nuxt')
const html = readFileSync(join(dir, 'index.html'), 'utf8')
const entry = html.match(/src="\/_nuxt\/([^"]+\.js)"/)?.[1]
const kb = (n) => Math.round(n / 102.4) / 10
let total = 0
let entrySize = 0
const optIn = []
for (const file of readdirSync(assets).filter((f) => f.endsWith('.js'))) {
  const raw = readFileSync(join(assets, file))
  const size = gzipSync(raw).length
  if (file === entry) entrySize = size
  const text = raw.toString('utf8')
  if ((raw.length > 100_000 && OPT_IN.some((re) => re.test(text))) || OPT_IN_SMALL.some((re) => re.test(text))) {
    optIn.push(`${file} ${kb(size)} kB`)
    continue
  }
  total += size
}
console.log(
  `entry ${entry}: ${kb(entrySize)} kB (budget ${BUDGET.entryKb}), all eager-capable JS: ${kb(total)} kB (budget ${BUDGET.totalKb})`,
)
if (optIn.length) console.log(`opt-in chunks not counted: ${optIn.join(', ')}`)
const over = [kb(entrySize) > BUDGET.entryKb && 'entry', kb(total) > BUDGET.totalKb && 'total'].filter(Boolean)
if (over.length) {
  console.error(`Bundle budget exceeded: ${over.join(', ')}`)
  process.exit(1)
}
