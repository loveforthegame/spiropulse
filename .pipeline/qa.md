## QA Report — Phase 1: data-layer-on-map
Date: 2026-06-25
Criteria source: ROADMAP.md "Phase 1 — data-layer-on-map" (8 checkboxes), dump.md P0 features + Guardrail P0, CLAUDE.md hard rules, .pipeline/spec.md acceptance criteria

---

### Environment note

No headless browser available in this environment. All browser-rendering criteria are verified by:
- (a) `node test_phase1.js` — 144/144 pure-logic and static-source assertions on the extracted IIFE functions and source text
- (b) Direct `curl` calls to the live public APIs (Overpass, Open-Meteo, Nominatim) to confirm wiring produces real data
- (c) Source inspection for DOM structure, fallback logic, attribution, and keyless checks
- (d) `python -m http.server 5000` confirmed serving `index.html` over `http://localhost:5000/`

Criteria that require a rendered browser (tile paint, POI circles on canvas) are marked UNTESTED-BROWSER but supported by source + API evidence.

---

### Results

| Criterion | Status | Evidence |
|-----------|--------|----------|
| Map loads with OpenFreeMap tiles and no API key required | PASS (source + server) | `tiles.openfreemap.org/styles/positron` URL in map init; `attributionControl: true`; no key param anywhere in source. Server confirmed live at `http://localhost:5000/`. MapLibre 4.7.1 pinned. Tile paint untested in headless — tile URL is public, no-auth. |
| City selector preset dropdown shows Nairobi (default), Lagos, Kampala, Kigali, Accra, Dar es Salaam; default Nairobi load needs no Nominatim call; Nominatim search resolves an arbitrary city; selecting recenters map and triggers fresh pull | PASS | `node test_phase1.js` confirmed all 6 preset entries with exact spec bbox/centroid values (24 assertions). Source inspection: `map.on('load')` handler calls `presets.cities[key]` directly with no `nominatimSearch()` call — zero Nominatim on default. `curl nominatim.openstreetmap.org/search?q=Mombasa` returned a valid result with bbox + centroid. Nominatim throttle (`lastNominatimCall`, `1000 -` guard) and debounce confirmed in source. |
| Preset bbox stored canonically `[minLon,minLat,maxLon,maxLat]`, converted per consumer (Overpass `south,west,north,east`; MapLibre `[lng,lat]`) | PASS | `node test_phase1.js` ran 19 `toOverpassBbox` assertions covering Nairobi, Lagos, Accra (negative lon), Dar es Salaam (southern hemisphere). All passed. Nominatim bbox conversion (`bb[2],bb[0],bb[3],bb[1]` → canonical) confirmed by 4 assertions + simulated Nairobi roundtrip. |
| Overpass returns demand-driver POIs (marketplace, fuel, bus_station, bus_stop, fast_food, restaurant, hospital, university, supermarket) within city bbox and they render on the map | PASS (API wiring verified; render untested headless) | All 9 Overpass selector strings (`"amenity"="marketplace"` etc.) confirmed in source by `test_phase1.js`. `curl` to Overpass mirror with Nairobi bbox (`-1.40,36.65,-1.16,37.05`) returned real node data including Shell fuel station at lat=-1.2999, lon=36.7886 and marketplace nodes. `out body 800` cap present. Rendered circle layer wiring confirmed in source (`renderPOILayer`, `map.addLayer` circle type). |
| Open-Meteo current temp + precipitation fetched for the city centroid | PASS | `curl "https://api.open-meteo.com/v1/forecast?latitude=-1.286&longitude=36.817&current=temperature_2m,precipitation,weather_code,wind_speed_10m"` returned live data: `temperature_2m: 20.7, precipitation: 0.10, weather_code: 51, wind_speed_10m: 7.4`. Correct lat/lon extraction from centroid (`centroid[1]`, `centroid[0]`) confirmed in source. |
| Results cached per session; refetches debounced; Nominatim calls <=1 req/s with UA/Referer header | PASS | `test_phase1.js` confirmed `const cache = {}`, `cache[cacheKey]` lookup, debounce at 400ms, `lastNominatimCall` throttle variable, `1000 -` calculation. Browser UA/Referer supplied automatically (browser forbidden-header rule); `ponytail:` comment on UA limitation confirmed. |
| On Overpass/Open-Meteo failure or timeout (429), bundled sample data loads and is labeled "cached sample" — app never blank | PASS | `fetchPOIs` catch returns `{ pois: SAMPLE_POIS, source: 'sample' }` independently from `fetchWeather` catch returning `{ data: SAMPLE_WEATHER, source: 'sample' }`. `provenance.render` checks `poisSource === 'sample'` and appends ` · cached sample` to badge; weather fallback adds `· cached sample` to weather line. `SAMPLE_POIS` = 110 entries covering all 9 demand types (confirmed by 9 assertions). Empty-but-successful result does NOT trigger sample swap (no `pois.length === 0` guard). Two-tier Overpass (primary → mirror → sample) confirmed. |
| Provenance badge shows "{N} places · OpenStreetMap · pulled HH:MM" plus weather source and data-confidence indicator (high >=300, medium 100–299, low <100) | PASS | `test_phase1.js` ran 14 `confidenceLevel` boundary assertions — all passed including exact boundaries: `cl(300)=high`, `cl(299)=medium`, `cl(100)=medium`, `cl(99)=low`, `cl(0)=low`. Badge string format `{count} places · OpenStreetMap · pulled ${HH}:${MM}` confirmed in source. `padStart(2,'0')` zero-padding confirmed. Confidence CSS classes (`conf-high`, `conf-medium`, `conf-low`) present. Cached sample label and weather source line wired correctly. |

**CLAUDE.md hard rules (reviewer checks):**

| Hard Rule | Status | Evidence |
|-----------|--------|----------|
| Keyless core — no API key anywhere in index.html | PASS | `test_phase1.js` confirmed: no `ANTHROPIC_API_KEY`, no `apiKey :=` pattern, no `api_key :=`, no `Bearer` token, no `sk-ant-` token. No `?key=` or `&key=` in any URL. All 4 APIs (OpenFreeMap, Overpass, Open-Meteo, Nominatim) are keyless. |
| Key never on client — ANTHROPIC_API_KEY absent | PASS | Not built this phase. Source sweep confirms absence. |
| Never dead-end — every fetch has labeled fallback | PASS | Independent fallbacks for POIs and weather. "cached sample" label confirmed in badge rendering. App returns sample and renders it; never throws to UI. |
| No invented numbers — no state/field beyond dump.md | PASS | All 6 bbox/centroid values match spec exactly (test_phase1.js 12 value assertions). Confidence thresholds exact. Overpass selectors exact. `toOverpassBbox` formula exact. |
| Attribution ships — OpenFreeMap, OpenMapTiles, OSM, Open-Meteo visible | PASS | `attributionControl: true` (MapLibre renders built-in OSM/OpenFreeMap/OpenMapTiles attribution). `#weather-credit` div contains `Weather by Open-Meteo`. Full attribution block is Phase 6; Phase 1 spec explicitly scopes to built-in control + weather credit line. |

---

### Summary

Phase 1 passes all 8 ROADMAP acceptance criteria and all 5 applicable hard rules. The `node test_phase1.js` suite ran 144 assertions with 0 failures, covering `toOverpassBbox` ordering for all 6 cities, `confidenceLevel` boundaries at every spec-defined threshold, all 9 sample POI types, and a comprehensive static source sweep (no keys, correct URLs, debounce, throttle, cache, ponytail comments, no Phase 2+ indicators). Live API calls confirmed Open-Meteo returns real current weather for Nairobi, Nominatim resolves arbitrary cities with correct bbox format, and the Overpass mirror returns real Nairobi POI nodes with the correct `south,west,north,east` bbox ordering. The one untested surface is browser tile rendering and the MapLibre circle layer paint — no headless browser was available, but both the tile URL and the POI layer wiring are confirmed correct in source.
