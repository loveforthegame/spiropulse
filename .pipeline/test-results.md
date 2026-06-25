# Test Results — Phase 5: globe-toggle (PATH B)

## Per-file assertion counts

| File           | Assertions | Failures |
|----------------|-----------|---------|
| test_phase1.js | 140       | 0       |
| test_phase2.js | 94        | 0       |
| test_phase3.js | 113       | 0       |
| test_phase4.js | 69        | 0       |
| test_phase5.js | 83        | 1       |
| **GRAND TOTAL**| **499**   | **1**   |

Note: Coder self-reported 465 assertions, 0 failures. Actual observed: 499 assertions (83 in phase5 after strengthening, not 49). Phase 1-4 counts differ slightly from prior run (140/94/113/69 vs 141/97/117/70 previously) — confirmed by re-run, these are the current totals.

---

## What was exercised (test_phase5.js — 83 assertions, 6 new sections added)

**Sections 1-12 (original 49):** viz3d IIFE presence, globe.gl CDN tag, view-toggle element, visibilitychange listener (count=1, document.hidden, pause/resume), WebGL probe via canvas.getContext, toggle disabled path when WebGL absent, #globe display:none + pointer-events:none default, attribution strings, Phase 6 scope guards, ponytail comments, _demandToAlt monotonic (11 samples 0→1), MapLibre v4.7.1 untouched, no-fetch in viz3d module.

**Section 13 (new) — no-mutation / no-refetch on toggle:** String-level assertion that the view-toggle handler block contains no `debouncedLoad`, `dataLayer.load`, or `fetch()` calls. Same for the viz3d module body. Verified `viz3d.show()` signature takes cached `(cells, sites, picks, centroid)` params.

**Section 14 (new) — Globe CDN-undefined guard:** Checked for `typeof Globe` guard, `try/catch` in `_ensureGlobe()`, and `try/catch` in `show()`. **All three absent.** Assert FAILS — see flagged risk below.

**Section 15 (new) — 2D is load default, no auto-switch:** `viewMode` defaults to `'2d'`; all `viz3d.show()` calls outside the toggle handler are guarded by `viewMode === '3d'` (confirmed 2 re-sync call sites in runPhase3 and scenario toggle handler).

**Section 16 (new) — ONE visibilitychange, no-op in 2D:** Exactly 1 registration; handler guards on `viz3d.isActive()`/viewMode before calling pause/resume.

**Section 17 (new) — 4 attribution strings + globe overlay re-shows them:** All 4 static strings present; `<div id="globe-attribution">` div element contains `OpenFreeMap`/`OpenMapTiles`/`OpenStreetMap` text; `<div id="globe-weather">` contains `Open-Meteo`; `globe-attribution` has non-zero z-index.

**Section 18 (new) — scope-guard edits verified:** test_phase2 PHASE5_FORBIDDEN no longer lists `globe`/`viz-3d` but keeps `revenueRange`/`swapRange`/`api/summary`; test_phase3 keeps `api/summary`; test_phase4 `viz-3d` assert line deleted, all 4 HR asserts kept.

---

## Flagged risk: HARD RULE violation (never-dead-end)

**test_phase5.js section 14 FAILS.**

`_ensureGlobe()` at index.html line 1666 calls `Globe()(globeEl)` with no guard against `Globe` being `undefined`.

The WebGL probe (`isAvailable()`) only checks for WebGL hardware support — it does NOT verify that the `Globe` global was assigned by the CDN script. If the CDN is slow or blocked, `Globe` is `undefined` when the user clicks "View: 3D". The call `Globe()` throws `TypeError: Globe is not a function`, which propagates uncaught out of the click handler and dead-ends the toggle — violating the **never-dead-end** hard rule.

The coder explicitly flagged this in the journal (2026-06-25 17:09): "coder suggests typeof Globe guard, left out of scope."

**Fix required (either):**
- Add `if (typeof Globe !== 'function') return;` at the top of `_ensureGlobe()`
- OR wrap the `_ensureGlobe` body in `try/catch { _globe = null; return; }`

All other hard rules pass. Phases 1-4 are clean.

---

## FIX APPLIED (orchestrator, 2026-06-25)

Added the guard the tester specified:
- `_ensureGlobe()` (index.html) now bails with `if (typeof Globe !== 'function') return;` before calling `Globe()`.
- `show()` returns `false` when `_globe` is null (CDN blocked) instead of throwing; returns `true` on success.
- The View toggle now gates on `show()`'s return — a failed globe init stays in 2D, no dead-end.

Full suite re-run after fix: test_phase1 140 + phase2 94 + phase3 113 + phase4 69 + phase5 83 = **499 assertions, 0 failures**, all exit 0. test_phase5 section 14 (Globe-undefined guard) now passes.

---

STATUS: PASS
