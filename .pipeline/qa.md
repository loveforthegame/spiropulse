# QA Report — phase-6-ai-summary-and-deploy
Date: 2026-06-26
Criteria source: ROADMAP.md lines 110-122, .pipeline/spec.md, dump.md P5 (F-I1/F-I2/F-I3, Guardrail P5), CLAUDE.md hard rules

---

## Test Suite (authoritative run)

All six test files executed with `node` directly. Expected totals: 139/93/112/68/81/154 = 647, 0 failures.

| File | Passed | Failed | Result |
|------|--------|--------|--------|
| test_phase1.js | 139 | 0 | PASS |
| test_phase2.js | 93 | 0 | PASS |
| test_phase3.js | 112 | 0 | PASS |
| test_phase4.js | 68 | 0 | PASS |
| test_phase5.js | 81 | 0 | PASS |
| test_phase6.js | 154 | 0 | PASS |
| **TOTAL** | **647** | **0** | **PASS** |

---

## ROADMAP Acceptance Criteria (lines 116-121)

| # | Criterion (verbatim) | Status | Evidence |
|---|----------------------|--------|----------|
| AC116 | Executive summary: one-paragraph NL summary of the current plan. | PASS | ruleBasedSummary exercised directly: returns a single paragraph covering city, stations, capital deployed, coverage delta, North Star, and payback range. AI path builds same shape from claude-haiku-4-5 response. Function present in index.html at line 1844. |
| AC117 | Per-site rationale "why" text generated. | PASS | ruleBasedSummary returns `perSiteRationale` dict keyed by rank with one-sentence "selected for demand-gap coverage (X mo payback)" per site. AI path returns same shape from model JSON. Verified with 2-site sample payload — both sites produced correct per-site text. |
| AC118 | With no AI key, rule-based deterministic text is shown and the app remains fully functional end-to-end. | PASS | `require('./api/summary.js')` invoked with mock req/res and no `ANTHROPIC_API_KEY` in env: returned `200 { fallback: true }` (no throw, no 500). Client `generate()` catches that and calls `ruleBasedSummary(payload)`, labeled "rule-based (no AI key)". ruleBasedSummary handles `{}` and `null` without throwing. This is the keyless-core path — confirmed fully functional when proxy is absent/unreachable (local file:// open without `vercel dev`). |
| AC119 | `ANTHROPIC_API_KEY` lives only as a server-side Vercel env var; browser calls `/api/summary` with no key; payload is structured plan data only, validated/clamped by the proxy. | PASS | `grep -c 'ANTHROPIC_API_KEY\|x-api-key\|api.anthropic.com\|sk-ant' index.html` = 0. Key appears only at api/summary.js lines 87 and 99 as `process.env.ANTHROPIC_API_KEY`. Client fetch at index.html line 1906 is `POST /api/summary` with `content-type: application/json` only — no key header. Proxy `validatePayload()` clamps all numeric fields (clampNum/clampInt), strips control chars from strings, caps sites array at 30, ignores all unknown fields. Confirmed via test_phase6 live require() + mock-fetch scenarios. |
| AC120 (deferred) | App deployed at a public Vercel URL. | DEFERRED-TO-ABHINAV | Explicitly deferred by spec.md line 19 and journal entry. Pipeline builds and verifies locally with zero keys; Abhinav deploys with his Vercel account and sets `ANTHROPIC_API_KEY` env var. Not a failure. |
| AC121 | Attribution block shipped in UI: Map © OpenFreeMap, © OpenMapTiles; Data © OpenStreetMap contributors; Weather by Open-Meteo. | PASS | All four strings confirmed in index.html: `#globe-attribution` (line 171), `#globe-weather` (line 172), `#weather-credit` (line 174), `#map-attribution` (line 175). Text matches spec exactly. |

---

## dump.md P5 Feature Criteria

| Criterion | Status | Evidence |
|-----------|--------|----------|
| F-I1: One-paragraph NL summary of current plan. | PASS | Same as AC116 above. |
| F-I2: Per-site "why" text. | PASS | Same as AC117 above. |
| F-I3: No AI key → rule-based text, fully functional. | PASS | Same as AC118 above. |
| Guardrail P5: Every AI output has deterministic fallback; app works end-to-end with zero keys; key server-side only; payload validated/clamped by proxy. | PASS | Proxy returns 200 {fallback:true} for missing key, network error, non-200, and JSON parse failure. Never 500. Never leaks key or upstream error body. |

---

## SpiroPulse Hard Rules (all 7)

| Hard Rule | Status | Evidence |
|-----------|--------|----------|
| Keyless core: app runs end-to-end with zero keys. | PASS | Proxy returns `{ fallback: true }` when `ANTHROPIC_API_KEY` absent. Client renders ruleBasedSummary. All other modules (map, optimizer, economics, globe) require no keys per previous phases. |
| KEY NEVER ON CLIENT: `ANTHROPIC_API_KEY` never in index.html, client bundle, or git. | PASS | `grep -c 'ANTHROPIC_API_KEY\|x-api-key\|api.anthropic.com\|sk-ant' index.html` = 0. Key only in api/summary.js as `process.env.ANTHROPIC_API_KEY`. .gitignore excludes `.env`, `.env.local`, `.vercel`. Assert re-homed into test_phase5 s8 and test_phase6 s1/s11. |
| Never dead-end: proxy missing/failed → {fallback:true} → ruleBasedSummary; no 500, no blank, no leak. | PASS | Live require()+mock-fetch tested all 5 failure scenarios: GET=405, missing key, non-200 upstream, network throw, model-text-not-JSON. All return `200 { fallback: true }`. Client catch block in generate() calls ruleBasedSummary on any failure path. Panel always renders text. |
| Economics ±20% ranges + "assumptions — edit me" banner untouched. | PASS | Banner at index.html line 223-224 intact: "assumptions — edit me." Banner text plus "All ranges ±20% on revenue/swap, captureFactor & cityDailySwaps." at line 1215 unchanged. aiSummary module reads `phase3State.lastScorecard` only — no recompute. |
| Deduped swap accounting: plan total swaps never exceed cityDailySwaps; each cell counted once via nearest site. | PASS | Dedup logic at lines 734, 1159, 1560 untouched. aiSummary reads existing `northStar` value from scorecard — no recompute. test_phase3 112/0 confirms dedup invariants still hold. |
| No invented numbers: no state/field/default beyond spec. | PASS | ai-summary module introduces only `lastScorecard` stash (reads phase3State output, no new computation) and the panel DOM. No new fields on existing state objects. |
| Attribution ships: all 4 strings visible in UI. | PASS | Confirmed above (AC121). Lines 171-175 of index.html. |

---

## Proxy Behavior (live exercise)

Tested via `require('./api/summary.js')` with mock req/res objects:

- No `ANTHROPIC_API_KEY`: `200 { fallback: true }` — PASS
- GET method: `405 { error: "Method not allowed" }` — PASS
- Invalid JSON body: `400 { error: "Invalid JSON body" }` — PASS (graceful)
- Validate/clamp: control chars stripped, Infinity clamped to range min, sites array capped at 30 — PASS (confirmed by test_phase6 live clamp tests)

## ruleBasedSummary (live exercise)

Called with sample payload (Mumbai, 8 stations, 25%→60% coverage, $120k capital, northStar 7.42, payback 28-40 mo, 2 sites):

- Produced correct one-paragraph summary including all key figures — PASS
- Per-site rationale generated for both sites with rank and payback — PASS
- Empty payload `{}`: graceful output with "—" placeholders — PASS
- Null payload: returns `{ executiveSummary: 'No plan loaded.', perSiteRationale: {} }` — PASS

## Non-blocking notes (from reviewer, confirmed)

1. Per-site payback/incCoverage is a deliberate simplification in ruleBasedSummary (per-site demand share not recomputed from scratch — reads stashed scorecard). Marked `ponytail:` in spec. Not a hard-rule violation.
2. Deliberate pbLow/pbHigh labeling in buildPayload noted by reviewer — non-blocking cosmetic.
3. Panel offset styling is a UI-only detail — non-blocking.

---

## Summary

All 647 test assertions pass (139+93+112+68+81+154) with zero failures across all six phases. All 5 implementable ROADMAP ACs pass with direct evidence; AC120 (Vercel deploy) is explicitly deferred to Abhinav by project decision. All 7 SpiroPulse hard rules hold: the key never appears on the client, the proxy returns `{ fallback: true }` on every failure path (no 500, no leak), economics and dedup accounting are read-only and untouched, and attribution is present. Phases 1-5 remain green.

**QA PASS — SHIP**
