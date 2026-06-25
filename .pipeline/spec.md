# Spec — Phase 1: data-layer-on-map

Source of truth: `dump.md` §0, §1, §6 (P0 features F-B1, F-B2, F-B3, F-A1, F-G3) + `ROADMAP.md` "Phase 1 — data-layer-on-map". This is original forward-planning (no `.pipeline/research.md`, no existing `index.html`). Coder reads this file and nothing else.

No open questions. All Phase-1 decisions are fixed by the docs and the pre-made decisions below.

## Pre-made decisions (do NOT re-open)
- Single `index.html`, CDN libs, no build step. Logical modules (`presets`, `dataLayer`, `provenance`, `uiControls`) are plain JS objects/IIFEs inside the one file.
- MapLibre GL JS from CDN, **pinned version** (use `maplibre-gl@4.7.1` JS + CSS from unpkg or jsdelivr — pin the exact version, do not use `@latest`). OpenFreeMap positron tiles. No Turf this phase.
- Bundled fallback sample = **Nairobi only**, inlined as a JS const. Other cities reuse it on fallback with a `ponytail:` comment naming the ceiling (single-city sample) and upgrade path (per-city samples).
- Nominatim: browser `fetch` cannot set `User-Agent` (forbidden header); the browser supplies UA + Referer automatically. Enforce the controllable ≤1 req/s throttle + input debounce; add a `ponytail:` comment noting the UA limitation. Not an open question.
- Attribution: full block lands Phase 6. Phase 1 shows MapLibre's built-in attribution control + a small data/weather credit line.

## Scope (build ONLY this)
A user picks a preset African city (or searches one), sees real OSM demand POIs on a 2D MapLibre map, with a live provenance badge (count, source, pull time, weather source, confidence level). A slow/failed/429 API never dead-ends — bundled sample loads, labeled "cached sample".

### Do NOT build this phase (later phases)
demand model, grid/tessellation, roadDensity query, coverage, gap layer, optimizer, economics, ranges, scorecard, scenario compare, viz-3d/globe, CSV upload, `sample-stations.csv`, `api/summary.js`, AI summary, full attribution block. No Turf.js. No budget slider / assumption levers.

## File to create
`C:/Users/ue/Desktop/abhinav pending projects/SpiroPulse/index.html` — the entire app. New file (none exists). No other files created or modified.

## Modules (JS objects/IIFEs inside index.html)

### `presets` — city table + coordinate conversion
Holds the 6 preset cities, canonical bbox storage, and pure conversion helpers.

Canonical storage per dump §1: `bbox:[minLon,minLat,maxLon,maxLat]` (GeoJSON/Turf order), `centroid:[lng,lat]` (MapLibre order).

Preset table (exact values from dump §1):

| key | name | bbox `[minLon,minLat,maxLon,maxLat]` | centroid `[lng,lat]` |
|---|---|---|---|
| nairobi | Nairobi (default) | `[36.65,-1.40,37.05,-1.16]` | `[36.817,-1.286]` |
| lagos | Lagos | `[3.10,6.35,3.65,6.70]` | `[3.379,6.524]` |
| kampala | Kampala | `[32.45,0.20,32.72,0.45]` | `[32.582,0.347]` |
| kigali | Kigali | `[29.95,-2.05,30.20,-1.85]` | `[30.059,-1.949]` |
| accra | Accra | `[-0.35,5.45,0.05,5.75]` | `[-0.187,5.603]` |
| dar | Dar es Salaam | `[39.10,-6.95,39.40,-6.65]` | `[39.208,-6.792]` |

Default = Nairobi. Nairobi loads with zero Nominatim call (uses hardcoded bbox/centroid).

Conversion helpers (pure functions):
- `toOverpassBbox(bbox)` — input canonical `[minLon,minLat,maxLon,maxLat]`, returns the Overpass order `south,west,north,east` = `minLat,minLon,maxLat,maxLon`. Return as an array `[south,west,north,east]` (or a comma-joined string — pick one and use consistently). **This ordering is the load-bearing conversion; the self-check pins it.**
- MapLibre `center` consumes `centroid` as stored `[lng,lat]` directly (no conversion). MapLibre `fitBounds`/`setMaxBounds` if used takes `[[minLon,minLat],[maxLon,maxLat]]` derived from canonical bbox.

### `dataLayer` — fetch POIs + weather, cache, fallback
Pure-ish data access over the network with a session cache and a labeled fallback. Models stay pure functions over cached data (dump §0).

Responsibilities:
- `fetchPOIs(bbox)` — POST to Overpass, parse nodes → array of `{id, lat, lon, type}` (type from the matched OSM tag).
- `fetchWeather(centroid)` — GET Open-Meteo current conditions.
- Per-session cache keyed by city key (so re-selecting a city re-renders from cache, no refetch). Plain in-memory object; no persistence (dump §0 "no persistence").
- Debounce refetches (one trailing debounce wrapper, ~400ms, applied to the city-change/search trigger).
- On Overpass OR Open-Meteo failure/timeout/429: return bundled sample, set a `source: 'sample'` flag so the badge reads "cached sample". Never throw to the UI; never blank.

### `provenance` — badge state + confidence
Pure function + small render. `confidenceLevel(count)`:
- `count >= 300` → `'high'`
- `count >= 100 && count < 300` → `'medium'`
- `count < 100` → `'low'`

Badge string format (exact, from dump §6 / ROADMAP):
`{N} places · OpenStreetMap · pulled HH:MM` plus weather source line and a confidence indicator showing **level + count**.
- `HH:MM` = local 24h time of the pull (zero-padded).
- When data came from fallback, prefix/append the label `cached sample` so it is unmistakable (e.g. `{N} places · OpenStreetMap · cached sample · pulled HH:MM`).
- Weather source line: `Weather by Open-Meteo` (or `cached sample` when weather fell back).

### `uiControls` — selector, search, wiring
- Preset `<select>` dropdown with the 6 cities, Nairobi selected by default.
- Nominatim search input (free-text city) with a Search action. On result, recenter map + trigger fresh pull. Throttle Nominatim to ≤1 req/s and debounce the input. `ponytail:` note the browser-UA limitation.
- On city select OR search resolve: recenter MapLibre, fetch POIs + weather (via debounced `dataLayer`), render POI layer, update provenance badge.

## Exact Overpass query shape (dump §6)
`POST https://overpass-api.de/api/interpreter` (no key). Provide a mirror fallback (e.g. `https://overpass.kumi.systems/api/interpreter`) tried on failure before the sample fallback. bbox in Overpass order `south,west,north,east` from `toOverpassBbox`.

Node selectors (exactly these — dump §6):
- `amenity=marketplace`
- `amenity=fuel`
- `amenity=bus_station`
- `amenity=fast_food`
- `amenity=restaurant`
- `amenity=hospital`
- `amenity=university`
- `highway=bus_stop`
- `shop=supermarket`

Query body (Overpass QL), `out body 800` cap per dump §6:

```
[out:json][timeout:25];
(
  node["amenity"="marketplace"]({{bbox}});
  node["amenity"="fuel"]({{bbox}});
  node["amenity"="bus_station"]({{bbox}});
  node["amenity"="fast_food"]({{bbox}});
  node["amenity"="restaurant"]({{bbox}});
  node["amenity"="hospital"]({{bbox}});
  node["amenity"="university"]({{bbox}});
  node["highway"="bus_stop"]({{bbox}});
  node["shop"="supermarket"]({{bbox}});
);
out body 800;
```

`{{bbox}}` = `south,west,north,east`. ROADMAP lists the demand-driver set as: marketplace, fuel, bus_station, bus_stop, fast_food, restaurant, hospital, university, supermarket — matches the above.

## Open-Meteo query (dump §6)
`GET https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&current=temperature_2m,precipitation,weather_code,wind_speed_10m`
- `{lat},{lon}` = centroid (note: lat = centroid[1], lon = centroid[0]).
- Phase 1 uses temp + precipitation for the badge/credit only. No demand modifier this phase (that is Phase 2 F-C3).

## Nominatim query (dump §6)
`GET https://nominatim.openstreetmap.org/search?q={city}&format=json&limit=1`
- ≤1 req/s throttle (controllable), input debounce, prefer presets. Browser sets UA + Referer automatically — `ponytail:` comment the forbidden-header limitation.
- On result take `[lon, lat]` from `result.lon`/`result.lat`, recenter, derive a working bbox (Nominatim returns `boundingbox` as `[minLat,maxLat,minLon,maxLon]` strings — convert to canonical `[minLon,minLat,maxLon,maxLat]`), then pull POIs/weather for it.
- On Nominatim failure: surface a clear, non-blocking message; do not crash; keep the current city.

## Data flow (Phase 1 slice of dump §1)
pick city (preset or search) → resolve bbox/centroid (preset = hardcoded, search = Nominatim) → `toOverpassBbox` → fetch POIs + weather → cache per session → render POI layer on MapLibre + recenter → update provenance badge (count, source, time, weather, confidence). Re-selecting a cached city re-renders from cache (no refetch).

## Map init
- MapLibre GL JS pinned, OpenFreeMap positron style: `https://tiles.openfreemap.org/styles/positron`.
- Initial center/zoom = Nairobi centroid `[36.817,-1.286]`, a city-level zoom (~10–11).
- POIs rendered as a layer (GeoJSON source of points; circle layer is simplest — no clustering required this phase). One color is fine; per-type styling is optional and not required by the acceptance criteria.
- MapLibre's built-in `AttributionControl` enabled so © OpenFreeMap / © OpenMapTiles / © OpenStreetMap show. Add a small visible credit line including `Weather by Open-Meteo`.

## Fallback behavior (Hard Rule: never dead-end)
- Bundled sample = Nairobi POIs (a realistic count — aim for a few hundred points so confidence reads plausibly; at minimum enough to render visibly) + a sample weather object, inlined as JS consts.
- Triggered on: Overpass primary + mirror both fail/timeout/429, or Open-Meteo fails. Each falls back independently (POIs can be live while weather is sample, or vice versa) — label each accordingly.
- Sample is always labeled `cached sample` in the badge. App never blanks.
- Non-Nairobi cities on fallback reuse the Nairobi sample with a `ponytail:` comment (ceiling: single-city sample; upgrade: per-city samples). Acceptable for Phase 1.

## Hard rules that apply here (from project CLAUDE.md — reviewer checks each pass/fail)
- **Keyless core.** Overpass, Open-Meteo, Nominatim, OpenFreeMap — none take a key. No key anywhere in `index.html`.
- **Key never on the client.** No `ANTHROPIC_API_KEY` anywhere (not built this phase — just confirm absence).
- **Never dead-end.** Every external fetch (POIs, weather) has a labeled fallback to bundled sample ("cached sample"). App never blanks on slow/failed/429.
- **No invented numbers.** No state/field/default beyond what dump.md states. Confidence thresholds, bbox values, query selectors are quoted above — use exactly those.
- **Attribution ships.** Map © OpenFreeMap, © OpenMapTiles; Data © OpenStreetMap contributors; Weather by Open-Meteo visible in UI (via attribution control + credit line this phase).
- **`ponytail:` comments** on: single-city sample reuse, Nominatim UA limitation, and any other intentional simplification, naming the ceiling + upgrade path.

(Economics/swap-dedup hard rules do not apply this phase — no economics built.)

## Pattern to follow
No existing code to copy from. Follow dump §0 conventions: models are pure functions over cached data; single file; CDN libs; no build step.

## Edge cases the implementation must handle
- Overpass primary down → try mirror → then sample. (two-tier before sample)
- Overpass 429 / timeout → sample, labeled.
- Open-Meteo failure → sample weather, labeled; POIs may still be live.
- Empty POI result (0 nodes) — render nothing on map but show badge with count 0 and confidence `low`; do NOT treat empty-but-successful as a failure (no sample swap).
- Nominatim no result / failure → clear non-blocking message, keep current city, no crash.
- Re-selecting the same/again-visited city → serve from session cache, no network call.
- Rapid selector changes / typing → debounce so only the last selection fetches.
- Nominatim called at most once per second even under rapid searches.
- `HH:MM` zero-padded (e.g. `09:05`).

## Mandatory self-check (Lazy-dev rule: non-trivial logic leaves ONE runnable check)
Add a tiny assert-based self-check inside `index.html`, guarded so it runs only when the URL has `?selftest=1` (so it never disrupts normal load). It must assert:
1. `toOverpassBbox` ordering: for Nairobi canonical `[36.65,-1.40,37.05,-1.16]`, output equals `south,west,north,east` = `[-1.40,36.65,-1.16,37.05]` (i.e. `[bbox[1],bbox[0],bbox[3],bbox[2]]`). Assert each element so a swapped lat/lon fails loudly.
2. `confidenceLevel` boundaries: `confidenceLevel(300)==='high'`, `confidenceLevel(299)==='medium'`, `confidenceLevel(100)==='medium'`, `confidenceLevel(99)==='low'`, `confidenceLevel(0)==='low'`.
On pass, log a single clear success line; on any failure, throw so it is impossible to miss. No test framework, no fixtures.

## Acceptance criteria → how met (ROADMAP Phase 1)
- **Map loads, no key** → MapLibre + OpenFreeMap positron style URL; no key param anywhere. (`presets`/map init)
- **Preset dropdown (6 cities, Nairobi default, hardcoded bbox/centroid; Nominatim search; select recenters + fresh pull)** → `presets` table + `uiControls` selector + search; Nairobi default needs no Nominatim. (presets, uiControls)
- **bbox canonical `[minLon,minLat,maxLon,maxLat]`, converted per consumer** → `presets.toOverpassBbox` returns `south,west,north,east`; MapLibre uses stored centroid `[lng,lat]`. Pinned by self-check.
- **Overpass returns the 9 demand-driver POI types in bbox, render on map** → exact query above; rendered as MapLibre point layer. (dataLayer + map)
- **Open-Meteo current temp + precipitation for centroid** → exact GET above. (dataLayer)
- **Cached per session; refetches debounced; Nominatim ≤1 req/s w/ UA/Referer** → session cache object; debounce wrapper; Nominatim throttle (browser supplies UA/Referer, ponytail-noted). (dataLayer, uiControls)
- **On Overpass/Open-Meteo failure/429, bundled sample loads labeled "cached sample" — never blank** → two-tier Overpass + independent weather fallback to inlined Nairobi sample, labeled. (dataLayer, provenance)
- **Provenance badge: "{N} places · OpenStreetMap · pulled HH:MM" + weather source + confidence (high ≥300, medium 100–299, low <100)** → `provenance.confidenceLevel` + badge string format above. Pinned by self-check.

## Definition of done (Phase 1)
`index.html` opens over http(s), loads Nairobi with OpenFreeMap tiles and no key, pulls live Overpass POIs + Open-Meteo weather, renders POIs, shows the provenance badge with count/source/time/weather/confidence; switching presets or searching recenters and re-pulls; a forced API failure shows "cached sample" and never blanks; `?selftest=1` passes the two asserts.
