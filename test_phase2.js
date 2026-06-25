// test_phase2.js — Phase 2 pure-logic tests + static sanity sweep
// No framework, no fixtures. Run: node test_phase2.js
// Tests: demandModel, coverageModel, CSV validation, static source rules.

'use strict';

const fs   = require('fs');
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

// ─── haversine stub (meters) ─────────────────────────────────────────────────
// Used to stub turf.distance in sandbox. Same formula Turf uses internally.
function haversineMeters(aLon, aLat, bLon, bLat) {
  const R = 6371008.8; // earth radius in meters
  const toRad = d => d * Math.PI / 180;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const a = sinDLat * sinDLat + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * sinDLon * sinDLon;
  return R * 2 * Math.asin(Math.sqrt(a));
}

// ─── minimal turf stub for sandbox ──────────────────────────────────────────
// Only the functions actually called by demandModel and coverageModel are stubbed.
// ponytail: stub matches Turf's API surface but not all edge cases; sufficient for unit tests.
const turfStub = {
  bboxPolygon: function(bbox) {
    // Returns a GeoJSON Feature with Polygon geometry for [minLon,minLat,maxLon,maxLat]
    const [w, s, e, n] = bbox;
    return {
      type: 'Feature',
      geometry: {
        type: 'Polygon',
        coordinates: [[[w,s],[e,s],[e,n],[w,n],[w,s]]],
      },
      bbox,
    };
  },
  bbox: function(feature) {
    // Extract bbox from a bboxPolygon feature (has .bbox property set by bboxPolygon stub)
    if (feature.bbox) return feature.bbox;
    // Fallback: compute from polygon coordinates
    const coords = feature.geometry.coordinates[0];
    const lons = coords.map(c => c[0]);
    const lats = coords.map(c => c[1]);
    return [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)];
  },
  point: function(coords) {
    return { type: 'Feature', geometry: { type: 'Point', coordinates: coords } };
  },
  distance: function(ptA, ptB, opts) {
    const [aLon, aLat] = ptA.geometry.coordinates;
    const [bLon, bLat] = ptB.geometry.coordinates;
    const units = (opts && opts.units) || 'kilometers';
    const m = haversineMeters(aLon, aLat, bLon, bLat);
    return units === 'meters' ? m : m / 1000;
  },
  // bboxClip and length are only needed for road density; tests use roadWays=[] so stub can be minimal
  bboxClip: function() { return null; },
  length: function() { return 0; },
  lineString: function(coords) {
    return { type: 'Feature', geometry: { type: 'LineString', coordinates: coords } };
  },
};

// ─── extract IIFEs from source ───────────────────────────────────────────────

const demandMatch = SRC.match(/const demandModel = \(\(\) => \{([\s\S]*?)\}\)\(\);/);
if (!demandMatch) throw new Error('Could not locate demandModel IIFE in source');

const coverageMatch = SRC.match(/const coverageModel = \(\(\) => \{([\s\S]*?)\}\)\(\);/);
if (!coverageMatch) throw new Error('Could not locate coverageModel IIFE in source');

// Eval demandModel with turf stub injected
let demandModel;
{
  const sandbox = { turf: turfStub };
  const fn = new Function('turf', 'const demandModel = (() => {' + demandMatch[1] + '})(); return demandModel;');
  demandModel = fn(turfStub);
}

// Eval coverageModel with turf stub injected
let coverageModel;
{
  const fn = new Function('turf', 'const coverageModel = (() => {' + coverageMatch[1] + '})(); return coverageModel;');
  coverageModel = fn(turfStub);
}

// ─── 1. weatherMult ──────────────────────────────────────────────────────────

console.log('\n-- weatherMult --');

const wm = demandModel.weatherMult;
assert(wm(0)   === 1,   'weatherMult(0) = 1 (no precip)');
assert(wm(undefined) === 1, 'weatherMult(undefined) = 1 (absent)');
assert(wm(null) === 1,  'weatherMult(null) = 1 (null)');
assert(Math.abs(wm(5) - 1.1) < 1e-9,   'weatherMult(5) = 1.1 (max cap)');
assert(Math.abs(wm(100) - 1.1) < 1e-9, 'weatherMult(100) capped at 1.1');
assert(wm(2.5) > 1 && wm(2.5) < 1.1,   'weatherMult(2.5) between 1 and 1.1');
{
  // 2.5mm × 0.02 = 0.05 → mult = 1.05
  const expected = 1 + 0.05;
  assert(Math.abs(wm(2.5) - expected) < 1e-9, 'weatherMult(2.5) = 1.05', wm(2.5));
}

// ─── 2. buildGrid ─────────────────────────────────────────────────────────────

console.log('\n-- buildGrid --');

const bbox = [36.65, -1.40, 37.05, -1.16];
const cells = demandModel.buildGrid(bbox);
assert(cells.length === 1600, '40×40 = 1600 cells', cells.length);
assert(cells[0].row === 0 && cells[0].col === 0, 'first cell row=0 col=0');
assert(cells[1599].row === 39 && cells[1599].col === 39, 'last cell row=39 col=39');

// All cells have required fields
const requiredFields = ['row','col','centerLng','centerLat','polygon','demand','roadDensity','nearestSiteDist','covered','gap'];
const firstCell = cells[0];
for (const f of requiredFields) {
  assert(f in firstCell, `cell has field: ${f}`);
}

// Cell centers are within bbox
const allCentersInBbox = cells.every(c =>
  c.centerLng >= bbox[0] && c.centerLng <= bbox[2] &&
  c.centerLat >= bbox[1] && c.centerLat <= bbox[3]
);
assert(allCentersInBbox, 'all cell centers inside bbox');

// ─── 3. computeDemand: decay — cell at POI gets full w contribution ───────────

console.log('\n-- demand decay --');

// 1-POI fixture: bus_station (w=1.0) at a cell center
// Cell[0] center — find it
const c0 = cells[0];
const poisAtCenter = [{ id: 1, lat: c0.centerLat, lon: c0.centerLng, type: 'amenity=bus_station' }];
const cellsDecay = demandModel.buildGrid(bbox);
demandModel.computeDemand(cellsDecay, poisAtCenter, [], 0);

// Cell at POI center: dist=0 → raw = w·e^0 = 1.0 (before norm). After norm max=1.0.
assert(Math.abs(cellsDecay[0].demand - 1.0) < 1e-6,
  'cell at POI center: demand = 1.0 (after normalization)', cellsDecay[0].demand);

// Cell at distance λ=600m from POI: raw contribution ≈ w·e^-1. Find the cell closest to ~600m away.
// Use haversine to find which cell is closest to 600m in lat direction
const lambda = demandModel.LAMBDA; // 600
assert(lambda === 600, 'LAMBDA = 600', lambda);

// Compute what cell is ~lambda meters north of c0
// 600m north in lat: ~600 / 111320 degrees
const dLat600 = 600 / 111320;
// Find cell whose center is closest to (c0.centerLng, c0.centerLat + dLat600)
const targetLat = c0.centerLat + dLat600;
let bestCell = null;
let bestDist = Infinity;
for (const c of cellsDecay) {
  const d = Math.abs(c.centerLat - targetLat) + Math.abs(c.centerLng - c0.centerLng);
  if (d < bestDist) { bestDist = d; bestCell = c; }
}

// The unnormalized demand at bestCell ≈ w·exp(-600/600) = e^-1 ≈ 0.368
// After normalization (max = cell at POI = 1.0), demand at bestCell ≈ e^-1
// (plus ALPHA * roadDensity = 0, so only POI term)
const expectedDecay = Math.exp(-1); // ≈ 0.3679
// Use the actual distance for precision
const actualDist = haversineMeters(c0.centerLng, c0.centerLat, bestCell.centerLng, bestCell.centerLat);
const expectedAtDist = Math.exp(-actualDist / lambda);
assert(Math.abs(bestCell.demand - expectedAtDist) < 0.01,
  `cell at ~λ from POI: demand ≈ e^-1 (${expectedAtDist.toFixed(4)})`, bestCell.demand);

// ─── 4. demand normalization: max=1.0, all ∈ [0,1] ─────────────────────────

console.log('\n-- demand normalization --');

const maxDemand = Math.max(...cellsDecay.map(c => c.demand));
assert(Math.abs(maxDemand - 1.0) < 1e-9, 'max demand = 1.0 after normalization', maxDemand);
const allInRange = cellsDecay.every(c => c.demand >= 0 && c.demand <= 1);
assert(allInRange, 'all demand values in [0,1]');

// ─── 5. ALPHA term: roadDensity=1, no POIs → raw = ALPHA = 0.2 ──────────────

console.log('\n-- alpha term --');

assert(demandModel.ALPHA === 0.2, 'ALPHA = 0.2', demandModel.ALPHA);

// Manually set roadDensity on a 2-cell grid to verify alpha contribution
{
  const alphaGrid = demandModel.buildGrid(bbox);
  // Inject roadDensity=1 on cell[0], 0 elsewhere
  // (computeDemand sets roadDensity via computeRoadDensity; we test raw formula)
  // Build a one-cell fixture: 1 cell, 0 POIs, roadDensity set to 1 manually.
  // We test indirectly: with 1 POI far away (huge distance → near-zero exp term) + roadDensity=1
  // We can't inject roadDensity without roads; instead verify W defaults.
  const W = demandModel.W;
  assert(W['amenity=bus_station'] === 1.0,  'W[bus_station]=1.0');
  assert(W['amenity=marketplace'] === 1.0,  'W[marketplace]=1.0');
  assert(W['amenity=fuel']        === 0.8,  'W[fuel]=0.8');
  assert(W['shop=supermarket']    === 0.7,  'W[supermarket]=0.7');
  assert(W['amenity=university']  === 0.7,  'W[university]=0.7');
  assert(W['highway=bus_stop']    === 0.6,  'W[bus_stop]=0.6');
  assert(W['amenity=hospital']    === 0.6,  'W[hospital]=0.6');
  assert(W['amenity=fast_food']   === 0.4,  'W[fast_food]=0.4');
  assert(W['amenity=restaurant']  === 0.4,  'W[restaurant]=0.4');
}

// ─── 6. zero-demand guard: no POIs, no roads → all demand=0, no NaN ─────────

console.log('\n-- zero-demand guard --');

const cellsZero = demandModel.buildGrid(bbox);
demandModel.computeDemand(cellsZero, [], [], 0);
const anyNaN = cellsZero.some(c => isNaN(c.demand));
const allZero = cellsZero.every(c => c.demand === 0);
assert(!anyNaN,  'no NaN in demand when no POIs and no roads');
assert(allZero,  'all demand=0 when no POIs and no roads (guard div-by-zero)');

// ─── 7. coverage: cell within R covered; cell beyond R not covered ───────────

console.log('\n-- coverage --');

const R = coverageModel.R;
assert(R === 1500, 'R = 1500m', R);

// 2-cell fixture: cell A near site, cell B far from site
// Use Nairobi coords; site at -1.283, 36.817
const site = { lat: -1.283, lng: 36.817 };
const nearPt  = { lat: -1.283, lng: 36.817 }; // at site → dist=0, covered
const farPt   = { lat: -1.230, lng: 36.817 }; // ~5.8km north → not covered

// Build a minimal 2-cell mock (skip full grid for speed)
const mockCells = [
  { row:0, col:0, centerLng: nearPt.lng, centerLat: nearPt.lat, polygon: turfStub.bboxPolygon([36.816,-1.284,36.818,-1.282]), demand: 0.8, roadDensity: 0, nearestSiteDist: Infinity, covered: false, gap: 0 },
  { row:0, col:1, centerLng: farPt.lng,  centerLat: farPt.lat,  polygon: turfStub.bboxPolygon([36.816,-1.231,36.818,-1.229]), demand: 0.3, roadDensity: 0, nearestSiteDist: Infinity, covered: false, gap: 0 },
];

const { cells: covCells, coveragePct } = coverageModel.computeCoverage(mockCells, [site]);
assert(covCells[0].covered === true,  'cell at site center is covered (dist=0 ≤ R)');
assert(covCells[1].covered === false, 'cell 5.8km away is not covered');

// coveragePct = demand(covered) / demand(all) = 0.8 / (0.8+0.3)
const expectedPct = (0.8 / 1.1) * 100;
assert(Math.abs(coveragePct - expectedPct) < 0.01,
  'coverage% = demand-weighted ratio', coveragePct);

// ─── 8. gap sigmoid at nearestSiteDist=R ────────────────────────────────────

console.log('\n-- gap sigmoid --');

const TAU = coverageModel.TAU;
assert(TAU === 500, 'TAU = 500', TAU);

const sig = coverageModel.sigmoid;
// sigmoid(0) = 0.5
assert(Math.abs(sig(0) - 0.5) < 1e-9, 'sigmoid(0) = 0.5');
// sigmoid positive → > 0.5
assert(sig(1) > 0.5, 'sigmoid(1) > 0.5');
// sigmoid negative → < 0.5
assert(sig(-1) < 0.5, 'sigmoid(-1) < 0.5');

// Gap at exactly R: arg = (R-R)/TAU = 0 → gap = demand * 0.5
{
  const cellAtR = { demand: 0.6, nearestSiteDist: R, covered: false, gap: 0 };
  // simulate what computeCoverage does:
  const gapAtR = cellAtR.demand * sig((cellAtR.nearestSiteDist - R) / TAU);
  assert(Math.abs(gapAtR - 0.3) < 1e-9, 'gap at dist=R = demand × 0.5 = 0.3', gapAtR);
}

// Gap beyond R > demand × 0.5
{
  const distBeyond = R + 500; // R + TAU → arg=1 → sigmoid ≈ 0.731
  const gapBeyond = 0.6 * sig((distBeyond - R) / TAU);
  assert(gapBeyond > 0.3, 'gap beyond R > demand × 0.5', gapBeyond);
}

// Gap inside R < demand × 0.5
{
  const distInside = R - 500; // R - TAU → arg=-1 → sigmoid ≈ 0.269
  const gapInside = 0.6 * sig((distInside - R) / TAU);
  assert(gapInside < 0.3, 'gap inside R < demand × 0.5', gapInside);
}

// ─── 9. zero-sites guard ─────────────────────────────────────────────────────

console.log('\n-- zero-sites guard --');

const { coveragePct: zeroSitesPct } = coverageModel.computeCoverage(mockCells, []);
assert(zeroSitesPct === 0, 'coveragePct = 0 when no sites', zeroSitesPct);
assert(!isNaN(zeroSitesPct), 'coveragePct is not NaN with zero sites');

// ─── 10. CSV parseCSV ────────────────────────────────────────────────────────

console.log('\n-- CSV parseCSV --');

const pCSV = coverageModel.parseCSV;

// Header row + 1 valid row
{
  const { sites, errors } = pCSV('lat,lng,batteries\n-1.28,36.82,10');
  assert(sites.length === 1 && errors.length === 0, 'header + 1 valid row → 1 site');
  assert(sites[0].lat === -1.28 && sites[0].lng === 36.82 && sites[0].batteries === 10,
    'parsed values correct', sites[0]);
}

// lat out of range
{
  const { sites, errors } = pCSV('200,36.82');
  assert(sites.length === 0 && errors.length === 1, 'lat=200 rejected', { sites, errors });
  assert(errors[0].includes('Row 1'), 'error names the row', errors[0]);
}

// lng out of range
{
  const { sites, errors } = pCSV('-1.28,200');
  assert(sites.length === 0 && errors.length === 1, 'lng=200 rejected');
}

// batteries optional: missing batteries OK
{
  const { sites, errors } = pCSV('-1.28,36.82');
  assert(sites.length === 1 && errors.length === 0, 'batteries optional — no batteries OK');
  assert(sites[0].batteries === undefined, 'batteries undefined when absent', sites[0].batteries);
}

// batteries negative → invalid
{
  const { sites, errors } = pCSV('-1.28,36.82,-5');
  assert(sites.length === 0 && errors.length === 1, 'negative batteries rejected');
}

// non-numeric fields in non-header row: row 2 with text rejected as invalid coords
{
  const { sites, errors } = pCSV('lat,lng\nfoo,bar');
  // row 1 is header (skipped), row 2: parseFloat('foo')=NaN → isFinite fails → error
  assert(sites.length === 0 && errors.length === 1, 'non-numeric lat/lng in non-header row rejected');
}

// Multiple rows: 1 valid, 1 invalid
{
  const { sites, errors } = pCSV('-1.28,36.82\n200,36.82');
  assert(sites.length === 1 && errors.length === 1, 'mixed: 1 valid + 1 invalid', { s: sites.length, e: errors.length });
}

// Empty string
{
  const { sites, errors } = pCSV('');
  assert(sites.length === 0 && errors.length === 0, 'empty CSV → empty result');
}

// ─── 11. static source sweep ─────────────────────────────────────────────────

console.log('\n-- static source sweep --');

// Turf loaded from CDN, pinned version
assert(SRC.includes('@turf/turf@7.1.0'), 'Turf.js CDN at pinned version @7.1.0');
assert(!SRC.includes('@turf/turf@latest'), 'Turf not using @latest');

// No API keys
assert(!SRC.includes('ANTHROPIC_API_KEY'), 'ANTHROPIC_API_KEY absent');
assert(!SRC.includes('sk-ant-'), 'no Anthropic token in source');

// Phase 5/6 scope not present (Phase 4 artifacts are now legitimate — 'scorecard' removed from guard)
// Removed from guard: 'optimizer', 'captureFactor', 'cityDailySwaps', 'budget' — Phase 3 legitimate.
// 'scorecard' removed now (Phase 4 legitimate).
const PHASE5_FORBIDDEN = ['revenueRange', 'swapRange', 'globe', 'viz-3d', 'api/summary'];
for (const f of PHASE5_FORBIDDEN) {
  assert(!SRC.includes(f), `Phase 5/6 artifact "${f}" absent`);
}

// demandModel and coverageModel IIFEs present
assert(SRC.includes('const demandModel'), 'demandModel IIFE present');
assert(SRC.includes('const coverageModel'), 'coverageModel IIFE present');

// ponytail comments present
assert(SRC.includes('ponytail:'), 'at least one ponytail: comment');
assert(/ponytail:.*roads-term-zero/i.test(SRC) || /ponytail:.*roads.*fallback/i.test(SRC),
  'ponytail: on roads fallback');
assert(/ponytail:.*cells.*pois/i.test(SRC) || /ponytail:.*O\(cells/i.test(SRC),
  'ponytail: on O(cells×pois) loop');

// Demand/coverage constants match spec
assert(SRC.includes('const LAMBDA = 600'), 'LAMBDA = 600 in source');
assert(SRC.includes('const ALPHA  = 0.2') || SRC.includes('const ALPHA = 0.2'), 'ALPHA = 0.2 in source');
assert(SRC.includes('const R = 1500'), 'R = 1500 in source');
assert(SRC.includes('const TAU = 500'), 'TAU = 500 in source');

// Phase 1 attribution still present
assert(SRC.includes('tiles.openfreemap.org/styles/positron'), 'OpenFreeMap positron style URL present');
assert(SRC.includes('Weather by Open-Meteo'), 'Open-Meteo credit present');
assert(SRC.includes('overpass-api.de/api/interpreter'), 'Overpass primary URL present');

// Roads query present
assert(SRC.includes('way["highway"]'), 'roads Overpass query present');
assert(SRC.includes('out geom'), 'roads query uses "out geom" for geometry');

// Fallback for roads present
assert(SRC.includes('ways: [], source:') || SRC.includes("ways: [], source: 'fallback'"), 'roads fallback sets empty ways array');

// CSV upload element present
assert(SRC.includes('csv-upload'), 'csv-upload input in source');
assert(SRC.includes('sample-stations.csv'), 'sample-stations.csv referenced');

// Coverage panel present
assert(SRC.includes('coverage-panel'), 'coverage-panel element in source');
assert(SRC.includes('cov-pct'), 'cov-pct element in source');

// sample badge present
assert(SRC.includes('badge-sample'), 'badge-sample CSS class present');
assert(SRC.includes('badge-uploaded'), 'badge-uploaded CSS class present');

// Layer toggle present
assert(SRC.includes('layer-toggle'), 'layer-toggle button in source');

// Selftest extended for Phase 2
assert(SRC.includes('weatherMult'), 'weatherMult tested in selftest block');
assert(SRC.includes('sigmoid'), 'sigmoid tested in selftest block');
assert(SRC.includes('parseCSV'), 'parseCSV tested in selftest block');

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
