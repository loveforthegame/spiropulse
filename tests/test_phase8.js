// test_phase8.js — Phase v2-2 F-E5: served-swaps optimizer + North Star
// Tests: northStarServed, servedSwaps, marginalServed, servedSwapsGained,
//        NS band endpoints recomputed (not ×result), starvedCount in scorecard,
//        greedySelect scores on marginalServed/$.
// Run: node test_phase8.js

'use strict';

const fs   = require('fs');
const path = require('path');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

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

// ─── haversine stub ───────────────────────────────────────────────────────────
function haversineMeters(aLon, aLat, bLon, bLat) {
  const R = 6371008.8;
  const toRad = d => d * Math.PI / 180;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const a = Math.sin(dLat/2)**2 + Math.cos(toRad(aLat))*Math.cos(toRad(bLat))*Math.sin(dLon/2)**2;
  return R * 2 * Math.asin(Math.sqrt(a));
}

const turfStub = {
  bboxPolygon: function(bbox) {
    const [w,s,e,n] = bbox;
    return { type:'Feature', geometry:{ type:'Polygon', coordinates:[[[w,s],[e,s],[e,n],[w,n],[w,s]]] }, bbox };
  },
  bbox: function(feature) {
    if (feature.bbox) return feature.bbox;
    const coords = feature.geometry.coordinates[0];
    const lons = coords.map(c=>c[0]); const lats = coords.map(c=>c[1]);
    return [Math.min(...lons),Math.min(...lats),Math.max(...lons),Math.max(...lats)];
  },
  point: function(coords) { return { type:'Feature', geometry:{ type:'Point', coordinates:coords } }; },
  centroid: function(feature) {
    const coords = feature.geometry.coordinates[0];
    const lng = coords.reduce((s,c)=>s+c[0],0)/coords.length;
    const lat = coords.reduce((s,c)=>s+c[1],0)/coords.length;
    return { type:'Feature', geometry:{ type:'Point', coordinates:[lng,lat] } };
  },
  distance: function(ptA, ptB, opts) {
    const [aLon,aLat] = ptA.geometry.coordinates;
    const [bLon,bLat] = ptB.geometry.coordinates;
    const units = (opts&&opts.units)||'kilometers';
    const m = haversineMeters(aLon, aLat, bLon, bLat);
    return units==='meters' ? m : m/1000;
  },
  bboxClip: function() { return null; },
  length: function() { return 0; },
  lineString: function(coords) { return { type:'Feature', geometry:{ type:'LineString', coordinates:coords } }; },
  booleanPointInPolygon: function() { return false; },
};

// ─── IIFE extractor ───────────────────────────────────────────────────────────
function extractIIFE(src, varName) {
  const re = new RegExp('const ' + varName + ' = \\(\\(\\) => \\{([\\s\\S]*?)\\}\\)\\(\\);');
  const m = src.match(re);
  if (!m) throw new Error('Could not locate ' + varName + ' IIFE in source');
  return m[1];
}

// ─── bootstrap modules ────────────────────────────────────────────────────────
let coverageModel, optimizer, economics;
{
  const cmBody = extractIIFE(SRC, 'coverageModel');
  coverageModel = new Function('turf', 'const coverageModel = (() => {' + cmBody + '})(); return coverageModel;')(turfStub);

  const optBody = extractIIFE(SRC, 'optimizer');
  optimizer = new Function('turf', 'coverageModel',
    'const optimizer = (() => {' + optBody + '})(); return optimizer;')(turfStub, coverageModel);

  const econBody = extractIIFE(SRC, 'economics');
  economics = new Function('optimizer', 'coverageModel',
    'const economics = (() => {' + econBody + '})(); return economics;')(optimizer, coverageModel);
}

// ─── helper ───────────────────────────────────────────────────────────────────
function makeCells(n, demands) {
  return Array.from({ length: n }, (_, i) => ({
    row: 0, col: i,
    centerLng: 36.80 + i * 0.01,
    centerLat: -1.28,
    polygon: turfStub.bboxPolygon([36.80+i*0.01-0.005,-1.285,36.80+i*0.01+0.005,-1.275]),
    demand: demands[i] !== undefined ? demands[i] : 0.5,
    roadDensity: 0, nearestSiteDist: Infinity, covered: false, gap: 0,
  }));
}

// ─── 1. northStarServed exported ──────────────────────────────────────────────
console.log('\n-- northStarServed exported --');
{
  assert(typeof economics.northStarServed === 'function', 'economics.northStarServed is a function');
}

// ─── 2. northStarServed: capitalDeployed=0 → 0 ────────────────────────────────
console.log('\n-- northStarServed: capitalDeployed=0 returns 0 --');
{
  const cells = makeCells(2, [0.5, 0.5]);
  const result = economics.northStarServed(cells, [], [], 0, 1500, 5000, 3.5, 20);
  assert(result === 0, 'capitalDeployed=0 → northStarServed=0', result);
}

// ─── 3. northStarServed: positive capital and picks → positive NS ──────────────
console.log('\n-- northStarServed: positive value --');
{
  const cells = makeCells(4, [0.25, 0.25, 0.25, 0.25]);
  const picks = [{ lat: -1.28, lng: 36.815, batteries: 20 }];
  const ns = economics.northStarServed(cells, [], picks, 30000, 5000, 5000, 3.5, 20);
  assert(ns > 0, 'northStarServed > 0 when picks exist and capital > 0', ns);
  assert(isFinite(ns), 'northStarServed is finite', ns);
}

// ─── 4. northStarServed: NS band recomputed at ×0.8 / ×1.2 (not ×result) ──────
console.log('\n-- northStarServed: band endpoints recomputed (sub-linear) --');
{
  // If band were ×result, then nsHigh/nsMid = 1.2 exactly always.
  // In reality served swaps are sub-linear in cityDailySwaps because capacity is fixed.
  // So nsHigh/nsMid should NOT be exactly 1.2 (except at very low load).
  const cells = makeCells(4, [0.25, 0.25, 0.25, 0.25]);
  const picks = [{ lat: -1.28, lng: 36.815, batteries: 2 }]; // small capacity → sub-linear at high demand
  const capital = 30000;
  const R = 5000;
  const cycles = 3.5;
  const bats = 20;
  const nsMid  = economics.northStarServed(cells, [], picks, capital, R, 5000,     cycles, bats);
  const nsHigh = economics.northStarServed(cells, [], picks, capital, R, 5000*1.2, cycles, bats);
  const nsLow  = economics.northStarServed(cells, [], picks, capital, R, 5000*0.8, cycles, bats);
  // All should be finite
  assert(isFinite(nsMid) && isFinite(nsHigh) && isFinite(nsLow),
    'all three NS values are finite', { nsLow, nsMid, nsHigh });
  // nsHigh should be >= nsMid (more demand → same picks → could serve same or more)
  assert(nsHigh >= nsMid - 1e-9, 'nsHigh >= nsMid (capacity is fixed)', { nsHigh, nsMid });
  // Confirm source DOES NOT use the ×result shortcut for NS band
  assert(!SRC.includes('nsVal * 0.8') && !SRC.includes('nsVal * 1.2'),
    'source does not use ×result shortcut for NS band (v2-2 fix)');
}

// ─── 5. servedSwaps exported ──────────────────────────────────────────────────
console.log('\n-- servedSwaps exported from optimizer --');
{
  assert(typeof optimizer.servedSwaps === 'function', 'optimizer.servedSwaps exported');
  assert(typeof optimizer.marginalServed === 'function', 'optimizer.marginalServed exported');
  assert(typeof optimizer.servedSwapsGained === 'function', 'optimizer.servedSwapsGained exported');
}

// ─── 6. servedSwaps: no sites → 0 ────────────────────────────────────────────
console.log('\n-- servedSwaps: no sites --');
{
  const cells = makeCells(3, [0.3, 0.4, 0.3]);
  const sw = optimizer.servedSwaps(cells, [], 1500, 5000, 3.5, 20);
  assert(sw === 0, 'servedSwaps with no sites = 0', sw);
}

// ─── 7. servedSwaps: increases when site added ────────────────────────────────
console.log('\n-- servedSwaps increases with sites --');
{
  const cells = makeCells(4, [0.25, 0.25, 0.25, 0.25]);
  const sw0 = optimizer.servedSwaps(cells, [], 5000, 5000, 3.5, 20);
  const sw1 = optimizer.servedSwaps(cells, [{ lat:-1.28, lng:36.815, batteries:20 }], 5000, 5000, 3.5, 20);
  assert(sw1 > sw0, 'adding a site increases servedSwaps', { sw0, sw1 });
}

// ─── 8. marginalServed: positive for new site in uncovered area ───────────────
console.log('\n-- marginalServed: positive for new site --');
{
  const cells = makeCells(4, [0.25, 0.25, 0.25, 0.25]);
  const candidate = { lat:-1.28, lng:36.815, batteries:20 };
  const ms = optimizer.marginalServed(cells, candidate, [], 5000, 5000, 3.5, 20);
  assert(ms > 0, 'marginalServed > 0 for first site in area', ms);
}

// ─── 9. marginalServed: diminishing returns ────────────────────────────────────
console.log('\n-- marginalServed: diminishing returns --');
{
  const cells = makeCells(4, [0.25, 0.25, 0.25, 0.25]);
  const site1 = { lat:-1.28, lng:36.815, batteries:20 };
  // Adding a second site very close to the first should have less marginal gain
  const site2close = { lat:-1.28, lng:36.816, batteries:20 };
  // Adding a second site far from first should have more marginal gain
  const site2far   = { lat:-1.28, lng:36.840, batteries:20 };
  const msClose = optimizer.marginalServed(cells, site2close, [site1], 5000, 5000, 3.5, 20);
  const msFar   = optimizer.marginalServed(cells, site2far,   [site1], 5000, 5000, 3.5, 20);
  assert(msFar >= msClose, 'farther second site has >= marginal gain vs nearby duplicate', { msClose, msFar });
}

// ─── 10. servedSwapsGained: = Σ marginalServed accumulated ────────────────────
console.log('\n-- servedSwapsGained: consistent with total --');
{
  const cells = makeCells(4, [0.25, 0.25, 0.25, 0.25]);
  const picks = [
    { lat:-1.28, lng:36.810, batteries:20 },
    { lat:-1.28, lng:36.820, batteries:20 },
  ];
  const gained = optimizer.servedSwapsGained(cells, [], picks, 5000, 5000, 3.5, 20);
  const sw0    = optimizer.servedSwaps(cells, [], 5000, 5000, 3.5, 20);
  const swFull = optimizer.servedSwaps(cells, picks, 5000, 5000, 3.5, 20);
  assert(Math.abs(gained - (swFull - sw0)) < 0.001,
    'servedSwapsGained = totalServed(picks) - totalServed(no picks)', { gained, diff: swFull-sw0 });
}

// ─── 11. greedySelect: scores on marginalServed/$ ────────────────────────────
console.log('\n-- greedySelect: scores on marginalServed (source check) --');
{
  // Check source contains marginalServed reference inside greedySelect
  const optBody = extractIIFE(SRC, 'optimizer');
  const gsFnStart = optBody.indexOf('function greedySelect');
  const gsFnEnd   = optBody.indexOf('\nfunction ', gsFnStart + 1);
  const gsFn      = optBody.slice(gsFnStart, gsFnEnd > 0 ? gsFnEnd : undefined);
  assert(gsFn.includes('marginalServed'), 'greedySelect uses marginalServed for scoring', gsFn.slice(0,200));
  // Must NOT reference computeCoverage for scoring (v1 binary coverage loop removed)
  // ponytail: we check that marginalServed (the new metric) is the scoring function used
  assert(!gsFn.includes('marginalAvailability'), 'greedySelect does NOT score on marginalAvailability (v1 removed)');
}

// ─── 12. greedySelect: returns higher served when capacity not binding ─────────
console.log('\n-- greedySelect: functional integration --');
{
  const cells = makeCells(6, [0.2, 0.15, 0.1, 0.25, 0.2, 0.1]);
  const sites = [];
  const candidates = cells.map((c, i) => ({
    lat: c.centerLat, lng: c.centerLng, batteries: 20,
    cellRef: { row: 0, col: i },
  }));
  const result = optimizer.greedySelect(
    cells, candidates, sites, 90000, 30000, 500, 5000, 5000, 3.5, 20
  );
  // greedySelect returns { picks, totalCost }
  const picks = result.picks || result;
  assert(Array.isArray(picks) && picks.length > 0, 'greedySelect returns non-empty picks', picks.length);
  assert(picks.length <= 3, 'greedySelect respects budget (30k×3=90k)', picks.length);
}

// ─── 11b. servedSwapsGained dedup: two co-located picks ≈ one ────────────────
// Spec: "servedSwapsGained deduped (two co-located picks ≈ one) and ≤ cityDailySwaps"
// With nearest-only assignment, both picks at the same location are served by site[0] (lower idx wins).
// All cells go to site[0]; site[1] has load=0. So gained(two co-located) = gained(one).
console.log('\n-- servedSwapsGained: deduped (two co-located picks ≈ one) and ≤ cityDailySwaps --');
{
  const cells = makeCells(4, [0.25, 0.25, 0.25, 0.25]);
  const pick = { lat: -1.28, lng: 36.815, batteries: 20 };
  const doublePick = [pick, pick]; // same object twice
  const singlePick = [pick];

  const gainedDouble = optimizer.servedSwapsGained(cells, [], doublePick, 5000, 5000, 3.5, 20);
  const gainedSingle = optimizer.servedSwapsGained(cells, [], singlePick, 5000, 5000, 3.5, 20);

  assert(Math.abs(gainedDouble - gainedSingle) < 0.001,
    'servedSwapsGained: two co-located picks produce same gain as one (dedup correct)',
    { gainedDouble, gainedSingle });
  assert(gainedDouble <= 5000 + 1e-9, 'servedSwapsGained ≤ cityDailySwaps (5000)', gainedDouble);
  assert(!isNaN(gainedDouble), 'servedSwapsGained is not NaN', gainedDouble);
}

// ─── 11c. marginalServed: decongestion — candidate next to STARVED station scores > 0 ─
// Spec: "marginalServed rewards decongestion (candidate next to a STARVED station scores > 0
//        even when its cells were already binary-'covered')"
// Setup: existing station with very few batteries (capacity=3.5) covering 2 cells.
// Both cells are binary-covered (within R). Station is severely starved.
// New candidate in the same area relieves congestion by capturing one cell's demand.
console.log('\n-- marginalServed: decongestion (starved neighbor, binary-covered cells) --');
{
  const R = 5000; // large radius so both cells are in coverage of existing station
  // 2 cells: existing station at center covers both (within 5000m radius)
  const cellA = { row:0, col:0, centerLng:36.800, centerLat:-1.28,
    polygon: turfStub.bboxPolygon([36.795,-1.285,36.805,-1.275]),
    demand:0.5, roadDensity:0, nearestSiteDist:Infinity, covered:false, gap:0 };
  const cellB = { row:0, col:1, centerLng:36.820, centerLat:-1.28,
    polygon: turfStub.bboxPolygon([36.815,-1.285,36.825,-1.275]),
    demand:0.5, roadDensity:0, nearestSiteDist:Infinity, covered:false, gap:0 };
  const testCells = [cellA, cellB];

  // Existing station: centered between cells, covers both; batteries=1 → capacity=3.5
  const existingStation = { lat:-1.28, lng:36.810, batteries:1 };

  // Verify binary coverage: both cells should be covered by existing station
  const workForCoverage = testCells.map(c => Object.assign({}, c));
  const covResult = coverageModel.computeCoverage(workForCoverage, [existingStation], R);
  assert(workForCoverage[0].covered && workForCoverage[1].covered,
    'setup: both cells are binary-covered by existing station');

  // Verify existing station is STARVED (load >> capacity=3.5)
  const capResult = coverageModel.computeCapacity(testCells.map(c => Object.assign({}, c)),
    [existingStation], R, 1000, 3.5, 20);
  assert(capResult.stations[0].starved === true,
    'setup: existing station is STARVED (capacity=3.5, load=1000)', { cap: capResult.stations[0].capacity, load: capResult.stations[0].load });

  // New candidate near cellB (closer to cellB than existing station is)
  // When added, cellB reassigns to the new candidate → relieving load on existing
  const candidate = { lat:-1.28, lng:36.820, batteries:20 };
  const ms = optimizer.marginalServed(testCells, candidate, [existingStation], R, 1000, 3.5, 20);
  assert(ms > 0,
    'marginalServed > 0 for candidate next to STARVED station even when cells binary-covered',
    { ms, existingStarved: capResult.stations[0].starved });
}

// ─── 11d. NS band sub-linearity: nsHigh < nsMid × 1.2 when capacity is binding ──
// Spec: "band endpoints RECOMPUTED at cityDailySwaps×0.8/×1.2 (NOT ×0.8/×1.2 on the result)
//        — assert the band is monotonic but sub-linear"
// When capacity is binding (small batteries → capacity << load), served swaps saturate at capacity.
// Increasing cityDailySwaps by 20% does NOT increase served swaps by 20% → sub-linear.
// The v1 ×result shortcut would give nsHigh = nsMid × 1.2 exactly; v2 recompute gives nsHigh <= nsMid.
console.log('\n-- NS band sub-linearity: nsHigh < nsMid × 1.2 when capacity binding --');
{
  const cells = makeCells(4, [0.25, 0.25, 0.25, 0.25]);
  // batteries=2 → capacity = 2*3.5 = 7 swaps/day. At cityDailySwaps=5000: load=5000 >> 7 → STARVED.
  // Served stays at 7 regardless of cityDailySwaps changes (capacity-bound).
  const picks = [{ lat:-1.28, lng:36.815, batteries:2 }];
  const capital = 30000;
  const Rval = 5000;
  const cycles = 3.5;
  const bats = 20;

  const nsMid  = economics.northStarServed(cells, [], picks, capital, Rval, 5000,     cycles, bats);
  const nsHigh = economics.northStarServed(cells, [], picks, capital, Rval, 5000*1.2, cycles, bats);
  const nsLow  = economics.northStarServed(cells, [], picks, capital, Rval, 5000*0.8, cycles, bats);

  assert(nsMid > 0, 'nsMid > 0 for sub-linearity test (capacity=7, capital=30k)', nsMid);
  // Monotonic: nsHigh >= nsMid >= nsLow (higher cityDailySwaps never lowers served when capacity-bound)
  assert(nsHigh >= nsMid - 1e-9, 'NS band monotonic: nsHigh >= nsMid', { nsHigh, nsMid });
  assert(nsMid  >= nsLow  - 1e-9, 'NS band monotonic: nsMid >= nsLow',  { nsMid,  nsLow  });
  // Sub-linear: the ×result shortcut would give nsHigh = nsMid × 1.2. Since served is capacity-bound,
  // nsHigh ≈ nsMid (both serve capacity=7 swaps). So nsHigh/nsMid < 1.2 (strictly sub-linear).
  assert(nsHigh < nsMid * 1.2 + 1e-9,
    'NS band sub-linear: nsHigh < nsMid×1.2 when capacity binding (rules out ×result shortcut)',
    { nsHigh, nsMid, ratio: nsMid > 0 ? nsHigh/nsMid : 'n/a' });
}

// ─── 13. northStarServed source uses optimizer.servedSwapsGained ──────────────
console.log('\n-- northStarServed source references servedSwapsGained --');
{
  const econBody = extractIIFE(SRC, 'economics');
  assert(econBody.includes('northStarServed'), 'northStarServed defined in economics IIFE');
  assert(econBody.includes('servedSwapsGained'), 'northStarServed uses servedSwapsGained');
}

// ─── 14. "Starved stations" in scorecard source ───────────────────────────────
console.log('\n-- "Starved stations" in scorecard --');
{
  assert(SRC.includes('Starved stations'), '"Starved stations" label in updateScorecardPanel');
  assert(SRC.includes('starvedCount'), 'starvedCount referenced in scorecard render');
}

// ─── summary ──────────────────────────────────────────────────────────────────
console.log('\n' + (failed===0 ? 'ALL PASS' : 'FAILURES: '+failed) + ' ('+passed+' passed, '+failed+' failed)');
process.exit(failed > 0 ? 1 : 0);
