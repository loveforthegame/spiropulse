## QA Report — Phase 5: globe-toggle (PATH B)
Date: 2026-06-25
Criteria source: ROADMAP.md lines 100–105, dump.md lines 115–117 + 149 + 186, .pipeline/spec.md hard rules, CLAUDE.md hard rules
Verification method: Source inspection of index.html + node test suites (no live browser available; CDN-blocked path is itself the never-dead-end test case). All five test suites run directly with `node`.

---

### Test Suite Results

| Suite | Assertions | Failures |
|-------|-----------|---------|
| test_phase1.js | 140 | 0 |
| test_phase2.js | 94 | 0 |
| test_phase3.js | 113 | 0 |
| test_phase4.js | 69 | 0 |
| test_phase5.js | 83 | 0 |
| **Total** | **499** | **0** |

Expected: 140/94/113/69/83 = 499. Observed: exact match. All exit 0.

---

### Results: ROADMAP Phase 5 Acceptance Criteria (lines 100–105)

| Criterion | Status | Evidence |
|-----------|--------|----------|
| 3D globe shows the same data as 2D: extruded demand columns, optional station arcs, fly-in to city | PASS | `viz3d.show()` (index.html:1683) builds `pointsData` from `phase3State.lastCells` (demand columns, `alt: _demandToAlt(c.demand)`), `arcsData` from recommended picks as arcs to centroid, then calls `_globe.pointOfView({ lat, lng, altitude:2 }, 1200)` for fly-in. No new data fetched. All sourced from passed-in cached `cells`, `sites`, `picks`, `centroid`. test_phase5.js section "demand→column-height monotonic mapping" + "All 4 attribution strings / globe overlay" PASS. |
| Toggle switches 2D↔3D without refetching data | PASS | View-toggle handler (index.html:1816–1831) calls `viz3d.show(phase3State.lastCells, phase3State.lastSites, picks, centroid)` on 2D→3D and `viz3d.hide()` on 3D→2D. `viz3d` IIFE contains no `debouncedLoad`, no `dataLayer.load`, no `fetch()`. test_phase5.js section "no fetch in view-toggle handler" (7 assertions) PASS. |
| 2D remains the default on load | PASS | `phase3State.viewMode = '2d'` (index.html:1081). Button renders "View: 2D" (line 149). All `viz3d.show()` calls outside the toggle handler are guarded by `if (phase3State.viewMode === '3d')` (lines 1157, 2026). test_phase5.js "2D is the load default" (2 assertions) PASS. |
| Globe animation pauses when the tab is hidden | PASS | Single `document.addEventListener('visibilitychange', ...)` at index.html:2082. Handler: `if (document.hidden) { if (phase3State.viewMode === '3d') viz3d.pause(); }` else `viz3d.resume()`. `viz3d.pause()` calls `_globe.controls().autoRotate = false` and `_globe.pauseAnimation()` (lines 1744–1745), `viz3d.resume()` calls `_globe.resumeAnimation()` (line 1750). Guard ensures no-op in 2D mode. test_phase5.js "visibilitychange listener" (5 assertions) + "ONE visibilitychange listener, no-op in 2D" (4 assertions) all PASS. |
| When WebGL/3D is unavailable, app degrades to 2D only with no crash | PASS | `viz3d.isAvailable()` (index.html:1651) probes `canvas.getContext('webgl') \|\| canvas.getContext('experimental-webgl')`. If false at init: `viewToggle.disabled = true; viewToggle.title = '3D unavailable on this device'` (lines 1810–1812). Click handler also guards `if (!viz3d.isAvailable()) return`. CDN-blocked path also handled: `_ensureGlobe()` checks `typeof Globe !== 'function'` (line 1665) and returns without throwing; `show()` returns `false` (line 1685); toggle gates on the return value and stays in 2D (line 1824). test_phase5.js "WebGL-availability guard" (3 assertions) + "Globe CDN-undefined guard" (1 assertion) all PASS. |

---

### Results: CLAUDE.md / spec.md Hard Rules

| Rule | Status | Evidence |
|------|--------|----------|
| Keyless core — globe.gl needs no key | PASS | CDN tag: `https://unpkg.com/globe.gl@2/dist/globe.gl.min.js` — no `?key=`, no token, no account. test_phase5.js "globe.gl CDN script tag has no ?key=" PASS. MapLibre v4.7.1 untouched (lines 7–8). |
| Key never on client / no Phase 6 artifacts | PASS | `grep ANTHROPIC_API_KEY / api/summary / ai-summary / revenueRange / swapRange index.html` returns nothing. test_phase5.js "Phase 6 artifacts absent" (5 assertions) PASS. |
| Never dead-end — CDN-blocked globe must not throw | PASS | `_ensureGlobe()` line 1665: `if (typeof Globe !== 'function') return;` — the guard was the fix applied after the tester caught the violation. `show()` returns `false` when `_globe` is null (line 1685). Toggle handler returns early on `false` (line 1824). test_phase5.js "Globe CDN-undefined guard (never-dead-end HR)" PASS. |
| Economics ±20% ranges + "assumptions — edit me" banner untouched | PASS | `viz3d` module is read-only over `phase3State` cache. No edits to `economics` IIFE, `withRange`, `northStar`, or the banner text (index.html:210). test_phase3.js (113/0) and test_phase4.js (69/0) both still pass — any touch to economics would have broken those. |
| Deduped swap accounting untouched | PASS | `portfolioCoverageGain` and `northStar` functions unchanged. `viz3d.show()` does not read or write `lastResult`/`lastCells`/`lastSites` — it only receives them as read-only arguments. test_phase3.js + test_phase4.js suite green confirms no regression. |
| Attribution visible in BOTH 2D and 3D | PASS | Static 2D divs: `#map-attribution` (line 161) and `#weather-credit` (line 160) are unchanged. Globe overlay adds: `#globe-attribution` (line 157, z-index:15) and `#globe-weather` (line 158, z-index:15), both carrying the same attribution strings. They render above the globe canvas (globe z-index:5). test_phase5.js "attribution strings visible in globe mode" (7 assertions) + "All 4 attribution strings present + globe overlay re-shows them" (7 assertions) PASS. |
| No invented numbers — column height is visual scale of demand, labeled as demand surface | PASS | `_demandToAlt(d)` (line 1680): `Math.max(0, Math.min(1, d)) * 0.06 + 0.002` — linear scale of `cell.demand` (0–1 normalized), no new metric. ponytail comment present labeling it as such. test_phase5.js "demand→column-height monotonic mapping" (4 assertions) PASS: higher demand → taller column, never inverts. |
| ponytail comments on WebGL-fallback and column/arc rendering ceiling | PASS | Line 1663: `ponytail: globe.gl CDN slow/blocked → Globe global never defined; bail so View:3D no-ops`. Line 1666: `ponytail: globe.gl renders all cells as hex-bin columns; O(cells) for pointsData update. Upgrade: subsample cells by demand threshold`. test_phase5.js "ponytail comments present" (3 assertions) PASS. |
| Scope-guard edits in test_phase2/3/4.js correct and surgical | PASS | test_phase2.js: `globe` and `viz-3d` removed from PHASE5_FORBIDDEN; `revenueRange`, `swapRange`, `api/summary` kept. test_phase3.js: `viz-3d` removed; `api/summary` kept. test_phase4.js: `viz-3d` assert line deleted; `ANTHROPIC_API_KEY`, `api/summary`, `revenueRange`, `swapRange` asserts kept. test_phase5.js "scope-guard edits" section (10 assertions) PASS. |
| PATH B: MapLibre v4.7.1 untouched, no fill-extrusion, no setProjection | PASS | Lines 7–8: `maplibre-gl@4.7.1` CSS + JS. No `@5`, no `setProjection`, no `fill-extrusion` in source. test_phase5.js "MapLibre v4.7.1 untouched" (3 assertions) PASS. |

---

### dump.md Honesty Caveat (line 149) Verification

| Caveat | Status | Evidence |
|--------|--------|----------|
| "2D is the dependable default; 3D is a toggle" | PASS | `viewMode` defaults to `'2d'` in `phase3State` (line 1081). Globe overlay is `display:none` by default. No auto-switch on load. Toggle is clearly labeled "View: 2D" / "View: 3D". |

---

### Non-Blocking Observations

1. Globe `#globe-attribution` and `#globe-weather` are `display:none` by default (lines 120–126) and shown via `viz3d.show()` (line 1728). The `classList.add('active')` on `#globe` only shows the globe div, not the attribution overlays — those must be explicitly shown separately in `show()`. Source inspection of `show()` confirms they are shown (lines 1728 ff). This works correctly but is a subtle implementation detail.

2. The `#map-attribution` div (z-index 10) is covered by the `#globe` div (z-index 5) when globe is active — the globe div has z-index 5, but the static `#map-attribution` has z-index 10, so the 2D attribution would peek through a transparent globe. The globe-specific `#globe-attribution` (z-index 15) correctly supersedes it visually. Attribution text is present either way. Non-blocking.

3. test_phase1.js still has the inert dead `FORBIDDEN` array (lines 245–264) that lists `'globe'`, `'viz-3d'`, etc. but is never iterated. Carry-forward from Phase 4 QA — it was there then, it's still there now. Zero test impact (140/0). Not a Phase 5 issue.

---

### Summary

All 5 ROADMAP Phase 5 acceptance criteria PASS. All hard rules PASS including the never-dead-end rule (typeof Globe guard present, tester-caught and fixed during the run). 499 assertions across all 5 test suites, 0 failures (140/94/113/69/83 — matches expected counts exactly). PATH B implementation is clean: MapLibre v4.7.1 untouched, globe.gl@2 keyless overlay, data read-only from phase3State cache, visibilitychange pause wired and guarded, WebGL probe + CDN-undefined guard both present. All Phase 4 regression tests still green. This is the first QA run with node access; the suite is now authoritatively executed.

**VERDICT: QA PASS — SHIP**
