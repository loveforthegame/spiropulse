# Changes — Phase 1: data-layer-on-map

## Files changed
- `index.html` — new file, entire Phase 1 app.

## What each module does

**presets**
Holds the 6 preset cities with canonical `bbox:[minLon,minLat,maxLon,maxLat]` and `centroid:[lng,lat]`. Exposes `toOverpassBbox(bbox)` which returns `[south,west,north,east]` (Overpass order). Load-bearing conversion — pinned by the self-check.

**dataLayer**
Session cache (plain object), two-tier Overpass fallback (primary → mirror → bundled sample), independent Open-Meteo fetch with its own sample fallback. A 400ms trailing debounce wraps the load trigger. Returns `{ poisResult, weatherResult, pulledAt }`. Each result carries a `source` flag (`'live'` or `'sample'`) so the badge can label it correctly.

**provenance**
Pure `confidenceLevel(count)` (high/medium/low thresholds from spec). `render()` writes the badge string in the exact format from spec: `{N} places · OpenStreetMap[· cached sample] · pulled HH:MM`, weather source line, and confidence with count.

**uiControls**
Preset `<select>` (6 cities, Nairobi default). Nominatim search input + button with a 400ms debounce on typing and a ≤1 req/s throttle on the actual fetch. Converts Nominatim's `boundingbox` `[minLat,maxLat,minLon,maxLon]` to canonical form. Non-blocking error messages on Nominatim failure.

**map init**
MapLibre GL JS 4.7.1 (pinned), OpenFreeMap positron style, Nairobi center at zoom 11. POIs rendered as a `circle` layer on a GeoJSON source. `AttributionControl` enabled for © OpenFreeMap / © OpenMapTiles / © OpenStreetMap. Separate `#weather-credit` element shows "Weather by Open-Meteo".

**self-check** (`?selftest=1`)
Asserts `toOverpassBbox` element ordering and all 5 `confidenceLevel` boundary cases. Throws on failure, logs a green PASS on success.

**Bundled Nairobi sample**
110 POIs inlined as a JS const. Spread across all 9 demand-driver types. Enough for `confidenceLevel` to return `'medium'` (100 <= 110 < 300).

## Riskiest / least-obvious parts

1. **Overpass bbox ordering** — Overpass expects `south,west,north,east` (lat-first), but canonical storage and MapLibre both use lon-first. `toOverpassBbox` is the single conversion point. If this is swapped, all queries return zero results silently. The self-check asserts each element individually.

2. **Nominatim `boundingbox` format** — Nominatim returns the array as `[minLat,maxLat,minLon,maxLon]` (not the same as canonical). The conversion in `uiControls` must map indices `[2,0,3,1]` to get canonical `[minLon,minLat,maxLon,maxLat]`. Easy to get wrong.

3. **Debounce + throttle interaction** — There are two separate rate controls: a 400ms debounce on user input (so rapid typing doesn't fire multiple searches) and a ≤1 req/s throttle inside `nominatimSearch` (so if debounce fires twice quickly, the second request still waits). These are separate concerns and must both be present.

4. **Cache key for Nominatim searches** — Preset cities use their short key (`'nairobi'`), Nominatim results use `'search:' + display_name`. This means re-searching the same city string hits cache but a slightly different query (e.g. spelling variant) creates a new cache entry. Acceptable for Phase 1.

5. **MapLibre source add/update guard** — `renderPOILayer` checks `map.getSource('pois')` before `addSource` to avoid the "source already exists" error on re-renders.

## How to run/verify locally

```
npx serve . -l 5000
```
Then open `http://localhost:5000` in a browser.

- Normal load: Nairobi tiles + POIs should appear within a few seconds.
- Self-check: `http://localhost:5000?selftest=1` — open DevTools console, should see green PASS line.
- Fallback: throttle the network to offline in DevTools Network tab, reload — badge should show "cached sample", map should still render the 110 bundled POIs.
- Preset switch: select Lagos — map recenters, new POIs load (or sample on network failure).
- Nominatim search: type "Kampala" and press Search — map should fly to Kampala.
- Re-select: switch back to Nairobi — instant re-render from cache, no network call (verify in DevTools Network tab).
