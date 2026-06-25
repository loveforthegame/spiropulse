# Phase 3 changes — optimizer-and-economics

## Files changed

### `index.html` (extended)
- **`demandModel.computeDemand`**: added optional `lambdaM`/`alphaVal` params (defaulting to existing constants). Phase 1/2 callers are unchanged.
- **`coverageModel.computeCoverage`**: added optional `radiusM` param (defaulting to module constant `R`). All internal `R` references inside the loop replaced with `radius`. Phase 1/2 callers unchanged.
- **`optimizer` module** (new IIFE after `coverageModel`):
  - `generateCandidates(cells, opts)`: top 40 cells by `gap`, cell centroid, excludes candidates inside `noGoZones` (500m radius). `ponytail:` no OSM snapping in v1.
  - `marginalValue(cells, candidate, sites, radiusM)`: marginal availability + delta coverage if candidate built.
  - `greedySelect(cells, candidates, sites, budget, siteCost, minSpacingM, radiusM)`: budget-constrained greedy loop — picks highest availability/$, enforces 1km spacing via non-max suppression, recomputes marginal value after each pick. Guarantees `totalCost ≤ budget`, no two picks within `minSpacingM`.
  - `scenarioCompare`: returns `{ optimized, obvious }` each with `picks`, `totalCost`, `coverageGain`.
  - `portfolioCoverageGain`: deduped portfolio coverage delta (each cell counted once via nearest site — used by North Star).
- **`economics` module** (new IIFE after `optimizer`):
  - `demandShare(cells, site, radiusM, sumAllDemand)`: fraction of total demand within R of site.
  - `perSite(ds, captureFactor, cityDailySwaps, revenuePerSwap, siteCapex)`: standalone per-site economics per F-F1. `paybackMonths = Infinity` when `revenuePerDay = 0`.
  - `withRange(...)`: ±20% band varying all three inputs (revenuePerSwap, captureFactor, cityDailySwaps) simultaneously. Returns `{ low, mid, high }` for each output. Hard rule: no economic output produced without all three.
  - `northStar(cells, existingSites, picks, capitalDeployed, cityDailySwaps, radiusM)`: deduped portfolio North Star (swaps/day per $1k). Uses `portfolioCoverageGain` not sum-of-sites. Cap: plan total swaps never exceed `cityDailySwaps`. Returns 0 when `capitalDeployed = 0`.
- **`phase3State`** and `PHASE3_DEFAULTS`: new state block (does not mutate `phase2State`). 9 lever defaults transcribed exactly from dump F-A3: stationCapex=30000, batteries=20, batteryCapex=600, revenuePerSwap=1.50, captureFactor=0.6, cityDailySwaps=5000, R=1500, lambda=600, alpha=0.2. `siteCapex()` helper: `30000 + 20×600 = 42000`.
- **`runPhase3(result, bbox, sites)`**: runs on cached data (no refetch). Rebuilds cells with current λ/α levers, calls `optimizer.scenarioCompare`, computes North Star, renders recommended markers, updates economics panel.
- **`renderRecommendedLayer(picks)`**: green (#16a34a) distinct from stations blue (#2563eb). Follows `renderStationsLayer` IIFE pattern.
- **`renderNoGoLayer(noGoZones)`**: red circle markers for painted no-go zones.
- **Phase 3 HTML panel** (`#phase3-panel`): budget slider ($50k–$2M), 9 lever inputs each labeled "assumption", Reset defaults button, Buildability toggle, permanent "assumptions — edit me" banner naming `cityDailySwaps` as dominant uncertainty.
- **`uiControls` IIFE extension**: wires budget slider, all 9 lever `change` handlers, reset-defaults button, buildability toggle (map click = add no-go zone, dblclick = clear all). All lever changes call `runPhase3` on cached data.
- **`runPhase2`**: now calls `runPhase3(result, bbox, sites)` at the end so Phase 3 runs on every new city load + CSV upload.
- **Self-check** (`?selftest=1`): extended from 5 to 9 checks, adding: greedySelect totalCost ≤ budget + spacing check; ±20% band low ≤ mid ≤ high including all 3 inputs; North Star deduped (finite + edge cases); Nairobi 1.15× validation target (prints WARN rather than hard fail per dump F-E4 spec).

### `test_phase3.js` (new)
86 assertions covering: generateCandidates (ordering, noGoZone exclusion), greedySelect (cost ≤ budget, minSpacing, edge cases), scenarioCompare structure, Nairobi 1.15× target (met: ratio=1.372 with SAMPLE_POIS), withRange ±20% band (all 3 inputs, low ≤ mid ≤ high, inverse payback), northStar deduped (edge cases), demandShare, optional param surgical changes, siteCapex formula, static source sweep.

### `test_phase2.js` (updated)
Removed now-legitimate Phase 3 terms (`optimizer`, `captureFactor`, `cityDailySwaps`, `budget`) from `PHASE3_FORBIDDEN` guard. Same pattern as the Phase 1→2 transition (see journal). 97/97 pass.

### `test_phase1.js` (updated)
Removed now-legitimate Phase 3 terms (`captureFactor`, `cityDailySwaps`) from `PHASE2_INDICATORS` guard. 141/141 pass.

---

## Test results
- `test_phase1.js`: 141/141 PASS
- `test_phase2.js`: 97/97 PASS  
- `test_phase3.js`: 86/86 PASS

---

## Riskiest / least-obvious parts for tester and reviewer

1. **greedySelect pool management** — The "too close" rejection path does `pool.splice(bestIdx, 1); continue`, then on the next iteration a different candidate wins. The success path does `pool = pool.filter(...)` which removes `pool[bestIdx]` plus all spacing-violated candidates. Reviewer should verify: (a) the spacing filter uses the newly-picked `pick` not the old `bestIdx` reference; (b) the loop terminates when all candidates are either too close or budget is exhausted.

2. **North Star dedup** — `northStar()` calls `optimizer.portfolioCoverageGain()` which runs `computeCoverage` on the full portfolio (existing + picks) and subtracts the baseline. This is a single O(cells × all_sites) pass, not a sum-of-per-site passes. The cap `if (availabilityGained > cityDailySwaps) availabilityGained = cityDailySwaps` is the dump F-G2 ceiling.

3. **±20% band correctness** — `withRange` varies all three inputs simultaneously (all ×0.8 for low, all ×1.2 for high). This is NOT independent variation — it's a correlated worst/best case. The test asserts `revenuePerDay.low = 0.8^3 × mid` which confirms all three inputs contribute. Reviewer: check this matches dump F-F2 intent.

4. **λ/R/α threading** — `computeDemand` now accepts `lambdaM`/`alphaVal`; `computeCoverage` accepts `radiusM`. All default to existing constants. The test asserts identical output when called with and without explicit defaults. Risk: any call site that relies on positional argument count (there are none in Phase 1/2 code since the params are appended, not inserted).

5. **Nairobi 1.15× target** — Achieved 1.372× ratio with SAMPLE_POIS at $500k budget. The obvious path ignores overlap (picks highest-demand candidates regardless of spacing) so it clusters in the same area; the greedy path spreads picks for marginal coverage gain. If the tester sees this below 1.15 with different data, it is a flag not a hard failure per spec F-E4.

6. **Phase 3 panel position** — Panel is `position: absolute; top: 10px; left: 10px` which overlaps the provenance panel (also at `bottom: 28px; left: 10px`). No collision at most zoom levels but tester should verify the UI is usable.
