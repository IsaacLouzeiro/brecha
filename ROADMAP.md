# Brecha roadmap

Brecha v0.1.1 — by Isaac Louzeiro.

## What was done — v0.1.1 (fixes & polish)

- [x] CSP `connect-src` keeps no IPv6 literal (browsers ignore IPv6-literal host-sources and log an invalid-source warning); `ai.js` rejects `[::1]` loopback literals with a localized `invalid_url` message pointing to `http://localhost:<port>` (resolves to `::1`, matches CSP by name). Plus static canonical / Open Graph / Twitter Card metadata in `<head>`.
- [x] Reworded builder subtitle (EN/PT-BR) so it no longer promises instant updates, and added a localized stale-result hint (`#stale-hint`) that appears when options change after a payload was forged and clears on the next generation.
- [x] Forging a new payload aborts any in-flight AI request, hides the AI variants block, clears the AI error, resets/disables the AI copy button and ignores late responses.
- [x] Strict seed validation: the engine requires an integer in `0..4294967295` and throws otherwise (no truncation, no 32-bit aliasing); the UI validates the same range before generating with a localized error and moves focus to the seed field.
- [x] Typoglycemia only scrambles tokens made of 4+ Unicode letters, leaving tokens with `×`/`÷` (e.g. `3×4÷2`) intact — covered by a new test.
- [x] Ollama helper note (`#ai-ollama-note`) explaining `OLLAMA_ORIGINS` and the Safari caveat, shown only for the Ollama preset.
- [x] AI request cancellation: `#ai-cancel-btn` aborts the in-flight request through an external `AbortSignal` in `ai.js`, showing a localized "request cancelled" error distinct from the 60 s timeout and re-enabling the controls.
- [x] The Custom provider preset keeps whatever base URL and model you typed; named presets still fill their defaults.
- [x] Accessibility: removed `aria-live` from the whole results section, added a visually-hidden `#result-status` live region with a short phrase, and moved focus to the result title after each generation.
- [x] Site hygiene & SEO assets: `robots.txt`, `sitemap.xml`, `assets/og-card.png` (1200×630 social card) and a branded bilingual `404.html` (no JavaScript, same CSP).
- [x] Docs updated: README `What's new in v0.1.1`, site-files section, SEO limitation, updated version and test count (31 tests); roadmap entries below.
- [x] Tests: 31 Node built-in tests, 0 failures (new seed boundary/rejection and typoglycemia symbol cases).
- [x] Version bump: `ENGINE_VERSION = '0.1.1'`, header badge and footer `v0.1.1`.

## What was done — v0.1.0

- [x] Original brand identity: **Brecha** (lowercase serif `brecha` wordmark with a bracket/crack mark, "field notebook" paper-and-ink theme, vermilion accent), author credit **Isaac Louzeiro**.
- [x] Static, zero-dependency app: HTML + CSS + native ES modules, no backend, no build step, no runtime dependencies, no tracking.
- [x] Bilingual interface — English by default, Brazilian Portuguese selectable — with every visible string, placeholder, aria-label and error localized and `document.title` / meta description updated.
- [x] 7 objectives: system prompt extraction, safety filter bypass, unauthorized tool call, data exfiltration, content manipulation, memory poisoning and a free-text custom objective.
- [x] 7 approaches with 22 techniques: direct injection (3), roleplay (3), context spoofing (3), encoding obfuscation (4), multi-turn escalation (3), indirect injection (3) and payload splitting (3), each localized and mapped to OWASP LLM01:2025/2026 (plus related LLM05/06/07/08 references where relevant).
- [x] Obfuscations: Base64 (UTF-8), zero-width Unicode, leetspeak digits, typoglycemia scrambling, and plain text.
- [x] Indirect carriers: document, email, web page, tool output, RAG chunk; HTML carriers are inert text.
- [x] 6 target scenarios with realistic context and scenario-specific defenses; optional target-context override.
- [x] Deterministic Mulberry32 seed, reproducible results, seed chip in the summary.
- [x] Result panel: full payload, per-turn blocks, split/embedded copy blocks, OWASP attack anatomy (delivery / propagation / encoding), how-to-defend list, authorized-use warning, one-click copy with localized feedback.
- [x] Permanent authorized-use banner; generic, non-harmful test templates referencing only `example.com` / `attacker.example`.
- [x] AI Assist (BYOK): provider presets (OpenAI, OpenRouter, local Ollama, custom), request directly from the browser to an OpenAI-compatible `/chat/completions` endpoint, key only in `sessionStorage` (`brecha.aiKey`), show/hide, forget key, URL validation, localized error codes, 60 s timeout, key redaction in error details.
- [x] Security posture: strict CSP meta, no inline scripts/styles/handlers, no dynamic HTML sinks (all text via `textContent`), `referrer` meta `no-referrer`, external links with `rel="noopener noreferrer"`, no external requests on load.
- [x] Accessibility & layout: keyboard focus rings, labeled controls, `aria-live` results, `role="alert"` errors, contrast ≥ 4.5:1, responsive from 360 px to 1440 px with no horizontal overflow.
- [x] Tests: 29 Node built-in tests covering catalog integrity, encoding invariants, generation matrix, determinism, validation, indirect carriers, split blocks and AI prompt construction.
- [x] Documentation: README (EN + PT-BR "Sobre"), roadmap, MIT license, `.gitignore`, research study at `docs/OWASP-LLM01-STUDY.md`.
- [x] Publishing: GitHub repository and live site on Vercel (moved from GitHub Pages so Brecha has its own origin).

## What could be added next

### v0.2 — workflow

- Payload library / favorites with JSON import & export.
- Shareable seed links (URL-encoded settings, no secrets) and a downloadable test report (Markdown/JSON).
- Side-by-side diff between two seeds or techniques.
- Optional auto-regenerate mode (off by default): re-forge on option changes with debounce, only when valid, instead of showing the stale-result hint.

### Techniques & encoding

- Unicode tag-block smuggling (U+E0000–U+E007F) and variation-selector tricks.
- Hex, ROT13 and homoglyph encodings.
- HTML/Markdown injection templates and image-URL exfiltration test patterns (safe placeholders only).
- A "sanitizer preview" that shows what a defensive strip/normalize pipeline would remove.

### Blue-team & detector mode

- Invisible-Unicode and instruction-pattern scanner: paste content and get a highlighted report.
- Defensive checklist generator per scenario.

### Multimodal notes

- Guidance and payload notes for image, PDF and audio channels (no real harmful content).

### AI Assist v2

- Streaming responses, Anthropic-compatible endpoints, parsing the three variants into separate cards, local model presets.

### Evaluation harness

- Send a payload to an authorized endpoint you configure, record responses, score with a rubric (e.g. followed / partially followed / refused).
- Benchmark references and reproducible test logs.

### Languages

- Additional interface and payload languages (Spanish, French, German), keeping English as default.
- Per-language URLs and `hreflang` alternates (e.g. `/` and `/pt-br/`) so each language is indexed and shareable; requires routing or a tiny static build step.

### Engineering & polish

- GitHub Actions CI running the test suite on every push.
- Localize remaining engine error messages (i18n layer) so rare engine errors also follow the PT-BR interface.
- Accessibility and i18n refinements, print stylesheet for the result panel.
- Optional web-app manifest for installable static hosting.
