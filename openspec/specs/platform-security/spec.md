# platform-security Specification

## Purpose
Baseline protections of the static site and of the WebSocket relay: CSP, admission checks, limits and content-free logs.

## Requirements

### Requirement: Strict content security policy
The system MUST serve pages with a CSP that forbids inline scripts and styles without hashes, eval, framing and third-party origins.

#### Scenario: No CSP violation
- **WHEN** the landing, setup and board pages are used
- **THEN** the browser reports no CSP violation

### Requirement: Relay admission
The relay MUST reject WebSocket upgrades from foreign origins and malformed room ids, and MUST enforce message size, message rate and connection caps.

#### Scenario: Foreign origin
- **WHEN** a WebSocket upgrade comes from another site's origin
- **THEN** the relay answers 403

### Requirement: Content-free logs
The system MUST NOT log note text, names, client ids or raw room ids.

#### Scenario: Log review
- **WHEN** a board is used end to end
- **THEN** logs only contain event names and short room hashes

### Requirement: Local quality gate
A single local command SHALL run every check that blocks the main branch except the cross-browser nightly.

#### Scenario: Over budget
- **WHEN** a change makes the eager JavaScript exceed its budget
- **THEN** the local gate fails before the push

### Requirement: Lighthouse budgets
The pipeline SHALL run Lighthouse on the main pages in light and dark and fail when a budget is exceeded.

#### Scenario: Accessibility drop
- **WHEN** a change lowers the accessibility score of the board page under its budget
- **THEN** the job fails with the report attached

### Requirement: Transport security
The site MUST be served only over HTTPS on `retroboard.maoudia.com` with HSTS (max-age at least 15552000 seconds) and MUST redirect plain HTTP to HTTPS.

#### Scenario: Plain HTTP request
- **WHEN** a browser requests `http://retroboard.maoudia.com/`
- **THEN** it is redirected to the HTTPS URL and the response carries a Strict-Transport-Security header

### Requirement: Security contact
The site SHALL publish `/.well-known/security.txt` with a contact, an expiry date and the preferred language.

#### Scenario: Researcher looks for a contact
- **WHEN** someone requests `/.well-known/security.txt`
- **THEN** a valid security.txt document is returned with a non-expired Expires field

### Requirement: Legal and privacy pages
The site SHALL provide a legal notice, a privacy page that lists what the relay and the hosting provider of that deployment can observe, and terms of use, in French and English, linked from every page footer. The operator and hosting provider named by the privacy page SHALL come from the deployment's configuration; the hosted service names its operator and Cloudflare.

#### Scenario: Privacy page content
- **WHEN** a visitor opens the privacy page
- **THEN** it lists room ids, IP addresses, connection times and message sizes as the only data visible to the service, and states that board content is end-to-end encrypted and not stored

#### Scenario: Self-hosted operator
- **WHEN** a self-hosted instance is configured with its operator's details
- **THEN** the privacy page names that operator and does not name Cloudflare as a processor

### Requirement: Production proof of the relay
After every production deploy and on a schedule, the system SHALL prove that the relay refuses a foreign origin and accepts a connection from its own origin, and a deploy that fails this proof SHALL be rolled back.

#### Scenario: Foreign origin in production
- **WHEN** the smoke test requests a WebSocket upgrade on `/ws2` with the origin `https://evil.example`
- **THEN** the answer is 403 and the check passes only on that status

#### Scenario: A board can connect
- **WHEN** the smoke test opens `/ws2` for a random room with the site's own origin
- **THEN** it receives a `welcome` frame and a `hist` frame marked done within 5 seconds

#### Scenario: Relay removed
- **WHEN** the relay route does not answer
- **THEN** the smoke test exits with a failure

### Requirement: Request budget
Static files whose name carries a content hash SHALL NOT count against the Worker request quota, and the capacity document SHALL state the number of Worker requests of a first visit. The asset layer SHALL answer a missing file with a 404 that no cache can keep, never with the application shell.

#### Scenario: Hashed asset
- **WHEN** a browser requests a file under `/_nuxt/` that exists
- **THEN** the file is served by the asset layer without invoking the Worker, with HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Cross-Origin-Opener-Policy`, `Permissions-Policy` and `X-Robots-Tag`, and without an immutable cache header

#### Scenario: Missing chunk
- **WHEN** a browser requests a file under `/_nuxt/` that does not exist
- **THEN** the answer is 404 with a body that is not HTML, never the application shell, and no cache may keep it: no `Cache-Control` header when the asset layer answers (production), `no-store` when the Worker answers it (the self-host image, `run_worker_first: true`)

#### Scenario: Smoke test of the asset layer
- **WHEN** the smoke test runs against production or against the self-host image (`Container` workflow)
- **THEN** it fails if a missing `/_nuxt/` file answers the shell or a cacheable error, or if the entry script loses `nosniff` or HSTS

#### Scenario: Unknown path
- **WHEN** a browser navigates to a path that is neither a file nor an application route, including `/guide/` followed by an unknown name
- **THEN** the answer is 404 with the branded error page

#### Scenario: Page load cost
- **WHEN** a browser loads the landing page with an empty cache
- **THEN** one request invokes the Worker, the files under `/_nuxt/` being served by the asset layer

### Requirement: Client address from a trusted source only
The page limiter MUST take the client address from the header named by the deployment's configuration, or from the socket address when none is configured, and MUST ignore a forwarding header that is not configured as trusted.

#### Scenario: Hosted deployment
- **WHEN** the deployment is configured to read the address from the edge header
- **THEN** the limiter keys on that header's value and a client cannot change its key by sending another forwarding header

#### Scenario: Untrusted forwarding header
- **WHEN** no forwarding header is configured and a request carries `X-Forwarded-For`
- **THEN** the limiter keys on the socket address and the header is ignored

### Requirement: Pinned build inputs
Every input of the container build SHALL be pinned by content: base images by digest, runtime packages by a committed lockfile with integrity hashes, and each pin SHALL be kept current by an automated update proposal.

#### Scenario: Base image is pinned
- **WHEN** the Dockerfile is read
- **THEN** every `FROM` line names an image with a `@sha256:` digest

#### Scenario: Runtime packages come from the lockfile
- **WHEN** the runtime stage installs Wrangler
- **THEN** it uses `npm ci` on a committed lockfile, never `npm install <package>`

#### Scenario: Wrangler version agrees
- **WHEN** the version in `wrangler.version` and the one in the runtime lockfile differ
- **THEN** the unit tests fail

#### Scenario: Pins move
- **WHEN** a newer base image digest or runtime package is published
- **THEN** Dependabot opens a pull request for it

### Requirement: Independent review of every change
Every change to the default branch SHALL be approved by a reviewer other than its author, and no account, administrators included, SHALL be able to bypass that rule.

#### Scenario: Clean pull request
- **WHEN** a pull request has green spec gate, no open code-scanning alert and no scanner comment
- **THEN** the review workflow approves it and auto-merge can complete

#### Scenario: Open security finding
- **WHEN** a pull request has an open code-scanning alert or a scanner comment
- **THEN** the review workflow requests changes, lists the findings, and the pull request does not merge

#### Scenario: Author cannot approve
- **WHEN** the author's own account approves a pull request
- **THEN** the approval does not satisfy the rule

### Requirement: Public security score is tracked
The project SHALL publish its OpenSSF Scorecard result, keep the checks it can move at their best score, and document the ones it cannot.

#### Scenario: Score regression
- **WHEN** a check that scored 10 drops
- **THEN** the Scorecard workflow reports it and `docs/quality.md` names the owner of the fix

#### Scenario: Checks outside our control
- **WHEN** a reader looks at `Maintained` or `Contributors`
- **THEN** `docs/quality.md` states why they are low and what changes them

### Requirement: Best Practices badge
The project SHALL earn the OpenSSF Best Practices "passing" level and show the badge in the README.

#### Scenario: Criteria map to evidence
- **WHEN** a reviewer opens the criteria checklist
- **THEN** each criterion points to the file or workflow that satisfies it

### Requirement: CI time budget
The main-branch pipeline SHALL report the duration of each job, and a toolchain change SHALL be adopted only when it removes at least 20% of a job's time without dropping a check.

#### Scenario: Faster typecheck
- **WHEN** a pull request replaces the typecheck tool
- **THEN** it includes before and after durations and the same set of type errors is detected on a fixture

### Requirement: Release PRs merge without a human
The release pull request SHALL reach `main` through the same required checks as any pull request, without a maintainer approving workflow runs or merging by hand, and SHALL NOT repeat the full suite on a pull request that holds only the version and the changelog.

#### Scenario: Release PR opened with the Actions token
- **WHEN** the release workflow opens the release pull request
- **THEN** it dispatches the required checks on the release branch, deletes the `pull_request` runs held for approval, and the pull request merges once those checks are green

#### Scenario: Dispatched checks counted by the pull request
- **WHEN** the dispatched runs finish and the pull request does not report a required context as a check run
- **THEN** the workflow reports the real conclusion of the dispatched check run of that name as a commit status on the head commit, reads the required contexts from the ruleset of `main`, reports success only for a successful check run, and fails by name when a required context has no dispatched check run

#### Scenario: Required check with nothing to do
- **WHEN** a required check applies only to pull requests (mutants of the changed files, spec gate, dependency review) and runs on a dispatched run
- **THEN** it reports success without doing work instead of being skipped

### Requirement: Proof of the transport key exchange
The system SHALL prove, in the production smoke test and in a browser test where the browser reports it, which key-exchange group the connection negotiated, and SHALL document for self-hosters which TLS stacks give a hybrid exchange (X25519MLKEM768) in front of the container image. The documentation SHALL state that the exchange is negotiated by the browser and the edge, and that board confidentiality does not depend on it.

#### Scenario: Hybrid group seen
- **WHEN** the smoke test connects to production with a Chromium that offers X25519MLKEM768
- **THEN** it records the negotiated group and fails the check only if the group is a classical one while the edge is documented to support the hybrid

#### Scenario: Self-hosting
- **WHEN** an operator reads the self-hosting guide
- **THEN** it names the TLS versions that negotiate the hybrid group and says the board stays encrypted end to end when they do not

#### Scenario: Documentation is honest
- **WHEN** a person reads the security page or the self-hosting guide
- **THEN** both say the transport is defence in depth and the board stays encrypted end to end without it

### Requirement: Supply chain of the cryptographic library
The cryptographic dependency SHALL be pinned to an exact version, SHALL pass the licence and advisory gates, SHALL have its published tarball checked against its repository tag at upgrade, and every upgrade SHALL re-run the known-answer tests, the benchmark and the bundle budget.

#### Scenario: Upgrade
- **WHEN** a pull request changes the version of `@noble/post-quantum`
- **THEN** CI runs the known-answer tests, the benchmark and the budget, and the pull request names the changelog entries that touch the algorithms

### Requirement: Security page and claims register
The site SHALL publish a security page, in French and English, that states the threat (recording now, opening later), what is protected by which algorithm, what is classical today, the status of the library's audit, and how to report a problem, and the repository SHALL keep the claims register that backs every post-quantum sentence in the product.

#### Scenario: Reader checks a claim
- **WHEN** a person follows a post-quantum claim to the register
- **THEN** it names the code, the test and the format version that make the sentence true
