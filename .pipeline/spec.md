# SpiroPulse v2 — capacity-aware allocation · spec (delta over shipped v1)

> No `OPEN QUESTION` lines. Every value below is transcribed from `dump.md` §2b / §3 / §4 / §5 and the updated F-A3 lever list, or is a deliberate `ponytail:` minimal-code decision noted as such. v1 (P0–P5 / ROADMAP Phase 1–6) already ships and is merged; ONLY the five-feature v2 delta is in scope.

## Source of truth
- `dump.md` §2b "SpiroPulse v2 — capacity-aware allocation" (F-D3, F-E5, F-E6, F-B4, F-T1 + guardrail P6), F-A3 (new lever `cyclesPerBatteryPerDay`), §3 (North Star v2), §4 (out-of-v2 → v3), §5 (honesty caveats).
- Build order is the phase order. Dependency chain is strict: **v2-1 (capacity) FIRST → v2-2 (optimizer/North Star) → v2-3 (fair baseline) → v2-4 (network/snap) → v2-5 (drawer) LAST.** The drawer depends on the final lever set, so it ships last.

## Current-state baseline (read before touching anything)
Single file `index.html`. Models are IIFEs, pure, no DOM/fetch:
- `coverageModel` (line 539): `computeCoverage(cells, sites, radiusM)` (binary covered + gap), `parseCSV`, `R`=1500, `TAU`=500, `sigmoid`.
- `optimizer` (line 620): `generateCandidates(cells, opts)`, `marginalValue(cells, candidate, sites, radiusM)`, `greedySelect(cells, candidates, sites, budget, siteCost, minSpacingM, radiusM)`, `portfolioCoverageGain(...)`, `scenarioCompare(...)` (returns `{optimized, obvious}`), `MIN_SPACING_M`=1000, `CANDIDATE_TOP_N`=40, `haversineM`.
- `economics` (line 780): `demandShare`, `perSite`, `withRange` (±20% on revenue/swap, captureFactor, cityDailySwaps), `northStar(cells, existingSites, picks, capitalDeployed, cityDailySwaps, radiusM)`.
- `demandModel` (line 412): `buildGrid`, `computeDemand`, `weatherMult`.

Shapes:
- cell: `{ row, col, centerLng, centerLat, polygon, demand, roadDensity, nearestSiteDist, covered, gap }` (line 455).
- site: `{ lat, lng, batteries }` — `batteries` may be `undefined` (line 609).
- candidate: `{ lng, lat, cellRef }` (line 652).

State / wiring:
- `PHASE3_DEFAULTS` (line 1081), `phase3State.levers` (line 1095), `siteCapex(l)=stationCapex+batteries*batteryCapex` (line 1109), `clampLever` (line 1114).
- `runPhase3(result, bbox, sites)` (line 1134) — the cached-data re-run; calls `scenarioCompare` (1154), `economics.northStar` (1160), renders.
- `updateScenarioView` (1454), `updateScorecardPanel` (1490), `updateRankedCards` (1542), `updateAhaExplain` (1476).
- Lever HTML in `#phase3-panel` (lines 191–217); `LEVER_CONFIG` (line 2127); reset (2150); scenario toggle (2197).
- `#toolbar` controls bar (line 146); existing buttons `layer-toggle`/`view-toggle`/`summary-btn` (161–163).
- Default network: `sample-stations.csv` (6 rows) loaded at `map.on('load')` (line 2282); badge `"sample data"` in `updateCoveragePanel` (line 1628–1629); `renderStationsLayer` (1282).
- Existing tests: `test_phase1.js`…`test_phase6.js` (Node, `turf` global). In-page `?selftest=1` block at line 2309.

## Hard invariants (transcribed — a build FAILS on any violation)
- **Honesty.** v2 deepens the model with deterministic, editable **public-data assumptions ONLY**. No fabricated telemetry, observed swaps, simulated peak/real-time data, or swap-log calibration. **Starvation is always a pure function of editable levers, never of invented data.** Real-time stockout / battery rebalancing / swap-log calibration STAY v3 (§4) — surfaced only as a visible "plug your swap logs here" hook and the F-T1 "data we'd ask Spiro for" list. Never a faked version.
- **ponytail / scope.** EXACTLY five features (F-D3, F-E5, F-E6, F-B4, F-T1). Deletion over addition, minimal code. Flag any scope creep beyond this delta. The drawer (F-T1) is **static/derived** — zero new model logic, zero network calls.
- **Keyless core, single `index.html`, CDN libs, no build step.** Models stay pure functions (no DOM/fetch in `coverageModel`/`optimizer`/`economics`). Budget/lever changes re-run on cached data, no refetch.
- **Per-phase guardrail.** Each phase ships only when its PASS/FAIL guardrail passes.
- **Tests.** ALL existing `test_phase1.js`…`test_phase6.js` assertions must still pass. Where a v1 assertion pinned the optimizer/North Star to **binary coverage**, it must be **updated to the capacity (served-swaps) basis deliberately** — never silently weakened to pass. The v1 demand-weighted-coverage metric itself stays as a **secondary guardrail** (so `computeCoverage` and its direct tests are unchanged).
- **Default batteries.** Sites without an explicit `batteries` value (e.g. greedy picks) use lever `batteries` (default 20). This is the existing `siteCapex` precedent (line 1110) — not an invented field.
- **Attribution ships** (unchanged): Map © OpenFreeMap, © OpenMapTiles · Data © OpenStreetMap contributors · Weather by Open-Meteo.

---

## Phase v2-1 — F-D3 Capacity-aware coverage (FLAGSHIP)

**Scope.** Add pure capacity allocation to `coverageModel`. New lever `cyclesPerBatteryPerDay`. Station capacity, load, utilization, STARVED flag, per-cell served swaps. `computeCoverage` (binary) is left intact as the secondary guardrail metric. Visibly flag starved stations on the map. No optimizer/North Star change yet (that is v2-2).

**Files.** `index.html` (coverageModel + lever HTML + `PHASE3_DEFAULTS` + `LEVER_CONFIG` + reset + `renderStationsLayer` + `runPhase3`), `test_phase7.js` (new).

**Lever (F-A3).** Add `cyclesPerBatteryPerDay`, default **3.5**, range **2–6**:
- HTML in `#phase3-panel` (after Batteries/station, line 196): `<label>Cycles/battery/day <span>assumption</span><input type="number" id="lever-cyclesPerBatteryPerDay" value="3.5" min="2" max="6" step="0.1" /></label>`
- `PHASE3_DEFAULTS.cyclesPerBatteryPerDay = 3.5`
- `LEVER_CONFIG` += `{ id:'lever-cyclesPerBatteryPerDay', key:'cyclesPerBatteryPerDay', min:2, max:6 }`
- reset (line 2156 loop) covers it automatically; verify it resets.

**coverageModel — new pure functions (add to the IIFE return at line 614):**
```
// stationCapacity(site, defaultBatteries, cycles) -> number
//   batteries = site.batteries if finite & >0, else defaultBatteries (lever). capacity = batteries * cycles.
function stationCapacity(site, defaultBatteries, cycles)

// computeCapacity(cells, sites, radiusM, cityDailySwaps, cycles, defaultBatteries)
//   Pure. Does NOT mutate caller cells (operate on internal copies or only write new fields on caller's work-copy — match computeCoverage's "mutates in place" convention: caller passes a work-copy).
//   1. sumDemand = Σ cell.demand. If sumDemand<=0 -> every cell.absDemand=0, servedSwaps=0, all stations load=0.
//   2. cell.absDemand = (cell.demand / sumDemand) * cityDailySwaps.   // dump F-D3 anchor
//   3. nearest-only assignment: each cell -> nearest site within radiusM (turf.distance, meters). cell.assignedSite = index or -1. add cell.absDemand to that station's load.
//      ponytail: splitting one cell's demand across multiple stations is the stated upgrade/ceiling.
//   4. per station: capacity = stationCapacity(...); utilization = capacity>0 ? load/capacity : (load>0?Infinity:0); starved = load > capacity.
//   5. cell.servedSwaps = assignedSite>=0 ? absDemand * Math.min(1, station.capacity/station.load) : 0.
//   returns { stations:[{lat,lng,batteries,capacity,load,utilization,starved}], cells, totalServed, totalAbsDemand(=cityDailySwaps when sumDemand>0), starvedCount }.
```
Use `turf.distance(turf.point([lng,lat]),...,{units:'meters'})` to match `computeCoverage`. Export `stationCapacity`, `computeCapacity`.

**Map flag (visibly flagged STARVED).** In `renderStationsLayer(sites)` (line 1282) add a `starved` boolean to each feature's properties, computed by running `coverageModel.computeCapacity` on `currentSites + picks` for the current levers, and paint starved stations distinctly (e.g. red stroke / red fill) via a MapLibre `['get','starved']` expression. `runPhase3` computes the station capacity result once and passes starved sites through. ponytail: a single capacity pass over the rendered portfolio; no per-frame recompute.

**runPhase3 threading.** Read `l.cyclesPerBatteryPerDay` and `l.batteries`; compute `coverageModel.computeCapacity(workCells, sites.concat(picks), l.R, l.cityDailySwaps, l.cyclesPerBatteryPerDay, l.batteries)` to drive the starved map flag + a starved-count surfaced in the scorecard (scorecard wiring fully lands in v2-2). No new fetch.

**PASS/FAIL guardrail (v2-1).** `coverageModel.computeCapacity` is pure, deterministic over the levers, unit-tested incl. a STARVED case (a station with `load > capacity`). On the **default Nairobi load (after v2-4's real-ish network lands; on the 6-row sample meanwhile) the capacity model produces ≥1 visibly STARVED station** — validation target in F-E4 spirit; if it can't clear, revisit battery counts / `cyclesPerBatteryPerDay` / `cityDailySwaps`, do NOT fabricate. No DOM/fetch in `computeCapacity`. `cyclesPerBatteryPerDay` default visible + resettable.

**Tests (`test_phase7.js`).** capacity math on a hand-built grid: capacity=batteries×cycles; load = Σ assigned absDemand; utilization=load/capacity; Σ absDemand == cityDailySwaps (sumDemand>0); a constructed **starved** station (`load>capacity` ⇒ `starved===true`) and its cells served only `absDemand*capacity/load`; under-capacity station serves full absDemand; cell with no site in R ⇒ servedSwaps 0; `totalServed ≤ cityDailySwaps`; sumDemand==0 path (all served 0, no NaN); default-batteries fallback when `site.batteries` undefined.

---

## Phase v2-2 — F-E5 Capacity-reframed optimizer + North Star

**Scope.** Optimizer marginal value and the North Star score on **served swaps**, not painted radius. v1 demand-weighted coverage stays computed as a **secondary guardrail** only.

**Files.** `index.html` (optimizer, economics, `runPhase3`, `updateScorecardPanel`, `updateScenarioView`, `updateAhaExplain`), `test_phase8.js` (new); deliberate updates to coverage-basis assertions in `test_phase3.js` / `test_phase4.js` / in-page selftest.

**optimizer — add/modify:**
```
// servedSwaps(cells, sites, R, cityDailySwaps, cycles, defaultBatteries) -> number
//   thin wrapper: runs coverageModel.computeCapacity on a fresh work-copy, returns totalServed.

// marginalServed(cells, candidate, sites, R, cityDailySwaps, cycles, defaultBatteries) -> number
//   = servedSwaps(sites+candidate) - servedSwaps(sites).
//   Naturally captures BOTH (a) serving previously-unserved demand AND (b) decongestion — relieving
//   starvation at an overloaded neighbor (re-routing nearest assignment lifts that station's min(1,cap/load)).

// servedSwapsGained(cells, existingSites, picks, R, cityDailySwaps, cycles, defaultBatteries) -> number
//   portfolio-deduped, capacity-bounded delta = servedSwaps(existing+picks) - servedSwaps(existing).
//   Invariant: 0 <= result <= cityDailySwaps (served sum is bounded by Σ absDemand).
```
**`greedySelect`** (line 678): extend signature to `greedySelect(cells, candidates, sites, budget, siteCost, minSpacingM, radiusM, cityDailySwaps, cycles, defaultBatteries)`. Replace the per-candidate score from `marginalValue` (coverage) to `marginalServed` per dollar (`marginalServed / siteCost`). Keep the existing invariants UNCHANGED: `totalCost ≤ budget`, no two picks within `minSpacingM` (existing tests for these stay green). ponytail: O(candidates × picks) capacity recomputes per pool pass — acceptable at city scale; ceiling = incremental load deltas / spatial index.

**economics — add (keep v1 `northStar` as secondary):**
```
// northStarServed(cells, existingSites, picks, capitalDeployed, R, cityDailySwaps, cycles, defaultBatteries) -> number
//   if capitalDeployed<=0 return 0.
//   gained = optimizer.servedSwapsGained(...); return gained / (capitalDeployed/1000).   // swaps/day SERVED per $1k
```
**North Star ±20% band.** The v1 trick (`nsVal*0.8 / *1.2`) is INVALID for served swaps — served is sub-linear in `cityDailySwaps` (capacity is fixed while load scales). The band must **recompute `northStarServed` at `cityDailySwaps*0.8` and `*1.2`** (cycles held). Add a small helper or inline two extra `northStarServed` calls in the scorecard render. Flag this as the deliberate change from v1.

**runPhase3 / scorecard.** Thread `l.cyclesPerBatteryPerDay`, `l.batteries`, `l.cityDailySwaps`, `l.R` into `scenarioCompare`, `greedySelect`, and `northStarServed`. Scorecard "Avail. per $1k" row now shows the **served-swaps** North Star band (recomputed endpoints). Add a scorecard row **"Starved stations: N"** from `computeCapacity(...).starvedCount` over `sites+picks`. Per-site economics (`demandShare`/`perSite`/`withRange`, swaps/day on cards) are UNCHANGED — F-E5 reframes only the optimizer + North Star, not F-F1 standalone per-site economics.

**PASS/FAIL guardrail (v2-2).** Optimizer selects on served-swaps/$; North Star reports additional demand **SERVED** per $1k (portfolio-deduped, capacity-bounded). `servedSwapsGained ≤ cityDailySwaps`. v1 coverage North Star/metric still computed and shown/asserted as a secondary guardrail. Lever changes re-run in ~1s on cached data, no refetch.

**Tests (`test_phase8.js`).** `marginalServed` rewards decongestion (a candidate next to a STARVED station scores >0 even when its cells were already "covered" in the binary sense); `servedSwapsGained` deduped (two co-located picks ≈ one) and ≤ cityDailySwaps; `northStarServed` = gained/(capital/1000) and 0 when capital 0; NS band endpoints recomputed (not ×0.8/×1.2) and band is monotonic but sub-linear; greedy still respects budget + spacing. Update (deliberately, with a comment) any `test_phase3`/`test_phase4` assertion that pinned greedy picks / North Star to the binary-coverage basis.

---

## Phase v2-3 — F-E6 Fair baseline (kill the strawman)

**Scope.** `scenarioCompare` gains a THIRD scenario: **demand-rank WITH spacing** (a competent human planner). UI shows the spectrum **naive → competent → optimized**.

**Files.** `index.html` (optimizer `scenarioCompare`, scenario toggle wiring 2197, `updateScenarioView`, `updateAhaExplain`), `test_phase9.js` (new).

**`scenarioCompare`** (line 747): extend signature with the capacity params; return `{ optimized, obvious, competent }`:
- `optimized` = `greedySelect` (served-swaps, v2-2).
- `obvious` = existing raw-demand-rank, **no** spacing (this is the **naive** baseline; keep the `obvious` key to avoid breaking shipped refs/tests — label it "Naive" in the UI).
- `competent` (NEW) = raw-demand-rank **WITH** spacing: same `MIN_SPACING_M` non-max suppression as greedy, but ordered by `cellRef.demand` instead of marginal value; budget-bounded.
- Each scenario object: `{ picks, totalCost, coverageGain, servedGained }` where `coverageGain` = `portfolioCoverageGain(...)` (v1 secondary) and `servedGained` = `servedSwapsGained(...)` (v2 primary).

**UI.** Scenario toggle (line 2197) cycles three states **Optimized → Competent → Naive** (button label + `phase3State.scenarioView ∈ {'optimized','competent','obvious'}`; default `'optimized'`). `updateScenarioView` (1454) reads `scenario[view]`. `updateAhaExplain` (1476) shows served-swaps/$ for all three and states optimized beats both.

**PASS/FAIL guardrail (v2-3).** `scenarioCompare` returns three scenarios; UI shows naive → competent → optimized. On **default Nairobi at default budget, optimized beats BOTH naive AND competent on served-swaps/$** — F-E4-spirit validation target; if it can't clear, revisit levers/optimizer, do NOT fake it. v1 `optimizedCoverageGain ≥ obviousCoverageGain·1.15` (naive, coverage) still holds as the secondary guardrail.

**Tests (`test_phase9.js`).** three scenarios present; `competent` enforces spacing (no two picks within `MIN_SPACING_M`) while `obvious`/naive may not; `optimized.servedPerDollar ≥ competent.servedPerDollar` and `≥ naive.servedPerDollar` on the Nairobi-shaped fixture (live-computed, not hardcoded); v1 coverage 1.15× margin (optimized vs naive) still passes.

---

## Phase v2-4 — F-B4 Real-ish network + partner-snapped candidates

**Scope.** Replace the fictional 6-row default network with ~30–50 approximate, publicly-inspired Nairobi station locations, permanently badged **"approximate / illustrative — not official Spiro data."** CSV upload still overrides. Candidate generation snaps each high-gap cell to the nearest real OSM fuel/supermarket POI inside that cell — reusing already-fetched Overpass POIs, **NO new API**. v1 user-painted no-go zones still apply.

**Files.** `sample-stations.csv` (expand to ~30–50 rows within Nairobi bbox `[36.65,-1.40,37.05,-1.16]`, each with a `batteries` count), `index.html` (badge text in `updateCoveragePanel` line 1628; `generateCandidates`; `runPhase3` passes pois), `test_phase10.js` (new).

**Network data.** Author ~30–50 plausible station coordinates inside the Nairobi bbox (CBD-weighted, illustrative), each with a `batteries` value. This is explicitly illustrative/badged data (same precedent as the shipped 6-row sample) — choose battery counts so the v2-1 guardrail holds (≥1 CBD station STARVED at defaults: `cityDailySwaps`=5000, `cyclesPerBatteryPerDay`=3.5). It is a validation target — tune the network/levers, never fabricate telemetry.

**Badge.** `updateCoveragePanel` (line 1628): when `stationsSource==='sample'` render `"approximate / illustrative — not official Spiro data"` (replace `"sample data"` string/class). `"uploaded stations"` path unchanged. The badge is **permanent** whenever the default network is shown.

**`generateCandidates`** (line 642): add `opts.pois`. For each of the top `CANDIDATE_TOP_N` gap cells:
- find POIs whose type is `amenity=fuel` or `shop=supermarket` (the already-fetched set) lying inside the cell polygon (`turf.booleanPointInPolygon(turf.point([poi.lon,poi.lat]), cell.polygon)`);
- if any, snap the candidate location to the one nearest the cell centroid → `{ lng:poi.lon, lat:poi.lat, cellRef:cell, snapped:true }`;
- else fall back to cell centroid → `{ lng:cellRef.centerLng, lat:cellRef.centerLat, cellRef:cell, snapped:false }`.
- no-go-zone exclusion (existing) still applies, evaluated on the final (snapped) location.
ponytail: snap targets restricted to fuel/supermarket POIs already fetched; `shop=mall` is NOT in the current Overpass set — adding it would be a query change, listed as the upgrade path, NOT built (honors "reuse already-fetched, no new API").

**runPhase3.** Pass `pois` (already in scope, line 1137) into `generateCandidates(cells, { noGoZones: phase3State.noGoZones, pois })`.

**PASS/FAIL guardrail (v2-4).** Default network is ~30–50 approximate stations, permanently badged "approximate / illustrative — not official Spiro data"; CSV upload still overrides and flips the badge. Candidates snap to real fuel/supermarket POIs inside their cell with centroid fallback, using only already-fetched POIs (no new API call). No-go zones still exclude. Default Nairobi load now yields ≥1 STARVED station (v2-1 target met on the real-ish network).

**Tests (`test_phase10.js`).** `generateCandidates` with a fixture POI inside a top-gap cell snaps to it (`snapped===true`, location == POI); with none, falls back to centroid (`snapped===false`); a candidate snapped into a no-go zone is excluded; no new fetch is introduced (pure over passed `pois`). CSV parse of the expanded network yields the expected row count with batteries. (Badge string asserted via static grep in the phase test or in-page check.)

---

## Phase v2-5 — F-T1 Transparency drawer "Assumptions & Data" (build LAST)

**Scope.** A top-nav pill opens a right-side slide-over drawer. **Static/derived ONLY** — every value reads LIVE from `phase3State.levers`, no new model logic, no network calls. Canonical home for the §5 honesty caveats; permanent inline banners stay.

**Files.** `index.html` (pill button in `#toolbar`; drawer + overlay markup; CSS; `renderAssumptionsDrawer` + open/close handlers; one line in the lever-change handler), `test_phase11.js` (new).

**Pill.** In `#toolbar` (line 146–167) add `<button id="assumptions-pill" title="Assumptions & Data">&#9432; Assumptions &amp; Data</button>` (info glyph).

**Drawer markup.** Add `#drawer-overlay` (full-screen backdrop) and `#assumptions-drawer` (fixed right, slide-over). CSS: `transform: translateX(100%)` closed → `translateX(0)` open, transition; overlay `display:none` → block. The drawer must **not** disturb map state (overlay only; no map resize, no layer changes). Close on **X button**, **Esc**, and **click on overlay/outside**.

**`renderAssumptionsDrawer()`** — pure DOM from `phase3State.levers`, NO model calls, NO fetch:
- **Top:** plain-English framing paragraph — "Everything here runs on free public data and editable assumptions. It demonstrates the mechanism; plug in Spiro's swap logs and it becomes exact."
- **Body:** one row per assumption, **four columns** + an impact tag (high/med/low):
  (a) **Assumption + current live value** read from `phase3State.levers` (e.g. "City daily swaps: 5,000", "Cycles/battery/day: 3.5", "Service radius: 1.5 km", "Revenue/swap: $1.50", "Capture factor: 0.6", "Batteries/station: 20", plus λ, α, station/battery capex);
  (b) **Current proxy** (e.g. "Demand = OpenStreetMap amenity density + road corridors");
  (c) **Why it works** (one plain line, e.g. "Markets and transit hubs concentrate the trips boda riders make");
  (d) **Real data needed** (e.g. "Timestamped swap-event logs per station").
  **`cityDailySwaps` and `cyclesPerBatteryPerDay` tagged HIGHEST impact.**
- **Bottom:** ranked "data we'd ask Spiro for" list, exact order: **1. swap-event logs, 2. real station configs / battery counts, 3. aggregate daily swap volume, 4. SoC / peak telemetry (→ v3)**. This is the visible "plug your swap logs here" hook.
- §5 caveats live here as canonical home; inline banners (`#assumptions-banner` line 223, badges, attribution) stay.

**Live-value wiring.** `renderAssumptionsDrawer()` is called (1) every time the drawer opens, AND (2) from the existing lever-change handler (line 2142) when the drawer is open — so dragging a lever updates the drawer in place. The proxy/why/real-data/impact text is static; only the lever VALUES are read live. A stale value here is a guardrail FAIL.

**PASS/FAIL guardrail (v2-5).** Pill in top nav opens a right-side slide-over; closes on X / Esc / click-outside; map state untouched. Every assumption value reads LIVE from `phase3State.levers` (change a lever → drawer value changes). All four columns + impact tag present on every row; `cityDailySwaps` + `cyclesPerBatteryPerDay` = HIGHEST. Bottom ranked "data we'd ask for" list in the exact order above. **Zero network calls, zero new model logic.**

**Tests (`test_phase11.js`).** With `turf`/DOM available in the harness (or via a DOM-light render-to-string check): drawer renders all assumption rows each with four columns + an impact tag; the two HIGHEST tags are on `cityDailySwaps` and `cyclesPerBatteryPerDay`; live value reflects a mutated `phase3State.levers` value (set lever → re-render → string contains new value, not the default); the four-item "data we'd ask for" list is present in order; the render function references no `fetch`/network and calls no optimizer/coverage/economics function (static grep over the function body).

---

## Hard Rules checklist (reviewer runs as pass/fail)
1. **Keyless core** — no new key, no new API; snapping reuses already-fetched Overpass POIs; drawer makes zero network calls. PASS/FAIL.
2. **Key never on client** — unchanged; no `ANTHROPIC_API_KEY`/`x-api-key`/`api.anthropic.com` in `index.html`. PASS/FAIL.
3. **Never dead-end** — capacity model degrades cleanly (sumDemand==0, no sites, undefined batteries → no NaN, no blank); default network fetch still falls back to empty array. PASS/FAIL.
4. **Economics are ranges** — per-site bands unchanged; North Star band recomputes served at `cityDailySwaps*0.8/1.2` (sub-linear, honest) under the permanent banner. PASS/FAIL.
5. **Swap accounting deduped** — North Star uses `servedSwapsGained` (portfolio-deduped, each cell via nearest site), `≤ cityDailySwaps`; never a sum of per-site swaps. PASS/FAIL.
6. **No invented numbers** — only `cyclesPerBatteryPerDay` (3.5, dump F-A3) added; network coords/battery counts are explicitly illustrative + badged; no state/field beyond dump §2b. PASS/FAIL.
7. **Attribution ships** — all four strings still visible (2D + globe). PASS/FAIL.
8. **Honesty (v2)** — starvation is a pure function of editable levers; no fabricated telemetry/observed/peak/real-time data; real-time stockout / rebalancing / swap-log calibration remain v3, surfaced only as the F-T1 "plug your swap logs here" hook + ranked list. PASS/FAIL.
9. **Scope = five features** — F-D3, F-E5, F-E6, F-B4, F-T1 only; drawer static/derived, no new model logic/network; flag any creep. PASS/FAIL.
10. **Pure models** — no DOM/fetch in `coverageModel`/`optimizer`/`economics`; lever changes re-run on cached data. PASS/FAIL.
11. **Tests** — `test_phase1.js`…`test_phase6.js` still pass; binary-coverage→capacity assertions updated deliberately (commented), not weakened; new `test_phase7.js`…`test_phase11.js` present and green. PASS/FAIL.

## v2 validation target (verbatim — must all hold)
- Default Nairobi load → **≥1 visibly STARVED station**.
- **Optimized beats naive AND competent on served-swaps/$1k.**
- Drawer opens from the top-nav pill, with **all four columns + impact tag + live values**.
- **<60s no-key aha holds.**
- **2D default + 3D toggle works.**

## Note for ROADMAP
ROADMAP.md currently lists Phase 1–6 (v1) only. v2 adds five phases (v2-1…v2-5, suggested ROADMAP Phase 7–11, mapping to `test_phase7.js`…`test_phase11.js`). The orchestrator owns the ROADMAP + docs update per the run request; this spec defines the per-phase goal/scope/acceptance to transcribe.
