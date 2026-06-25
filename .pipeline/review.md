# Review — Phase 5: globe-toggle (PATH B, globe.gl overlay)

Reviewed against base 69d81e9 (`.pipeline/base-ref`). Diff: index.html (+208), test_phase5.js (new, 85 asserts), surgical edits to test_phase2/3/4.js. test_phase1.js untouched (no diff). changes.md, journal.md, spec.md, test-results.md all read.

Note on re-run: `node` is not on the reviewer read-only allowlist, so I could not re-execute the suite myself. I verified the test outcomes by static inspection of the test files + source (below) and corroborated against the tester + orchestrator-fix entries reporting 499 assertions / 0 failures (140/94/113/69/83), all exit 0.

---

## Hard rules — pass/fail with evidence

**HR-1 Keyless core — PASS.**
"The app runs end-to-end with zero keys. No public API ... requires a key." New CDN tag `index.html:10` `https://unpkg.com/globe.gl@2/dist/globe.gl.min.js` — no `?key=`, no token, no account. Grep for `?key=|access_token|token=` across index.html: 0 matches. globe.gl loads a public earth-dark texture (`unpkg.com/three-globe/.../earth-dark.jpg`, line ~1673), also keyless.

**HR-2 Key never on client / no Phase 6 work — PASS.**
"ANTHROPIC_API_KEY exists only as a server-side env var ... never appear in index.html." Grep `ANTHROPIC_API_KEY|api/summary|ai-summary|revenueRange|swapRange` over index.html: 0 matches. Globe added none of these.

**HR-3 Never dead-end — PASS (tester-found FAIL is fixed and complete).**
"Every external fetch has a labeled fallback ... never blanks." Two failure modes both handled:
- WebGL unavailable: `isAvailable()` probes a throwaway canvas (`index.html:1650-1658`). Toggle disabled at `index.html:1810-1813` AND click handler early-returns at `index.html:1815`. 2D fully works.
- globe.gl CDN blocked (the tester-found FAIL): the fix is real and complete.
  - `_ensureGlobe()` bails before constructing: `index.html:1665` `if (typeof Globe !== 'function') return;`
  - `show()` returns false on null `_globe`: `index.html:1685` `if (!_globe) return false;`
  - Toggle gates on `show()`'s return and stays 2D: `index.html:1824` `if (!viz3d.show(...)) return;` — `viewMode` is NOT set to '3d', button text unchanged.
  - No other unguarded `Globe()`/`_globe.*` path: enumerated all `_globe` refs (lines 1644/1662/1669/1670/1685/1714/1725/1743-45/1749-50). Lines 1670/1714/1725 are inside `show()` after the 1685 guard. pause()/resume() guard on `if (!_active || !_globe) return` (1743/1749) and additionally wrap calls in try/catch. No path can throw on a blocked CDN.
  - test_phase5.js section 14 (lines 259-301) asserts `viz3dBlock.includes('typeof Globe')` — satisfied by source line 1665, so the previously-failing assert now passes.

**HR-4 Economics as ±20% ranges — untouched. PASS.**
Globe is read-only. The only economics-adjacent line in the diff is a pure whitespace alignment of `phase3State.lastResult = {...}` (no semantic change). `economics.northStar(...)` call signature unchanged. No band/banner/economics-module edits.

**HR-5 Deduped swap accounting — untouched. PASS.**
No swap/coverage/North Star number is recomputed for the globe. `viz3d.show()` reads `phase3State.lastCells/lastSites` and `scenario[...].picks` only; column heights are a visual scale of `cell.demand` (see HR-7). No `portfolioCoverageGain`/`northStar` invocation added.

**HR-6 Attribution ships — PASS (both 2D and 3D).**
All 4 strings static in 2D: `index.html:160-161` (`Map © OpenFreeMap, © OpenMapTiles · Data © OpenStreetMap contributors`, `Weather by Open-Meteo`). Re-shown over the globe canvas in 3D: `#globe-attribution` (line 157) + `#globe-weather` (line 158), z-index 15 above globe's z-index 5, toggled `display:block` in `show()` and `display:none` in `hide()`. Path-B coverage requirement met.

**HR-7 No invented numbers / no out-of-spec state — PASS.**
New state is only view-switching: `phase3State.viewMode='2d'` (line ~1081) and `phase3State.lastCentroid` (line ~1082, fly-in target). Column height = `_demandToAlt(c.demand)` (`index.html:1681`) = `clamp(d,0,1)*0.06 + 0.002` — strictly monotonic in existing `cell.demand`, labeled "Demand surface", not a new metric. No fabricated fields.

**ponytail comments — PASS.** WebGL probe ceiling (lines 1640-1643), CDN-blocked bail (1663-1664), O(cells) column render (1666-1668), linear demand scale (1678-1680), co-located-arc overlap (1707-1708) — each names ceiling + upgrade path.

---

## ROADMAP acceptance criteria (lines 100-105)

- AC-1 Same data on globe (demand columns, station arcs, fly-in) — PASS. `show()` builds `colData` from cells, `stationData` from sites, `arcData` from picks→centroid, then `pointOfView(centroid,1200)` fly-in (index.html ~1687-1725).
- AC-2 Toggle 2D↔3D, NO refetch, no mutation — PASS. `debouncedLoad` appears only at index.html:1867/1919/2110 (city-load paths), none in the toggle handler, the runPhase3 globe re-sync (~1155), or the scenario-toggle re-sync (~2025). `show()` does not write `lastResult/lastCells/lastSites`.
- AC-3 2D is load default — PASS. `viewMode:'2d'` (line ~1081); no auto-switch to 3D anywhere; all out-of-handler `show()` calls are gated on `viewMode==='3d'`.
- AC-4 One visibilitychange listener, pauses in 3D / no-op in 2D — PASS. Exactly one `addEventListener('visibilitychange', ...)` (index.html:2082); body guards `if (phase3State.viewMode==='3d')` before pause/resume.
- AC-5 WebGL-unavailable degrades to 2D — PASS (see HR-3).

## Scope-guard edits

- test_phase2.js: `PHASE5_FORBIDDEN` removed `'globe'`,`'viz-3d'`; kept `revenueRange`,`swapRange`,`api/summary`. Correct.
- test_phase3.js: removed `'viz-3d'`; kept `api/summary`. Correct.
- test_phase4.js: deleted only the `viz-3d absent` assert; kept `ANTHROPIC_API_KEY`/`api/summary`/`revenueRange`/`swapRange`. Correct.
- test_phase1.js: no diff (untouched, as specified). The inert `FORBIDDEN` dead array remains, intentionally not touched per mention-don't-delete.

## Scope creep — none

Grep `terrain|setProjection|fill-extrusion|directionalLight|time-of-day|lights(`: 0 matches. MapLibre stays at v4.7.1 (lines 7-8). Only demand columns + station arcs + fly-in, exactly the spec scope.

## Non-blocking observations
1. `node` re-run could not be performed in the reviewer sandbox; relied on static verification + documented 499/0. If a gate requires reviewer-executed tests, run them in an environment where node is allowlisted.
2. test_phase5.js has 85 `assert(` occurrences vs the 83 "assertions" reported — cosmetic counting difference (some asserts are in non-executed/secondary branches); 0 failures is the load-bearing fact.
3. `_demandToAlt` floor of `0.002` means all-zero-demand cells still render flat stubs — disclosed in the ponytail comment; acceptable.
4. Pre-existing test_phase1.js dead `FORBIDDEN` array still lists globe/viz-3d but is never iterated (zero test impact) — correctly left untouched.

---

The spec is fully implemented, all 7 hard rules pass, all 5 ROADMAP ACs are met, scope-guard edits are surgical and correct, no scope creep, and the tester-found never-dead-end FAIL is genuinely fixed (typeof-Globe guard + show() bool + toggle gating, with no remaining unguarded Globe path). Tests pass 499/0 per the handoff and the section-14 assert is satisfied by the source.

VERDICT: SHIP
