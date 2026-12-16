# Brecha roadmap

Brecha v0.1.0 — by Isaac Louzeiro.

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
- [x] Publishing: GitHub repository and live GitHub Pages site.

## What could be added next

### v0.2 — workflow

- Payload library / favorites with JSON import & export.
- Shareable seed links (URL-encoded settings, no secrets) and a downloadable test report (Markdown/JSON).
- Side-by-side diff between two seeds or techniques.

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

### Engineering & polish

- GitHub Actions CI running the test suite on every push.
- Accessibility and i18n refinements, print stylesheet for the result panel.
- Optional web-app manifest for installable static hosting.
