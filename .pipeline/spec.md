# Spec — Phase 6: ai-summary-and-deploy (FINAL phase)

> Written inline by the orchestrator (the planner subagent could not run — org monthly spend limit). Source of truth: ROADMAP.md Phase 6 (lines 110-122) + dump.md P5 (F-I1/F-I2/F-I3, Guardrail P5, line 119-125), APIs line 164, attribution line 151. Authoritative Anthropic API details from the `claude-api` skill.

RESOLVED (Abhinav): DEPLOY = build + verify locally, Abhinav deploys. Pipeline builds api/summary.js + ai-summary module, verifies keyless fallback + validate/clamp locally (zero keys), then hands Abhinav exact Vercel deploy steps. The deploy AC is DEFERRED-TO-ABHINAV, not failed. No Vercel work in this session.

RESOLVED (orchestrator): model `claude-haiku-4-5` (fast/cheap, Abhinav's call); raw `fetch` in `api/summary.js` (no SDK dep, matches no-build-step convention); local dev = the app calls `/api/summary` which only resolves when served by `vercel dev` / deployed — when opened as a bare `file://` or static server with no function, the fetch fails and the deterministic fallback fires (this IS the keyless-core path, not a bug).

---

## Goal (ROADMAP line 112)
The user can get an LLM executive summary and per-site rationale for the current plan, with a deterministic rule-based fallback when no key exists, and the app is live at a public Vercel URL with attribution shipped.

## Acceptance criteria (ROADMAP lines 116-121 — verbatim)
- [ ] Executive summary: one-paragraph NL summary of the current plan.
- [ ] Per-site rationale "why" text generated.
- [ ] With no AI key, rule-based deterministic text is shown and the app remains fully functional end-to-end.
- [ ] `ANTHROPIC_API_KEY` lives only as a server-side Vercel env var; browser calls `/api/summary` with no key; payload is structured plan data only, validated/clamped by the proxy.
- [ ] App deployed at a public Vercel URL.  ← DEFERRED-TO-ABHINAV (see OPEN QUESTION)
- [ ] Attribution block shipped in UI: Map © OpenFreeMap, © OpenMapTiles; Data © OpenStreetMap contributors; Weather by Open-Meteo.

## Hard rules (reviewer checks each pass/fail)
- **Keyless core.** App runs end-to-end with ZERO keys. The AI summary is strictly additive; with no key/proxy the deterministic rule-based text shows and everything else works exactly as Phase 5.
- **KEY NEVER ON CLIENT.** `ANTHROPIC_API_KEY` appears ONLY in `api/summary.js` as `process.env.ANTHROPIC_API_KEY`. NEVER in index.html, any client code, or git. No `.env` committed (add `.gitignore`). The browser never sees the key and never calls Anthropic directly.
- **Never dead-end.** Every AI output has a deterministic fallback. A slow / failed / non-200 / missing-key proxy call → client catches and renders rule-based text. Never blanks, never throws to the user.
- **Economics untouched.** Do not alter the economics module, the ±20% band, or the "assumptions — edit me" banner. The summary REPORTS existing numbers (reads `phase3State`), never recomputes or fabricates.
- **Deduped swap accounting untouched.** No swap/coverage/North Star number recomputed. Read existing values only.
- **No invented numbers.** No new state/field/default beyond what's needed for the summary feature.
- **Attribution ships.** The 4 strings already render statically (Phase 4/5: `#map-attribution`, `#weather-credit`, `#globe-attribution`, `#globe-weather`). Confirm they satisfy the AC; if so, the "attribution block" AC is met by what already ships — do NOT duplicate.

## Files

### 1. `api/summary.js` (NEW — Vercel serverless function, Node)
A default-export handler `(req, res)`. Responsibilities:
- Accept POST only (else 405). Parse JSON body = the structured plan payload.
- **Validate + clamp** the payload (trust boundary — this is the one place real input validation is required, per CLAUDE.md). Accept ONLY these fields, coerce to numbers, clamp to sane ranges; ignore everything else:
  - `city` (string, ≤ 60 chars, stripped of control chars)
  - `coverageNow`, `coverageAfter` (0..1)
  - `stations` (int 0..500)
  - `capitalDeployed` (number 0..1e9)
  - `northStar` (number 0..1e9)  — availability per $1k
  - `paybackLow`, `paybackHigh` (number 0..600 months)
  - `sites`: array (cap length 30) of `{ rank int, label string ≤80, payback number, incCoverage number }`
  Build a compact, structured prompt from the CLAMPED values only. Never forward arbitrary client text into the model prompt beyond clamped labels.
- If `process.env.ANTHROPIC_API_KEY` is missing → respond `200 { fallback: true }` (client renders rule-based text). Do NOT error.
- Else `fetch('https://api.anthropic.com/v1/messages', { method:'POST', headers:{ 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version':'2023-06-01', 'content-type':'application/json' }, body: JSON.stringify({ model:'claude-haiku-4-5', max_tokens:1024, messages:[{role:'user', content: PROMPT }] }) })`.
  - Prompt instructs: return STRICT JSON `{"executiveSummary": "<one paragraph>", "perSiteRationale": {"<rank>": "<one sentence why>"}}` and nothing else.
  - On non-200 / fetch throw / JSON parse fail → respond `200 { fallback: true }` (never 500 to the client; never leak the key or upstream error body).
  - On success → parse the model's text as JSON; if parse fails → `{ fallback: true }`; else respond `200 { executiveSummary, perSiteRationale }`.
- `ponytail:` haiku one-shot, no retry/streaming; ceiling = a single 1024-token call; upgrade = stream + retry on 429.

### 2. `index.html` — add `ai-summary` module (IIFE, same style as `provenance`/`viz3d`)
- A "Generate summary" button in the existing toolbar (mirror `#layer-toggle` / `#view-toggle`). Disabled until a plan exists (`phase3State.lastResult`).
- `buildPayload()` — read ONLY from `phase3State` (city centroid/name, `lastResult.scenario[scenarioView]`, scorecard numbers, `economics.northStar`, blended payback range, picks → `{rank,label,payback,incCoverage}`). No recompute.
- `generate()` — POST payload to `/api/summary`. On success with `executiveSummary` → render it + per-site rationale into a panel. On `{fallback:true}` OR fetch throw OR non-200 → call `ruleBasedSummary(payload)` and render that, labeled "rule-based (no AI key)". NO refetch of map data.
- `ruleBasedSummary(payload)` — PURE deterministic function over the payload: templated one-paragraph string (e.g. "Plan adds N stations for $X, lifting coverage A%→B%, ~northStar swaps/day per $1k, blended payback P-Q months.") + per-site one-liners from each site's label/payback/incCoverage. This is the keyless path and the ONE runnable-check target.
- A panel to show the summary text + a small "why" line per ranked site card (or in the panel). Reuse existing card/panel styling.

### 3. `.gitignore` (NEW or append) — `.env`, `.env.local`, `.vercel`

### 4. `test_phase6.js` (NEW) — node, no framework. Assert at minimum:
- `index.html` SRC contains the `ai-summary` module marker, the generate button, and a `/api/summary` fetch.
- `api/summary.js` exists; SRC contains `process.env.ANTHROPIC_API_KEY`, the Anthropic endpoint, `claude-haiku-4-5`, the validate/clamp logic, and the `fallback: true` no-key + error paths.
- KEY-NEVER-ON-CLIENT: `index.html` does NOT contain `ANTHROPIC_API_KEY`, `x-api-key`, or `api.anthropic.com`. (The client only ever hits `/api/summary`.)
- Deterministic fallback is pure + monotonic-ish: extract `ruleBasedSummary` and assert it returns non-empty text for a sample payload and never throws on missing fields (the ONE runnable check for non-trivial logic).
- Clamp logic (extract from api/summary.js if feasible, else string-assert presence): out-of-range inputs (negative, Infinity, huge) are clamped; non-numeric coerced; `sites` length capped at 30.
- Attribution: all 4 strings still present in index.html.
- `node test_phase6.js` exits 0.

## Surgical scope-guard edits (these currently BLOCK Phase 6 — remove ONLY now-legitimate tokens; grep exact line first)
- `test_phase2.js` PHASE5_FORBIDDEN — remove `'api/summary'` (and `revenueRange`/`swapRange` ONLY IF Phase 6 introduces them; it does NOT — leave those).
- `test_phase3.js` PHASE5_FORBIDDEN — remove `'api/summary'`.
- `test_phase4.js` — remove the `ANTHROPIC_API_KEY` + `api/summary` ABSENT asserts (Phase 6 legitimately introduces both server-side); KEEP any `revenueRange`/`swapRange` asserts (not introduced by Phase 6).
- `test_phase5.js` — remove the scope-guard asserts that `ANTHROPIC_API_KEY` / `api/summary` / `ai-summary` are ABSENT (all three are now legitimate). Note: these must only forbid them in the CLIENT (index.html) for the key itself — but `ANTHROPIC_API_KEY` is now legitimately in `api/summary.js`. Re-scope, don't blanket-delete: keep a client-only assert that index.html has NO `ANTHROPIC_API_KEY` / `x-api-key` / `api.anthropic.com`.
- `test_phase1.js` — leave untouched (dead FORBIDDEN array, zero impact).
- IMPORTANT: after edits, the hard rule "key never on client" must STILL be enforced by a test — re-home it as an index.html-only assertion in test_phase5 and/or test_phase6.

## Conventions (CLAUDE.md)
- Smallest diff that satisfies the ACs. No speculative features (no streaming, no retry, no caching, no multi-model). One `api/summary.js`, one new module, CDN/no-build for the client.
- Mark simplifications with `ponytail:` naming ceiling + upgrade path.
- `api/summary.js` validate/clamp at the trust boundary is NOT lazy-skippable (input validation at trust boundaries + security).
