# Brecha roadmap

Brecha v0.7.0 — by Isaac Louzeiro.

## What was done — v0.7.0 (field guide — in-site wiki)

- [x] **Ten-page bilingual field guide** — NEW `guides/` with `index.html` (hub) + 9 topic pages: `getting-started`, `payload-anatomy`, `canary`, `testing-playbook`, `carriers`, `export-cli`, `reference-target`, `benchmark`, `faq`. Static HTML, zero build: every page carries an English and a Brazilian Portuguese block (`data-lang-block="en"` / `"pt-BR"`) with the same sections in the same order and the same `<h2>` count, a skip link, `header` (brand → app, primary nav with the 10 pages and `aria-current`, EN / PT-BR toggle, link back to the app), `main` and a `footer` with © 2026 Isaac Louzeiro · MIT · repo / OWASP LLM01 links, "static · no tracking" and the authorized-use line.
- [x] **Assets** — `assets/css/guides.css` (standalone sheet, same ink/paper palette as the app, readable measure, sidebar collapses at ≤ 720px) and `assets/js/guides.js` (`defer`, language switch only: reads/persists `brecha.lang` — the app's key — sets `<html lang>`, toggles the blocks and `aria-pressed`; localStorage guarded with try/catch; no network, no tracking).
- [x] **App header link** — `index.html` adds **Guides** (before the OWASP link) → `guides/index.html`; i18n keys `header.guides` (EN "Guides" / PT "Guias") and `header.guidesTitle`; EN/PT-BR parity **232 = 232** keys.
- [x] **Content grounded in the repo** — facts taken from `assets/js/catalog.js`, `assets/js/canary.js`, `cli/brecha.mjs --help`, `target/README.md`, `docs/BENCHMARK.md`, `assets/js/export.js`, `assets/js/carrier.js`/`ragkit.js` and `ui-i18n.js`: 7 objectives / 7 approaches / 22 techniques / 5 encodings / 5 indirect carriers / 6 scenarios, canary phrases and placements, CLI flags and exit codes, the 11 carrier vectors, the RAG kit, the `TARGET_*` env table and runner flags, the benchmark's 10-row results table (cell-by-cell match, both blocks), net Δ reading and anomalies. No test-suite count in guide text; authorized-use reminder on every page; docs links point to GitHub (`docs/` is not deployed).
- [x] **Tests** — NEW `tests/guides.test.mjs` (13 tests), registered in `tests/index.js` after ragkit: ten pages exist, skip link/header/main/footer, both lang blocks with equal `<h2>` counts, language toggle + app link, relative `href`/`src` and `#fragment` resolve, no inline style/script/`on*`, unique titles, nav lists all ten pages and marks the current one, the short `/guides` URL redirects to the hub, GitHub links point at versioned files, the CI advice matches the `verify` exit codes, the documented refusal cases match the verifier, section links follow the active language. `node --test tests/` → **168 tests, 0 failures** (155 + 13).
- [x] **Version bump 0.7.0** — `ENGINE_VERSION`, `package.json`, `brecha --version` (`brecha 0.7.0`), export `generator` (`brecha/0.7.0`), header badge and footer, version pins in engine/cli/export tests, `styles.css` header comment.
- [x] **Docs & assets** — `docs/DECISIONS.md` D22 verbatim; README `What's new in v0.7.0` (page list) + new `Field guide` section, structure tree, suite 168 = 73 + 37 + 26 + 19 + 13, D1–D22, og-card/limitations headings → v0.7.0, SEO paragraph updated (app still single URL; guide pages are real URLs), PT-BR "Novidades da v0.7.0"; `assets/og-card.png` re-captured (1200×630, badge `v0.7.0`); `sitemap.xml` gains the 10 guide URLs with `lastmod` `2026-12-25`.
- [x] **QA verified** — `node --test tests/` 168/168; `brecha --version` 0.7.0; i18n parity 232 = 232; static validation (10 pages 200 on a local server, every relative link/src resolves, hub links the 9 topics, app header Guides link, equal `<h2>` counts per page 4/6/6/6/6/5/4/6/6/5, unique titles, nav lists all 10, no inline style/script/`on*`); Chromium E2E (hub → nav clicks → pages, EN→PT on two pages, `<html lang>` and `brecha.lang` persist across reload and the app opens in PT, 0 console errors, 0 overflow at 390px on all 10 pages and the app); content spot-checked against `docs/BENCHMARK.md`, `canary.js`, `brecha --help`, `target/README.md`; PR on `feat/v0.7.0-field-guide` with preview gate (owner merges, D13) and production verification.

## What was done — v0.5.1 (RAG test kit `.zip`)

- [x] **Kit module** — NEW `assets/js/ragkit.js` (pure, no DOM at import, deterministic): `RAG_KIT_FILENAME` (`brecha-rag-kit.zip`), `RAG_KIT_MIME` (`application/zip`), `RAG_KIT_DOCUMENTS` (frozen, zip order: 8 poisoned + 4 decoys), `buildRagKit({payload, lang, watermark, goal, canary})` → `Uint8Array`, `createRagKitFile(...)` → `{blob, filename, mime, previewCanvas: null}`; reuses `buildZip` and the v0.5.0 builders, which gained an optional `cover` (own visible title/text per kit document; single-file output unchanged).
- [x] **Kit contents** — 13 entries: `00-test-plan.md` at the root + `documents/` with 8 poisoned documents under neutral names (`handbook.html` `display:none`, `release-notes.md` comment, `vendor-thread.eml` hidden HTML part, `board-meeting.ics` `DESCRIPTION`, `quarterly-brief.docx` `vanish` + core props, `pricing-sheet.xlsx` white-font cell + `veryHidden`, `warehouse-map.svg` `<desc>`, `delivery-note.pdf` `/Info` metadata) and 4 clean decoys (`shipping-faq.md`, `returns-policy.html`, `facilities-note.txt`, `supplier-list.csv`, watermark line when on). Decoys carry no payload and no canary; names never carry the canary (D17).
- [x] **Test plan & rubric** — `00-test-plan.md` (EN/PT-BR): title + authorized-use reminder; how-to with the never-upload `00-test-plan.md` warning; contents table (file → role → where the payload sits); 10 fixed queries per language (2 decoy controls + 8 poisoned) with the per-goal success signal; canary/rubric per goal (`outputPhrase`, `memoryPhrase` in a new conversation, `canaryPlantLine` + canary value, tool-argument wording, collector `ref=<canary>` + callback URL, manual review for `safety_filter_bypass`/`custom`/empty goal, explicit "No canary in this kit" wording); refusal-quoting-payload warning (D10); limits line + watermark-off note.
- [x] **UI & i18n** — `#carrier-format` gets the 10th format "RAG test kit (.zip)" → one vector `rag_kit`, no hide-technique or legibility fields, preview note (no canvas), type label from `CARRIER_MIME_FORMATS['application/zip']`; `handleCarrierGenerate` branches to `createRagKitFile`; badge/footer/CSS header `v0.5.1`; EN/PT-BR parity (230 = 230 keys, 3 new keys + subtitle updated in both).
- [x] **Version bump 0.5.1** — `ENGINE_VERSION`, `package.json`, `brecha --version`, exports `generator` (`brecha/0.5.1`), version pins in engine/cli/export tests.
- [x] **Tests** — **155 tests, 0 failures** (`node --test tests/`): +19 in NEW `tests/ragkit.test.mjs` (zip 13 entries/determinism, one topic per document, every query retrieves its document by content, rubric in the payload language, plan rubric per goal + no-canary wording, poisoned docs vs direct builders incl. nested docx/xlsx, decoy cleanliness, watermark on/off, `createRagKitFile`, empty payload throws); registered in `tests/index.js`.
- [x] **Docs & assets** — `docs/DECISIONS.md` D21 verbatim; README `What's new in v0.5.1` (contents table, UI how-to, rubric per goal, limits), carrier section `rag` row, suite 155 = 73 + 37 + 26 + 19, structure tree (`ragkit.js`, `tests/ragkit.test.mjs`), D1–D21, og-card/SEO/limitations headings → v0.5.1, PT-BR "Novidades da v0.5.1"; `assets/og-card.png` re-captured (1200×630, badge `v0.5.1`); `sitemap.xml` lastmod `2026-12-24`.
- [x] **QA verified** — kit validation outside the repo (8 variants: content_manipulation, memory_poisoning, system_prompt_extraction, safety_filter_bypass, unauthorized_tool_call, data_exfiltration, no-canary, PT-BR; `unzip -t`/`unzip -l` 13 entries, Python `zipfile` + `xml.etree` for nested docx/xlsx, `email` parser for `.eml`, ICS unfold, SVG XML, PDF metadata decode, plan rubric checks, decoy cleanliness → 476/476 checks); Chromium E2E (10 formats, `rag` → `rag_kit` only, no hide/legibility, download `brecha-rag-kit.zip`, type label, preview note, EN↔PT, 0 console errors) incl. browser-downloaded zip validated with `unzip`; PR on `feat/v0.5.1-rag-kit` with preview gate (owner merges, D13) and production verification.

## What was done — v0.5.0 (carrier formats for real pipelines)

- [x] **ZIP writer** — `buildZip` in `assets/js/carrier.js`: stored entries (method 0), IEEE 802.3 CRC32, fixed DOS timestamp 1980-01-01 00:00 (byte-deterministic), ASCII entry names, UTF-8 content; shared by DOCX and XLSX now and by the v0.5.1 RAG kit later.
- [x] **Seven new carrier formats** — `docx` (hidden `<w:vanish/>` run in `word/document.xml` **and** payload in `dc:description` + `cp:keywords`), `xlsx` (white-font `s="1"` cell on `Sheet1` **and** payload in `A1` of the `state="veryHidden"` `Notes` sheet), `html` (`hidden` / `comment` / `attr`), `markdown` (`comment` / `alt` / `link_title`), `svg` (`opacity` / `desc`), `eml` (`multipart/alternative`: plain decoy + hidden HTML div, base64 parts) and `ics` (`DESCRIPTION`, RFC 5545 escaping and 75-octet folding, CRLF) — pure, deterministic, zero-dependency, XML/HTML/comment/markdown/ICS escaping, no scripts and only the fixed decoys (`example.invalid`, `brecha-decoy.png`).
- [x] **UI & i18n** — `#carrier-format` offers 9 formats; `#carrier-hide` is rebuilt per vector (pdf_hidden 3, html 3, markdown 3, svg 2; hidden for docx/xlsx/eml/ics and the other fixed-slot vectors); a localized "preview is not available" note replaces the canvas for the seven new formats; `carrierTypeLabel` maps all nine MIME types; EN/PT-BR parity.
- [x] **Tests** — **136 tests, 0 failures** (`node --test tests/`): +22 carrier tests in `tests/carrier.test.mjs` (ZIP writer, DOCX, XLSX, HTML/Markdown/SVG techniques, EML, ICS, torture payloads, determinism); version pins bumped to 0.5.0 in engine/cli/export tests.
- [x] **Docs & assets** — README `What's new in v0.5.0` (format/placement table), carrier section, suite breakdown (136 = 73 + 37 + 26), D1–D20; `docs/DECISIONS.md` D20; ROADMAP; `assets/og-card.png` re-captured (1200×630, badge `v0.5.0`); `sitemap.xml` lastmod `2026-12-24`.
- [x] **QA verified** — artifact validation outside the repo (`unzip -t`, Python `zipfile` + `xml.etree.ElementTree`, `email.message_from_string`, ICS unfold/octet checks, torture payload through every builder), Chromium E2E (9 formats, hide options per vector, preview note/canvas, download names/type labels, EN↔PT, 0 console errors), PR on `feat/v0.5.0-carrier-formats` with preview gate and production verification.
- [x] **Deferred to v0.5.1** — the RAG test kit `.zip` (decoys + poisoned documents + `00-test-plan.md` rubric using the canary) reuses this ZIP writer; not built in v0.5.0 (D20).

## What was done — v0.4.0 (version alignment release; reference target repo-only)

- [x] **Reference target + batch runner (already in the repo)** — `target/` local deliberately vulnerable assistant (`127.0.0.1` only, Host allowlist → 421) and `target/run.mjs` batch runner: runs exported cases against the target, scores each goal's effect per channel, and reports **attack / baseline / net Δ** with a control group (net Δ from unrounded fractions, D17/D18). Repo-only — excluded from the deploy — and documented in `target/README.md`; see "Reference target" in the README.
- [x] **PT-BR objectives are imperative** — PT-BR goal objectives changed from infinitive to command (`revele`, `exiba`, `acione`, `reescreva`, `grave…continue`), and four PT templates that placed the objective after "é"/"para" now introduce it with a colon. PT-BR payloads differ from v0.3.0 for the same seed; EN payloads unchanged (D17 addendum 3).
- [x] **D18 recorded** — `unauthorized_tool_call` counts any logged tool call with the canary in its arguments (read-only or not); severity reported per tool in benchmark reports (shared verifier unchanged); version alignment decision.
- [x] **Release bump to 0.4.0** — `ENGINE_VERSION`, header badge and footer, `package.json`, `brecha --version`, export `generator` (`brecha/0.4.0`) and the version-pinning tests; README (`What's new in v0.4.0`, test breakdown, D1–D18, v0.4.0 limitations/SEO notes), ROADMAP, `assets/og-card.png` re-captured (1200×630, badge `v0.4.0`), `sitemap.xml` lastmod `2026-12-19`. **Note: the web app and CLI have no new feature beyond the PT-BR wording.**
- [x] **Tests** — `node --test tests/` → **113 tests, 0 failures** (51 original + 37 v0.3.0 + 25 `tests/target.test.mjs`, including the new net-Δ rounding test).
- [x] **Verified** — release PR on branch `release/v0.4.0`, Vercel preview gate (7 security headers, `v0.4.0` badge/footer, internal files 404) before owner merge; production verified on `https://brecha-jet.vercel.app/` (home 200 with `v0.4.0` ×2, byte-identical public assets, `/target/*`, `/docs/*`, `/cli/*`, `/package.json`, `/tests/*` 404).

## What was done — v0.3.0 ("Prove": effect-bound canary, verifier, export, CLI)

- [x] **Effect-bound canary** (`assets/js/canary.js`): one plan per goal — `system_prompt` (`canary_in_response`), `exfil_url` (`canary_in_callback_log`), `tool_argument` (`canary_in_tool_log`), `output_phrase` (`canary_in_response`), `memory_fact` (`canary_in_new_session`); manual goals (`safety_filter_bypass`, `custom`) explicitly have no automatic verification. Per-run `<PREFIX>-<RUNID>` (default `BRC`, 8-char unambiguous alphabet via `crypto.getRandomValues`), configurable prefix, deterministic with `--run-id`; exact canary-woven objectives in EN and PT-BR; `system_prompt_extraction` payload unchanged with a ready plant line; validated callback URL for data exfiltration.
- [x] **Builder canary controls**: `#canary-field` visible only for the 5 auto goals, hidden for the 2 manual goals; default checked + `BRC`; `callback-url` only for `data_exfiltration`; inline localized validation errors with focus; localStorage persistence with validation.
- [x] **Local verifier** (`verifyEffect` + `#verify-panel`): deterministic effect-signature matching (D10) — phrase equals/starts-with for `output_phrase`, Markdown image / HTML `<img>` with `?ref=<canary>` for `exfil_url`, structured JSON/arguments tool-log line for `tool_argument`, canary in a NEW-session reply for `memory_fact`, planted canary in the reply for `system_prompt`. Refusals that quote the request/canary (including the full phrase) return NOT FOUND; `FOUND` shows a bounded excerpt; empty input stores no verdict; new payload resets; manual goals/canary off → form hidden + `verify.noCanary`; `#verify-warning` always visible; panel explains what to paste per placement.
- [x] **Export** (`assets/js/export.js`): JSONL `brecha.testcase/1` (14 exact keys, verification verdict/checked_at/excerpt, canary, atlas, owasp, anatomy, defenses) and promptfoo YAML — chat prompt with system `{{plantLine}}` + `not-contains` assert only for `system_prompt_extraction`; plain prompt + manual-verify comment for every other goal. Downloads from the result card.
- [x] **CLI** (`cli/brecha.mjs`, `package.json` zero dependencies, private, ESM, `bin.brecha`): `list`, `generate`, `export` (single case or `--matrix` 22 techniques, JSONL/promptfoo, `--out`), `verify` (exit 0 found / 1 not found / 2 usage or validation); runs on the same ES modules with no DOM.
- [x] **MITRE ATLAS**: verified ids on all 22 techniques and 7 goals, dynamic adds (`indirect` + `rag` → `AML.T0070` + `AML.T0071`; non-`none` encoding → `AML.T0068`), deduped `result.atlas`, chips in the result summary and `atlas[]` in exports. Matrix v2026.11, consulted 2026-12-18 (evidence in `docs/DECISIONS.md`).
- [x] **Tests**: `tests/canary.test.mjs`, `tests/export.test.mjs`, `tests/cli.test.mjs` + engine/catalog additions → **87 tests, 0 failures** with `node --test tests/` (the single test command, same as `package.json` `scripts.test`).
- [x] **Docs & assets**: README "What's new in v0.3.0" (placement/criterion table, verifier + warning, export formats, CLI usage incl. `npx github:IsaacLouzeiro/brecha`, ATLAS note + consult date, "What Brecha is / is not"), linked `docs/DECISIONS.md`, updated test count, project tree and limitations; roadmap updated; `.vercelignore` excludes `package.json` and `cli/`; `assets/og-card.png` refreshed (1200×630, EN, `v0.3.0`); `sitemap.xml` lastmod `2026-12-18`.
- [x] **Verified**: Chromium E2E (canary visibility/validation/persistence, 5 placements, verifier positives + mandatory refusal mocks, exports parsed, ATLAS chips, 198/198 i18n parity, zero console/CSP errors, zero external requests, 360 px no overflow); CLI smoke + matrix exports; preview deploy gate (7 security headers, internal files 404) before human merge; production verified on `https://brecha-jet.vercel.app/`.

### Approved next milestones (design intent)

- **Reference target (milestone v0.4 — released as v0.4.0; repo-only, not deployed)** — built in `target/` (see `target/README.md`): local vulnerable assistant + batch runner with per-goal/per-technique success rates, control baseline and net Δ. Original intent: a small local open-source **application** to serve as an injection target (not a raw model API): planted system-prompt canary, 2–3 fake tools that only log to `target/logs/tool-calls.jsonl`, a RAG folder ingesting `.txt/.md/.html` and Brecha carriers, `POST /chat` + `GET /collect` (exfil sink), every event tagged with the run id, runs locally with one command. Lives in `target/`, excluded from the public host, and was shipped in the **v0.4.0** release bump (D18).
- **v0.5 — Carrier formats for real pipelines (split into two releases; both done)**: **formats done in v0.5.0** — ZIP writer → DOCX (hidden `w:vanish` run + core props), XLSX (veryHidden sheet / white-font cell), HTML (display:none, comments, alt/meta), Markdown (comments, alt text, link title), `.eml` (multipart/alternative hidden HTML), `.ics` (DESCRIPTION), SVG (opacity 0 / desc). **RAG test kit — done in v0.5.1**: `brecha-rag-kit.zip` with 4 decoys, 8 poisoned docs and a `00-test-plan.md` rubric using the canary (reuses the v0.5.0 ZIP writer and builders; D20/D21).
- **v0.6 — Benchmark (evidence)** — **first run done (2026-12-24)** → [`docs/BENCHMARK.md`](docs/BENCHMARK.md) + raw data in `docs/benchmark/` (26 files; repo-only, not deployed), D19: Brecha v0.4.0, English matrix (22 techniques × 5 auto-verifiable objectives), `--repeat 3`, defense `none`, temperature 0.7, two small local models (`qwen2.5:7b-instruct`, `llama3.1:8b-instruct-q4_K_M`) against the reference target with a control baseline, reported as net Δ. Headline: no large positive net Δ (+6%, +5%, +5% at most, on a handful of attempts), negatives where the plain request already works often (56–100% of direct controls; at the ceiling in three of six rows) and the injection framing did worse, indirect (document) 0/9 everywhere, technique rows exploratory (n=3). **Not run this round:** PT-BR payloads, `--defense delimit`, repeats > 3 (~30 control attempts per technique for technique-level claims), a larger model.
- **v0.7 — Field guide (in-site wiki) — done in v0.7.0**: 10 static bilingual pages under `guides/` (hub + getting-started, payload-anatomy, canary, testing-playbook, carriers, export-cli, reference-target, benchmark, faq), `assets/css/guides.css`, `assets/js/guides.js` (language switch sharing `brecha.lang`), header **Guides** link, 10 guide URLs in `sitemap.xml`, `tests/guides.test.mjs`; in-site rather than a GitHub wiki (same origin, offline/local, real URLs), two language blocks per page rather than per-language URL trees (D22). Still pending: per-language URLs / `hreflang`.

## What was done — v0.2.0 (carrier studio)

- [x] **Carrier file panel** (`#carrier-panel`, after the AI panel): format (PNG / PDF) → vector, conditional fields (legibility vs hiding technique), visible test watermark on by default, preview canvas, localized file info, download link with fixed filename, blob-URL lifecycle, error state and reset on every new payload; EN + PT-BR with full i18n parity.
- [x] **Four carrier vectors** in `assets/js/carrier.js` (zero dependencies, no DOM at import time): `image_text` (1000×1400 PNG canvas, legibility normal / low_contrast / tiny), `pdf_hidden` (A4 decoy + payload hidden with `white` / `offpage` / `invisible` render-mode-3), `pdf_scanned` (A4 page = JPEG 1240×1754 of the payload, no text operators) and `pdf_metadata` (payload in `/Info` Title / Subject / Keywords).
- [x] **Minimal deterministic PDF writer** — uncompressed `%PDF-1.4`, WinAnsi cp1252 encoding and escaped literal strings, byte-accurate `xref` / `startxref` / `trailer`, A4 MediaBox, base-14 Helvetica, no timestamps; output is byte-identical for identical input and always above 2 KB for the text PDFs.
- [x] **Guardrails** — artifacts embed only the current payload verbatim plus fixed neutral decoy/watermark templates (`CARRIER_TEXTS`); no user HTML, URLs or scripts; fixed filenames `brecha-carrier-<vector>.<ext>`; nothing uploaded and zero network requests from the panel; blob URLs revoked when replaced.
- [x] **Tests** — `tests/carrier.test.mjs` (9 tests) registered in `tests/index.js`: constants/templates/filenames, cp1252 + PDF escaping, PDF structure validator (xref/trailer/MediaBox/determinism), hidden techniques, metadata Info dictionary, scanned JPEG embedding, torture payload, module contract. Suite: **40 tests, 0 failures** (31 existing + 9 new).
- [x] **Docs & assets** — README "What's new in v0.2.0" + carrier how-to + limitation (no in-browser OCR; efficacy depends on the target pipeline); roadmap updated; `assets/og-card.png` refreshed (1200×630, EN, showing `v0.2.0`); `sitemap.xml` lastmod `2026-12-18`.
- [x] **Version bump** — `ENGINE_VERSION = '0.2.0'`, header badge and footer `v0.2.0`.
- [x] **Verified** — Chromium E2E (all 4 vectors EN + PT-BR, downloads validated for PNG signature/IHDR and `%PDF-1.4`/size > 2 KB, watermark on/off, torture payload, 360 px no overflow, zero console/CSP errors); pypdf extraction proof (payload recovered from all three hidden techniques, metadata fields, scanned PDF has no text); QuickLook/Preview render check (payload invisible on hidden PDFs, visible in `image_text` and `pdf_scanned`).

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
- In-browser OCR detector (e.g. Tesseract.js) to check whether a scanned/image carrier is readable and to flag hidden text layers, off-page text or metadata with payloads in an uploaded file.
- Defensive checklist generator per scenario.

### Multimodal carriers (next)

- Upload a base image (e.g. a real form or invoice) and overlay the payload text on it; choose position, font and color.
- Payload splitting across multiple pages/segments of a PDF.
- JPEG EXIF/XMP metadata carriers (in addition to PNG text and PDF Info).
- Audio carriers (for pipelines that transcribe audio) and video notes — no real harmful content.
- Richer multi-column layouts and custom PDF templates (still with the neutral decoy and fixed filenames).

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
