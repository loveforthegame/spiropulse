# Test Results — Phase 1: data-layer-on-map

## Test file
`test_phase1.js` — plain Node.js, no framework. Run: `node test_phase1.js`
Node version: v24.14.1

## Command run
```
node test_phase1.js
```

## What was exercised (144 assertions, 8 groups)

### 1. toOverpassBbox — canonical [minLon,minLat,maxLon,maxLat] → Overpass [south,west,north,east]
- Nairobi spec values `[36.65,-1.40,37.05,-1.16]` → verified each element: south=-1.40, west=36.65, north=-1.16, east=37.05
- Lagos (positive hemisphere): correct reordering
- Accra (negative longitude): west=-0.35 preserved correctly
- Dar es Salaam (southern hemisphere, both lat negative): correct
- Non-trivial swap confirmed: output[0] (lat) differs from input[0] (lon)

### 2. presets.cities table — all 6 cities
- All 6 keys present: nairobi, lagos, kampala, kigali, accra, dar
- Each city: bbox matches spec exactly, centroid matches spec exactly
- Each city: centroid falls inside its own bbox (sanity)

### 3. confidenceLevel — all boundary values + band values
- cl(300)=high, cl(299)=medium, cl(100)=medium, cl(99)=low (all 4 spec-explicit boundaries)
- cl(0)=low, cl(50)=low, cl(200)=medium, cl(500)=high, cl(1000)=high (in-band values)
- Boundary duplicates from different angles: cl(301)=high, cl(300)=high, cl(99)=low

### 4. Bundled Nairobi sample data
- SAMPLE_POIS and SAMPLE_WEATHER consts present in source
- 110 POIs (>=100, gives confidence=medium as documented)
- All 9 demand-driver types present in sample (marketplace, fuel, bus_station, fast_food, restaurant, hospital, university, bus_stop, supermarket)
- Every POI entry has id/lat/lon/type with correct JS types
- SAMPLE_WEATHER has .current with temperature_2m and precipitation fields
- POI and weather fallbacks are independent (separate consts)

### 5. Static hard-rule sweep (keyless / no later phases / attribution)
- ANTHROPIC_API_KEY absent
- No generic apiKey/api_key/Bearer token patterns
- No sk-ant- Anthropic token
- MapLibre pinned at 4.7.1, not @latest
- OpenFreeMap positron style URL present
- attributionControl: true in map init
- "Weather by Open-Meteo" credit and #weather-credit element present
- All 7 Phase 2+ indicators absent: api/summary, captureFactor, cityDailySwaps, scorecard, tessellat, revenueRange, swapRange
- Overpass primary + mirror URLs both present
- All 9 Overpass demand-driver selectors in query body
- out body 800 cap present
- Nominatim URL with format=json + limit=1
- Open-Meteo URL with correct current= params
- selftest guard present and keyed to ?selftest=1
- debounce function and 400ms value present
- Nominatim ≤1 req/s throttle (lastNominatimCall + 1000ms calculation) present
- ponytail: comment on single-city sample reuse present
- ponytail: comment on Nominatim UA limitation present
- Nairobi centroid hardcoded in map init (no Nominatim call on default load)
- Session cache object and cache lookup both present

### 6. Nominatim boundingbox conversion
- Static: bb[2]=minLon, bb[0]=minLat, bb[3]=maxLon, bb[1]=maxLat index mapping verified in source
- Functional: simulated Nairobi Nominatim response `["-1.40","-1.16","36.65","37.05"]` converted to canonical `[36.65,-1.40,37.05,-1.16]` — each element verified

### 7. Badge string format
- padStart(2,'0') zero-padding confirmed
- Badge string contains "places · OpenStreetMap" and "pulled"
- "cached sample" label present, poisSource==='sample' branch present
- conf-high, conf-medium, conf-low CSS classes present

### 8. Edge cases
- confidenceLevel(0)=low (empty successful result handled, not blanked)
- No `pois.length === 0` guard that would incorrectly swap empty live result to sample

## Full output
```
-- toOverpassBbox --
  PASS: returns an array
  PASS: length is 4
  PASS: south = minLat = -1.40
  PASS: west = minLon = 36.65
  PASS: north = maxLat = -1.16
  PASS: east = maxLon = 37.05
  PASS: Lagos: south=6.35
  PASS: Lagos: west=3.10
  PASS: Lagos: north=6.70
  PASS: Lagos: east=3.65
  PASS: Accra: south=5.45
  PASS: Accra: west=-0.35 (negative lon)
  PASS: Accra: north=5.75
  PASS: Accra: east=0.05
  PASS: Dar: south=-6.95
  PASS: Dar: west=39.10
  PASS: Dar: north=-6.65
  PASS: Dar: east=39.40
  PASS: output[0] (south/lat) differs from input[0] (minLon) — swap is real, not a no-op

-- presets.cities table --
  PASS: cities.nairobi exists
  PASS: cities.nairobi bbox matches spec
  PASS: cities.nairobi centroid matches spec
  PASS: cities.nairobi centroid is inside its own bbox
  PASS: cities.lagos exists
  PASS: cities.lagos bbox matches spec
  PASS: cities.lagos centroid matches spec
  PASS: cities.lagos centroid is inside its own bbox
  PASS: cities.kampala exists
  PASS: cities.kampala bbox matches spec
  PASS: cities.kampala centroid matches spec
  PASS: cities.kampala centroid is inside its own bbox
  PASS: cities.kigali exists
  PASS: cities.kigali bbox matches spec
  PASS: cities.kigali centroid matches spec
  PASS: cities.kigali centroid is inside its own bbox
  PASS: cities.accra exists
  PASS: cities.accra bbox matches spec
  PASS: cities.accra centroid matches spec
  PASS: cities.accra centroid is inside its own bbox
  PASS: cities.dar exists
  PASS: cities.dar bbox matches spec
  PASS: cities.dar centroid matches spec
  PASS: cities.dar centroid is inside its own bbox

-- confidenceLevel --
  PASS: cl(500) = high (deep in high band)
  PASS: cl(300) = high (exact lower bound of high)
  PASS: cl(299) = medium (exact upper bound of medium)
  PASS: cl(200) = medium (mid-band)
  PASS: cl(100) = medium (exact lower bound of medium)
  PASS: cl(99)  = low (exact upper bound of low)
  PASS: cl(50)  = low (mid-band)
  PASS: cl(0)   = low (zero)
  PASS: cl(1000) still high
  PASS: cl(301) high
  PASS: cl(300) boundary — spec says >=300 → high
  PASS: cl(299) boundary — spec says 100-299 → medium
  PASS: cl(100) boundary — spec says >=100 && <300 → medium
  PASS: cl(99)  boundary — spec says <100 → low

-- bundled sample data --
  PASS: SAMPLE_POIS const found in source
  PASS: SAMPLE_WEATHER const found in source
  PASS: SAMPLE_POIS is an array
  PASS: SAMPLE_POIS has >=100 entries (enough for medium confidence)
  PASS: sample contains type: amenity=marketplace
  PASS: sample contains type: amenity=fuel
  PASS: sample contains type: amenity=bus_station
  PASS: sample contains type: amenity=fast_food
  PASS: sample contains type: amenity=restaurant
  PASS: sample contains type: amenity=hospital
  PASS: sample contains type: amenity=university
  PASS: sample contains type: highway=bus_stop
  PASS: sample contains type: shop=supermarket
  PASS: every sample POI has id/lat/lon/type with correct types
  PASS: sample size (110) gives confidence=medium
  PASS: SAMPLE_WEATHER.current exists
  PASS: SAMPLE_WEATHER has temperature_2m
  PASS: SAMPLE_WEATHER has precipitation

-- static source sweep --
  PASS: ANTHROPIC_API_KEY absent from source
  PASS: no generic apiKey pattern in source
  PASS: no generic api_key pattern in source
  PASS: no Bearer token in source
  PASS: no Anthropic sk-ant- token in source
  PASS: MapLibre version pinned to 4.7.1
  PASS: MapLibre not using @latest
  PASS: OpenFreeMap positron style URL present
  PASS: attributionControl: true in map init
  PASS: Weather by Open-Meteo credit present
  PASS: #weather-credit element present
  PASS: later-phase indicator "api/summary" absent
  PASS: later-phase indicator "captureFactor" absent
  PASS: later-phase indicator "cityDailySwaps" absent
  PASS: later-phase indicator "scorecard" absent
  PASS: later-phase indicator "tessellat" absent
  PASS: later-phase indicator "revenueRange" absent
  PASS: later-phase indicator "swapRange" absent
  PASS: Nominatim search URL present
  PASS: Nominatim format=json present
  PASS: Nominatim limit=1 present
  PASS: Open-Meteo forecast URL present
  PASS: Open-Meteo correct params
  PASS: Overpass primary URL present
  PASS: Overpass mirror URL present
  PASS: Overpass query contains selector: "amenity"="marketplace"
  PASS: Overpass query contains selector: "amenity"="fuel"
  PASS: Overpass query contains selector: "amenity"="bus_station"
  PASS: Overpass query contains selector: "amenity"="fast_food"
  PASS: Overpass query contains selector: "amenity"="restaurant"
  PASS: Overpass query contains selector: "amenity"="hospital"
  PASS: Overpass query contains selector: "amenity"="university"
  PASS: Overpass query contains selector: "highway"="bus_stop"
  PASS: Overpass query contains selector: "shop"="supermarket"
  PASS: Overpass out body 800 cap present
  PASS: selftest guard present
  PASS: selftest URL param check present
  PASS: debounce function present
  PASS: debounce 400ms value present
  PASS: Nominatim ≤1 req/s throttle variable present
  PASS: Nominatim 1000ms throttle calculation present
  PASS: at least one ponytail: comment present
  PASS: ponytail: comment on single-city sample reuse
  PASS: ponytail: comment on Nominatim UA limitation
  PASS: Nairobi centroid lng 36.817 present in map init
  PASS: Nairobi centroid lat -1.286 present in map init
  PASS: initial zoom ~11 present
  PASS: session cache object present
  PASS: cache lookup present

-- Nominatim boundingbox conversion (static) --
  PASS: bbox conversion block found in Nominatim handler
  PASS: Nominatim conversion uses bb[2] for minLon
  PASS: Nominatim conversion uses bb[0] for minLat
  PASS: Nominatim conversion uses bb[3] for maxLon
  PASS: Nominatim conversion uses bb[1] for maxLat
  PASS: Nominatim bb → canonical: bbox[0]=minLon=36.65
  PASS: Nominatim bb → canonical: bbox[1]=minLat=-1.40
  PASS: Nominatim bb → canonical: bbox[2]=maxLon=37.05
  PASS: Nominatim bb → canonical: bbox[3]=maxLat=-1.16

-- badge string format --
  PASS: padTwo uses padStart(2,...) for zero-padding
  PASS: padTwo pads with "0"
  PASS: badge format includes "places · OpenStreetMap"
  PASS: badge format includes "pulled"
  PASS: "cached sample" label present
  PASS: poisSource sample check in provenance render
  PASS: .conf-high CSS class present
  PASS: .conf-medium CSS class present
  PASS: .conf-low CSS class present

-- edge case: empty POI count --
  PASS: confidenceLevel(0) = low — empty result handled correctly
  PASS: empty POI result does NOT trigger sample swap (correct per spec)

=======================================================
Results: 144 passed, 0 failed
ALL TESTS PASSED
```
STATUS: PASS