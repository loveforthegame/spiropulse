# Review - Phase 3: optimizer-and-economics

Branch ship/20260625-152022-implement-phase-3-optimizer-an, commit b90d498, base 86b297e.
Diff inspected: git diff 86b297e..b90d498 (index.html +691, test_phase3.js new, test_phase1/2 guards loosened).

## Hard rules (project CLAUDE.md) - pass/fail

### 1. Keyless core. App runs end-to-end with zero keys; no public API requires a key. - PASS
Phase 3 introduces no new fetch. runPhase3 (index.html ~434) runs purely over result.poisResult/roadsResult/weatherResult already cached by the data layer, plus the pure model modules. Only network calls in the file remain the Phase 1/2 keyless ones (Overpass, Open-Meteo line 866, Nominatim line 1408, OpenFreeMap style line 939). No key added.

### 2. Key never on the client. ANTHROPIC_API_KEY only in api/summary.js. - PASS
Grep for ANTHROPIC, api/summary, apiKey, API_KEY, sk-ant- across index.html = no matches. Phase 3 did not touch this. test_phase2.js still asserts ANTHROPIC_API_KEY and sk-ant- absent, and api/summary is still in the kept PHASE4_FORBIDDEN guard. Confirmed absent.

### 3. Never dead-end. Phase 3 runs on cached data, no new fetch. - PASS
No fetch/network call added in the Phase 3 diff. runPhase3 early-returns if result or bbox missing and rebuilds cells from cached arrays. Self-check 9 and test_phase3 run the optimizer on SAMPLE_POIS with no network. Models stay pure (no DOM/fetch in optimizer or economics IIFEs - verified by reading both modules).

### 4. Economics are ranges, never fabricated points. +/-20% band on revenue/swap, captureFactor, AND cityDailySwaps, under permanent assumptions banner. - PASS
economics.withRange builds low = all three inputs x0.8, high = all three x1.2, mid = defaults, propagated to swapsPerDay / revenuePerDay / paybackMonths as low/mid/high. All three inputs (captureFactor, cityDailySwaps, revenuePerSwap) vary together - confirmed by self-check 7 asserting revenuePerDay.low === mid x 0.8^3. The panel renders swaps/day, revenue/day, payback, and North Star as ranges, never single points; footer restates that all ranges are +/-20% on revenue/swap, captureFactor and cityDailySwaps. Permanent banner #assumptions-banner names cityDailySwaps as the dominant uncertainty (20x span, 1000-20000). North Star band varies only cityDailySwaps; acceptable because North Star is mathematically independent of revenue/swap and captureFactor, so its only relevant uncertain input is cityDailySwaps.

### 5. Swap accounting is deduped. North Star from portfolio coverage delta (each cell once via nearest site); plan total swaps never exceed cityDailySwaps. - PASS
economics.northStar calls optimizer.portfolioCoverageGain which runs coverageModel.computeCoverage once on existingSites.concat(picks) and subtracts the baseline pass. computeCoverage assigns each cell its single nearest-site distance, so coverage is deduped by construction - not a sum of per-site swaps. Cap enforced in source (not just test): if availabilityGained > cityDailySwaps it is clamped to cityDailySwaps. Verified in the model code itself. test_phase3 18 proves two co-located picks yield the same availabilityGained as one (no double count); 19 asserts plan swaps <= cityDailySwaps.

### 6. No invented numbers. No state/field/default beyond dump.md. - PASS
PHASE3_DEFAULTS transcribes the 9 levers exactly: stationCapex 30000, batteries 20, batteryCapex 600, revenuePerSwap 1.50, captureFactor 0.6, cityDailySwaps 5000, R 1500, lambda 600, alpha 0.2, budget start 500000 (in the 50k-2M range). siteCapex = stationCapex + batteries x batteryCapex = 30000 + 20x600 = 42000, matching dump F-F1; self-check/test assert 42000. F-F1 formulas in economics.perSite match spec/dump (swapsPerDay, revenuePerDay, paybackMonths with Infinity guard). No fabricated field found.

### 7. Attribution ships. OpenFreeMap, OpenMapTiles, OpenStreetMap contributors, Open-Meteo visible. - PASS
Phase 3 does not touch map init (line 939 openfreemap style + line 942 attributionControl true), the provenance panel (line 926 OpenStreetMap), or the weather credit (line 109 Weather by Open-Meteo). All outside the Phase 3 diff. Phase 1 attribution test still passes (141/141). Not removed.

### 8. Mark intentional simplifications with a ponytail: comment naming ceiling + upgrade path. - PASS
ponytail comments present and well-formed: no-OSM-snapping (upgrade = snap to nearest fuel/supermarket POI), haversine duplication (upgrade = turf.distance), greedy workCells shallow-copy ceiling, obvious-path overlap ceiling, North Star swap cap with F-G2 upgrade = per-cell marginal attribution, no-go render approximation (upgrade = turf.circle polygon). Each names the ceiling and upgrade path.

No hard-rule violation. No BLOCK trigger.

## Acceptance criteria (ROADMAP Phase 3, lines 64-74)

- Budget slider 50k-2M + 9 levers editable/labeled assumption/resettable - PASS (HTML panel; reset button restores PHASE3_DEFAULTS).
- Candidates from top-40 high-gap cells, cell centroid, no snapping v1 - PASS (generateCandidates, CANDIDATE_TOP_N=40).
- marginalAvailability + availabilityPerDollar - PASS (marginalValue; apd computed in greedy loop).
- Greedy budget-constrained select: totalCost <= budget, 1km spacing, recompute-after-each - PASS (spacing 1000m default; recompute marginalValue each iteration; self-check 6 + test assert invariants).
- scenarioCompare optimized vs obvious; Nairobi 1.15x exercised - PASS (self-check 9 + test report ratio 1.372 >= 1.15, live-computed not hardcoded).
- Per-site economics F-F1 - PASS (perSite).
- North Star deduped + plan swaps <= cityDailySwaps - PASS (see hard rule 5).
- +/-20% band under permanent banner naming cityDailySwaps dominant - PASS (see hard rule 4).
- Buildability toggle excludes 500m no-go zones - PASS (toggle + map click adds radiusM 500; generateCandidates excludes).
- Lever/slider changes re-run on cached data, no refetch - PASS (every handler calls runPhase3 on cached _lastResult/_lastBbox; runPhase3 rebuilds cells from cached arrays, no fetch).

## Scope check

In scope and present: optimizer + economics modules, controls, recommended markers (renderRecommendedLayer green #16a34a vs stations blue), buildability.

Scope guard HOLDS: test_phase1/2 forbidden-term guards were loosened only for Phase 3-legitimate terms (optimizer, captureFactor, cityDailySwaps, budget) - same pattern as the Phase 1->2 transition - while KEEPING the Phase 4/5/6 guards scorecard, revenueRange, swapRange, globe, viz-3d, api/summary. Those pass, so no Phase 4 scorecard/ranked-cards/manual-drop/obvious-vs-optimized-toggle and no Phase 5/6 surface was built. The Phase 3 panel shows economics bands for the first pick (illustrative), which is the allowed controls/economics surface, not the Phase 4 ranked-card scorecard. No scope creep.

lambda/R/alpha threading: computeDemand gains optional lambdaM/alphaVal, computeCoverage gains optional radiusM, both appended and defaulting to the existing module constants with isFinite guards. Phase 1/2 callers/tests unchanged and green (141/97). Surgical, as spec required.

## Non-blocking notes (not required for SHIP)

1. Panel position: #phase3-panel is top-left absolute and the provenance panel is bottom-left - coder flagged possible visual overlap. No functional impact; QA/Phase 4 layout pass can confirm usability.
2. renderNoGoLayer draws fixed-radius circle markers, not a true 500m geographic circle - correctly marked ponytail. The exclusion math uses real 500m haversine, so behavior is correct; only the visual is approximate.
3. The obvious path enforces no spacing and reuses the top-40-by-gap candidate set re-ranked by demand. This matches the dump ignore-overlap intent; the 1.372x margin is comfortably above target. Fine.

Green tests here reflect real behavior: the deduped North Star, swap cap, spacing, budget cap, and +/-20% three-input band are each verified in the model source, not only asserted in tests.

VERDICT: SHIP
