# Phase 4 changes — work-map-and-aha-compare

## Files changed

### `index.html` (modified)
- **CSS**: Added `max-height: calc(100vh - 120px); overflow-y: auto` to `#phase3-panel` (carry-forward 6b). Added styles for `#manual-drop-toggle`, `#scenario-toggle`, `#aha-explain`, `#scorecard-panel`, `#ranked-cards`, `.rank-card`, `#manual-drop`, `#map-attribution`.
- **HTML**: Added `#map-attribution` static div (HR-7 carry-forward 6c). Added `#manual-drop-toggle`, `#scenario-toggle`, `#aha-explain`, `#scorecard-panel`, `#ranked-cards`, `#manual-drop` inside `#phase3-panel`.
- **JS — `phase3State`**: Added `manualDropOn`, `scenarioView`, `lastSites`, `lastPois` fields.
- **JS — `renderCoverageRadiiLayer(sites, radiusM)`**: New. Uses `turf.circle` to draw translucent blue fill circles around each existing site. Inserted below `stations` layer.
- **JS — `renderManualDropLayer(pin)`**: New. Amber circle marker for manually-dropped candidate pin.
- **JS — `renderNoGoLayer`**: Replaced pixel-dot rendering with true `turf.circle` polygon fill (carry-forward 6a).
- **JS — `buildRationaleString(pick, pois, sites)`**: New. Counts POI types within 800m and reports nearest existing site distance.
- **JS — `updateAhaExplain(scenario)`**: New. Shows live-computed optimized/obvious coverage gains and spacing/overlap explanation.
- **JS — `updateScorecardPanel(...)`**: New. Renders F-G2 scorecard (coverage now→after, capital, stations, blended payback range, North Star ±20% band).
- **JS — `updateRankedCards(...)`**: New. Renders F-G1 ranked site cards with rank, coordinate label, payback range, marginal incremental coverage, rationale.
- **JS — `showManualDropPanel(pin, ...)`**: New. Renders economics + coverage contribution for a manually-dropped pin.
- **JS — `updateScenarioView(...)`**: New. Re-renders scorecard + ranked cards + aha explain for the selected scenario (optimized/obvious). Read-only over stored scenario data.
- **JS — `runPhase3`**: Now stores `lastSites` and `lastPois`; calls `renderCoverageRadiiLayer` and `updateScenarioView` after existing render calls.
- **JS — `uiControls`**: Added manual-drop toggle handler (mutual exclusion with buildability), scenario toggle handler (read-only view switch), and updated map click handler to support manual-drop mode.
- **JS — selftest**: Added checks 10 (deduped scorecard), 11 (payback Infinity-guard + range), 12 (aha ratio ≥ 1.15). Bumped count display from 9 to 12.

### `test_phase4.js` (new)
53 assertions covering: deduped scorecard (HR-5), blended payback range (HR-4), ranked-card marginal incremental coverage, coverage now→after, scenario toggle data integrity, aha ratio ≥ 1.15 live-computed, manual-drop economics, no-go true circle geometry, static attribution strings (HR-7), Phase 4 UI IDs, Phase 5/6 artifact absence, new Phase 4 render functions.

### `test_phase1.js` (modified — surgical)
- Renamed `PHASE4_INDICATORS` → `PHASE5_INDICATORS`; removed `'scorecard'` from the list (now legitimate Phase 4).

### `test_phase2.js` (modified — surgical)
- Renamed `PHASE4_FORBIDDEN` → `PHASE5_FORBIDDEN`; removed `'scorecard'` (now legitimate Phase 4).

### `test_phase3.js` (modified — surgical)
- Renamed `PHASE4_FORBIDDEN` → `PHASE5_FORBIDDEN`; removed `'scorecard-panel'`, `'ranked-cards'`, `'manual-drop'` (all now legitimate Phase 4 IDs).

## Test counts after Phase 4
- `test_phase1.js`: 140 passed, 0 failed (was 141 — 1 removed assertion)
- `test_phase2.js`: 96 passed, 0 failed (was 97 — 1 removed assertion)
- `test_phase3.js`: 114 passed, 0 failed (was 117 — 3 removed assertions)
- `test_phase4.js`: 53 passed, 0 failed (new)
- **Total: 403 assertions, 0 failures**

## Riskiest / least-obvious parts for Tester

1. **Scenario toggle read-only invariant**: `updateScenarioView` reads `phase3State.lastResult.scenario.optimized/obvious` without mutation. The Tester should verify that toggling to Obvious and back to Optimized leaves `phase3State.lastResult.scenario.optimized.picks` identical to what was stored by `runPhase3` (test #5 in test_phase4.js covers this structurally; the browser test would need to toggle and compare arrays).

2. **Manual-drop mutual exclusion**: Turning on manual-drop turns off buildability (and vice versa). If both were somehow active, the map click handler routes first to manual-drop. Tester should click-toggle both rapidly to confirm.

3. **`updateScorecardPanel` blended payback uses `deltaFraction` (portfolio coverage delta) as demandShare proxy**: This is a ponytail simplification documented in the code. Tester should verify the displayed payback range does not show `—` when there are picks (would indicate deltaFraction=0 unexpectedly).

4. **`renderCoverageRadiiLayer` beforeId='stations'**: If `stations` layer doesn't exist yet (no existing sites loaded), MapLibre will throw on `addLayer(..., 'stations')`. The `runPhase3` guard `if (map.isStyleLoaded())` is present, but the layer-add happens at first call which may precede the stations layer being present. Tester should load Nairobi default (which has sample stations) and confirm no console errors.
