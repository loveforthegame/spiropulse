# spec.md — Phase 2: demand-surface-and-coverage

Source of truth: `ROADMAP.md` Phase 2 (lines 41-55) + `dump.md` P1/F-C1..F-D2 (lines 78-88, 166), stacked on `CLAUDE.md` hard rules. This is a **forward extension** of the existing Phase 1 `index.html` — extend it, do NOT rewrite it. No `.pipeline/research.md` exists, so this is original forward planning, not rework.

---

RESOLVED (user confirmed 2026-06-25, all proposed defaults accepted):

1. **sample-stations.csv** → **6 stations in Nairobi**, placed inside the Nairobi bbox `[36.65,-1.40,37.05,-1.16]` so coverage% is partial (not 0%, not ~100%) and the gap layer is visibly non-trivial. Columns `lat,lng,batteries` (batteries optional per F-A4). Badged "sample data".
2. **roadDensity normalization** → **per-load min-max** across the current city's cells (max way-length cell = 1.0, zero-length cells = 0). Not a fixed absolute scale.
3. **type weights `w(type)`** → **proposed defaults in Decisions §B** (bus_station 1.0, marketplace 1.0, fuel 0.8, supermarket 0.7, university 0.7, bus_stop 0.6, hospital 0.6, fast_food/restaurant 0.4, unknown 0.5). No tuning sliders in Phase 2 (Phase 3).
4. **weather multiplier** → **`mult = 1 + clamp(precipitation_mm × 0.02, 0, 0.1)`**, max +10%, applied uniformly to all cells, labeled illustrative. Precip raises demand.
5. **τ in gap sigmoid** → **τ = 500m**.

---

## What changes from Phase 1 (the delta)

Phase 1 shipped a single `index.html` with modules `presets`, `dataLayer` (POIs+weather+caching), `provenance`, `uiControls`, plus `map`/`renderPOILayer` helpers, and a `?selftest=1` block. Phase 2 ADDS to that file. Do not remove or refactor Phase 1 code (Surgical Changes rule). Touch only:

1. **`index.html`** (extend) — add `<script src>` for Turf.js; add new modules `demandModel`, `coverageModel`; add heatmap/gap map layers (the `viz-2d` module role); add CSV upload control + coverage readout to `uiControls`/toolbar; wire Phase 2 into the existing load flow; extend the `?selftest=1` block.
2. **`sample-stations.csv`** (new, pending OPEN QUESTION 1) — bundled sample existing network.
3. **`test_phase2.js`** (new) — Node pure-logic tests mirroring `test_phase1.js` structure (regex-extract IIFEs, eval in sandbox, assert-based, no framework).

Do NOT build: optimizer, economics, scorecard, candidate generation, budget slider, assumption levers, 3D globe, manual pin drop, AI summary. Those are Phase 3+ (ROADMAP lines 59-122). Building any of them = scope violation the reviewer will block on.

---

## Hard rules that apply here (quoted from project CLAUDE.md — reviewer checks each pass/fail)

- "**Keyless core.** The app runs end-to-end with zero keys." → Turf.js is a pure-JS CDN lib, no key. roadDensity Overpass query uses the same keyless endpoints as Phase 1.
- "**Never dead-end.** Every external fetch has a labeled fallback to bundled sample data ('cached sample'). The app never blanks on a slow/failed/429 call." → the roadDensity Overpass query MUST have a fallback-to-bundled-sample path (ROADMAP line 49: "on failure the term degrades without dead-ending"). On failure, the `α·roadDensity` term degrades gracefully (e.g. roadDensity = 0 for all cells, or a bundled sample roads geometry) — the demand surface still renders from the POI term alone.
- "**No invented numbers.** No state, field, default, or requirement beyond what `dump.md` states. If it's missing, flag an OPEN QUESTION — don't guess." → all originated defaults are flagged above as OPEN QUESTIONs, not silently chosen.
- "Mark intentional simplifications with a `ponytail:` comment; name the ceiling and upgrade path." → e.g. single-city sample roads fallback, O(cells×pois) demand loop.
- "Models are pure functions over cached data." → `demandModel` and `coverageModel` must be pure functions of (cells, pois, roads, weather) and (cells, sites, R) respectively — no DOM, no fetch inside them. This is also what makes them testable in `test_phase2.js`.
- "**Economics are ranges...**" / "**Swap accounting is deduped.**" → NOT applicable to Phase 2 (no economics yet). Do not add them.
- "**Attribution ships.**" → already present in Phase 1; do not remove. roadDensity is OSM data, already covered by "Data © OpenStreetMap contributors".

CLAUDE.md global: "non-trivial logic leaves ONE runnable check behind." The demand/coverage math is non-trivial → `test_phase2.js` is required, plus the in-page `?selftest=1` block extension.

---

## Decisions (defaults — those marked ⚠ are originated and flagged as OPEN QUESTIONs above)

### A. Grid (F-C1, ROADMAP line 47)
- Tessellate the canonical city bbox `[minLon,minLat,maxLon,maxLat]` into **40×40 = 1600 cells**. "~40×40" per dump; use 40×40 exactly.
- Cells are equal lon/lat divisions of the bbox (simple rectangular grid in degrees). `ponytail:` cells are rectangular in degree-space, not equal-area; acceptable at city scale (~0.4° span). Upgrade path = project to meters if larger bboxes are added.
- Each cell carries: `{ row, col, centerLng, centerLat, polygon (turf), demand, roadDensity, nearestSiteDist, covered, gap }`.
- Cell center used for distance math (POI→cell, site→cell). `ponytail:` center-point distance, not cell-area integration.

### B. Demand index (F-C2, ROADMAP line 48) — **pure function**
`demand(cell) = Σ_poi [ w(type) · exp(−dist(poi,cellCenter) / λ) ] + α · roadDensity(cell)`, then min-max normalized 0–1 across all cells.
- λ = **600m** (default, dump-stated).
- α = **0.2** (default, dump-stated).
- `dist` in meters — use `turf.distance(point, point, {units:'meters'})` or equivalent. POI coords are `[lon,lat]` (matches `p.lon, p.lat` from Phase 1 `dataLayer`).
- ⚠ `w(type)` weights (OPEN QUESTION 3) — proposed defaults, transport hubs + markets favored:
  - `amenity=bus_station` 1.0, `highway=bus_stop` 0.6, `amenity=marketplace` 1.0, `shop=supermarket` 0.7, `amenity=fuel` 0.8, `amenity=fast_food` 0.4, `amenity=restaurant` 0.4, `amenity=hospital` 0.6, `amenity=university` 0.7. Unknown type → default 0.5.
  - Store as a plain const map keyed by the exact `type` strings Phase 1 produces (e.g. `'amenity=marketplace'`). These match `dataLayer.tryOverpass`'s `type` field format.
- Normalization: compute raw demand per cell (POI term + α·roadDensity), find global max across cells, divide all by max. If max is 0, all demand = 0 (don't divide by zero).
- `ponytail:` O(cells × pois) = 1600 × up to 800 = 1.28M distance calls. Acceptable for a one-time-per-load compute. Upgrade path = spatial bucketing by cell if cities with more POIs are added.

### C. roadDensity (F-C2, ROADMAP line 49, dump line 166) — separate cached Overpass query
- Separate Overpass query: `way["highway"](south,west,north,east); out geom;` (geometry, not just nodes — distinct from the Phase 1 node query). Use the same `presets.toOverpassBbox` conversion and the same primary→mirror→sample two-tier pattern as `dataLayer.fetchPOIs`.
- Cache per session (same `cache` pattern in `dataLayer`, keyed per city/cacheKey). Debounce/cap shared with existing flow.
- Per-cell length: clip each highway LineString to each cell polygon with Turf (`turf.lineIntersect` / `turf.bboxClip` / `turf.length` on the clipped segment) and sum segment lengths per cell. Then min-max normalize 0–1 across cells (⚠ OPEN QUESTION 2).
- **Fallback (hard rule "never dead-end"):** on Overpass failure for the roads query, set `roadDensity = 0` for all cells so `demand` reduces to the POI term only. The heatmap still renders. Label/note this degraded state is acceptable per ROADMAP line 49 ("degrades without dead-ending"). `ponytail:` roads-term-zero fallback; upgrade path = bundle a sample roads GeoJSON for offline parity with POIs.
- `ponytail:` clipping every highway way against every cell is O(ways × cells); cap ways (e.g. respect Overpass default cap) and skip ways whose bbox doesn't overlap the cell (turf.bbox prefilter). Name this ceiling in the comment.

### D. Weather multiplier (F-C3, ROADMAP line 50) — **pure, bounded, illustrative**
- ⚠ Proposed (OPEN QUESTION 4): `mult = 1 + clamp(precipitation_mm × 0.02, 0, 0.1)` — max +10%, applied uniformly to all cells' demand (or skip if `precipitation` is 0/absent → mult = 1).
- Read `precipitation` from the Phase 1 weather result (`weatherResult.data.current.precipitation`, with `SAMPLE_WEATHER.current.precipitation` as the sample path). Bound it so it can never dominate (dump: "subtle, illustrative, not load-bearing").
- Surface a small UI note that the weather effect is illustrative (e.g. in the provenance/coverage panel). Do not present it as a real demand driver.

### E. Existing network input (F-A4, ROADMAP line 51)
- Default: load bundled `sample-stations.csv`, badged "sample data" in the UI.
- CSV upload control (file input in toolbar) accepting `lat,lng[,batteries]`. Parse client-side (no library needed — split lines/commas; "Does the standard library already do this? Use it" — plain `String.split`).
- Validation (CLAUDE.md "input validation at trust boundaries" — NOT lazy here): reject malformed rows with a clear message. A row is valid if lat and lng parse as finite numbers AND lat ∈ [−90,90], lng ∈ [−180,180]. `batteries` optional; if present must be a non-negative finite number, else treat row as malformed. Header row (if `lat`/`lng` text) skipped. On any malformed row, show a clear message naming the row (e.g. "Row 4: invalid coordinates — skipped" or reject the whole file with a count) — pick one and state it; do not silently drop.
- On successful upload, recompute coverage on cached data (no refetch — Models are pure functions over cached data), and the "sample data" badge disappears (ROADMAP line 54).
- `ponytail:` CSV parse is naive split-on-comma (no quoted-field handling); coords/batteries are plain numbers so quoting won't occur. Upgrade path = a CSV lib if quoted fields appear.

### F. Coverage (F-D1, ROADMAP line 52) — **pure function**
- Service radius R = **1.5km** (1500m default, dump-stated).
- For each cell: `nearestSiteDist = min over sites of turf.distance(cellCenter, site)`. `covered = nearestSiteDist ≤ R`. If zero sites, nothing covered.
- `coverage% = Σ demand(covered cells) / Σ demand(all cells)` — demand-weighted, NOT area-weighted. Display as a percentage.

### G. Gap layer (F-D2, ROADMAP line 53) — **pure function**
- `gap(cell) = demand(cell) · sigmoid((nearestSiteDist − R) / τ)` where `sigmoid(x) = 1/(1+e^−x)`.
- ⚠ τ = **500m** (OPEN QUESTION 5). R = 1500m. Distances in meters so units are consistent.
- High demand AND far from a site → high gap (dump line 86).

---

## Map rendering (viz-2d role, in index.html)

Follow the existing `renderPOILayer` pattern (add-source-if-absent, else `setData`):
- **Demand heatmap layer:** render the 1600 cells as a GeoJSON FeatureCollection of cell polygons, `fill` type, `fill-color` interpolated on the `demand` property (0–1), low opacity so the basemap shows through. Place below the existing `pois` layer or toggle POIs. A continuous look is fine; cell-polygon fill is the simplest faithful render.
- **Gap layer:** separate GeoJSON polygon layer colored on `gap` property. Toggleable vs the demand layer (a simple layer toggle control in the toolbar). Default: show demand.
- **Existing sites:** circle layer for station points (distinct color from POIs, e.g. blue), plus optional coverage radius circles (R=1.5km) — radius circles are nice-to-have, not required by acceptance criteria; only the sites + coverage% + gap are required.
- **Coverage readout:** a panel showing `coverage%` (demand-weighted) and the "sample data" / uploaded badge state, plus the illustrative-weather note.

Coordinates everywhere are `[lng, lat]` for MapLibre/GeoJSON, matching Phase 1.

---

## Wiring into existing flow

- The Phase 1 `map.on('load')` handler and `uiControls.applyResult` already fetch POIs+weather and render. Extend `applyResult` (and the initial load) so that after data is available it ALSO: builds the grid for the current bbox → fetches roads (cached, with fallback) → computes demand (with weather mult) → loads sample stations (or current uploaded set) → computes coverage + gap → renders the new layers + coverage readout.
- City change / Nominatim search must rebuild the grid for the new bbox and recompute everything (roads query is per-city, cached).
- CSV upload recomputes coverage/gap on the **cached** demand surface — no refetch (dump core principle, ROADMAP line 54).
- Keep modules as IIFEs returning their pure functions (so `test_phase2.js` can regex-extract and eval them exactly like `test_phase1.js` does for `presets`/`provenance`).

---

## Edge cases the implementation must handle

- Zero sites (before upload, if sample CSV is empty/absent): coverage% = 0, all cells uncovered, gap = demand·sigmoid((large)/τ) ≈ demand. Must not divide-by-zero or NaN.
- Σdemand(all) = 0 (no POIs and roads degraded): coverage% computed as 0 (guard the division), heatmap all-zero, no crash.
- roads Overpass fails: roadDensity = 0 everywhere, demand = POI term only, app renders (hard rule).
- POIs came from sample fallback (Phase 1): demand still computes on sample POIs; provenance already labels "cached sample".
- Malformed CSV rows: clear message, do not corrupt the site set or crash (validation rule §E).
- precipitation absent in weather payload: weather mult = 1 (no effect), no NaN.
- City switch mid-compute: latest selection wins (Phase 1 already debounces load; ensure grid/coverage recompute keys off the same cacheKey so a stale roads response doesn't render onto the new city).
- max demand = 0 in normalization: skip division, leave demand = 0.

---

## Tests required (`test_phase2.js`, mirror `test_phase1.js`)

Pure-logic asserts, no framework, regex-extract the `demandModel` and `coverageModel` IIFEs and eval in sandbox (Turf may need a require shim or test only the non-Turf-dependent math; for distance, you may inject a stub or use a small known haversine). At minimum assert:
- Demand decay: a cell at the POI gets the full `w` contribution; a cell λ meters away gets `w · e^−1` (≈0.368·w) before normalization. (Use a 1-POI fixture.)
- Normalization: max cell = 1.0, all cells ∈ [0,1].
- α term: with roadDensity=1 and no POIs, raw demand = α = 0.2 for that cell.
- Coverage: a cell within R of a site is covered; a cell beyond R is not; coverage% = demand-weighted ratio on a 2-cell fixture.
- Gap: at `nearestSiteDist = R`, sigmoid arg = 0 → gap = demand·0.5. Beyond R → gap > demand·0.5. Inside R → gap < demand·0.5.
- CSV validation: a row with lat=200 rejected; a valid `lat,lng` row accepted; batteries optional.
- Zero-sites and zero-demand guards return finite numbers (no NaN).
- Static sweep (like Phase 1): no API keys present; Turf loaded from CDN; no Phase 3+ artifacts (no `optimizer`, `budget`, `economics`, `captureFactor`, `cityDailySwaps`, 3D/globe strings) in source.

Also extend the in-page `?selftest=1` block with the core demand/coverage/gap asserts so the running app self-verifies.

---

## Dependencies
- **Add Turf.js via CDN** (keyless, no build step): `<script src="https://unpkg.com/@turf/turf@7/turf.min.js"></script>` (pin a version, e.g. `@turf/turf@7.1.0`, matching Phase 1's pinned-version convention for maplibre-gl@4.7.1). No other new deps. Rung 4 of Lazy rules: Turf is the explicitly-requested geo-math dep; CSV parsing reuses stdlib `String.split`.

## Files & paths (absolute)
- `C:\Users\ue\Desktop\abhinav pending projects\SpiroPulse\index.html` (extend)
- `C:\Users\ue\Desktop\abhinav pending projects\SpiroPulse\sample-stations.csv` (new — pending OPEN QUESTION 1)
- `C:\Users\ue\Desktop\abhinav pending projects\SpiroPulse\test_phase2.js` (new)
