# Changes — Phase 5: globe-toggle (PATH B)

## Files changed

### index.html
- Added `globe.gl@2` UMD CDN `<script>` in `<head>` next to MapLibre/Turf tags.
- Added `#globe` overlay div, `#globe-attribution`, `#globe-weather` attribution divs.
- Added CSS: `#globe` (default `display:none`, `pointer-events:none`), `#globe.active`, `#globe-attribution`, `#globe-weather`, `#view-toggle`.
- Added `#view-toggle` button in `#toolbar` (default text "View: 2D").
- Added `viewMode: '2d'` and `lastCentroid: [36.817,-1.286]` to `phase3State`.
- Added `viz3d` IIFE module with `isAvailable()`, `show()`, `hide()`, `pause()`, `resume()`, `isActive()`.
- Added `_lastCentroid` closure var in `uiControls`; set in `applyResult`.
- Set `phase3State.lastCentroid = centroid` in `applyResult` so `runPhase3` can access it.
- Added `#view-toggle` click handler in `uiControls` (after layer toggle handler).
- Added globe re-sync at end of `runPhase3` (when `viewMode === '3d'`).
- Added globe picks re-sync in scenario toggle handler (when `viewMode === '3d'`).
- Added ONE `visibilitychange` listener (guards no-op in 2D).

### test_phase5.js (new)
- 49 assertions covering: viz3d module, CDN tag, view toggle, visibilitychange, WebGL guard, attribution, Phase 6 scope guards, ponytail comments, monotonic demand→height mapping, MapLibre v4.7.1 untouched, no-fetch in toggle path.

### test_phase2.js (surgical)
- Removed `'globe'` and `'viz-3d'` from `PHASE5_FORBIDDEN` (now legitimate).

### test_phase3.js (surgical)
- Removed `'viz-3d'` from `PHASE5_FORBIDDEN` (now legitimate).

### test_phase4.js (surgical)
- Deleted the `assert(!SRC.includes('viz-3d'), 'viz-3d absent (Phase 5+)')` line.

## Riskiest / least-obvious parts for the tester

1. **Globe `_ensureGlobe()` lazy init**: The `Globe()` constructor is deferred to first `show()` call. In a real browser, `globe.gl` loads and assigns the `Globe` global via CDN. In the test environment (node), `Globe` is undefined — but `test_phase5.js` only does source-text asserts, never calls `viz3d.show()`, so no throw. The tester should verify in browser that `Globe` is actually available before the toggle is clicked.

2. **`viz3d.show()` called from `runPhase3` when `viewMode === '3d'`**: This is the city-change re-sync. It calls `viz3d.show(cells, sites, viewPicks, phase3State.lastCentroid)` which creates a new `pointsData` update on the existing globe instance. Risk: if globe was never initialized (no prior show), `_globe` is null and `_ensureGlobe()` creates it. But `globeEl` may be hidden — `_ensureGlobe` doesn't check visibility. Functionally correct since `runPhase3` only fires when `viewMode === '3d'`, which means `show()` was already called once.

3. **`pointer-events: none` default on `#globe`**: When 3D is active, `#globe.active` sets `pointer-events: auto`. Verify that clicking the 2D map while 2D is active is not blocked by a lingering `active` class (the class is removed in `viz3d.hide()`).

4. **Attribution overlay z-index**: `#globe-attribution` and `#globe-weather` sit at `z-index: 15` above `#globe` (`z-index: 5`). Verify they appear over the globe canvas and that `#map-attribution` (z-index 10) is invisible when covered by the globe — the globe-specific overlays carry the same text.
