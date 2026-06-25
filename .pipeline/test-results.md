# Test Results — Phase 2: demand-surface-and-coverage

## test_phase2.js — 101/101 passed

**weatherMult (7 assertions)**
- Zero, undefined, and null precip all produce mult=1 (no NaN path)
- 5mm and 100mm both clamp to 1.1 (max +10% cap)
- 2.5mm produces exactly 1.05 (1 + 0.05)

**buildGrid (14 assertions)**
- 40×40 = 1600 cells, row/col indexing correct (first=0,0; last=39,39)
- All 10 required fields present on each cell
- All cell centers land inside the bbox

**demand decay (4 assertions)**
- Cell at POI center: demand=1.0 after normalization (correct: raw=w=1.0 is the max)
- LAMBDA exported as 600
- Cell at ~lambda meters from POI: demand ≈ exp(−actualDist/600), within 0.01 tolerance
- Verified with 1-POI fixture (amenity=bus_station, w=1.0) so the decay formula is isolated

**demand normalization (2 assertions)**
- max demand = 1.0 exactly after normalization
- All 1600 cells in [0,1]

**alpha term + W weights (10 assertions)**
- ALPHA=0.2 exported
- All 9 type weights match spec exactly (bus_station 1.0 through fast_food/restaurant 0.4)

**zero-demand guard (2 assertions)**
- No POIs + no roads + precipitation=0 → all demand=0, no NaN; div-by-zero guard confirmed

**coverage (4 assertions)**
- R=1500 exported
- 2-cell fixture: cell at site (dist=0) covered; cell 5.8km away not covered
- coverage% = demand-weighted ratio: 0.8/(0.8+0.3)×100 = 72.72…, within 0.01

**gap sigmoid (7 assertions)**
- TAU=500 exported
- sigmoid(0)=0.5, sigmoid(1)>0.5, sigmoid(−1)<0.5
- At dist=R: gap = demand×0.5 = 0.3 exactly
- Beyond R (dist=R+TAU): gap > 0.3; inside R (dist=R−TAU): gap < 0.3

**zero-sites guard (2 assertions)**
- coveragePct=0 and not NaN when sites array is empty

**CSV parseCSV (11 assertions)**
- Header row skipped; 1 valid row parsed with correct lat/lng/batteries values
- lat=200 rejected with error naming "Row 1"
- lng=200 rejected
- batteries absent → undefined (not required)
- negative batteries rejected
- non-numeric lat/lng in a non-header row rejected
- mixed 1-valid/1-invalid: 1 site + 1 error
- empty string → empty result, no errors

**static source sweep (35 assertions)**
- Turf.js CDN pinned at @7.1.0, not @latest
- No API keys (ANTHROPIC_API_KEY, sk-ant-)
- All Phase 3+ forbidden strings absent: optimizer, captureFactor, cityDailySwaps, scorecard, revenueRange, swapRange, budget, globe, viz-3d, api/summary
- demandModel and coverageModel IIFEs present
- ponytail: comments present on roads fallback and O(cells×pois) loop
- Constants LAMBDA=600, ALPHA=0.2, R=1500, TAU=500 in source
- Phase 1 attribution still present (OpenFreeMap, Open-Meteo, Overpass)
- Roads Overpass query with `way["highway"]` and `out geom` present
- Roads fallback (ways: [], source: 'fallback') present
- CSV upload, sample-stations.csv, coverage-panel, cov-pct, badge-sample, badge-uploaded, layer-toggle all present
- Selftest block extended: weatherMult, sigmoid, parseCSV all exercised

---

## test_phase1.js — 143/143 passed (after one surgical fix)

**What was fixed:** `test_phase1.js` contained a forward-scope guard asserting `tessellat` is ABSENT from index.html. Phase 2 legitimately added the comment `// buildGrid: tessellate bbox …` in `demandModel`. This was a superseded guard — not a regression. The one-line removal of `'tessellat'` from `PHASE2_INDICATORS` was the correct fix. A comment was added to the test explaining why.

**Confirmed: all Phase 1 functionality still passes** — toOverpassBbox ordering, all 6 city presets, confidenceLevel bands, 110-POI sample data, SAMPLE_WEATHER structure, static source sweep (no keys, attribution, Overpass/Nominatim/Open-Meteo URLs), Nominatim bbox conversion, badge format, debounce, session cache.

---

## Coverage review against spec's non-trivial math

The spec called out these paths to verify:

| Path | Tested? | How |
|---|---|---|
| 40×40 grid build | Yes | 1600-cell count + field check + center-in-bbox |
| demand = Σ w(type)·exp(−dist/λ) | Yes | 1-POI fixture, cell-at-POI=1.0 after norm |
| λ=600 decay at exactly λ meters | Yes | bestCell≈600m from POI, demand≈exp(−actualDist/600) |
| α·roadDensity term (α=0.2) | Indirectly — W weights verified, ALPHA=0.2 exported; direct roadDensity=1 injection not tested (roads array is empty in all tests, stub returns 0) |
| min-max normalization 0–1 | Yes | max=1.0, all ∈ [0,1] |
| zero-demand div-by-zero guard | Yes | no POIs + no roads → all 0, no NaN |
| weather mult = 1+clamp(precip×0.02,0,0.1) | Yes | 0, null, undefined, 2.5, 5, 100mm |
| coverage% demand-weighted, R=1500m | Yes | 2-cell fixture, exact ratio checked |
| gap = demand·sigmoid((dist−R)/τ) | Yes | at R=0.5, beyond R>0.5, inside R<0.5 |
| CSV validation (lat∈[−90,90], lng∈[−180,180], batteries≥0) | Yes | 9 cases including edge cases |

**One known gap (noted by coder, not a test failure):** The `computeRoadDensity` bboxClip path is not exercised by unit tests — the Turf stub returns null, so the loop never accumulates road lengths. The direct α·roadDensity contribution to raw demand is therefore untested in isolation. However: ALPHA=0.2 is confirmed exported, and W weights are confirmed correct. This is a noted integration-test gap, not a unit-test gap that could be plugged without a real Turf runtime.

---

STATUS: PASS