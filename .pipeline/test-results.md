# test-results — Phase 6: ai-summary-and-deploy

## Per-file assertion counts (re-run, authoritative)

| Suite          | Assertions | Failures |
|----------------|-----------|---------|
| test_phase1.js | 139       | 0       |
| test_phase2.js | 93        | 0       |
| test_phase3.js | 112       | 0       |
| test_phase4.js | 68        | 0       |
| test_phase5.js | 81        | 0       |
| test_phase6.js | 154       | 0       |
| **TOTAL**      | **647**   | **0**   |

All suites exit 0.

---

## What was exercised

### test_phase6.js (154 assertions, up from 51)

**Sections 1–10 (original 51 — preserved unchanged):**
- ai-summary IIFE markers in index.html: aiSummary, summary-btn, #ai-summary-panel, generate()
- Client-side fetch targets `/api/summary` only (not Anthropic)
- KEY NEVER ON CLIENT: `ANTHROPIC_API_KEY`, `x-api-key`, `api.anthropic.com` all absent from index.html
- api/summary.js required tokens: process.env.ANTHROPIC_API_KEY, Anthropic endpoint, haiku model, fallback:true, 405 guard, ponytail: comment
- validate/clamp string assertions: clampNum, stripCtrl, sites.slice(0,30), Number(), 1e9 bound
- Fallback path source assertions: missing-key → fallback, non-200 guard, try/catch around fetch, JSON.parse present
- ruleBasedSummary extracted and exercised: non-empty output for sample payload, never throws on null/undefined/{}/NaN/Infinity fields, deterministic
- clampNum extracted and exercised: clamping negative, > max, Infinity (non-finite → min), NaN, string coercion
- Attribution all 4 strings present
- .gitignore contains .env, .env.local, .vercel

**Section 11 — KEY NEVER ON CLIENT (hard-rule BLOCK, exhaustive):**
- Three forbidden strings absent from index.html (BLOCK labels)
- Client fetch confirmed targeting `/api/summary` not Anthropic directly
- api/summary.js confirmed to hold key as `process.env.ANTHROPIC_API_KEY`
- No hardcoded `sk-ant-` token in either file

**Section 12 — NEVER DEAD-END (ruleBasedSummary brace-count extraction, deeper tests):**
- Brace-balanced extraction of ruleBasedSummary body
- Full payload: executiveSummary non-trivial text, city name present, station count present, perSiteRationale with 2 entries
- Missing sites: empty perSiteRationale, no throw
- Empty object {}: returns string
- null: returns "No plan loaded." string
- NaN/Infinity numeric fields: returns string, does not include literal 'NaN' in output

**Section 13 — PROXY FALLBACK CONTRACT (live require() with mock fetch):**
- Scenario A: GET request → 405 (not a throw, correct status)
- Scenario B: missing ANTHROPIC_API_KEY → 200 {fallback:true}, no .error field
- Scenario C: key present, fetch() throws (network error) → 200 {fallback:true}, no error leaked
- Scenario D: key present, Anthropic returns 429 (non-200) → 200 {fallback:true}, no error leaked
- Scenario E: key present, Anthropic returns 200 with non-JSON text → 200 {fallback:true}, no error leaked

**Section 14 — VALIDATE/CLAMP (live extraction):**
- clampNum: negative → min, > max → max, NaN → min, Infinity → min (non-finite path), -Infinity → min, string coerced, null → 0, huge number → max 1e9
- clampInt: rounding + range enforcement (3 cases)
- stripCtrl: non-string → empty, normal string passes, removes U+0001, U+001F, U+007F, truncates to maxLen, city truncated at 60
- Field-range assertions: coverageNow 0..1, coverageAfter 0..1, stations 0..500, paybackLow 0..600

**Section 15 — NO RECOMPUTE / NO MUTATION:**
- aiSummary IIFE does not call coverageModel.compute, demandModel.compute, optimizer.generateCandidates, optimizer.greedySelect, economics.northStar, economics.withRange, runPhase3, debouncedLoad
- Does not fetch external URLs (only `/api/summary`)
- Does not write phase3State.lastResult, .lastCells, .lastSites
- Reads phase3State.lastScorecard (confirmed), does not write it

**Section 16 — ECONOMICS/DEDUP UNTOUCHED:**
- test_phase3 still contains portfolioCoverageGain, northStar dedup, withRange tests
- test_phase4 still contains economics bands, deduped scorecard tests
- economics IIFE, withRange, northStar, "assumptions — edit me" banner all present in index.html

**Section 17 — ATTRIBUTION re-check:**
- All 4 strings still present; #map-attribution static div confirmed

**Section 18 — SCOPE-GUARD EDITS:**
- test_phase1 FORBIDDEN array confirmed dead (not iterated); revenueRange/swapRange guards in PHASE5_INDICATORS kept
- test_phase2 PHASE5_FORBIDDEN: api/summary removed, revenueRange/swapRange kept
- test_phase3 PHASE5_FORBIDDEN: api/summary removed
- test_phase5: key-never-on-client re-homed (3 assertions present, not deleted)
- test_phase6 also enforces key-never-on-client (belt + suspenders)

### Phases 1–5 (unchanged, 493 assertions)
All prior assertions confirmed still passing after Phase 6 scope-guard edits. Economics/dedup/northStar/±20% band all intact.

---

## Flagged risks / findings

**No hard-rule violations found.**

- KEY NEVER ON CLIENT: PASS. `ANTHROPIC_API_KEY`, `x-api-key`, `api.anthropic.com` all absent from index.html. Client only contacts `/api/summary`. No hardcoded key.
- NEVER DEAD-END: PASS. `ruleBasedSummary` is total (never throws on any input including null/undefined/NaN/Infinity). generate() catches all fetch failures and renders rule-based text. Proxy returns {fallback:true} on all four error paths (missing key, network throw, non-200, model-text-not-JSON) — verified by live require() + mock fetch.
- PROXY CONTRACT: PASS. Handler never returns 500 or throws to the client on any error path; never leaks upstream error body.
- stripCtrl regex: The regex `/[\x00-\x1F\x7F]/g` is stored as literal control chars in the source file (renders as `[ -]` in terminals without UTF-8 display). Functionally correct — removes all control chars U+0000–U+001F and U+007F. Verified by live test.
- Infinity clamping: clampNum treats Infinity as non-finite and returns min (not max). This is spec-correct behavior (non-numeric → safe floor), verified and documented in tests.

STATUS: PASS