# Spec — Phase 5: globe-toggle

RESOLVED (Abhinav, 2026-06-25): **PATH B — globe.gl overlay.** Keep MapLibre v4.7.1 UNTOUCHED for the 2D map (the dependable default ships exactly as Phase 1-4 merged it; zero regression risk). Add globe.gl (UMD bundle, bundles three.js) as a NEW CDN `<script>` for a SEPARATE cinematic globe overlay rendered into a dedicated `<div id="globe">` over `#map`. dump line 38 sanctions this lib. globe.gl is KEYLESS — no `?key=`, no token, no account. Load it from unpkg next to the MapLibre/Turf tags (pin an explicit version, e.g. `https://unpkg.com/globe.gl@2/dist/globe.gl.min.js`; UMD global is `Globe`).

Path B is now the ONLY path. Throughout this spec: **follow every "PATH B note" / "PATH B only" instruction; IGNORE every "PATH A" note** (do not bump MapLibre, do not use `map.setProjection`/`fill-extrusion`). The globe reads `phase3State` cached data only — no fetch, no refetch, no mutation of `lastResult`/`lastCells`/`lastSites`. Coder may start.

---

## Source of truth
- ROADMAP.md Phase 5 (lines 95-106) — Goal/Scope/Acceptance transcribed below verbatim.
- dump.md P4 (lines 113-117, F-H2), architecture table (lines 34-38), APIs (line 159 "globe via projection setting"), honesty caveat line 149 ("2D is the dependable default; 3D is a toggle").
- This is a PRESENTATION layer over Phase 1-4 outputs already shipped in index.html. NO new model logic, NO new data fetch, NO refetch.

## Goal (ROADMAP line 97)
The user toggles to a 3D globe presentation view of the same plan data without refetching, and the app degrades gracefully where WebGL is unavailable.

## Scope (ROADMAP line 98)
`index.html` only — module `viz-3d` (extruded demand columns, optional station arcs, city fly-in) + a 2D↔3D view toggle in `ui-controls`. No other files except the test file and surgical scope-guard edits below.

## Acceptance criteria (ROADMAP lines 100-105 — verbatim)
- [ ] 3D globe shows the same data as 2D: extruded demand columns, optional station arcs, fly-in to city.
- [ ] Toggle switches 2D↔3D without refetching data.
- [ ] 2D remains the default on load.
- [ ] Globe animation pauses when the tab is hidden.
- [ ] When WebGL/3D is unavailable, app degrades to 2D only with no crash.

---

## Hard rules that apply (reviewer checks each pass/fail)
- **Keyless core.** Any new CDN lib (MapLibre v5 OR globe.gl/three) must need no key. No `?key=`, no token, no account.
- **Key never on client / no Phase 6 work.** Phase 5 must NOT introduce `api/summary.js`, `/api/summary`, `ANTHROPIC_API_KEY`, `ai-summary`, `revenueRange`, or `swapRange`. Those are Phase 6.
- **Never dead-end.** WebGL/3D unavailable → fall back to 2D only, no crash, no blank. Detect WebGL support before attempting 3D; if absent, disable/hide the 3D toggle (or show it disabled with a tooltip) and keep 2D fully working.
- **Economics as ±20% ranges — untouched.** Do not alter the economics module, the ±20% band, or the "assumptions — edit me" banner. The globe is read-only over plan outputs.
- **Deduped swap accounting — untouched.** Do not recompute or re-derive any swap/coverage/North Star number for the globe. Read existing values from `phase3State.lastResult` / `phase3State.lastCells` only.
- **Attribution ships.** The existing static `#map-attribution` (line 139), `#weather-credit` (line 138) must remain visible. If PATH B adds a separate globe canvas that covers the 2D attribution, the same attribution strings must be visible while the globe view is active (re-show in the globe overlay or keep the static divs on top with z-index).
- **No invented numbers.** No new state/field/default beyond what's needed for view-switching and column heights derived from existing `cell.demand`. Column height is a visual scale of normalized demand (0-1), not a fabricated metric — label it as the demand surface, not a new number.
- **ponytail comments.** Mark the WebGL-fallback shortcut and any naive column/arc rendering ceiling with `ponytail:` naming the ceiling + upgrade path.

---

## Existing structures to reuse (do NOT duplicate or refetch)
- `phase3State.lastCells` (index.html ~line 1105) — array of cells, each `{ row, col, centerLng, centerLat, polygon, demand (0-1 normalized), gap, covered, ... }`. Source for extruded demand columns.
- `phase3State.lastSites` (~line 1106) — existing stations `{ lng, lat, batteries }`. Source for station markers/arcs.
- `phase3State.lastResult.scenario.optimized.picks` / `.obvious.picks` — recommended sites `{ lng, lat, cellRef }`. Honor `phase3State.scenarioView` so the globe shows the same scenario as 2D.
- City centroid: presets `presets.cities[key].centroid` (~lines 221-226), `[lng,lat]`; the current centroid is what `map.flyTo({center})` is called with in `applyResult` (line 1635). Use it for the fly-in target.
- `map` global (line 986) and existing render functions `renderDemandLayer` (1184), `renderStationsLayer` (1233), `renderRecommendedLayer` (1263) — the patterns to mirror for any new layer wiring.

## Files to modify
1. **index.html** (the whole app) — add:
   - **viz-3d module** (an IIFE in the same style as `coverageModel`/`optimizer`/`provenance` — `const viz3d = (() => { ... })();`). Responsibilities:
     - `isAvailable()` — detect WebGL. Implementation: try to get a `webgl`/`experimental-webgl` context from a throwaway `<canvas>`; return boolean. `ponytail:` cheap one-shot WebGL probe; ceiling = doesn't detect context-lost mid-session; upgrade = listen for `webglcontextlost`.
     - `show(cells, sites, picks, centroid)` — render/activate the 3D view from the passed-in cached data (no fetch). Extruded demand columns from `cells` (height ∝ `cell.demand`), station markers, optional arcs between city centroid and recommended picks, then fly-in to `centroid`.
     - `hide()` — deactivate 3D, return to 2D.
     - `pause()` / `resume()` — stop/start any animation loop (used by the visibility handler).
     - PATH A note: "extruded demand columns" maps to a MapLibre `fill-extrusion` layer with `fill-extrusion-height` driven by `['get','demand']`; `show` = `map.setProjection({type:'globe'})` + add/show the extrusion layer + `map.easeTo`. `hide` = `map.setProjection({type:'mercator'})` + hide extrusion. Animation pause may be a no-op for MapLibre's own globe (note it explicitly if so) — but any custom rotate/arc animation you add MUST pause.
     - PATH B note: globe.gl instance rendered into a dedicated `<div id="globe">` overlaid on `#map`; `hexBinPointsData`/`pointsData` for demand columns, `arcsData` for station arcs. `show` toggles the overlay visible + `globe.pointOfView({lat,lng}, ms)` fly-in; `hide` hides overlay. `pause`/`resume` toggle `globe.controls().autoRotate` and/or `globe.pauseAnimation()`/`resumeAnimation()`.
   - **View toggle in ui-controls** — a button in `#toolbar` (mirror `#layer-toggle` at line 130; reads "View: 2D" default, toggles to "View: 3D"). On click: if `viz3d.isAvailable()` is false, do nothing / keep disabled. Otherwise switch `viewMode` state and call `viz3d.show(...)` / `viz3d.hide()` with the current cached `phase3State.lastCells/lastSites` and the scenario's picks + current centroid. Wire it inside the `uiControls` IIFE (~line 1610) alongside the other toolbar handlers.
   - **viewMode state** — a single flag (e.g. `phase3State.viewMode = '2d'` default, or a small module-local var in viz3d). Default MUST be `'2d'` so 2D is the load default (AC line 103). Do NOT auto-switch to 3D on load.
   - **WebGL-unavailable degradation** — on init, if `!viz3d.isAvailable()`, hide or disable the toggle button (e.g. `disabled` attribute + title "3D unavailable on this device"). App must run exactly as Phase 4 with no console error.
   - **Tab-hidden pause** — add ONE `document.addEventListener('visibilitychange', ...)` that calls `viz3d.pause()` when `document.hidden` and the 3D view is active, `viz3d.resume()` when visible again. Only one such listener; guard it so it's a no-op in 2D mode.
   - **Keep currentCentroid accessible** — the toggle needs the current city centroid for fly-in. `uiControls` already has `_lastResult`/`_lastBbox` closure vars (lines 1621-1622); add a `_lastCentroid` closure var set in `applyResult` (line 1624) and in the initial load. Surgical: one new var, two assignments.

2. **test_phase5.js** (NEW) — follow the structure of test_phase4.js. Assert at minimum:
   - SRC contains `viz-3d` (or `viz3d`) module marker, the view toggle element, and a `visibilitychange` listener.
   - WebGL-availability guard exists (string match on the canvas/getContext probe and the disable/hide path).
   - HR scope guards: SRC does NOT contain `ANTHROPIC_API_KEY`, `api/summary`, `ai-summary`, `revenueRange`, `swapRange`.
   - Attribution strings still present (`Map © OpenFreeMap`, `Data © OpenStreetMap contributors`, `Weather by Open-Meteo`).
   - A pure-logic check if any extractable: e.g. the demand→column-height mapping is monotonic (higher demand → taller column) so it can't silently invert. One runnable assert per CLAUDE.md "non-trivial logic leaves ONE runnable check."
   - `node test_phase5.js` exits 0.

## Surgical scope-guard edits (these tests currently BLOCK Phase 5 — update, don't gut)
The forward-scope guards in earlier phases assert `viz-3d`/`globe` are ABSENT. Adding the module legitimately introduces them. Remove ONLY the now-legitimate tokens, exactly as prior phases did (journal shows this pattern at each phase):
- **test_phase2.js line 380** — `PHASE5_FORBIDDEN = ['revenueRange', 'swapRange', 'globe', 'viz-3d', 'api/summary'];` → remove `'globe'` and `'viz-3d'` (keep `revenueRange`, `swapRange`, `api/summary` — those are Phase 6).
- **test_phase3.js line 429** — `PHASE5_FORBIDDEN = ['viz-3d', 'api/summary'];` → remove `'viz-3d'` (keep `api/summary`).
- **test_phase4.js line 439** — `assert(!SRC.includes('viz-3d'), 'viz-3d absent (Phase 5+)');` → delete this line (keep the `ANTHROPIC_API_KEY`, `api/summary`, `revenueRange`, `swapRange` asserts at lines 437-441).
- **test_phase1.js** — the active guard is `PHASE5_INDICATORS` (lines 268-272) which lists ONLY `api/summary`, `revenueRange`, `swapRange` — it does NOT block `globe`/`viz-3d`, so Phase 1 needs no scope edit for this.

## Carry-forward (fix only because you are touching test_phase1.js's region anyway — your call, low priority)
test_phase1.js lines 245-264: the `FORBIDDEN` array (lists `'globe'`, `'viz-3d'`, `'scorecard'`, etc.) is declared but NEVER iterated — only `PHASE5_INDICATORS` is asserted. It is dead code with zero test impact (confirmed by Phase 4 reviewer + QA). Per CLAUDE.md "if you notice unrelated dead code, mention it — don't delete it": since you are NOT required to edit test_phase1.js for Phase 5 (its active guard doesn't block globe), prefer LEAVING IT and noting it. If you do touch the file, you may wire it to an assert or delete it — but do not expand scope to do so.

## Edge cases the implementation must handle
- WebGL absent → toggle disabled/hidden, 2D works, no throw. (AC line 105)
- Tab hidden during 3D → animation pauses; returning resumes. (AC line 104)
- Toggling 2D→3D→2D repeatedly must not refetch (no `dataLayer.load` / `debouncedLoad` calls in the toggle path) and must not mutate `phase3State.lastResult`/`lastCells`/`lastSites`. (AC line 102)
- Toggle while no data loaded yet (before first `runPhase2`/`runPhase3`) → no crash; either disable toggle until data exists or no-op.
- Scenario toggle (Optimized/Obvious) state must be honored by the globe — show the same picks the 2D view currently shows (`phase3State.scenarioView`).
- City change while in 3D → globe should reflect the new city's cached data and re-fly-in (driven by the existing `applyResult`/`runPhase2`→`runPhase3` flow; ensure the 3D view re-reads `phase3State.lastCells` after a reload).
- PATH B only: globe overlay must not block clicks needed by the 2D map when 2D is active (toggle `pointer-events`/`display:none`).

## Patterns to follow (name the file)
- Module IIFE shape: copy `coverageModel`/`optimizer`/`provenance` IIFE style in index.html.
- Map layer add/update guard pattern: copy `renderDemandLayer` (line 1184) — `if (map.getSource(x)) setData else addSource/addLayer`.
- Toolbar button + handler: copy `#layer-toggle` (HTML line 130, handler line 1642).
- Cached-data re-run with no refetch: copy how `runPhase3` (line 1091) and the lever handlers (line 1755) operate purely on `_lastResult`/`phase3State` without calling the network.

## Conventions (CLAUDE.md)
- Single index.html, CDN libs, no build step. Add the new CDN `<script>`/`<link>` in `<head>` next to the existing MapLibre/Turf tags (lines 7-9).
- Models are pure functions over cached data; view changes re-run on cached data, no refetch.
- Smallest diff that satisfies the 5 acceptance criteria. No speculative globe features (no terrain, no time-of-day lighting, no extra layers) beyond demand columns + optional station arcs + fly-in.
