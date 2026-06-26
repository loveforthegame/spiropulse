# Reviewer — Phase 6: ai-summary-and-deploy (FINAL phase)

Branch base 7c3f722. Reviewed api/summary.js, index.html diff, .gitignore, test_phase6.js, scope-guard diffs in test_phase1-5.js, spec.md, changes.md, test-results.md, journal. node is NOT on the read-only allowlist so the suite was not re-run here; counts 647/0 are from the tester run, content of new/edited tests verified directly.

## Hard rules — pass/fail with evidence

### 1. Keyless core — PASS
- aiSummary is strictly additive. generate() (index.html ~1860) wraps fetch to /api/summary in try/catch; on network error, non-200, fallback:true, or missing executiveSummary it renders ruleBasedSummary(payload) labeled rule-based (no AI key). No proxy -> fetch throws -> fallback fires. Never blanks.
- No public API gained a key. globe.gl, MapLibre, Overpass, Open-Meteo, Nominatim untouched.
- api/summary.js with no process.env.ANTHROPIC_API_KEY returns 200 fallback:true (lines 87-90), not an error.

### 2. KEY NEVER ON CLIENT (highest priority) — PASS
- Grep of index.html for ANTHROPIC_API_KEY, x-api-key, api.anthropic.com, sk-ant returns ZERO matches.
- Key lives only in api/summary.js as process.env.ANTHROPIC_API_KEY (lines 87, 99); x-api-key header (99) and the Anthropic v1/messages endpoint (96) are server-side only.
- Browser only calls fetch to /api/summary with content-type application/json and the structured payload, no auth header (index.html ~1865-1870).
- No .env committed: .gitignore has .env, .env.local, .vercel; git diff stat shows no .env added.
- Re-homed into RUNNING tests, not deleted: test_phase5.js section 8 asserts index.html lacks ANTHROPIC_API_KEY, x-api-key, api.anthropic.com (3 live asserts). test_phase6.js sections 1 and 11 enforce the same. test_phase4.js KEEPS its ANTHROPIC_API_KEY absent assert. These are active assert calls, not comments.

### 3. Never dead-end — PASS
- Missing key, non-200 (115-119), fetch throw (109-113), non-JSON response (121-127), no text block (130-136), model text not JSON (139-147), missing fields (149-152) all return fallback:true. Never 500 to client; never leaks key or upstream body.
- Client on fallback:true OR non-200 OR fetch throw renders ruleBasedSummary (index.html ~1872-1879).
- ruleBasedSummary is pure and total: null -> No plan loaded; numerics use isFinite guard; sites loop guards Array.isArray; no throw on NaN/Infinity/empty/missing. Verified by test_phase6 section 12 (brace-balanced live extraction on null/empty/NaN/Infinity, no literal NaN in output) and the live require plus mock-fetch proxy contract in section 13 (all 5 scenarios 200, never 500, never leak).

### 4. Economics ranges and assumptions banner UNTOUCHED — PASS
- Diff touches no economics code. The aiSummary IIFE (index.html ~1787-1932) calls none of economics.northStar, coverageModel, optimizer, demandModel, withRange (all such calls live only in pre-existing code at lines 675-1652, outside the IIFE).
- buildPayload reads phase3State.lastScorecard, lastResult, scenarioView only; never recomputes. Does not write lastResult, lastCells, lastSites (those live only in runPhase3 at 1148-1162). Verified by test_phase6 section 15.

### 5. Deduped swap accounting UNTOUCHED — PASS
- No swap/coverage/North Star recompute in new code. North Star read from scorecard stash (sc.nsLow), produced by pre-existing economics.northStar dedup path (1160/1489). test_phase3/4 dedup and cap assertions still present (section 16).

### 6. No invented numbers — PASS
- New state limited to phase3State.lastScorecard (read-only snapshot, stashed in updateScorecardPanel only on picks>0, ~1518) plus the summary panel DOM. validate/clamp in api/summary.js is required trust-boundary input validation, not invented state. No new field or default beyond these.

### 7. Attribution ships — PASS
- All 4 strings render statically: #globe-attribution and #map-attribution carry the OpenFreeMap / OpenMapTiles / OpenStreetMap contributors line (171, 175); #globe-weather and #weather-credit carry Weather by Open-Meteo (172, 174). Not duplicated. test_phase6 section 17 re-checks all 4.

## ROADMAP acceptance criteria (116-120)
- AC116 Executive summary one-paragraph — PASS. buildPrompt instructs strict JSON executiveSummary plus perSiteRationale; ruleBasedSummary emits a one-paragraph template, rendered in #ai-summary-panel.
- AC117 Per-site rationale — PASS. perSiteRationale keyed by rank, rendered as per-site lines in renderPanel.
- AC118 Rule-based fallback keeps app fully functional with no key — PASS. See hard rules 1 and 3.
- AC119 Key server-side only, browser calls /api/summary with no key, payload validated/clamped — PASS. See hard rule 2; validatePayload whitelists and clamps (city max 60 ctrl-stripped, coverage 0..1, stations int 0..500, capital/northStar 0..1e9, payback 0..600, sites capped 30). Arbitrary fields dropped; labels ctrl-stripped before the prompt.
- AC120 Attribution block shipped — PASS. See hard rule 7.
- AC121 Deployed at public Vercel URL — DEFERRED-TO-ABHINAV by explicit spec decision (line 19). Not a fail. Code is deploy-ready: module.exports default handler at api/summary.js auto-routes to /api/summary on Vercel and reads process.env.ANTHROPIC_API_KEY; client already targets /api/summary.

## Scope-guard edits — correct
- test_phase1.js: api/summary removed from PHASE5_INDICATORS (a live-iterated array; the coder correctly found it was NOT dead, unlike the spec assumption; removal is legitimate now that /api/summary is in index.html). The separate dead FORBIDDEN array left untouched.
- test_phase2.js PHASE5_FORBIDDEN: api/summary removed; revenueRange and swapRange KEPT.
- test_phase3.js PHASE5_FORBIDDEN: api/summary removed (now empty), ponytail-commented.
- test_phase4.js: api/summary absent-check removed; ANTHROPIC_API_KEY absent-check KEPT; revenueRange and swapRange KEPT.
- test_phase5.js: key-never-on-client re-homed as 3 index.html-only asserts; ai-summary and api-summary absent checks removed; revenueRange and swapRange KEPT; viz3d block-extraction boundary updated to end at const aiSummary so the new IIFE fetch does not falsely trip the no-refetch guard; section 18 verification strings updated to match. Correct and necessary.
- No scope creep: no streaming, retry, caching, multi-model, or extra endpoints. Only api/summary.js plus one aiSummary IIFE.

## Test quality
Tests exercise the risky paths, not just string presence: key-never-on-client via 3 greps in two suites; proxy fallback contract via live require of api/summary.js plus mock global.fetch across GET-405, missing-key, network-throw, 429, non-JSON, each asserting 200 and no leaked body; ruleBasedSummary totality via brace-balanced live extraction on null/empty/NaN/Infinity; clamp/strip via live extraction (Infinity to min, ctrl-char strip, sites cap 30); no-recompute/no-mutation on the IIFE slice.

## Non-blocking observations
1. buildPayload sends per-site payback = blended value and incCoverage = 0 for every site (~1820-1827), with honest inline comments. Disclosed simplification, not fabrication. Acceptable for v1.
2. buildPayload swaps pbLow and pbHigh deliberately to present an ascending range, addressing the prior-phase QA note on payback ordering. Reads odd but is correct and commented.
3. ai-summary panel right offset may crowd other right-side overlays on narrow viewports. Cosmetic, untested visually.

## Verdict rationale
All 7 hard rules PASS with cited evidence. The highest-priority rule (key never on client) is verified zero-occurrence in index.html and re-homed into two running test suites. All 5 implementable ACs PASS; AC121 is an explicit deferral and the code is deploy-ready. Scope-guard edits are surgical and the revenueRange/swapRange guards preserved. No scope creep. No security, correctness, or data-integrity issue found.

VERDICT: SHIP
