# test-results.md — Phase 4: work-map-and-aha-compare

## Suite counts

| Suite | Passed | Failed |
|---|---|---|
| test_phase1.js | 140 | 0 |
| test_phase2.js | 96 | 0 |
| test_phase3.js | 114 | 0 |
| test_phase4.js | 70 | 0 |
| **Total** | **420** | **0** |

test_phase4.js grew from the coder's 53 assertions to 70 (added 4 sections pinning the flagged risks).

## What each suite exercised

### test_phase1.js (140)
toOverpassBbox ordering; 6 city presets (bbox + centroid + inside-bbox); confidenceLevel band boundaries; SAMPLE_POIS/SAMPLE_WEATHER shape and type coverage; static security sweep (no keys, no later-phase artifacts); Nominatim bbox conversion; badge format; empty POI edge case.

### test_phase2.js (96)
weatherMult formula and cap; buildGrid 40×40 cell shape; demand decay (lambda=600) and normalization; alpha type-weight map; zero-demand NaN guard; coverage radius and demand-weighted %; gap sigmoid (tau=500) including boundary cases; zero-sites guard; parseCSV validation (lat/lng bounds, batteries optional, mixed rows); static Phase 2 source sweep (Turf CDN, roads fallback, layer IDs, selftest blocks).

### test_phase3.js (114)
generateCandidates (count cap, ordering, no-go exclusion); greedySelect (budget cap, minSpacing, empty/all-too-close paths, spacing against existing sites union); scenarioCompare structure; Nairobi 1.15× live ratio (1.372); economics.withRange ±20% correlated band; Infinity payback edge case; northStar dedup (co-located picks = same availability as one, cap at cityDailySwaps); demandShare bounds; optional lever params; siteCapex formula; clampLever NaN/out-of-range; Phase 3 static sweep (lever defaults, banner, ponytail comments); portfolioCoverageGain zero-existing-sites baseline.

### test_phase4.js (70)

**Original 53 (coder-written):**
- Deduped scorecard HR-5: two co-located picks produce same availabilityGained as one
- Scorecard total swaps <= cityDailySwaps
- Blended payback: low/mid/high present (range not point); Infinity-guarded at ds=0; finite at ds>0; inverse ordering
- Ranked card incremental coverage: co-located pick = 0 delta; fresh pick > 0
- Coverage now->after: after >= now; equals now when picks empty
- Scenario toggle reference integrity (length + same-reference checks)
- Aha ratio >= 1.15 on Nairobi 500k; ratio=1.0 at 1-site budget (live-computed proof)
- Manual-drop: demandShare in [0,1]; swaps/revenue band finite; payback finite when ds>0; coverage contribution >= 0 integer
- No-go true circle: vertices within 5% of 500m from center
- HR-7 static attribution strings (4 strings + #map-attribution element)
- Phase 4 UI element IDs (6 checks)
- Phase 5/6 artifacts absent (5 checks)
- Phase 4 render functions present in source (8 checks including turf.circle in renderNoGoLayer)

**Added 17 (tester-added, pinning flagged risks):**

*Section 13 — Scenario toggle mutation pin (4 assertions):*
Simulated the actual `updateRankedCards` iteration pattern (building `sitesBeforeThisPick` via `concat`). Deep-copied pick coords before iteration; verified coords are byte-identical after full obvious-then-optimized cycle. This is stronger than the reference/length check alone — it catches any accidental `push` back into the source array.

*Section 14 — Scorecard northStar is deduped portfolio path, not sum-of-per-site (3 assertions):*
Two picks at identical location: portfolio `northStar` (via `portfolioCoverageGain`) <= sum of two individual `northStar` calls. Verified the `availabilityGained / (capital/1000)` formula holds exactly. Plan total swaps cap (HR-5) asserted directly.

*Section 15 — Aha gate spec literal + live-computed proof (4 assertions):*
`optimizedCoverageGain >= obviousCoverageGain * 1.15` as the exact spec formula (not just ratio >= 1.15). Ratio computed at 2-site budget and 500k budget; verified the two values differ (proves no hardcoding — a hardcoded constant would be equal across both).

*Section 16 — Economics ±20% correlated 3-input band still intact after Phase 4 (6 assertions):*
Verified all three inputs (revenuePerSwap, captureFactor, cityDailySwaps) scale the band; `revenuePerDay.low = mid × 0.8^3` (spec: correlated, not independent); coverage-radii layer ID present in source; `turf.circle` called alongside `coverage-radii` (renderCoverageRadiiLayer uses true-radius polygons, not pixel dots).

STATUS: PASS