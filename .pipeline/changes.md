# Phase 6 changes — ai-summary-and-deploy

## Files changed

### NEW: api/summary.js
Vercel serverless function (Node, `module.exports`). POST-only (405 otherwise). Validates and clamps the structured plan payload at the trust boundary (city string, coverage floats, stations int, capitalDeployed, northStar, paybackLow/High, sites array capped at 30). If `process.env.ANTHROPIC_API_KEY` is absent returns `200 {fallback:true}`. On key present: calls `https://api.anthropic.com/v1/messages` with `claude-haiku-4-5`, 1024 tokens, one user message. On any failure (network throw, non-200, JSON parse fail, missing executiveSummary/perSiteRationale) returns `200 {fallback:true}` — never 500, never leaks key or upstream error body.

### MODIFIED: index.html
- Added `#summary-btn` button to toolbar (disabled until plan loads, mirrors `#view-toggle`).
- Added CSS for `#ai-summary-panel`, `#summary-btn`, and panel internals.
- Added `<div id="ai-summary-panel">` below `phase3-panel`.
- Added `phase3State.lastScorecard` stash at end of `updateScorecardPanel` (non-empty path, just before `el.innerHTML`). Enables summary button when picks > 0.
- Added `const aiSummary` IIFE (after `viz3d`, before `uiControls`) with: `buildPayload()`, `ruleBasedSummary(payload)`, `generate()`, `renderPanel()`.
- Wired `#summary-btn` click in `uiControls` to call `aiSummary.generate()`.

### NEW: .gitignore
Contains `.env`, `.env.local`, `.vercel`.

### NEW: test_phase6.js
51 assertions: ai-summary module markers, /api/summary fetch in client, key-never-on-client (three strings absent from index.html), api/summary.js required tokens, validate/clamp logic, fallback paths, ruleBasedSummary pure+deterministic+never-throws (the ONE runnable check per CLAUDE.md), clampNum out-of-range, attribution strings, .gitignore entries.

### MODIFIED: test_phase1.js
Removed `'api/summary'` from `PHASE5_INDICATORS` (live-iterated array — spec called it "dead" but it was live; Phase 6 legitimately adds `/api/summary` fetch to index.html).

### MODIFIED: test_phase2.js
Removed `'api/summary'` from `PHASE5_FORBIDDEN` (Phase 6 legitimate).

### MODIFIED: test_phase3.js
Removed `'api/summary'` from `PHASE5_FORBIDDEN` (Phase 6 legitimate).

### MODIFIED: test_phase4.js
Removed `'api/summary'` absent-check (Phase 6 legitimately adds `/api/summary` fetch to index.html). Kept `ANTHROPIC_API_KEY` absent-check (client still must not have it).

### MODIFIED: test_phase5.js
- Section 8: re-scoped Phase 6 scope guards — removed `api/summary` and `ai-summary` absent checks (both now legitimate in index.html), kept `ANTHROPIC_API_KEY` absent check, added `x-api-key` and `api.anthropic.com` absent checks (key-never-on-client now enforced via 3 strings).
- Section 13 (no-refetch): updated viz3d block extraction to end at `const aiSummary` instead of `const uiControls` (aiSummary IIFE with `fetch('/api/summary')` was erroneously included in the viz3d block).
- Section 18: updated test_phase2/3/4 scope-guard verification to match new state (api/summary removed from phase2/3/4 forbidden lists; phase4 api/summary assert removal noted).

## Riskiest / least obvious parts for the tester

1. **Key-never-on-client enforcement**: The client `fetch('/api/summary', ...)` has no `x-api-key` header — the key lives only in `api/summary.js` as `process.env.ANTHROPIC_API_KEY`. Verify index.html has zero occurrences of `ANTHROPIC_API_KEY`, `x-api-key`, `api.anthropic.com`.

2. **Keyless fallback path**: With no `ANTHROPIC_API_KEY` env var (local dev without `vercel dev`, or bare `file://`), the `fetch('/api/summary')` will either fail (no server) or hit a server that returns `{fallback:true}`. Both paths should render `ruleBasedSummary` output labeled "rule-based (no AI key)". The app must never blank.

3. **scorecard snapshot timing**: `phase3State.lastScorecard` is stashed inside `updateScorecardPanel` only when `picks.length > 0`. If the budget is too small for one site, lastScorecard is never set (or stays from previous run). The summary button stays disabled until a valid plan exists.

4. **ruleBasedSummary with missing fields**: The function must not throw when `payload` is null/undefined/empty or has NaN/null/missing numeric fields. The test exercises these paths directly (the ONE runnable check).

5. **api/summary.js clamp + trust boundary**: The `validatePayload` function strips all fields not in the whitelist. A malicious client sending extra fields or extreme numbers gets them silently dropped/clamped. The `stripCtrl` function removes control characters (codepoints 0-31 and 127) from strings.
