# Development setup

RetroBoard pins two tool versions that must match across every contributor's machine and CI: Node (`24`) and pnpm (`10.28.0`). This page covers getting them right on macOS, Linux and Windows. For the day-to-day commands (`pnpm verify`, `pnpm e2e`, commit conventions), see [CONTRIBUTING.md](../CONTRIBUTING.md).

- User guide and tutorial video: how to regenerate them, record the video and add a voice-over: [user-guide-howto.md](user-guide-howto.md).

## Option A: mise (recommended)

[mise](https://mise.jdx.dev) reads the project's `.mise.toml` and installs the exact pinned Node and pnpm for you, on any platform.

**macOS / Linux:**
```bash
curl https://mise.run | sh
```
(or `brew install mise` on macOS)

**Windows:** use WSL and follow the Linux steps above. mise does not support native Windows shells; `.mise.toml` and `mise.lock` still apply inside WSL.

Then, from the repository root:
```bash
mise install    # installs Node (from .node-version), pnpm 10.28.0 and the CI tools (actionlint, zizmor, osv-scanner, gitleaks, hadolint), pinned in .mise.toml and verified against mise.lock
pnpm install
```

`mise install` is reproducible: running it again reports "all tools are installed" and changes nothing. `mise.lock` pins the checksum of each tool for every platform (macOS, Linux glibc and musl, Windows), so a fresh install always resolves the same bits mise resolved when the lockfile was generated.

### Use the pinned Node

`mise doctor` warns when another Node comes first in `PATH` (for example Volta's). The commands then run on that Node, not on the pinned 24, and `node -v` shows it. Put `eval "$(mise activate zsh)"` (or your shell) after the other PATH changes in your shell profile, or prefix a command with `mise exec --` (`mise exec -- pnpm verify`).

### Other browsers for the e2e suite

Locally only Chromium is installed. mise does not manage Playwright browsers, so install the CI ones with Playwright itself, then turn the extra projects on with `CI=1`:

```bash
mise exec -- pnpm exec playwright install firefox webkit
CI=1 mise exec -- pnpm exec playwright test tests/e2e/<spec> --project=firefox --project=webkit --project=phone
```

Run `pnpm generate` first and again after each source change.

## Option B: manual (no mise)

mise is optional. Without it, install the two tools directly:

1. Install the Node version in `.node-version` (the current LTS; nodejs.org, or a version manager that reads that file: `nvm install`, `fnm use`, `volta pin`).
2. Install pnpm via Corepack (bundled with Node): `corepack enable`. Corepack reads `package.json#packageManager` (`pnpm@10.28.0`) and activates that exact version the first time you run `pnpm`, so it stays in sync with option A without needing mise.
3. `pnpm install`

## Estimation phase of a board

The phase of the change `board-estimation-phase` (ADR-0046) needs no flag. Try it: create a board with the "Backlog refinement" format, Options, Import tickets (paste `PROJ-1 One` lines), Options, Estimate, and join from a second tab. The specs are `tests/e2e/estimation-*.spec.ts` (tickets, phase, queue, agenda, people, screens, contrast, summary); the unit tests are `packages/domain/test/estimation-phase.test.ts` and `apps/web/test/estimation-*.test.ts`. Rounds use the poker reducer, so a change to it needs both suites.

## Scrum Poker (beta, in every build)

The `/poker` pages of the change `scrum-poker` (ADR-0042) are in every build and need no flag: `/poker` starts a room and `/poker/room#...` is the room. The landing page offers them as its Estimation choice (marked "Beta"), and the one "New" of the library page and the boards menu follows that choice (`utils/new-target.ts`): there is no separate Scrum Poker entry, and a room is listed in the library with the boards (`LibraryEntry.kind`, a filter All, Retros, Estimations). The pages are lazy routes with their own strings (`apps/web/app/poker/strings.ts`), so the landing page and the boards pay nothing for them; the shared bundle holds only the Beta tag label (`poker.entry.beta`). `/poker/room` is a private prefix (never indexed, never in the sitemap); `/poker` is kept out of the index and the sitemap until its public page (task 7.1).

```bash
pnpm generate && pnpm dev:worker   # http://localhost:8787/poker (Worker, relay and site)
```

Try it with two or three tabs of the same browser (a second window works too; `localhost` is a secure context, a phone on the network is not, the browser refuses encryption there):

1. Tab 1: open `/new?kind=poker` (the landing's Estimation choice leads there; `/poker` is the one-press shortcut: the default deck and the device theme, no form, and a link to this page). The form is `components/poker/PokerStart.vue`, lazy-loaded by `pages/new.vue`, and hands the room page what to write in `retroboard:init:<roomId>` (`apps/web/app/poker/init.ts`: deck, theme, everyone moderates; the passcode goes in the device vault, never in the hand-off; the old `retroboard:poker:deck` key is gone). The passcode is the shared `PasscodeField` (generator in advanced mode, a confirmation when emptied) and a participant types it in the shared `PasscodeDialog`. The deck is a gallery (`DeckGallery`: `DeckFan` of five cards for the hero and of three for a `DeckTile`, a radio group; `DeckSheet` for "See all cards" and the room's deck switch; `apps/web/app/poker/fan.ts` and `gallery.ts` are the pure parts): Fibonacci is chosen, a tile chooses another family or a saved team deck, the four special cards are toggles, "Plain cards" (`poker/plain.ts`) is a personal setting of the poker pages. "Make your own" opens the deck builder (`DeckBuilder.vue` over the pure model `apps/web/app/poker/deck-draft.ts`; `DeckStrip`, `DeckMini`, `DeckOptions`, `DeckImport`): a copy of the deck edited card by card, reordered by mouse drag, long press, `Alt`+arrows or the Earlier and Later buttons, with the problems of `validateDeck` said in words (`deck-problems.ts`); its look and name travel in the hand-off (`look`, `deckName`) and are written to the room as `deck.style`. In the room, `PokerDeckSwitch.vue` (opened by the bar's Deck tool, `poker-deck-open`) builds the choices from the presets, the team decks and the room deck and calls `client.setDeck(cards, style, startNew)` (`apps/web/app/poker/client.ts`: the steerer only, one `settings.update { deck }` then one `deck.style` a round; an open round with no ballot follows the new deck, with ballots it applies from the next round); "Save to my team's decks" writes to the team store only, no event. There is no typed list any more: `Import a list` of the builder is the one place a text defines cards (`parseCardList`). The cards, seats, table and results take their colours from the active theme (the nine themes, light and dark) like a board; the room has one theme, chosen by the moderator (`room.theme { themeId }`, `PokerState.themeId`, a lead or co-facilitator only; the creation form `ThemePicker` hands it over in the init hand-off and the Roles sheet changes it later) and imposed on every seat by the room page (`useThemeStore().use`, `AmbientLayer`), light or dark staying personal and the device theme coming back on leaving; there is no colour picker, and an optional `hue` in `settings.update` is tolerated on the wire only for an older client (ignored). Press "Create the room" (`PokerStep`: the button is fixed at the foot of a phone, 48 px, and in the flow from 600 px, 56 px), type a name (the same `PokerStep`, prefilled with the name of this browser) and join. You are the moderator.
2. Tab 1: press "Invite" in the bar (or the dashed seat while alone): the share dialog (the board's `ShareDialog` with `kind="poker"`: the room's words, the `/poker/room#` link, QR, the passcode, the short code) shows the QR code and a filled "Copy link" that copies the participant link without showing it (the room page never prints the link). Open the link in tabs 2 and 3. Type another name in each and join. Every tab lists the three seats and the same deck. A link pasted in the join field of the landing page opens the room too.
3. Each tab picks a card from the hand: click it, or type its name (`5`, `1` then `3` for 13, `?`). The hand is in the dock at the foot of the screen (`PokerDock`, `PokerHand`), drawn by `PokerCard` (the one card of the room: a face, a back, an empty slot; the chosen card is lifted, ringed and checked); a deck of up to 14 cards wraps, a custom deck of 15 to 24 is one row that snaps sideways. A seat (`PokerSeat`) shows the avatar, the name on one line, a card back with a check (voted) or an empty slot with a clock (waiting), never the value, on every tab; the status line of the bar (`PokerBar`, which is the `AppBar` of the application: the header of a board's toolbar with the mark `BrandLogo`, `VariantToggle` and the avatar `ProfileButton`; Invite is its first tool as Share is on a board, and the language, theme, settings, guide and feedback links are in the profile dialog) says "3 of 6 voted" and at most one hint line follows the table of `apps/web/app/poker/room-view.ts`. On a phone the room is a bar, a middle region and a dock over `100dvh`: the page never scrolls, only the middle region may. Only the moderator has a Reveal button. From 600 px (`data-screen` tablet and up) `PokerTable` places the seats on an ellipse by CSS alone (`cos()` and `sin()` of `--a = 90deg + 360deg * --k / --n`, `--k` the place counted from the person, who is at the bottom centre; the DOM stays in join order; `@supports` keeps the phone grid elsewhere); the seat is 96, 80 or 64 px by count and `calc(... * var(--type-scale))` on a wide screen and a TV; the stage never gets shorter than the count needs (`--stage-min`), so no two seats overlap and the middle region scrolls instead. The round and the primary action (Reveal, Invite) are in the middle of the table (`oval` in `apps/web/app/pages/poker/room.vue`, from the layout store's screen class). From 1024 px the results, or a quiet round panel with the hint before the reveal, are beside the table; on a tablet they are under it in two columns. `PokerCard` is a size container: under 41 px wide it drops its corners and sizes its value by its width.
4. Tab 1: press "Reveal". The hand leaves the dock and every seat flips its card (a 280 ms turn, the seats starting 10 ms apart up to 60 ms, no animation under `prefers-reduced-motion` or `data-motion="reduced"`; the value is only rendered once the ballot is open). `PokerResults` shows the average and the median as two large numbers, `ConsensusMeter` (a `role="meter"` whose text is the words of `consensusLevel`: 100% everyone, 75% strong, 50% some, below none), `CardDistribution` (a list, a column per card played with its count), the outlier lines (`outliers` of `packages/application/src/estimation/statistics.ts`: the lowest and the highest card that are not the most chosen, when the spread is over one step; the same icon on their seats) and the suggested card, which is "Use 5" for the moderator (`estimate.decide { round, card }`: the moderator only, a revealed round, a card of the deck, once per round, cleared by the next round; `Round.decided`) and text for a voter. The moderator's two buttons stay in the dock, Vote again on the left and Next round on the right; the filled one follows the agreement (`primaryOf`: Next round from 75%, Vote again below). A polite live region (`poker-live`, `announceOf` in `room-view.ts`) says the voted count, the reveal with its figures and the new round, once each. "Vote again" opens a new round on the same item, "Next round" a new one; each has a fresh key.
5. Reload a tab: the seat, the role and the card come back (they are kept in the tab's session storage; closing the tab ends the seat, and the moderator reopens the room from the library of the browser or with the moderator link of the share panel: the address bar only holds the participant link, `apps/web/app/poker/moderator-link.ts`).

What it is: a room on the real protocol (sealed envelopes, signed events, the relay), the real estimation domain folded by the shared ledger (a genesis with `kind: "poker"`), the decks and statistics of `packages/application/src/estimation/`, one card per voter per round, 20 voters at most (a 21st seat watches), French and English, the theme tokens. What it is not yet: the shared transport and the mesh, the passcode, stories, the timer (the next task groups of the change). A poker link opened as a board (`/boards#...`) is handed to the room page.

Export and report (change `poker-in-retroboard`, group 4): the bar's Export tool (or `e`) opens `ExportDialog.vue` with a `poker` source (`utils/poker-export.ts`): `PokerClient.sessionInput()` hands the stories and rounds, `buildPokerSession()` (`packages/application/src/estimation/session-export.ts`, pure) makes the session and drops every card by person unless "Include who voted what" is on (off by default, off again after each export), and the writers of `packages/exporters/src/poker-session.ts` (Markdown, the Jira CSV, JSON with `kind: "poker"` and its schema `packages/exporters/schema/poker-export.schema.json`, the text card, doc HTML, TSV, Slack, agents) and `poker-report.ts` (the estimation report, sealed through `sealReportHtml`) are pure and snapshot-tested. The words are `poker.export.*` and `poker.report.*` in `strings.ts`; `EXPORTER_KEYS` lists the ones the exporters ask for by name. Spec: `tests/e2e/poker-export.spec.ts` (core gate).

Tests: `pnpm exec vitest run apps/web/test/poker-client.test.ts packages/domain/test/estimation.test.ts packages/application/test/estimation-statistics.test.ts` (and the other `estimation`/`poker` tests of the packages) and `pnpm exec playwright test tests/e2e/poker.spec.ts` (three real tabs, the real relay, axe in light and dark; `CI=1 ... --project=phone` runs it on a phone-sized browser, `--project=webkit` on WebKit). The spec is part of the core gate (`tests/e2e/core.json`). Three more guards belong to the interface: `pnpm exec vitest run apps/web/test/poker-tokens.test.ts` (no hex or rgb colour, no literal font size and no off-scale radius in the poker components and pages, no baseline), `pnpm exec playwright test tests/e2e/poker-themes.spec.ts` (every text 4.5:1 and the edge of every card 3:1 on the start page, the name step and the room in lobby, voting, waiting and revealed, in the nine themes and both variants; in the core gate) and `pnpm exec playwright test tests/e2e/poker-overflow.spec.ts` (a room of eight with 24-character names at 360, 390, 768 and 1440 px in fr, en and `?lang=pseudo`: nothing leaves the screen, no label on two lines, no hint on three; nightly). The design rules are in one page: `docs/design-system.md`, "Scrum Poker: the table and the cards". `pt()` in `apps/web/app/poker/strings.ts` applies `pseudolocalize` under `?lang=pseudo`, and a unit test fails on a key that no screen uses.

## Keeping the pins in sync

One Node version runs in development, CI and production, and `.node-version` is its only source. It is the current LTS (an even major); move it when the next LTS starts.

| File | Follows `.node-version` by |
|---|---|
| `.mise.toml` | reading it (`idiomatic_version_file_enable_tools`), with no second `node` pin; it also pins pnpm and the CI tools |
| `.github/workflows/*.yml` | `node-version-file: .node-version` in every `actions/setup-node` |
| `Dockerfile` | `FROM node:<major>-slim` in both stages (the production image) |
| `package.json` | `engines.node` (`>=<major>`) and the major of `@types/node` |
| Cloudflare builds | read `.node-version` from the repository root |

`scripts/quality/test/runtime-versions.test.ts` (part of `pnpm test`) fails when any of these drifts. To move to a new LTS: edit `.node-version`, run `mise install`, set the Dockerfile base images, `engines.node` and `@types/node` to the new major, then `pnpm verify`.

`pnpm` is pinned in `.mise.toml` and in `package.json#packageManager` (read by Corepack); keep those two equal when bumping it.

## Local factory runner (agent issues on your own Mac)

`pnpm factory:local` runs the factory on the maintainer's machine instead of GitHub Actions: no runner, no daemon, no API key.
It takes the oldest open issue labelled `agent:claude` (or `agent:opus`) **written by the `gh` user who runs it** (`gh api user`; the repository owner is an organization), skipping issues whose `agent/issue-<n>` branch already exists, adds a git
worktree from `origin/main` under the system temp folder, runs the installed `claude -p` there with the model, effort and
max turns of `jobs.implement` in `factory/budget.yaml` (opus only with the `agent:opus` label), then runs `pnpm verify`
and `pnpm commits:check`. When both pass it pushes `agent/issue-<n>` and opens a pull request (`Closes #n`, plus
`Change:` when the issue names one, else the `no-spec` label). A human merges; auto-merge is never enabled.

- `pnpm factory:local --issue 42` works that issue only; `pnpm factory:local --watch 10` polls every 10 minutes.
- The issue text is passed as data. The agent gets a closed tool list (`pnpm install|verify|test|format|lint|typecheck|generate|commits:check`,
  `npx openspec`, `git add/commit/status/diff/log`, file tools), no `gh`, no `git push`, never a permission bypass, and a
  deny list (`pnpm exec|dlx|x|run`, `env`, `curl`, `Read`/`Edit`/`Write` of `~/.ssh`, `~/.config`, `~/.claude`, `~/.aws`, `~/.gnupg`,
  keychains, `~/.npmrc`; same style as the agent workflows). The agent and `pnpm verify` get only `PATH`, `HOME`, `USER`,
  `SHELL`, `TERM`, `LANG`, `TMPDIR` of your environment (so no `GH_TOKEN`); commits are authored as `Claude <noreply@anthropic.com>`.
- **This is not a sandbox.** The agent runs as you: deny rules on Bash and paths are best effort, and a repo script
  it edits (for example in `package.json`) runs under `pnpm verify`. Only your own issues are taken; read the diff
  before you merge.
- The runner is described for Open Factory Spec in `factory/runners/mac-local.yaml` (macOS, aarch64; the factory's
  `workerDefaults` use it with `auth.source: environment`, the local login, no secret); the script stays the executor.
- Needs `gh` logged in and `claude` logged in on the Mac. A failed run keeps its worktree and prints the path.
