# Local AI

RetroBoard has two kinds of helpers. The facilitator bot (reminders, overtime notices, wrap-up checklist) needs no model. The AI helpers are optional and run on the participant's own machine: nothing is sent to a remote AI service, and with no provider every AI feature is hidden.

## Providers

One port, `LlmPort` (`packages/application/src/ai/llm-port.ts`): `available()`, `complete()`, `stream()`. Adapters in `apps/web/app/adapters/ai/`:

| Provider | Adapter | Notes |
|---|---|---|
| Chrome Prompt API | `chrome-prompt.ts` | `LanguageModel`, on device, desktop Chrome only. A model still to download counts as available; the first answer downloads it. |
| Ollama, LM Studio | `openai-local.ts` | OpenAI-compatible, default `http://localhost:11434/v1` (LM Studio: `http://localhost:1234/v1`). The address must be `http://localhost` or `http://127.0.0.1`. The user allows this site in the server's CORS settings (Ollama: `OLLAMA_ORIGINS`). |
| WebLLM | `webllm.ts` | Lazy (the engine is a large download, loaded on first use). Not wired yet: the weights come from a third-party origin that the CSP does not allow. Needs its own ADR before it is turned on. |

The choice is personal and per device (`aiProvider`, `aiUrl`, never synced): Profile, advanced mode, "Local AI". Off by default; picking a provider is the consent, and the panel says where board content goes.

## Companion

An opt-in playful voice between phases (`useCompanion`, `CompanionBubble`; personas Coach, Pirate, Zen monk in the i18n dictionaries, `companion.<persona>.*`). Personal and off by default (Profile, advanced, Companion; "Off" is the mute; "Follow the theme" picks the persona of the board theme). Without a model it shows the fixed line of the persona for the phase, and makes no network call. With a local provider it asks for a fresh line and sends only the name of the phase; after 8 seconds or on any failure the fixed line is shown. The bubble never takes the focus and stays silent while the person is typing. A facilitator can share the line with the room: it is posted as a chat message (no new event type, so the relay learns nothing new).

## Security note (CSP)

The page policy opens `connect-src` for `http://localhost:*` and `http://127.0.0.1:*` only ([ADR-0052](adr/0052-allow-localhost-in-connect-src-for-local-ai-providers.md)). A static site cannot vary the policy per participant, so the two origins are always open and the adapter is the only caller; it refuses any other base URL before a request leaves. What this opens: `fetch` to the loopback interface of the participant's own machine. What stays closed: every other origin, and `script-src`, `style-src`, `frame-src`. Residual risk: script injected in the page could probe local ports; the strict `script-src` is the defence. The relay sees nothing: the traffic never reaches it.

Test: `apps/relay/test/worker.test.ts` (the only `http://` origins of the policy are these two) and `tests/e2e/onedrive-worker-csp.spec.ts` (the policy served by the real Worker; the e2e guard still reports no CSP violation).

## Manual check

1. Chrome desktop: open `chrome://flags`, enable "Prompt API for Gemini Nano", restart. In RetroBoard, Profile, advanced, Local AI: "Chrome (on device)". The status line says "The provider answers."
2. Ollama: `OLLAMA_ORIGINS=http://localhost:8787 ollama serve`, `ollama pull llama3.2`. Local AI: "This computer", leave the address empty. The status line answers; a remote address such as `https://api.example.com/v1` is refused with "Only a local address is allowed".
3. With "Off", or a stopped server, the status says the provider is not available and no AI control appears anywhere.
