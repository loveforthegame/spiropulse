## QA Report — Phase 4: work-map-and-aha-compare
Date: 2026-06-25
Criteria source: ROADMAP.md lines 84–91, .pipeline/spec.md, CLAUDE.md hard rules (7 rules)
Verification method: Source inspection of index.html + node test suites (no browser available). All four test suites run directly with `node`.

---

### Test Suite Results

| Suite | Assertions | Failures |
|-------|-----------|---------|
| test_phase1.js | 140 | 0 |
| test_phase2.js | 96 | 0 |
| test_phase3.js | 114 | 0 |
| test_phase4.js | 70 | 0 |
| **Total** | **420** | **0** |

---

### Results: ROADMAP Acceptance Criteria (lines 84–91)

| Criterion | Status | Evidence |
|-----------|--------|----------|
| 2D work map shows demand heat + existing sites + coverage radii + recommended sites together | PASS | `renderCoverageRadiiLayer` (index.html:1295) adds `coverage-radii` fill layer via `turf.circle`. Called from `runPhase3` (line 1123) alongside `renderRecommendedLayer` and `renderStationsLayer`. Demand/gap layers already present from Phase 2. All four layers co-exist. |
| Ranked site cards: rank, location label, payback range, incremental coverage, plain-English rationale | PASS | `updateRankedCards` (index.html:1481) renders per-pick: rank badge `#N`, coordinate label, `${pbHigh}–${pbLow} mo` payback range, `+${deltaCoverage} cells` incremental (marginal, deduped via `sitesBeforeThisPick.concat`), and `buildRationaleString` POI+distance rationale. test_phase4.js tests 9, 12 PASS. |
| Scorecard: coverage now→after, capital deployed, # stations, blended payback range, availability per $1k (North Star), deduped at portfolio level | PASS | `updateScorecardPanel` (index.html:1441) renders all 5 fields. North Star via `economics.northStar` (deduped `portfolioCoverageGain`). Blended payback uses portfolio delta fraction, not sum-of-per-site. HR-5 dedup verified: test_phase4.js tests 1, 14 PASS (co-located picks produce same availabilityGained; portfolioAvail <= sumAvail). |
| Manual drop: dropping a custom candidate pin shows its economics and coverage contribution | PASS | `phase3State.manualDropOn` flag (line 1057), `#manual-drop-toggle` button (line 185), map click handler (line 1848–1870) drops pin, calls `showManualDropPanel` (line 1531) showing swaps/day range, revenue/day range, payback range, +N cells coverage contribution. `renderManualDropLayer` renders amber marker. test_phase4.js test 7 PASS. |
| Obvious-vs-optimized toggle visibly shows optimized winning on scorecard, same budget, <60s, no login/key | PASS | `#scenario-toggle` button (index.html:196), `updateScenarioView` (line 1405) re-renders scorecard + ranked cards + recommended markers from stored `scenario.optimized` vs `scenario.obvious` with no recompute or fetch. `updateAhaExplain` (line 1427) shows "Optimized +X% vs Obvious +Y% coverage — optimized wins by Z×." No login, no key (HR-1/HR-2 verified). |
| Aha gate: Nairobi default budget, optimizedCoverageGain >= obviousCoverageGain * 1.15; spacing/overlap delta surfaced | PASS | test_phase4.js test 6 PASS: live-computed ratio >= 1.15 at $500k budget. test 15 PASS: spec literal `optG >= obvG * 1.15`. Ratio varies across budgets (not hardcoded). `updateAhaExplain` also renders: "Obvious clusters in the CBD and overlaps; optimized spaces sites ~1km apart for non-overlapping coverage." — spacing/overlap delta is surfaced in the UI. |

---

### Results: CLAUDE.md Hard Rules

| Rule | Status | Evidence |
|------|--------|----------|
| HR-1 Keyless core — no API key required for any function | PASS | Phase 4 reads only cached Phase 3 state. No new fetch added. `renderCoverageRadiiLayer` uses Turf already loaded. test_phase4.js test 11: `api/summary` absent. |
| HR-2 Key never on client — ANTHROPIC_API_KEY absent | PASS | test_phase4.js test 11 PASS: `ANTHROPIC_API_KEY` not found in index.html source. |
| HR-3 Never dead-end — graceful empty state when picks.length === 0 | PASS | `updateScorecardPanel` (line 1464) and `updateRankedCards` (line 1484) both render "Budget too small for one site" message and return cleanly. No throw, no blank. spec.md edge-case requirement satisfied. |
| HR-4 Economics are ranges, never points — every economic output as ±20% band | PASS | Scorecard shows blended payback as `pbHigh–pbLow mo`, North Star as `nsLow–nsHigh sw/day`. Ranked cards show `pbHigh–pbLow mo`. Manual drop panel shows swaps/revenue/payback as ranges. test_phase4.js test 2: payback band has `low/mid/high`, Infinity-guarded. test 16: all 3 inputs (revenuePerSwap, captureFactor, cityDailySwaps) affect the band. |
| HR-5 Swap accounting deduped — North Star from portfolioCoverageGain, plan swaps never exceed cityDailySwaps | PASS | `economics.northStar` (line 1117) called with deduped portfolio path. test_phase4.js test 1: `avail2 <= cityDailySwaps`. test 14: `portfolioAvail <= sumAvail` (no double-count). Scorecard uses this value directly. |
| HR-6 No invented numbers — no state/field/default beyond what spec states | PASS | Phase 4 adds only: `manualDropOn` boolean, `scenarioView` string, `lastPois` array, `scenarioView` toggle — all explicitly listed in spec.md. No unlisted fields. |
| HR-7 Attribution ships — static div in HTML | PASS | `<div id="map-attribution">Map © OpenFreeMap, © OpenMapTiles · Data © OpenStreetMap contributors</div>` at index.html:139 (static HTML, unconditionally present). `<div id="weather-credit">Weather by Open-Meteo</div>` at line 138. test_phase4.js test 9: all 4 attribution strings found in source, PASS. |

---

### Results: Carry-Forward Items (spec.md section 6)

| Item | Status | Evidence |
|------|--------|----------|
| 6a. No-go zone true 500m circle (was 14px dot) | PASS | `renderNoGoLayer` (index.html:1349) uses `turf.circle([z.lng, z.lat], z.radiusM, {units:'meters'})` polygon fill. Pixel dot rendering removed. test_phase4.js test 8: vertices within 25m of 500m radius center. |
| 6b. #phase3-panel max-height + overflow | PASS | index.html line 60: `max-height: calc(100vh - 120px); overflow-y: auto;` added to `#phase3-panel` CSS rule with comment "Phase 4: prevent overlap with #provenance on short viewports". |
| 6c. Static #map-attribution div | PASS | See HR-7 above. `<div id="map-attribution">` present at line 139 in static HTML. |

---

### Minor Observations (non-blocking)

1. `test_phase1.js` FORBIDDEN array (line 245–264) includes `'scorecard'` but the array is declared and never iterated in assertions — it is dead code. The comment on line 266 correctly notes `'scorecard'` was removed from the active PHASE5_INDICATORS guard, but the dead FORBIDDEN array was not cleaned up. Has zero test impact (all 140 assertions pass). Not a spec violation.

2. Blended payback in the scorecard uses portfolio delta fraction as a proxy for blended demand share (spec.md line 82 acknowledges this as the simpler correct approach with a `ponytail:` comment present at index.html:1456). This is explicitly spec-allowed.

---

### Summary

All 6 ROADMAP Phase 4 acceptance criteria PASS. All 7 CLAUDE.md hard rules PASS. All 3 carry-forward items PASS. 420 assertions across 4 test suites, 0 failures. The aha gate criterion is verified live-computed (not hardcoded) with ratio >= 1.15 at Nairobi default budget. The one dead FORBIDDEN array entry in test_phase1.js is a cosmetic remnant with no test or functional impact.

**VERDICT: SHIP**
