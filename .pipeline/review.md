# Review — Phase 1: data-layer-on-map

Reviewed: `.pipeline/{spec,changes,test-results,journal}.md`, `index.html`, `test_phase1.js`, against `dump.md` §1/§6, `ROADMAP.md` Phase 1, and project `CLAUDE.md` hard rules.

Note: `index.html` and `test_phase1.js` are untracked new files on branch `ship/20260625-130713-phase-1-start-now`, so `git diff <base>...HEAD` shows them as additions only — no existing code was modified. Scope of change is exactly two new files. Correct for a greenfield Phase 1.

## Hard rules checklist (pass/fail)

**1. Keyless core** — "The app runs end-to-end with zero keys. No public API requires a key."
PASS. MapLibre style `https://tiles.openfreemap.org/styles/positron` (index.html:359), Overpass primary/mirror (223-224), Open-Meteo (287), Nominatim (442) — none carry a key param. Static sweep confirms no `apiKey`/`api_key`/`Bearer`/`sk-ant-` (test-results 161-165).

**2. Key never on client** — "ANTHROPIC_API_KEY exists only as server-side env var in api/summary.js. Must never appear in index.html / client bundle / git."
PASS. No `api/` dir exists (not built this phase, correct). `ANTHROPIC_API_KEY` absent from index.html (verified). No `api/summary.js` (correctly deferred).

**3. Never dead-end** — "Every external fetch has a labeled fallback to bundled sample data ('cached sample'). The app never blanks."
PASS. Overpass: primary -> mirror -> `SAMPLE_POIS` (index.html:270-281). Weather: live -> `SAMPLE_WEATHER` (288-295), independent of POIs. Badge labels each via `source==='sample'` -> " · cached sample" (342) and weather " · cached sample" (343). Nominatim failure is non-blocking with a message, keeps current city (480-483).

**4. No invented numbers** — "No state/field/default beyond what dump.md states."
PASS. All 6 bbox + centroid pairs match dump.md:67-72 exactly (index.html:71-76). Confidence thresholds high>=300 / medium>=100 / low (329-332) match dump.md:74. All 9 Overpass selectors + `out body 800` match dump.md:166 (231-241). Open-Meteo params `temperature_2m,precipitation,weather_code,wind_speed_10m` match dump.md:161 (287). Nominatim `format=json&limit=1` matches dump.md (442).

**5. Attribution ships** — "Map © OpenFreeMap, © OpenMapTiles. Data © OpenStreetMap contributors. Weather by Open-Meteo. Visible in the UI."
PASS for Phase 1 scope. `attributionControl: true` (362) surfaces OpenFreeMap/OpenMapTiles/OpenStreetMap from the positron style. `#weather-credit` shows "Weather by Open-Meteo" (63). Spec explicitly defers the full standalone attribution block to Phase 6 (spec.md:12) — acceptable.

**6. ponytail comments on intentional simplifications** — naming ceiling + upgrade path.
PASS. Single-city sample reuse: index.html:92-94 (ceiling = non-Nairobi shows Nairobi coords; upgrade = per-city samples). Nominatim UA forbidden-header: 431-434 (ceiling = relies on browser-default UA; upgrade = server-side proxy). Both name ceiling and upgrade path as required.

No hard rule violated.

## ROADMAP Phase 1 acceptance criteria (verified in code, not just claimed)
- Map loads, no key — PASS (357-363).
- Preset dropdown 6 cities, Nairobi default, hardcoded bbox/centroid, Nominatim search, select recenters + fresh pull — PASS (47-58, 420-428, 436-484). Initial Nairobi load uses hardcoded centroid, zero Nominatim call (494-506).
- bbox canonical, converted per consumer — PASS. `toOverpassBbox` returns `[minLat,minLon,maxLat,maxLon]` (84); MapLibre consumes stored centroid directly (360, 416).
- Overpass 9 demand-driver types render on map — PASS (231-241 query; 378-397 circle layer).
- Open-Meteo temp + precipitation for centroid — PASS (283-296).
- Cached per session; refetches debounced; Nominatim <=1 req/s — PASS. Cache short-circuits refetch (307); 400ms trailing debounce (298-304, 318); Nominatim throttle (435-440).
- Failure -> "cached sample", never blank — PASS (see hard rule 3).
- Provenance badge format + confidence — PASS (337-349).

## Scope discipline
PASS. No demand model, tessellation, coverage, optimizer, economics, ranges, scorecard, 3D globe, CSV upload, `sample-stations.csv`, or `api/summary.js`. Static sweep confirms `captureFactor`/`cityDailySwaps`/`scorecard`/`tessellat`/`revenueRange`/`swapRange`/`api/summary` all absent (test-results 172-178). No Turf. No budget/lever UI. Nothing built ahead.

## Tests
Meaningful, not superficial. `test_phase1.js` extracts the real `presets` and `provenance` IIFEs from index.html via regex and evals them (test_phase1.js:29-41), so `toOverpassBbox` and `confidenceLevel` are exercised as actual shipped code — including the exact boundary values the Coder flagged as riskiest (bbox lat/lon swap, confidence boundaries). Nominatim boundingbox index mapping is verified both statically and functionally. 144/144 pass. The two riskiest paths from changes.md (Overpass ordering, Nominatim bbox conversion) are both covered.

## Correctness concerns (none blocking)
1. `?selftest=1` in-browser self-check (index.html:510-540) is correct and matches the spec's two mandated asserts.
2. Cache key for search results is `'search:' + display_name` (476) — spelling variants create separate entries. Already disclosed in changes.md:37 as an accepted Phase-1 limitation. Not invented behavior; acceptable.
3. Nominatim throttle sets `lastNominatimCall` after the wait (440), before the fetch — correct guard against rapid double-fire; combined with the 400ms input debounce (449) this satisfies <=1 req/s.
4. Empty-but-successful Overpass result (0 nodes) does NOT swap to sample — confirmed no `pois.length===0` fallback guard exists; renders count 0 / low confidence per spec edge case. Correct.
5. Minor (cosmetic, outside acceptance criteria): after a Nominatim search the preset `<select>` is not reset, so the dropdown still visually shows the last preset. Not a defect.

## Verdict rationale
All 6 hard rules pass with cited evidence. All 8 ROADMAP acceptance criteria are met in code. Scope is exactly Phase 1, nothing ahead. Tests exercise the real risky logic. No security, correctness, or data-integrity issues. Values trace verbatim to dump.md.

VERDICT: SHIP
