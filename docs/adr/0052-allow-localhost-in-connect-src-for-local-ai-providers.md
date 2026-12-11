---
status: accepted
date: 2026-12-11
decision-makers: Moncef Aoudia
---

# Allow localhost in connect-src for local AI providers

## Context and Problem Statement

The change `local-ai-companion` lets a participant turn on an AI provider that runs on their own machine (Ollama or LM Studio, through an OpenAI-compatible API). The page must `fetch` `http://localhost:<port>/v1/...`, which `connect-src 'self' https://hooks.slack.com` blocks. A static site cannot ship a different CSP per participant, so which origins may the policy open?

## Decision Drivers

* Strict CSP, no third-party origin (AGENTS.md hard rules): any exception must be the narrowest possible.
* Board content never goes to a remote AI service; the provider is on the participant's machine.
* Zero infrastructure cost: no proxy through the Worker (it would also see board text).

## Considered Options

* No localhost provider: only the Chrome on-device model, which needs no network call.
* A worker script with its own policy, as for the sync providers (ADR-0051).
* Open `connect-src` for `http://localhost:*` and `http://127.0.0.1:*` in the page policy; the adapter is the only caller.

## Decision Outcome

Chosen option: "Open `connect-src` for `http://localhost:*` and `http://127.0.0.1:*`", because the Ollama and LM Studio ports are chosen by the user, a worker per call would add a build artefact for a feature that is off by default, and these two origins name only the loopback interface of the participant's own machine: no remote host, no script, style, frame, image or form can load from them. The adapter refuses any base URL that is not `http://localhost` or `http://127.0.0.1` (`isLocalUrl`), so the policy and the code allow the same two hosts.

### Consequences

* Good, because nothing leaves the machine: a request to loopback never crosses the network, and `connect-src` only concerns `fetch` and XHR.
* Good, because the exception is two named origins, for `connect-src` only; `script-src`, `style-src`, `frame-src` and the rest stay closed.
* Bad, because an XSS could probe local ports (a port scan of the participant's own machine, with the reply readable only if that server sends CORS headers); the strict `script-src` is the defence, and a local service that answers CORS to any origin is its owner's configuration.
* Bad, because the origins are open for everyone, not only after the opt-in: the opt-in is "the adapter is not used", not a wall.
* Revisit: if a provider worker (ADR-0051) becomes worth its cost, move the origins out of the page policy.

## More Information

OpenSpec change `local-ai-companion` (tasks 2.1 and 2.2), `apps/relay/src/core/headers.ts`, `packages/application/src/ai/llm-port.ts`, `docs/ai.md`. Related: [ADR-0033](0033-allow-one-slack-webhook-origin-in-connect-src.md), [ADR-0051](0051-reach-each-network-place-from-a-worker-of-its-own-one-shared.md).
