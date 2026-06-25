## QA Report — Phase 5: globe-toggle (PATH B) — Confirmation Pass
Date: 2026-06-25
Criteria source: ROADMAP.md lines 100–105, .pipeline/spec.md hard rules, CLAUDE.md hard rules (SpiroPulse project file)
Tester: product-qa agent (confirmation run on merged main state)
Verification method: Node test suites run directly (authoritative); source inspection of index.html for structural evidence on each criterion.

---

### 1. Test Suite Results (authoritative node run)

| Suite | Expected | Observed | Failures |
|-------|----------|----------|---------|
| test_phase1.js | 140 | 140 | 0 |
| test_phase2.js | 94 | 94 | 0 |
| test_phase3.js | 113 | 113 | 0 |
| test_phase4.js | 69 | 69 | 0 |
| test_phase5.js | 83 | 83 | 0 |
| **Total** | **499** | **499** | **0** |

All five suites exit 0. Per-file counts match the expected split exactly.

---

### 2. ROADMAP Phase 5 Acceptance Criteria (lines 100–105)

| Criterion | Status | Evidence |
|-----------|--------|----------|
| 3D globe shows the same data as 2D: extruded demand columns, optional station arcs, fly-in to city | PASS | `viz3d.show()` (index.html:1682) builds `pointsData` from `phase3State.lastCells` (height via `_demandToAlt(c.demand)`, index.html:1688–1693), `arcsData` from recommended picks as arcs toward the city centroid, then calls `_globe.pointOfView({ lat, lng, altitude:2 }, 1200)` for fly-in (source confirmed). No new data fetched — all sourced from the cached `cells/sites/picks/centroid` arguments. test_phase5.js sections "viz3d module present", "demand→column-height monotonic mapping" (4 assertions), and "attribution strings visible in globe mode" all PASS. |
| Toggle switches 2D↔3D without refetching data | PASS | View-toggle handler (index.html:1814–1832) calls `viz3d.show(phase3State.lastCells, ...)` on 2D→3D and `viz3d.hide()` on 3D→2D. The `viz3d` IIFE contains no `debouncedLoad`, no `dataLayer.load`, no `fetch()` calls (confirmed by source grep). test_phase5.js section "no fetch in view-toggle handler" (7 assertions) and "no mutation / no refetch in toggle path" (8 assertions) PASS. |
| 2D remains the default on load | PASS | `phase3State.viewMode = '2d'` (index.html:1081, with inline comment "Default is 2D (AC line 103)"). Button HTML renders "View: 2D" (line 149). All `viz3d.show()` calls outside the toggle handler are guarded by `if (phase3State.viewMode === '3d')` (lines 1157, 2026). test_phase5.js "viewMode default is '2d'" and "All viz3d.show() calls outside toggle handler are guarded" PASS. |
| Globe animation pauses when the tab is hidden | PASS | Exactly one `document.addEventListener('visibilitychange', ...)` at index.html:2082. Handler: `if (document.hidden) { if (phase3State.viewMode === '3d') viz3d.pause(); }` else `if (phase3State.viewMode === '3d') viz3d.resume();` — guard makes it a no-op in 2D mode. test_phase5.js "visibilitychange listener" (5 assertions) and "ONE visibilitychange listener, no-op in 2D" (4 assertions) all PASS. |
| When WebGL/3D is unavailable, app degrades to 2D only with no crash | PASS | Two-layer defense: (1) `viz3d.isAvailable()` (index.html:1651) probes `canvas.getContext('webgl')` — false → `viewToggle.disabled = true; viewToggle.title = '3D unavailable on this device'` (lines 1810–1812), click handler returns early. (2) CDN-blocked path: `_ensureGlobe()` checks `typeof Globe !== 'function'` (line 1665) and returns without throwing; `show()` returns `false` when `_globe` is null (line 1685); toggle handler gates on `show()`'s return value and stays 2D (line 1824). test_phase5.js "WebGL-availability guard" (3 assertions) and "Globe CDN-undefined guard (never-dead-end HR)" (1 assertion) PASS. |

---

### 3. SpiroPulse Hard Rules — Whole-App Check

| Rule | Status | Evidence |
|------|--------|----------|
| HR-1: Keyless core — all external services need no key | PASS | globe.gl CDN tag (index.html:10): `https://unpkg.com/globe.gl@2/dist/globe.gl.min.js` — no `?key=`, no token. MapLibre v4.7.1 untouched (lines 7–8). OpenFreeMap, Overpass, Open-Meteo, Nominatim all keyless (carried from Phases 1–4, test suites green). test_phase5.js "globe.gl CDN script tag has no ?key=" PASS. |
| HR-2: Key never on client / no Phase 6 artifacts | PASS | `ANTHROPIC_API_KEY`, `api/summary`, `ai-summary`, `revenueRange`, `swapRange` all absent from index.html (grep confirmed). test_phase5.js "Phase 6 artifacts absent" (5 assertions) PASS. |
| HR-3: Never dead-end — every external fetch + globe path has a labeled fallback | PASS | Globe CDN-blocked path: `typeof Globe !== 'function'` guard at index.html:1665 (labeled ponytail comment); `show()` returns `false` (line 1685); toggle stays 2D. Overpass/Open-Meteo fallbacks to bundled sample data carried intact (test_phase1/2.js green). test_phase5.js "Globe CDN-undefined guard (never-dead-end HR)" PASS. |
| HR-4: Economics as ±20% ranges under "assumptions — edit me" banner | PASS | `viz3d` module is read-only over `phase3State` cache — no edits to the `economics` IIFE, `withRange`, or banner text. test_phase3.js (113/0) and test_phase4.js (69/0) both green — any touch to economics would break those. Banner text at index.html:210 confirmed present by test_phase3.js "permanent assumptions — edit me banner present" PASS. |
| HR-5: Deduped swap accounting — plan total never exceeds cityDailySwaps | PASS | `portfolioCoverageGain` and `northStar` functions unchanged; `viz3d.show()` only receives cached data as read-only arguments (no writes back to `phase3State`). test_phase3.js "northStar: plan total swaps capped at cityDailySwaps" and test_phase4.js "scorecard total swaps ≤ cityDailySwaps" PASS. |
| HR-6: Attribution visible in BOTH 2D and 3D views | PASS | 2D (static): `#map-attribution` (index.html:161) = "Map © OpenFreeMap, © OpenMapTiles · Data © OpenStreetMap contributors"; `#weather-credit` (line 160) = "Weather by Open-Meteo". Globe overlay: `#globe-attribution` (line 157, z-index:15) and `#globe-weather` (line 158, z-index:15) carry identical strings, rendered above globe canvas (globe z-index:5). test_phase5.js "attribution strings visible in globe mode" (7 assertions) and "All 4 attribution strings present + globe overlay re-shows them" (7 assertions) PASS. |
| HR-7: No invented numbers — column height is visual demand scale only | PASS | `_demandToAlt(d)` (index.html:1680): `Math.max(0, Math.min(1, d)) * 0.06 + 0.002` — linear scale of `cell.demand` (0–1 normalized from Phase 2). Ponytail comment labels it "naive linear scale" not a new metric. test_phase5.js "demand→column-height monotonic mapping" (4 assertions): `_demandToAlt` is monotonic, `_demandToAlt(0) >= 0`, `_demandToAlt(1)` is max — all PASS. |

---

### 4. Structural Verification of Specific Phase 5 Guards (spec.md requirements)

| Check | Status | Evidence |
|-------|--------|----------|
| `typeof Globe` guard in `_ensureGlobe` | PASS | index.html:1665: `if (typeof Globe !== 'function') return;` — confirmed in source. |
| `show()` returns `false` on null `_globe` | PASS | index.html:1685: `if (!_globe) return false; // globe.gl unavailable (CDN blocked) — caller stays in 2D` — confirmed. |
| Toggle gates on `show()`'s return value | PASS | index.html:1824: `if (!viz3d.show(...)) return; // globe unavailable — stay 2D` — confirmed. |
| Exactly one `visibilitychange` listener | PASS | Single `document.addEventListener('visibilitychange', ...)` at line 2082. test_phase5.js "exactly one visibilitychange addEventListener call" PASS. |
| `#globe` default `display:none` + `pointer-events:none` (no 2D click blockage) | PASS | index.html CSS confirmed; test_phase5.js "globe overlay pointer-events / display:none guard" (4 assertions) PASS. |
| Scope-guard edits in test_phase2/3/4.js are surgical | PASS | test_phase5.js "scope-guard edits in test_phase2/3/4.js correct" (10 assertions): `globe`/`viz-3d` removed from earlier forbidden lists; `revenueRange`, `swapRange`, `api/summary`, `ANTHROPIC_API_KEY` kept. All PASS. |
| PATH B: MapLibre v4.7.1 untouched, no `setProjection`, no `fill-extrusion` | PASS | index.html lines 7–8: `maplibre-gl@4.7.1`. No v5, no `setProjection`, no `fill-extrusion` in source. test_phase5.js "MapLibre v4.7.1 untouched" (3 assertions) PASS. |

---

### Non-Blocking Observations

1. test_phase1.js still has the inert dead `FORBIDDEN` array (lines 245–264) that lists `'globe'`, `'viz-3d'`, etc. but is never iterated. Carry-forward from Phase 4 QA. Zero test impact (140/0). Not a Phase 5 regression.

2. The `#map-attribution` 2D div (z-index 10) stays in the DOM when the globe is active. Since `#globe` has z-index 5 and the globe canvas fills it, the 2D attribution would appear at z-index 10 over the globe. The `#globe-attribution` (z-index 15) is what the user should see. Both are visible, which is technically correct — attribution is never hidden — though it means two attribution overlays could be visible simultaneously. Non-blocking; attribution requirement is satisfied.

3. Payback range display ordering (worst-to-best "12.2–3.6 mo") noted in Phase 3 QA is still present. Cosmetic, unchanged from prior passes.

---

### Summary

All 5 ROADMAP Phase 5 acceptance criteria PASS. All 7 SpiroPulse hard rules PASS for the whole app in merged state. 499 assertions across all 5 test suites, 0 failures (140/94/113/69/83 — exact match to expected counts). The never-dead-end fix (typeof Globe CDN guard) that was applied during the pipeline run is verified in source at index.html:1665 and covered by test_phase5.js assertion 83/83. PATH B implementation is clean: MapLibre v4.7.1 untouched, globe.gl@2 keyless, data read-only from phase3State cache, visibilitychange pause wired with 2D guard, two-layer WebGL+CDN degradation confirmed. All Phase 1–4 regression suites still green.

**VERDICT: QA PASS — SHIP**
