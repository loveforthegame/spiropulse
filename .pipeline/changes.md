# SpiroPulse v2 — changes (delta over shipped v1)

> Reconstructed by the /ship orchestrator from the verified working-tree diff: the coder subagent implemented all five phases (index.html +464/-113, sample-stations.csv 6→38 rows, test_phase7–11.js) but hit the session limit before writing this handoff. Every claim below was grep-verified against the actual code, not the coder's self-report.

## Files changed
- `index.html` — all five phases (coverageModel, optimizer, economics, runPhase3 + scorecard/scenario/aha render, lever HTML + config, station render, drawer markup/CSS/JS).
- `sample-stations.csv` — 6 fictional rows → 38 approximate, publicly-inspired Nairobi rows with battery counts.
- `test_phase7.js`…`test_phase11.js` — NEW (coder pre-wrote these; tester stage will verify/extend, not trust).

## Phase v2-1 — F-D3 capacity-aware coverage (coverageModel)
- `stationCapacity(site, defaultBatteries, cycles)` (index.html:654) — `batteries = site.batteries if finite&>0 else defaultBatteries`; `capacity = batteries * cycles`.
- `computeCapacity(cells, sites, radiusM, cityDailySwaps, cycles, defaultBatteries)` (663) — pure; `absDemand = (demand/Σdemand)*cityDailySwaps`; nearest-only assignment within R; station `load = Σ assigned absDemand`; `utilization = load/capacity`; `starved = load>capacity`; per-cell `servedSwaps = absDemand * min(1, capacity/load)`. Returns `{stations, cells, totalServed, totalAbsDemand, starvedCount}`. Edge paths: no sites and `sumDemand<=0` both return zeroed result, no NaN. Exported in IIFE return (726).
- Lever `cyclesPerBatteryPerDay` (default 3.5, range 2–6): HTML input (223), `PHASE3_DEFAULTS`, `LEVER_CONFIG`, reset loop.
- Starved stations visibly flagged on map via `starved` property on station features.
- `ponytail:` nearest-only assignment — splitting a cell across stations is the stated upgrade. SoC-weighted capacity is the named ceiling (653).

## Phase v2-2 — F-E5 served-swaps optimizer + North Star
- optimizer: `servedSwaps` (815, work-copy so computeCapacity doesn't mutate caller), `marginalServed = served(sites+cand) − served(sites)` (824, captures decongestion automatically), `servedSwapsGained` (831, deduped, `0 ≤ result ≤ cityDailySwaps`). Exported (950).
- `greedySelect` now scores `marginalServed / siteCost` (858–862); budget + spacing invariants unchanged.
- economics: `northStarServed(cells, existing, picks, capital, R, cityDailySwaps, cycles, defaultBatteries)` (1017) → `gained/(capital/1000)`; 0 when capital≤0. Exported (1023). v1 `northStar` kept as secondary.
- **North Star ±20% band RECOMPUTES** `northStarServed` at `cityDailySwaps*0.8` and `*1.2` (1400/1403, 1720/1723) — NOT the v1 ×0.8/×1.2-on-result shortcut (served is sub-linear). Commented at 1704.
- Scorecard adds **"Starved stations: N"** row (1759) from `capResult.starvedCount`.
- Per-site economics (demandShare/perSite/withRange) UNCHANGED — F-E5 reframes only optimizer + North Star.

## Phase v2-3 — F-E6 fair baseline
- `scenarioCompare` returns `{optimized, obvious, competent}` (946), each `{picks, totalCost, coverageGain, servedGained}`.
- `obvious` = naive raw-demand-rank, no spacing (key kept for shipped refs; UI labels "Naive").
- `competent` (NEW, 929–941) = raw-demand-rank WITH `MIN_SPACING_M` suppression.
- Scenario toggle cycles Optimized → Competent → Naive; aha-explain shows served/$ for all three.

## Phase v2-4 — F-B4 real-ish network + partner snap
- `sample-stations.csv` → 38 approximate Nairobi rows (CBD-weighted) with battery counts tuned so ≥1 station starves at defaults.
- Badge (1856): `"approximate / illustrative — not official Spiro data"` whenever default network shown; upload path unchanged.
- `generateCandidates(cells, opts)` (757) — snaps top-gap cells to nearest `amenity=fuel`/`shop=supermarket` POI inside the cell polygon (`turf.booleanPointInPolygon`), `{...,snapped:true}`; centroid fallback `snapped:false`; no-go exclusion on final location. `runPhase3` passes `pois`.
- `ponytail:` snap targets = already-fetched fuel/supermarket only; `shop=mall` would be a query change = upgrade path, NOT built (753). No new API.

## Phase v2-5 — F-T1 transparency drawer
- Top-nav pill `#assumptions-pill` (188); `#assumptions-drawer` + `#drawer-overlay` markup (284–285); slide-over CSS (`translateX`), impact-tag CSS (160–162).
- `renderAssumptionsDrawer()` (2498) — pure DOM from `phase3State.levers`, NO model calls, NO fetch. 10 assumption rows, four columns (assumption+live value / proxy / why / real-data-needed) + impact tag. `cityDailySwaps` + `cyclesPerBatteryPerDay` = `high` (HIGHEST). Bottom ranked "data we'd ask for" list incl. "plug your swap logs here" hook + "SoC/peak telemetry → v3" (2551–2554).
- Live wiring: re-render on open (2566) AND from lever-change handler when drawer open (2375).
- Close on X / Esc / overlay-click (2577–2579). Map state untouched (overlay only).

## Deliberate v1 touches
- `greedySelect`/`scenarioCompare`/`northStar*` signatures EXTENDED with trailing capacity params — existing optional-arg guards keep v1 callers working.
- Scorecard/scenario/aha render now read served-swaps as primary, coverage as secondary.
- Binary-coverage assertions in test_phase3/4: tester stage to update to capacity basis deliberately (per spec §v2-2 tests) — NOT yet confirmed green; that is the tester's gate.

## Riskiest / least-obvious for the tester to focus on
1. **North Star band recompute** (1704/1720/1723) — confirm endpoints are recomputed, not ×0.8/×1.2-on-result, and the band is monotonic but sub-linear in cityDailySwaps.
2. **Starved-at-defaults** — the 38-row CSV battery counts must actually yield `starvedCount ≥ 1` on the default Nairobi load (cityDailySwaps=5000, cycles=3.5). This is the load-bearing validation target; verify with a live computeCapacity run, not by eye.
3. **Optimized beats BOTH baselines on served/$** — live-compute on the Nairobi-shaped fixture; do not hardcode.
4. **marginalServed decongestion** — a candidate next to a STARVED station should score >0 even if its cells were already binary-"covered".
5. **Purity** — confirm coverageModel/optimizer/economics (539–1023) and renderAssumptionsDrawer (2498) contain no fetch/DOM (fetch only at data-layer/AI/station-load lines 1053/1097/1143/2132/2295/2601).

No OPEN QUESTIONS — implementation matches spec, no scope creep observed (exactly the five features).

## Post-review / post-QA fixes (orchestrator)
- **Reviewer fix:** 3 secondary action paths (2D→3D toggle, AI summary, manual-drop) changed from `scenarioView==='obvious' ? obvious : optimized` to `(scenario[phase3State.scenarioView] || scenario.optimized).picks` so the new Competent scenario is honored. index.html ~2217 / ~2237 / ~2467.
- **QA fix (Abhinav chose tune-network):** `sample-stations.csv` battery counts re-authored — sized to each station's real load on the SAMPLE_POIS demand surface at ~75% target utilization, clamped [8,55] (sum 1579, demand-matched; a few CBD hotspots over capacity). This makes the optimized plan genuinely beat BOTH baselines on served/$ (0.359 vs 0.234 vs −0.53) instead of tying competent. Root cause of the original tie: the prior all-5-battery network was ~95% starved, so every candidate had equal serve-new-demand value → optimized == competent. A realistic network makes the picks diverge.
- **Test representativeness fix:** `test_phase7.js` §14 was validating starvation on a UNIFORM 8×10 toy grid (unrepresentative). Now builds the real SAMPLE_POIS 40×40 surface (extracts demandModel + SAMPLE_POIS) — matches dump.md's "default Nairobi load." starvedCount=4.
- Full suite re-run after all fixes: 11/11 files PASS.
