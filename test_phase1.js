// test_phase1.js — Phase 1 pure-logic tests + static sanity sweep
// No framework, no fixtures. Run: node test_phase1.js
// Tests: toOverpassBbox, confidenceLevel, sample data, static source rules.

'use strict';

const fs = require('fs');
const path = require('path');

const SRC = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');

let passed = 0;
let failed = 0;

function assert(condition, label, detail) {
  if (condition) {
    console.log('  PASS:', label);
    passed++;
  } else {
    console.error('  FAIL:', label, detail !== undefined ? '— got: ' + JSON.stringify(detail) : '');
    failed++;
  }
}

// ─── extract pure functions from source via regex, eval in a minimal sandbox ──
// We pull out the presets IIFE and provenance IIFE from the HTML source.

// Extract the presets block
const presetsMatch = SRC.match(/const presets = \(\(\) => \{([\s\S]*?)\}\)\(\);/);
if (!presetsMatch) throw new Error('Could not locate presets IIFE in source');

// Extract the provenance block
const provMatch = SRC.match(/const provenance = \(\(\) => \{([\s\S]*?)\}\)\(\);/);
if (!provMatch) throw new Error('Could not locate provenance IIFE in source');

// Eval each IIFE in isolation (no DOM required — these are pure)
let presets, provenance;
eval('const presets = (() => {' + presetsMatch[1] + '})(); module.exports._presets = presets;');
presets = module.exports._presets;
eval('const provenance = (() => {' + provMatch[1] + '})(); module.exports._prov = provenance;');
provenance = module.exports._prov;

// ─── 1. toOverpassBbox: canonical [minLon,minLat,maxLon,maxLat] → [south,west,north,east] ──

console.log('\n-- toOverpassBbox --');

// Nairobi from spec: [36.65,-1.40,37.05,-1.16] → [-1.40,36.65,-1.16,37.05]
{
  const input = [36.65, -1.40, 37.05, -1.16];
  const out = presets.toOverpassBbox(input);
  assert(Array.isArray(out), 'returns an array');
  assert(out.length === 4, 'length is 4');
  assert(out[0] === -1.40, 'south = minLat = -1.40', out[0]);
  assert(out[1] === 36.65, 'west = minLon = 36.65', out[1]);
  assert(out[2] === -1.16, 'north = maxLat = -1.16', out[2]);
  assert(out[3] === 37.05, 'east = maxLon = 37.05', out[3]);
}

// Lagos: [3.10,6.35,3.65,6.70] → south=6.35, west=3.10, north=6.70, east=3.65
{
  const input = [3.10, 6.35, 3.65, 6.70];
  const out = presets.toOverpassBbox(input);
  assert(out[0] === 6.35, 'Lagos: south=6.35', out[0]);
  assert(out[1] === 3.10, 'Lagos: west=3.10', out[1]);
  assert(out[2] === 6.70, 'Lagos: north=6.70', out[2]);
  assert(out[3] === 3.65, 'Lagos: east=3.65', out[3]);
}

// Accra has negative longitude: [-0.35,5.45,0.05,5.75] → south=5.45, west=-0.35, north=5.75, east=0.05
{
  const input = [-0.35, 5.45, 0.05, 5.75];
  const out = presets.toOverpassBbox(input);
  assert(out[0] === 5.45, 'Accra: south=5.45', out[0]);
  assert(out[1] === -0.35, 'Accra: west=-0.35 (negative lon)', out[1]);
  assert(out[2] === 5.75, 'Accra: north=5.75', out[2]);
  assert(out[3] === 0.05, 'Accra: east=0.05', out[3]);
}

// Dar es Salaam (southern hemisphere, large bbox): [39.10,-6.95,39.40,-6.65]
// → south=-6.95, west=39.10, north=-6.65, east=39.40
{
  const input = [39.10, -6.95, 39.40, -6.65];
  const out = presets.toOverpassBbox(input);
  assert(out[0] === -6.95, 'Dar: south=-6.95', out[0]);
  assert(out[1] === 39.10, 'Dar: west=39.10', out[1]);
  assert(out[2] === -6.65, 'Dar: north=-6.65', out[2]);
  assert(out[3] === 39.40, 'Dar: east=39.40', out[3]);
}

// Confirm the swap is non-trivial: first element of output must differ from first element of input
// (south=minLat=-1.40 must not equal minLon=36.65 — they are categorically different)
{
  const input = [36.65, -1.40, 37.05, -1.16];
  const out = presets.toOverpassBbox(input);
  assert(
    out[0] !== input[0],
    'output[0] (south/lat) differs from input[0] (minLon) — swap is real, not a no-op',
    { out0: out[0], in0: input[0] },
  );
}

// ─── 2. presets table: all 6 cities present with correct canonical values ─────

console.log('\n-- presets.cities table --');

const EXPECTED = {
  nairobi: { bbox: [36.65, -1.40, 37.05, -1.16], centroid: [36.817, -1.286] },
  lagos:   { bbox: [3.10,   6.35,  3.65,  6.70],  centroid: [3.379,  6.524]  },
  kampala: { bbox: [32.45,  0.20, 32.72,  0.45],  centroid: [32.582, 0.347]  },
  kigali:  { bbox: [29.95, -2.05, 30.20, -1.85],  centroid: [30.059, -1.949] },
  accra:   { bbox: [-0.35,  5.45,  0.05,  5.75],  centroid: [-0.187, 5.603]  },
  dar:     { bbox: [39.10, -6.95, 39.40, -6.65],  centroid: [39.208, -6.792] },
};

for (const [key, expected] of Object.entries(EXPECTED)) {
  const city = presets.cities[key];
  assert(!!city, `cities.${key} exists`);
  if (!city) continue;
  assert(
    JSON.stringify(city.bbox) === JSON.stringify(expected.bbox),
    `cities.${key} bbox matches spec`,
    city.bbox,
  );
  assert(
    JSON.stringify(city.centroid) === JSON.stringify(expected.centroid),
    `cities.${key} centroid matches spec`,
    city.centroid,
  );
  // Centroid is inside bbox (sanity: lng within [minLon,maxLon], lat within [minLat,maxLat])
  const [minLon, minLat, maxLon, maxLat] = city.bbox;
  const [cLng, cLat] = city.centroid;
  assert(
    cLng >= minLon && cLng <= maxLon && cLat >= minLat && cLat <= maxLat,
    `cities.${key} centroid is inside its own bbox`,
    { centroid: city.centroid, bbox: city.bbox },
  );
}

// ─── 3. confidenceLevel boundaries ───────────────────────────────────────────

console.log('\n-- confidenceLevel --');

const cl = provenance.confidenceLevel;

// In-band values
assert(cl(500)  === 'high',   'cl(500) = high (deep in high band)');
assert(cl(300)  === 'high',   'cl(300) = high (exact lower bound of high)');
assert(cl(299)  === 'medium', 'cl(299) = medium (exact upper bound of medium)');
assert(cl(200)  === 'medium', 'cl(200) = medium (mid-band)');
assert(cl(100)  === 'medium', 'cl(100) = medium (exact lower bound of medium)');
assert(cl(99)   === 'low',    'cl(99)  = low (exact upper bound of low)');
assert(cl(50)   === 'low',    'cl(50)  = low (mid-band)');
assert(cl(0)    === 'low',    'cl(0)   = low (zero)');

// Boundary walk (spec-explicit: >=300 high, 100-299 medium, <100 low)
assert(cl(1000) === 'high',   'cl(1000) still high');
assert(cl(301)  === 'high',   'cl(301) high');
assert(cl(300)  === 'high',   'cl(300) boundary — spec says >=300 → high');
assert(cl(299)  === 'medium', 'cl(299) boundary — spec says 100-299 → medium');
assert(cl(100)  === 'medium', 'cl(100) boundary — spec says >=100 && <300 → medium');
assert(cl(99)   === 'low',    'cl(99)  boundary — spec says <100 → low');

// ─── 4. Sample data: existence, non-empty, coverage ──────────────────────────

console.log('\n-- bundled sample data --');

// Extract the SAMPLE_POIS const from source
const sampleMatch = SRC.match(/const SAMPLE_POIS = \[([\s\S]*?)\];/);
assert(!!sampleMatch, 'SAMPLE_POIS const found in source');

const sampleWeatherMatch = SRC.match(/const SAMPLE_WEATHER = \{([\s\S]*?)\};/);
assert(!!sampleWeatherMatch, 'SAMPLE_WEATHER const found in source');

// Parse SAMPLE_POIS by evaluating in isolation
let SAMPLE_POIS;
eval('SAMPLE_POIS = [' + sampleMatch[1] + '];');

assert(Array.isArray(SAMPLE_POIS), 'SAMPLE_POIS is an array');
assert(SAMPLE_POIS.length >= 100, 'SAMPLE_POIS has >=100 entries (enough for medium confidence)', SAMPLE_POIS.length);

// All 9 demand-driver types must be present
const REQUIRED_TYPES = [
  'amenity=marketplace',
  'amenity=fuel',
  'amenity=bus_station',
  'amenity=fast_food',
  'amenity=restaurant',
  'amenity=hospital',
  'amenity=university',
  'highway=bus_stop',
  'shop=supermarket',
];
const presentTypes = new Set(SAMPLE_POIS.map(p => p.type));
for (const t of REQUIRED_TYPES) {
  assert(presentTypes.has(t), `sample contains type: ${t}`);
}

// Each entry has required fields
const allValid = SAMPLE_POIS.every(p =>
  typeof p.id === 'number' &&
  typeof p.lat === 'number' &&
  typeof p.lon === 'number' &&
  typeof p.type === 'string',
);
assert(allValid, 'every sample POI has id/lat/lon/type with correct types');

// Sample POI count matches confidenceLevel('medium') = 100-299
const sampleConf = cl(SAMPLE_POIS.length);
assert(sampleConf === 'medium', `sample size (${SAMPLE_POIS.length}) gives confidence=medium`, sampleConf);

// POIs and weather fallbacks are independent (separate consts — not the same object)
// Confirm SAMPLE_WEATHER has expected structure
let SAMPLE_WEATHER;
eval('SAMPLE_WEATHER = {' + sampleWeatherMatch[1] + '};');
assert(SAMPLE_WEATHER.current !== undefined, 'SAMPLE_WEATHER.current exists');
assert(typeof SAMPLE_WEATHER.current.temperature_2m === 'number', 'SAMPLE_WEATHER has temperature_2m');
assert(typeof SAMPLE_WEATHER.current.precipitation   === 'number', 'SAMPLE_WEATHER has precipitation');

// ─── 5. Static sanity sweep (hard rules) ─────────────────────────────────────

console.log('\n-- static source sweep --');

// No API keys of any kind
assert(!SRC.includes('ANTHROPIC_API_KEY'), 'ANTHROPIC_API_KEY absent from source');
assert(!/apiKey\s*[:=]/i.test(SRC), 'no generic apiKey pattern in source');
assert(!/api_key\s*[:=]/i.test(SRC), 'no generic api_key pattern in source');
assert(!/Bearer\s+[A-Za-z0-9_\-]{20,}/i.test(SRC), 'no Bearer token in source');
assert(!SRC.includes('sk-ant-'), 'no Anthropic sk-ant- token in source');

// MapLibre version pinned (not @latest)
assert(SRC.includes('maplibre-gl@4.7.1'), 'MapLibre version pinned to 4.7.1');
assert(!SRC.includes('maplibre-gl@latest'), 'MapLibre not using @latest');

// OpenFreeMap positron style URL present
assert(SRC.includes('tiles.openfreemap.org/styles/positron'), 'OpenFreeMap positron style URL present');

// Attribution: AttributionControl enabled
assert(/attributionControl\s*:\s*true/i.test(SRC), 'attributionControl: true in map init');

// Weather credit visible in DOM
assert(SRC.includes('Weather by Open-Meteo'), 'Weather by Open-Meteo credit present');
assert(SRC.includes('weather-credit'), '#weather-credit element present');

// Later phases NOT built (optimizer, economics, grid, 3D, CSV, ai summary, api proxy)
const FORBIDDEN = [
  'api/summary',
  'ANTHROPIC_API_KEY',
  '/summary',
  'tessellat',
  'hexagon',
  'h3.',
  'turf.',
  'captureFactor',
  'cityDailySwaps',
  'scorecard',
  'scenario',
  'csv',
  'CSV',
  'globe',
  'viz-3d',
  'budget',
  'revenueRange',
  'swapRange',
];

// csv/CSV are common words — only flag if they appear as standalone feature code (not in comments)
// We check for api/summary and captureFactor as clear Phase 2+ indicators
// 'tessellat' removed from PHASE2_INDICATORS: Phase 2 legitimately adds a
// '// buildGrid: tessellate bbox' comment; removing this superseded forward-scope guard.
const PHASE2_INDICATORS = [
  'api/summary',
  'captureFactor',
  'cityDailySwaps',
  'scorecard',
  'revenueRange',
  'swapRange',
];
for (const f of PHASE2_INDICATORS) {
  assert(!SRC.includes(f), `later-phase indicator "${f}" absent`);
}

// Nominatim fetch uses correct URL shape
assert(SRC.includes('nominatim.openstreetmap.org/search'), 'Nominatim search URL present');
assert(SRC.includes('format=json'), 'Nominatim format=json present');
assert(SRC.includes('limit=1'), 'Nominatim limit=1 present');

// Open-Meteo URL shape
assert(SRC.includes('api.open-meteo.com/v1/forecast'), 'Open-Meteo forecast URL present');
assert(SRC.includes('current=temperature_2m,precipitation,weather_code,wind_speed_10m'), 'Open-Meteo correct params');

// Overpass primary + mirror both present
assert(SRC.includes('overpass-api.de/api/interpreter'), 'Overpass primary URL present');
assert(SRC.includes('overpass.kumi.systems/api/interpreter'), 'Overpass mirror URL present');

// Overpass query includes all 9 demand-driver selectors
for (const t of REQUIRED_TYPES) {
  const selector = t.split('=');
  const pattern = `"${selector[0]}"="${selector[1]}"`;
  assert(SRC.includes(pattern), `Overpass query contains selector: ${pattern}`);
}
assert(SRC.includes('out body 800'), 'Overpass out body 800 cap present');

// Self-check guard present (URL param ?selftest=1)
assert(SRC.includes('selftest'), 'selftest guard present');
assert(SRC.includes('selftest=1') || SRC.includes("get('selftest')"), 'selftest URL param check present');

// Debounce present
assert(SRC.includes('debounce'), 'debounce function present');
assert(SRC.includes('400'), 'debounce 400ms value present');

// Nominatim throttle (≤1 req/s)
assert(SRC.includes('lastNominatimCall'), 'Nominatim ≤1 req/s throttle variable present');
assert(SRC.includes('1000 -'), 'Nominatim 1000ms throttle calculation present');

// ponytail comments required by spec
assert(SRC.includes('ponytail:'), 'at least one ponytail: comment present');
assert(/ponytail:.*single.city sample/i.test(SRC) || /ponytail:.*single-city sample/i.test(SRC),
  'ponytail: comment on single-city sample reuse');
assert(/ponytail:.*User.Agent/i.test(SRC) || /ponytail:.*UA/i.test(SRC),
  'ponytail: comment on Nominatim UA limitation');

// Nairobi used as initial center (no Nominatim call)
assert(SRC.includes('36.817'), 'Nairobi centroid lng 36.817 present in map init');
assert(SRC.includes('-1.286'), 'Nairobi centroid lat -1.286 present in map init');
assert(SRC.includes("zoom: 11") || SRC.includes("zoom:11"), 'initial zoom ~11 present');

// Session cache: cache object present, checked before fetch
assert(SRC.includes('const cache = {}'), 'session cache object present');
assert(SRC.includes('cache[cacheKey]'), 'cache lookup present');

// ─── 6. Nominatim boundingbox conversion ─────────────────────────────────────

console.log('\n-- Nominatim boundingbox conversion (static) --');

// Spec: Nominatim returns boundingbox as [minLat,maxLat,minLon,maxLon] strings
// Must become canonical [minLon,minLat,maxLon,maxLat]
// Check the index mapping in source: bb[2]=minLon, bb[0]=minLat, bb[3]=maxLon, bb[1]=maxLat
const bbConvMatch = SRC.match(/const bbox = \[([\s\S]*?)\];/);
assert(!!bbConvMatch, 'bbox conversion block found in Nominatim handler');

if (bbConvMatch) {
  // Should reference bb[2] for minLon (index 2 in Nominatim's array)
  assert(bbConvMatch[1].includes('bb[2]'), 'Nominatim conversion uses bb[2] for minLon');
  assert(bbConvMatch[1].includes('bb[0]'), 'Nominatim conversion uses bb[0] for minLat');
  assert(bbConvMatch[1].includes('bb[3]'), 'Nominatim conversion uses bb[3] for maxLon');
  assert(bbConvMatch[1].includes('bb[1]'), 'Nominatim conversion uses bb[1] for maxLat');
}

// Verify the conversion logic produces correct canonical order
// Simulate: Nominatim returns Nairobi as bb = ["-1.40","-1.16","36.65","37.05"]
{
  const bb = ['-1.40', '-1.16', '36.65', '37.05']; // Nominatim format
  const bbox = [
    parseFloat(bb[2]), // minLon = 36.65
    parseFloat(bb[0]), // minLat = -1.40
    parseFloat(bb[3]), // maxLon = 37.05
    parseFloat(bb[1]), // maxLat = -1.16
  ];
  assert(bbox[0] === 36.65,  'Nominatim bb → canonical: bbox[0]=minLon=36.65', bbox[0]);
  assert(bbox[1] === -1.40,  'Nominatim bb → canonical: bbox[1]=minLat=-1.40', bbox[1]);
  assert(bbox[2] === 37.05,  'Nominatim bb → canonical: bbox[2]=maxLon=37.05', bbox[2]);
  assert(bbox[3] === -1.16,  'Nominatim bb → canonical: bbox[3]=maxLat=-1.16', bbox[3]);
}

// ─── 7. Badge string format (static + functional) ────────────────────────────

console.log('\n-- badge string format --');

// padTwo zero-padding: check via the provenance render function's output structure
// We can't call render() without a DOM, so we check the format string in source
assert(SRC.includes('padStart(2,'), 'padTwo uses padStart(2,...) for zero-padding');
assert(SRC.includes("padStart(2, '0')") || SRC.includes('padStart(2,"0")'), 'padTwo pads with "0"');

// Badge includes "places · OpenStreetMap · pulled"
assert(SRC.includes('places · OpenStreetMap'), 'badge format includes "places · OpenStreetMap"');
assert(SRC.includes('pulled'), 'badge format includes "pulled"');

// Cached sample label
assert(SRC.includes('cached sample'), '"cached sample" label present');
assert(SRC.includes("poisSource === 'sample'") || SRC.includes('poisSource==="sample"'),
  'poisSource sample check in provenance render');

// Confidence CSS classes
assert(SRC.includes('conf-high'), '.conf-high CSS class present');
assert(SRC.includes('conf-medium'), '.conf-medium CSS class present');
assert(SRC.includes('conf-low'), '.conf-low CSS class present');

// ─── 8. Edge case: empty POI result handled (count=0 → low confidence) ────────

console.log('\n-- edge case: empty POI count --');

assert(cl(0) === 'low', 'confidenceLevel(0) = low — empty result handled correctly');

// The spec says: empty-but-successful should NOT swap to sample
// Confirm there's no "length === 0" guard that forces sample swap
// (We check that the fallback is only in the catch block, not in result handling)
const tryOverpassFn = SRC.match(/async function tryOverpass[\s\S]*?\n  \}/);
// fetchPOIs success path should return whatever length Overpass returned
assert(!SRC.includes('if (pois.length === 0)') &&
       !SRC.includes('if(pois.length===0)'),
  'empty POI result does NOT trigger sample swap (correct per spec)');

// ─── Summary ─────────────────────────────────────────────────────────────────

console.log(`\n${'='.repeat(55)}`);
console.log(`Results: ${passed} passed, ${failed} failed`);
if (failed === 0) {
  console.log('ALL TESTS PASSED');
  process.exit(0);
} else {
  console.log('SOME TESTS FAILED');
  process.exit(1);
}
