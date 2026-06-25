# Test results — Phase 3: optimizer-and-economics

## Run summary

| File | Assertions | Failures |
|---|---|---|
| test_phase1.js | 141 | 0 |
| test_phase2.js | 97 | 0 |
| test_phase3.js | 117 | 0 |
| **Total** | **355** | **0** |

Coder-reported counts were 141 + 97 + 86 = 324. After tester added 31 new assertions to test_phase3.js the total is 355.

## What was exercised

### test_phase1.js (141 — unchanged)
toOverpassBbox ordering for all 6 cities including negative-longitude and southern-hemisphere cases; all 6 city presets bbox+centroid exact match; confidenceLevel at every boundary (0, 99, 100, 299, 300, 1000); SAMPLE_POIS non-empty with all 9 required types; SAMPLE_WEATHER structure; static sweep (no keys, MapLibre pinned, attribution, Overpass selectors, debounce, Nominatim throttle, ponytail comments); Nominatim boundingbox conversion mapping; badge format and confidence CSS classes.

### test_phase2.js (97 — unchanged)
weatherMult at 0/null/undefined/cap/mid; buildGrid dimensions and field presence; demand decay formula at POI center and at distance λ; demand normalization max=1; W weights for all 9 types; zero-demand guard (no NaN, no div-by-zero); coverage covered/not-covered and demand-weighted %PCT; gap sigmoid at R, above R, below R; zero-sites guard; parseCSV happy path, lat/lng out of range, batteries optional/negative/non-numeric, mixed rows, empty input; static sweep (Turf pinned, Phase 4 artifacts absent, constants match spec, fallbacks present).

### test_phase3.js (117 — 86 original + 31 new)

**Original 86 covered:**
generateCandidates top-40 ordering and noGoZone exclusion; greedySelect totalCost ≤ budget and min-picks invariant; greedySelect minSpacing (all pairs checked); greedySelect edge cases (budget < siteCost, empty candidates); scenarioCompare structure (both results have picks/totalCost/coverageGain, all finite ≥ 0); Nairobi 1.15× target (ratio=1.372 confirmed live); withRange low ≤ mid ≤ high for swapsPerDay and revenuePerDay; paybackMonths inverse ordering; all-three-inputs ×0.8 / ×1.2 exact math; cityDailySwaps included in band; paybackMonths=Infinity when ds=0; northStar finite ≥ 0; northStar=0 when capitalDeployed=0; northStar finite with extreme inputs; demandShare in [0,1] and =0 when sumDemand=0; computeDemand default params identical to explicit defaults; computeDemand different lambda changes output; computeCoverage default = explicit R=1500; larger R → higher coverage; siteCapex=42000; static sweep (no keys, Phase 4 artifacts absent, all 9 lever defaults exact, banner, band multipliers, portfolioCoverageGain present, buildability, ponytail comments, attribution, recommended layer green).

**31 new assertions added — targeting flagged risky areas:**

16. **greedySelect: all candidates too close to existing sites** — minSpacing=1e9 with existing site → picks=[], totalCost=0. Exercises the splice/continue branch until pool exhausted.

17. **greedySelect: spacing enforced against existing sites (not just picks)** — candidate co-located with an existing site is rejected; a candidate 1200m from that existing site passes. Confirms the `[...sites, ...picks]` union check uses both arrays.

18. **North Star dedup: overlapping picks don't double-count** — two co-located picks produce identical `availabilityGained` as one pick (same coverage fraction, double the capital → half the northStar). Proves portfolioCoverageGain is a single portfolio pass, not a sum-of-per-site.

19. **North Star: plan total swaps capped at cityDailySwaps** — uses cityDailySwaps=100 with many picks; asserts `northStar × (capitalDeployed/1000) ≤ cityDailySwaps`.

20. **computeDemand: NaN alphaVal falls back to default** — proves the isFinite guard on alphaVal rejects NaN and defaults to ALPHA, no NaN propagation. alpha=0 accepted without throwing, all-finite output.

21. **clampLever: non-numeric/out-of-range inputs** — "abc", "", null, undefined, NaN, Infinity (all return min); numeric string "42.5" passes through; below-min and above-max clamp correctly; output is never NaN for any input (confirmed Infinity is treated as non-finite → min, matching the `!isFinite` guard).

22. **Nairobi 1.15× confirmed from live output (not hardcoded)** — two identical calls produce the same ratio (deterministic); at budget=1 site ratio=1.0 (both paths pick same single candidate); the 500k ratio is a real computed number that varies with budget, not a constant.

23. **portfolioCoverageGain: zero existing sites baseline** — gain in [0,1] when picks added from empty baseline; gain=0 when picks=[].

## Notable findings

- No bugs found. All spec constraints are met.
- `clampLever(Infinity, ...)` returns `min` (not `max`) because `!isFinite(Infinity)` is true. This is correct per the implementation's intent (non-finite → safe minimum fallback). Spec says "never feed NaN into models" — this behavior satisfies that.
- Nairobi 1.15× ratio of 1.372 is confirmed live from `scenarioCompare` output, verified deterministic across two calls, and confirmed it varies with budget (ratio=1.0 at 1-site budget).
- North Star dedup proof: two co-located picks → same absolute swaps/day as one pick, confirming portfolioCoverageGain runs a single portfolio pass.

STATUS: PASS