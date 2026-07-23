// test_phase7.js — Phase v2-1 F-D3: capacity-aware coverage
// Tests: stationCapacity, computeCapacity math, STARVED case, per-cell servedSwaps,
//        sumDemand==0 path, default-batteries fallback, no NaN outputs.
// Run: node test_phase7.js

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

// ─── turf stub ───────────────────────────────────────────────────────────────
function haversineMeters(aLon, aLat, bLon, bLat) {
  const R = 6371008.8;
  const toRad = d => d * Math.PI / 180;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const a = sinDLat * sinDLat + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * sinDLon * sinDLon;
  return R * 2 * Math.asin(Math.sqrt(a));
}

const turfStub = {
  bboxPolygon: function(bbox) {
    const [w, s, e, n] = bbox;
    return { type: 'Feature', geometry: { type: 'Polygon', coordinates: [[[w,s],[e,s],[e,n],[w,n],[w,s]]] }, bbox };
  },
  bbox: function(feature) {
    if (feature.bbox) return feature.bbox;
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
  bboxClip: function() { return null; },
  length: function() { return 0; },
  lineString: function(coords) { return { type: 'Feature', geometry: { type: 'LineString', coordinates: coords } }; },
};

// ─── extract coverageModel ────────────────────────────────────────────────────
function extractIIFE(src, varName) {
  const re = new RegExp('const ' + varName + ' = \\(\\(\\) => \\{([\\s\\S]*?)\\}\\)\\(\\);');
  const m = src.match(re);
  if (!m) throw new Error('Could not locate ' + varName + ' IIFE in source');
  return m[1];
}

let coverageModel, demandModel;
{
  const cmBody = extractIIFE(SRC, 'coverageModel');
  coverageModel = new Function('turf', 'const coverageModel = (() => {' + cmBody + '})(); return coverageModel;')(turfStub);

  // demandModel extracted so section 14 can validate on the REAL Nairobi demand surface
  // (SAMPLE_POIS + 40×40 grid), matching dump.md's "default Nairobi load", not a uniform toy grid.
  const dmBody = extractIIFE(SRC, 'demandModel');
  demandModel = new Function('turf', 'const demandModel = (() => {' + dmBody + '})(); return demandModel;')(turfStub);
}

// SAMPLE_POIS: the bundled 110-POI realistic Nairobi fallback used for the real demand surface.
const SAMPLE_POIS = eval(SRC.match(/const SAMPLE_POIS = (\[[\s\S]*?\]);/)[1]);

// ─── helper: make a minimal cell grid ────────────────────────────────────────
// Returns N cells laid out east-west at a fixed latitude.
function makeCells(n, demandValues) {
  const cells = [];
  for (let i = 0; i < n; i++) {
    cells.push({
      row: 0, col: i,
      centerLng: 36.80 + i * 0.01,
      centerLat: -1.28,
      polygon: turfStub.bboxPolygon([36.80 + i * 0.01 - 0.005, -1.285, 36.80 + i * 0.01 + 0.005, -1.275]),
      demand: demandValues[i] !== undefined ? demandValues[i] : 0.5,
      roadDensity: 0, nearestSiteDist: Infinity, covered: false, gap: 0,
    });
  }
  return cells;
}

// ─── 1. stationCapacity: batteries * cycles ───────────────────────────────────
console.log('\n-- stationCapacity --');
{
  assert(coverageModel.stationCapacity({ batteries: 10 }, 20, 3.5) === 35, 'site.batteries=10 cycles=3.5 → 35');
  assert(coverageModel.stationCapacity({ batteries: 20 }, 20, 3.5) === 70, 'site.batteries=20 cycles=3.5 → 70');
  assert(coverageModel.stationCapacity({ batteries: 0  }, 20, 3.5) === 70, 'batteries=0 → fallback defaultBatteries=20 → 70');
  assert(coverageModel.stationCapacity({               }, 20, 3.5) === 70, 'batteries=undefined → fallback → 70');
  assert(coverageModel.stationCapacity({ batteries: -5 }, 20, 3.5) === 70, 'batteries=-5 (invalid) → fallback → 70');
  assert(coverageModel.stationCapacity({ batteries: 5  }, 20, 2)   === 10, 'batteries=5 cycles=2 → 10');
}

// ─── 2. computeCapacity: Σ absDemand == cityDailySwaps ────────────────────────
console.log('\n-- computeCapacity: Σ absDemand == cityDailySwaps --');
{
  const cells = makeCells(4, [0.25, 0.25, 0.25, 0.25]);
  const sites = [
    { lat: -1.28, lng: 36.80, batteries: 20 },
    { lat: -1.28, lng: 36.83, batteries: 20 },
  ];
  const r = coverageModel.computeCapacity(cells, sites, 2000, 5000, 3.5, 20);
  const sumAbsDemand = cells.reduce((s, c) => s + c.absDemand, 0);
  assert(Math.abs(sumAbsDemand - 5000) < 0.001, 'Σ absDemand == cityDailySwaps (5000)', sumAbsDemand);
  assert(r.totalAbsDemand === 5000, 'totalAbsDemand === cityDailySwaps', r.totalAbsDemand);
}

// ─── 3. computeCapacity: load = Σ assigned absDemand ─────────────────────────
console.log('\n-- computeCapacity: load = Σ assigned absDemand --');
{
  // 2 cells, 1 site in range, 1 cell out of range (> radiusM)
  const cells = [
    { row: 0, col: 0, centerLng: 36.800, centerLat: -1.28, polygon: turfStub.bboxPolygon([36.795,-1.285,36.805,-1.275]), demand: 1, roadDensity: 0, nearestSiteDist: Infinity, covered: false, gap: 0 },
    { row: 0, col: 1, centerLng: 36.820, centerLat: -1.28, polygon: turfStub.bboxPolygon([36.815,-1.285,36.825,-1.275]), demand: 1, roadDensity: 0, nearestSiteDist: Infinity, covered: false, gap: 0 },
  ];
  const sites = [{ lat: -1.28, lng: 36.800, batteries: 20 }]; // radius 500m → only cell0 in range
  const r = coverageModel.computeCapacity(cells, sites, 500, 1000, 3.5, 20);
  // cell0 absDemand = 500 (half of 1000), cell1 not in range → station load = 500
  assert(r.stations[0].load > 0, 'station load > 0 when cells assigned');
  assert(cells[0].assignedSite === 0, 'cell[0] assigned to station 0');
  // cell1 is ~2km away, outside 500m radius
  assert(cells[1].assignedSite === -1, 'cell[1] outside radiusM → not assigned');
  assert(cells[1].servedSwaps === 0, 'cell outside radius → servedSwaps = 0');
}

// ─── 4. computeCapacity: utilization = load/capacity ─────────────────────────
console.log('\n-- computeCapacity: utilization math --');
{
  const cells = makeCells(2, [0.5, 0.5]);
  // All demand within radius of one site → load = all demand
  const sites = [{ lat: -1.28, lng: 36.805, batteries: 10 }]; // capacity = 10 * 3.5 = 35
  const r = coverageModel.computeCapacity(cells, sites, 5000, 1000, 3.5, 20);
  const st = r.stations[0];
  const expectedCap = 10 * 3.5; // 35
  assert(Math.abs(st.capacity - expectedCap) < 0.001, 'capacity = batteries * cycles = 35', st.capacity);
  if (st.load > 0) {
    const expectedUtil = st.load / st.capacity;
    assert(Math.abs(st.utilization - expectedUtil) < 0.001, 'utilization = load/capacity', st.utilization);
  }
}

// ─── 5. computeCapacity: STARVED station (load > capacity) ────────────────────
console.log('\n-- computeCapacity: STARVED station --');
{
  // 10 cells all assigned to 1 station with only 2 batteries → capacity = 7 swaps/day
  // cityDailySwaps = 5000, sumDemand = 10 * 0.1 = 1 → each cell absDemand = 500
  // load = 5000 >> capacity = 2*3.5 = 7 → STARVED
  const cells = makeCells(10, Array(10).fill(0.1));
  const site = { lat: -1.28, lng: 36.845, batteries: 2 }; // only 2 batteries!
  const r = coverageModel.computeCapacity(cells, [site], 50000, 5000, 3.5, 20);
  const st = r.stations[0];
  assert(st.starved === true, 'station with load > capacity is STARVED', { load: st.load, cap: st.capacity });
  assert(r.starvedCount >= 1, 'starvedCount >= 1', r.starvedCount);
  // Per-cell servedSwaps must be < absDemand (capped by capacity/load ratio)
  const starvedCell = cells.find(c => c.assignedSite === 0 && c.absDemand > 0);
  if (starvedCell) {
    assert(starvedCell.servedSwaps < starvedCell.absDemand,
      'starved station: cell.servedSwaps < absDemand (capped)', { served: starvedCell.servedSwaps, abs: starvedCell.absDemand });
    const expectedRatio = st.capacity / st.load;
    const expectedServed = starvedCell.absDemand * expectedRatio;
    assert(Math.abs(starvedCell.servedSwaps - expectedServed) < 0.001,
      'servedSwaps = absDemand * capacity/load', { got: starvedCell.servedSwaps, expected: expectedServed });
  }
}

// ─── 6. computeCapacity: non-starved station serves full absDemand ─────────────
console.log('\n-- computeCapacity: non-starved station serves full absDemand --');
{
  const cells = makeCells(2, [0.5, 0.5]);
  // 2 cells, demand=0.5 each, sumDemand=1.0.
  // cityDailySwaps=50 → each absDemand=25, total load=50.
  // capacity = 200 batteries * 3.5 cycles = 700 >> 50 → NOT starved.
  const site = { lat: -1.28, lng: 36.805, batteries: 200 };
  const r = coverageModel.computeCapacity(cells, [site], 5000, 50, 3.5, 200);
  const st = r.stations[0];
  assert(st.starved === false, 'station not starved when capacity >> load', { cap: st.capacity, load: st.load });
  for (const c of cells) {
    if (c.assignedSite === 0) {
      assert(Math.abs(c.servedSwaps - c.absDemand) < 0.001,
        'non-starved: servedSwaps == absDemand', { served: c.servedSwaps, abs: c.absDemand });
    }
  }
}

// ─── 7. computeCapacity: totalServed ≤ cityDailySwaps ────────────────────────
console.log('\n-- computeCapacity: totalServed ≤ cityDailySwaps --');
{
  const cells = makeCells(4, [0.25, 0.25, 0.25, 0.25]);
  const sites = [{ lat: -1.28, lng: 36.815, batteries: 20 }];
  const cds = 5000;
  const r = coverageModel.computeCapacity(cells, sites, 5000, cds, 3.5, 20);
  assert(r.totalServed <= cds + 1e-9, 'totalServed ≤ cityDailySwaps', { totalServed: r.totalServed, cds });
  assert(!isNaN(r.totalServed), 'totalServed is not NaN');
}

// ─── 8. computeCapacity: sumDemand==0 path ────────────────────────────────────
console.log('\n-- computeCapacity: sumDemand==0 path --');
{
  const cells = makeCells(3, [0, 0, 0]);
  const sites = [{ lat: -1.28, lng: 36.805, batteries: 10 }];
  const r = coverageModel.computeCapacity(cells, sites, 1500, 5000, 3.5, 20);
  assert(r.totalServed === 0, 'sumDemand==0 → totalServed=0');
  assert(!isNaN(r.totalServed), 'sumDemand==0 → no NaN');
  for (const c of cells) {
    assert(c.servedSwaps === 0, 'sumDemand==0 → each cell.servedSwaps=0', c.servedSwaps);
    assert(!isNaN(c.absDemand || 0), 'sumDemand==0 → no NaN in absDemand');
  }
  for (const st of r.stations) {
    assert(!isNaN(st.load), 'sumDemand==0 → station load not NaN');
    assert(st.starved === false, 'sumDemand==0 → station not starved');
  }
}

// ─── 9. computeCapacity: no sites → servedSwaps=0 ───────────────────────────
console.log('\n-- computeCapacity: no sites --');
{
  const cells = makeCells(3, [0.3, 0.4, 0.3]);
  const r = coverageModel.computeCapacity(cells, [], 1500, 5000, 3.5, 20);
  assert(r.totalServed === 0, 'no sites → totalServed=0');
  assert(r.stations.length === 0, 'no sites → empty stations array');
  for (const c of cells) {
    assert(c.servedSwaps === 0, 'no sites → cell.servedSwaps=0');
    assert(c.assignedSite === -1, 'no sites → cell.assignedSite=-1');
  }
}

// ─── 10. computeCapacity: default-batteries fallback ─────────────────────────
console.log('\n-- computeCapacity: default batteries fallback --');
{
  const cells = makeCells(2, [0.5, 0.5]);
  const siteNoBat  = { lat: -1.28, lng: 36.805 }; // batteries: undefined
  const siteWithBat = { lat: -1.28, lng: 36.815, batteries: 15 };

  const r1 = coverageModel.computeCapacity(cells.map(c=>Object.assign({},c)), [siteNoBat],   1500, 1000, 3.5, 20);
  const r2 = coverageModel.computeCapacity(cells.map(c=>Object.assign({},c)), [siteWithBat],  1500, 1000, 3.5, 20);

  // siteNoBat should use defaultBatteries=20 → capacity = 20*3.5=70
  assert(Math.abs(r1.stations[0].capacity - 70) < 0.001,
    'undefined batteries → fallback to defaultBatteries=20 → capacity=70', r1.stations[0].capacity);
  // siteWithBat → capacity = 15*3.5=52.5
  assert(Math.abs(r2.stations[0].capacity - 52.5) < 0.001,
    'batteries=15 → capacity=52.5', r2.stations[0].capacity);
}

// ─── 11. stationCapacity + computeCapacity exported ──────────────────────────
console.log('\n-- coverageModel exports stationCapacity + computeCapacity --');
{
  assert(typeof coverageModel.stationCapacity === 'function', 'stationCapacity exported');
  assert(typeof coverageModel.computeCapacity === 'function', 'computeCapacity exported');
}

// ─── 12. cyclesPerBatteryPerDay lever present in source ──────────────────────
console.log('\n-- cyclesPerBatteryPerDay lever in source --');
{
  assert(SRC.includes('cyclesPerBatteryPerDay'), 'cyclesPerBatteryPerDay in source');
  assert(SRC.includes('lever-cyclesPerBatteryPerDay'), 'lever-cyclesPerBatteryPerDay element id present');
  assert(SRC.includes('cyclesPerBatteryPerDay: 3.5'), 'default 3.5 in PHASE3_DEFAULTS');
  assert(SRC.includes('min="2"') && SRC.includes('max="6"'), 'range 2–6 present');
  assert(SRC.includes('stationCapacity') && SRC.includes('computeCapacity'), 'new functions referenced in source');
}

// ─── 13. no DOM/fetch in coverageModel (hard rule) ───────────────────────────
console.log('\n-- no DOM/fetch in coverageModel --');
{
  const cmBody = extractIIFE(SRC, 'coverageModel');
  assert(!cmBody.includes('document.'), 'no document. in coverageModel');
  assert(!cmBody.includes('fetch('), 'no fetch( in coverageModel');
  assert(!cmBody.includes('getElementById'), 'no getElementById in coverageModel');
}

// ─── 14. CRITICAL LIVE VALIDATION: default Nairobi load starvedCount ≥ 1 ──────
// This is the load-bearing guardrail from the spec:
// "Default Nairobi load (38-row sample-stations.csv, cityDailySwaps=5000,
//  cyclesPerBatteryPerDay=3.5, R=1500, batteries=20 default) → starvedCount ≥ 1"
// Uses coverageModel.parseCSV on the ACTUAL CSV file. Do NOT edit the CSV to force it.
// If starvedCount = 0, report it as a FAIL with actual station loads so the orchestrator can flag back.
console.log('\n-- CRITICAL: default Nairobi load starvedCount >= 1 --');
{
  const csvText = fs.readFileSync(path.join(__dirname, '..', 'sample-stations.csv'), 'utf8');
  const { sites, errors } = coverageModel.parseCSV(csvText);
  assert(errors.length === 0, 'sample-stations.csv parses with no errors', errors);
  assert(sites.length >= 30, 'CSV yields >= 30 stations', sites.length);

  // Build the REAL non-uniform Nairobi demand surface (dump.md "default Nairobi load"):
  // 40×40 grid over the Nairobi bbox, demand from the bundled SAMPLE_POIS at default levers.
  // A uniform toy grid is NOT representative — starvation must be validated on the surface the
  // app actually renders, where demand concentrates on the CBD/markets/corridors.
  const NAIROBI_BBOX = [36.65, -1.40, 37.05, -1.16]; // [minLon, minLat, maxLon, maxLat]
  const liveCells = demandModel.buildGrid(NAIROBI_BBOX);
  demandModel.computeDemand(liveCells, SAMPLE_POIS, [], 0, 600, 0.2); // lambda 600, alpha 0.2 (defaults)

  // Default Nairobi parameters from spec
  const cityDailySwaps = 5000;
  const cyclesPerBatteryPerDay = 3.5;
  const R = 1500;
  const defaultBatteries = 20;

  const result = coverageModel.computeCapacity(liveCells, sites, R, cityDailySwaps, cyclesPerBatteryPerDay, defaultBatteries);

  // Report station loads for diagnostics if the check fails
  const stationLoads = result.stations.map(s => ({
    lat: s.lat, lng: s.lng, batteries: s.batteries,
    capacity: s.capacity, load: s.load, starved: s.starved,
  }));

  if (result.starvedCount < 1) {
    console.error('  DIAGNOSTIC — station loads (all non-starved):');
    stationLoads.forEach((s, i) => {
      console.error('    station[' + i + ']: batteries=' + s.batteries +
        ' capacity=' + s.capacity.toFixed(1) +
        ' load=' + s.load.toFixed(1) +
        ' starved=' + s.starved);
    });
  }

  assert(result.starvedCount >= 1,
    'CRITICAL: default Nairobi load (38-row CSV, cityDailySwaps=5000, cycles=3.5, R=1500) → starvedCount >= 1',
    { starvedCount: result.starvedCount, totalStations: sites.length, totalServed: result.totalServed });
}

// ─── summary ──────────────────────────────────────────────────────────────────
console.log('\n' + (failed === 0 ? 'ALL PASS' : 'FAILURES: ' + failed) + ' (' + passed + ' passed, ' + failed + ' failed)');
process.exit(failed > 0 ? 1 : 0);
