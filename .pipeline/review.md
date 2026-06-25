# Reviewer verdict — Phase 4: work-map-and-aha-compare

Branch base: 2bcdc10. Coder commit: 2ee0dc2. All four suites re-run by reviewer: test_phase1 140/0, test_phase2 96/0, test_phase3 114/0, test_phase4 70/0 = 420 assertions, 0 failures (matches test-results.md).

## Step 2 — Hard rules checklist (CLAUDE.md, verbatim)

**HR "Keyless core." — PASS.**
No new `fetch` introduced. `grep fetch(` shows only the 5 pre-existing Phase 1-3 calls (Overpass primary/mirror, Open-Meteo, Nominatim, sample-stations) at index.html:827/871/917/1704/1900. The Phase 4 diff adds zero network calls — all new functions read cached `phase3State` (lastCells/lastSites/lastPois). No key referenced anywhere.

**HR "Key never on the client." — PASS.**
`grep ANTHROPIC_API_KEY|api/summary|ai-summary` in index.html: No matches. No `api/summary.js` created (correctly deferred to Phase 6). Guards still block these strings: test_phase1.js:269, test_phase2.js:380, test_phase3.js:429.

**HR "Never dead-end." — PASS.**
No new external fetch added, so no new fallback obligation. New panels render graceful empty states: scorecard index.html:1464-1467 and ranked cards show "Budget too small for one site" when `picks.length === 0`, reusing the existing pattern. Weather fallback label "cached sample" intact (index.html:972).

**HR "Economics are ranges, never fabricated points." — PASS.**
Every Phase 4 economic figure is a band. Scorecard blended payback rendered `${pbHigh}-${pbLow}` (index.html:1473); scorecard North Star `${nsLow}-${nsHigh}` (index.html:1474) via `nsVal*0.8`/`nsVal*1.2`, the same convention as the existing Phase 3 panel (index.html:1151-1152). Ranked cards and manual-drop both use `economics.withRange` (3-input +/-20% correlated band, index.html:770-779). Banner "assumptions — edit me" present (index.html:188) above all of it. No single-point economic number introduced.

**HR "Swap accounting is deduped." — PASS.**
Scorecard/North Star total comes from `economics.northStar` (index.html:786-795), which calls `optimizer.portfolioCoverageGain` (one deduped portfolio pass) and caps `availabilityGained` at `cityDailySwaps` (index.html:793). `updateScenarioView` recomputes via `economics.northStar` (index.html:1413), never summing per-site swaps. Blended payback uses `deltaFraction = (afterPct - nowPct)/100` (index.html:1459), the deduped portfolio coverage delta, not a per-site sum. test_phase4 section 14 + selftest #10 confirm two co-located picks yield the same availabilityGained as one, and total swaps <= cityDailySwaps.

**HR "No invented numbers." — PASS.**
New `phase3State` fields are `manualDropOn`, `scenarioView`, `lastSites`, `lastPois` — all UI/cache state, not model fields (consistent with existing `buildabilityOn`). The 800m POI radius in `buildRationaleString` is transcribed from the dump F-G1 example, ponytail-commented. No new model formula or default invented.

**HR "Attribution ships." — PASS.**
Static div added: index.html:139 `Map © OpenFreeMap, © OpenMapTiles · Data © OpenStreetMap contributors`; weather credit at index.html:138 `Weather by Open-Meteo`. All four required strings present in static HTML. MapLibre attributionControl untouched.

No hard rule violated.

## Step 3 — Phase 4 ROADMAP acceptance criteria (lines 84-91)

1. **2D work map: demand + sites + coverage radii + recommended together — PASS.** `renderCoverageRadiiLayer` uses `turf.circle(...,{units:'meters'})` true-radius polygons, inserted beforeId 'stations'; called from runPhase3 alongside the existing demand/stations/recommended layers.
2. **Ranked cards (rank, label, payback range, incremental coverage, rationale) — PASS.** `updateRankedCards` renders all five fields; incremental coverage is `optimizer.marginalValue` against existing sites + earlier picks (deduped prefix iteration, diff lines 353-367). test_phase4 section 3 confirms co-located pick = 0 incremental.
3. **Scorecard (coverage now->after, capital, # stations, blended payback range, North Star deduped) — PASS.** index.html:1469-1474, all five fields present, North Star deduped per HR-5.
4. **Manual drop shows economics + coverage contribution — PASS.** `showManualDropPanel` renders swaps/revenue/payback band + `marginalValue` coverage contribution against current portfolio. Mutual exclusion with buildability mode wired (diff lines 421-444, 464-486).
5. **Obvious-vs-optimized toggle, optimized wins on same budget — PASS.** `#scenario-toggle` re-renders from stored `scenario.optimized` vs `.obvious` with no recompute/refetch. Read-only over `lastResult`.
6. **Aha gate optimizedCoverageGain >= obviousCoverageGain*1.15 with spacing/overlap delta surfaced — PASS.** `updateAhaExplain` displays live ratio from stored `coverageGain` values and the spacing/overlap explanation line. Live-computed, not hardcoded: ratio=1.0 at 1-site budget vs 1.37 at 500k (test_phase4 section 15, selftest #12) proves no hardcoded constant.

## Step 4 — Quality, scope, scenario integrity

- **Aha ratio live-computed:** confirmed. `updateAhaExplain` reads `scenario.optimized.coverageGain / scenario.obvious.coverageGain` from scenarioCompare output, never a literal. Tests prove the value changes with budget.
- **Scenario toggle data integrity:** `updateScenarioView` reads scenario data without mutation; test_phase4 section 13 deep-copies pick coords and verifies byte-identical after an obvious->optimized cycle (catches accidental push into source picks).
- **Carry-forward items:** true 500m no-go circle now `turf.circle` fill, old approximate-dot ponytail comment correctly updated; `#phase3-panel` max-height/overflow added (index.html:9-10).
- **Scope:** clean. No Phase 5 (globe/viz-3d/projection) and no Phase 6 (api/summary/AI summary/ANTHROPIC_API_KEY) artifacts in index.html or tests. Scope-guard edits removed only now-legitimate Phase 4 tokens (scorecard, scorecard-panel, ranked-cards, manual-drop); all Phase 5/6 tokens remain blocked.
- **Tests are meaningful:** they exercise the flagged risks — dedup, range-not-point + Infinity guard, marginal/deduped incremental coverage, scenario non-mutation, live aha ratio, manual-drop band, no-go circle geometry. Not happy-path-only.

## Non-blocking notes (do not gate the ship)

- `test_phase1.js:245-264` `FORBIDDEN` array is dead code (declared, never iterated — only `PHASE5_INDICATORS` at line 268 is asserted). It still lists now-legitimate tokens (turf., captureFactor, cityDailySwaps, scorecard, scenario, csv, budget). It is inert so no test fails, and per the "don't delete unrelated dead code, mention it" rule the coder correctly left it. Recommend a future surgical cleanup or wiring it to assert, but it is not a functional guard today and not a Phase 4 regression.
- Blended-payback uses the portfolio coverage delta fraction as a demand-share proxy (ponytail-documented at index.html:1455-1458). Acceptable simplification, stays deduped.

Spec fully implemented, all hard rules pass with cited evidence, scope clean, tests meaningful, no security/correctness issues found.

VERDICT: SHIP
