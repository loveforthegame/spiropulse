# Phase 2 changes

## Files changed

### `index.html` (extended)
- Added `<script src>` for Turf.js @7.1.0 CDN (pinned)
- Added CSS for `#coverage-panel`, `.badge-sample`, `.badge-uploaded`, `.weather-note`, `#layer-toggle`, `#csv-upload`, `#csv-msg`
- Added toolbar controls: layer toggle button, CSV file input, csv-msg span
- Added `#coverage-panel` DOM element (top-right, hidden until Phase 2 data loads)
- Added `demandModel` IIFE (pure): `buildGrid` (40×40), `computeDemand` (POI decay + road density + weather mult), `computeRoadDensity` (Turf bboxClip per cell, min-max normalized), `weatherMult` (clamp precip×0.02, 0, 0.1)
- Added `coverageModel` IIFE (pure): `computeCoverage` (nearest-site distance, demand-weighted coverage%, gap sigmoid), `parseCSV` (validation at trust boundary)
- Extended `dataLayer.load` to also fetch roads via `fetchRoads` (primary→mirror→`ways:[]` fallback, never dead-ends)
- Added `phase2State` (mutable shared: showLayer, stationsSource, currentSites)
- Added render helpers: `cellsToGeoJSON`, `renderDemandLayer`, `renderGapLayer`, `renderStationsLayer`, `updateCoveragePanel`
- Added `runPhase2` orchestrator (pure models, no fetch)
- Extended `uiControls.applyResult` signature to accept `bbox`; wires `runPhase2` after each load; added layer toggle and CSV upload handlers
- Updated initial `map.on('load')` to fetch `sample-stations.csv` → then `debouncedLoad` → `runPhase2`
- Extended `?selftest=1` block: 3 new checks (weatherMult, sigmoid(0)=0.5, parseCSV validation), total 5/5

### `sample-stations.csv` (new)
6 Nairobi stations within bbox `[36.65,-1.40,37.05,-1.16]` — lat,lng,batteries format. Placed so coverage is partial (not 0%, not ~100%).

### `test_phase2.js` (new)
101 assertions: weatherMult, buildGrid, demand decay+normalization, alpha/W weights, zero-demand guard, coverage (R=1500m), gap sigmoid (TAU=500m), zero-sites guard, CSV parseCSV (9 cases), static source sweep (35 checks).

## Riskiest / least-obvious parts for the tester

1. **Roads Overpass `out geom` fallback path**: the `fetchRoads` fallback returns `{ ways: [], source: 'fallback' }` which causes `computeRoadDensity` to return immediately (no-op), leaving `roadDensity=0` on all cells. Demand still renders from POI term alone. Verify this path doesn't NaN or blank the heatmap.

2. **`bboxClip` on LineString returns MultiLineString in Turf v7**: `turf.bboxClip` on a LineString can return either a LineString or MultiLineString depending on how many segments are clipped. The code handles both types. The test suite stubs `bboxClip` to return null (roads array is empty in tests), so the actual Turf behaviour at runtime is not exercised by unit tests. An integration test with a real roads payload would be valuable.

3. **City switch race condition**: `_lastResult` and `_lastBbox` in `uiControls` are set on every `applyResult` call. If two cities load concurrently (fast typing in Nominatim search), the last one to resolve wins. Phase 1 already debounces; the stale-response risk is the same as Phase 1. No new regression introduced.

4. **`sample-stations.csv` fetch from local file**: Works when served via HTTP (e.g. `npx serve`). Fails with `fetch` when opened as `file://` due to CORS. The fallback in `map.on('load')` handles the error gracefully (empty sites array, coverage=0). Worth noting in QA.

5. **`test_phase1.js` check for `tessellat` absent**: Phase 1's static sweep checked that `tessellat` (a Phase 2+ indicator) was absent. Phase 2 now legitimately adds a `// buildGrid: tessellate bbox` comment, so that one assert in `test_phase1.js` will fail. This is expected — the Phase 1 test was a forward-scope guard that's been superseded. The tester should note this as a known Phase 1 test incompatibility, not a regression.
