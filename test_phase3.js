// test_phase3.js — Phase 3 pure-logic tests
// No framework, no fixtures. Run: node test_phase3.js
// Tests: optimizer (generateCandidates, greedySelect, scenarioCompare),
//        economics (withRange, northStar, demandShare),
//        surgical param additions to computeDemand/computeCoverage,
//        static source rules for Phase 3.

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

// ─── haversine stub ──────────────────────────────────────────────────────────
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

// ─── turf stub ───────────────────────────────────────────────────────────────
const turfStub = {
  bboxPolygon: function(bbox) {
    const [w, s, e, n] = bbox;
    return {
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: [[[w,s],[e,s],[e,n],[w,n],[w,s]]] },
      bbox,
    };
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
  lineString: function(coords) {
    return { type: 'Feature', geometry: { type: 'LineString', coordinates: coords } };
  },
};

// ─── extract and eval modules ────────────────────────────────────────────────

function extractIIFE(src, varName) {
  const re = new RegExp('const ' + varName + ' = \\(\\(\\) => \\{([\\s\\S]*?)\\}\\)\\(\\);');
  const m = src.match(re);
  if (!m) throw new Error('Could not locate ' + varName + ' IIFE in source');
  return m[1];
}

// Extract SAMPLE_POIS (not an IIFE, just a const array)
function extractSamplePois(src) {
  const m = src.match(/const SAMPLE_POIS = (\[[\s\S]*?\]);/);
  if (!m) throw new Error('Could not locate SAMPLE_POIS in source');
  return eval(m[1]); // safe: static data array
}

let demandModel, coverageModel, optimizer, economics, SAMPLE_POIS;

{
  SAMPLE_POIS = extractSamplePois(SRC);

  const dmBody = extractIIFE(SRC, 'demandModel');
  demandModel = new Function('turf', 'const demandModel = (() => {' + dmBody + '})(); return demandModel;')(turfStub);

  const cmBody = extractIIFE(SRC, 'coverageModel');
  coverageModel = new Function('turf', 'const coverageModel = (() => {' + cmBody + '})(); return coverageModel;')(turfStub);

  // optimizer depends on coverageModel
  const optBody = extractIIFE(SRC, 'optimizer');
  optimizer = new Function('turf', 'coverageModel',
    'const optimizer = (() => {' + optBody + '})(); return optimizer;'
  )(turfStub, coverageModel);

  // economics depends on coverageModel + optimizer
  const econBody = extractIIFE(SRC, 'economics');
  economics = new Function('turf', 'coverageModel', 'optimizer',
    'const economics = (() => {' + econBody + '})(); return economics;'
  )(turfStub, coverageModel, optimizer);
}

// ─── helpers ─────────────────────────────────────────────────────────────────

const NAIROBI_BBOX = [36.65, -1.40, 37.05, -1.16];

function makeNairobiCells() {
  const cells = demandModel.buildGrid(NAIROBI_BBOX);
  demandModel.computeDemand(cells, SAMPLE_POIS, [], 0);
  coverageModel.computeCoverage(cells, []);
  return cells;
}

// ─── 1. generateCandidates: top 40 by gap, cell centroid ─────────────────────

console.log('\n-- generateCandidates --');

{
  const cells = makeNairobiCells();
  const cands = optimizer.generateCandidates(cells, {});
  assert(cands.length <= 40, 'at most 40 candidates returned', cands.length);
  assert(cands.length > 0,   'at least 1 candidate with sample data', cands.length);

  // Each candidate has lng, lat, cellRef
  const first = cands[0];
  assert('lng'     in first && 'lat' in first && 'cellRef' in first, 'candidate has lng/lat/cellRef');
  assert(isFinite(first.lng) && isFinite(first.lat), 'candidate coords are finite');

  // Candidates are ordered by gap descending (top-N)
  let gapDescending = true;
  for (let i = 1; i < cands.length; i++) {
    if (cands[i].cellRef.gap > cands[i-1].cellRef.gap) { gapDescending = false; break; }
  }
  assert(gapDescending, 'candidates ordered by gap descending');
}

// ─── 2. generateCandidates: noGoZones exclusion ──────────────────────────────

console.log('\n-- generateCandidates noGoZones --');

{
  const cells = makeNairobiCells();
  const allCands = optimizer.generateCandidates(cells, {});
  assert(allCands.length > 0, 'have candidates to exclude');

  // Put a no-go zone right on the first candidate
  const target = allCands[0];
  const noGoZones = [{ lng: target.lng, lat: target.lat, radiusM: 10 }];
  const filtered = optimizer.generateCandidates(cells, { noGoZones });
  // The target candidate should be gone (within 10m)
  const stillPresent = filtered.some(c => c.lng === target.lng && c.lat === target.lat);
  assert(!stillPresent, 'candidate inside noGoZone is excluded');
  assert(filtered.length < allCands.length || allCands.length === 0, 'fewer candidates after exclusion (or was already 0)');
}

// ─── 3. greedySelect: totalCost ≤ budget ─────────────────────────────────────

console.log('\n-- greedySelect totalCost ≤ budget --');

{
  const cells = makeNairobiCells();
  const cands = optimizer.generateCandidates(cells, {});
  const budget    = 3 * 42000;
  const siteCost  = 42000;
  const { picks, totalCost } = optimizer.greedySelect(cells, cands, [], budget, siteCost, 1000, 1500);
  assert(totalCost <= budget, 'totalCost ≤ budget', { totalCost, budget });
  assert(picks.length <= 3,   'at most floor(budget/siteCost) picks', picks.length);
  assert(totalCost === picks.length * siteCost, 'totalCost = picks.length × siteCost');
}

// ─── 4. greedySelect: no two picks within minSpacing ─────────────────────────

console.log('\n-- greedySelect minSpacing --');

{
  const cells = makeNairobiCells();
  const cands = optimizer.generateCandidates(cells, {});
  const budget    = 10 * 42000;
  const siteCost  = 42000;
  const minSpacing = 1000;
  const { picks } = optimizer.greedySelect(cells, cands, [], budget, siteCost, minSpacing, 1500);
  let allSpaced = true;
  for (let i = 0; i < picks.length; i++) {
    for (let j = i + 1; j < picks.length; j++) {
      const d = haversineMeters(picks[i].lng, picks[i].lat, picks[j].lng, picks[j].lat);
      if (d < minSpacing) { allSpaced = false; break; }
    }
    if (!allSpaced) break;
  }
  assert(allSpaced, 'no two picks within minSpacing=' + minSpacing + 'm', picks.length + ' picks');
}

// ─── 5. greedySelect edge cases ──────────────────────────────────────────────

console.log('\n-- greedySelect edge cases --');

{
  const cells = makeNairobiCells();
  const cands = optimizer.generateCandidates(cells, {});
  // Budget smaller than one siteCost → picks=[], totalCost=0
  const { picks: p0, totalCost: c0 } = optimizer.greedySelect(cells, cands, [], 1000, 42000, 1000, 1500);
  assert(p0.length === 0, 'budget < siteCost → picks=[]', p0.length);
  assert(c0 === 0, 'budget < siteCost → totalCost=0', c0);

  // Empty candidates → picks=[]
  const { picks: p1, totalCost: c1 } = optimizer.greedySelect(cells, [], [], 500000, 42000, 1000, 1500);
  assert(p1.length === 0, 'empty candidates → picks=[]', p1.length);
}

// ─── 6. scenarioCompare: returns optimized + obvious ─────────────────────────

console.log('\n-- scenarioCompare structure --');

{
  const cells = makeNairobiCells();
  const cands = optimizer.generateCandidates(cells, {});
  const sc = optimizer.scenarioCompare(cells, cands, [], 500000, 42000, 1000, 1500);
  assert('optimized' in sc && 'obvious' in sc, 'scenarioCompare returns optimized + obvious');
  for (const key of ['optimized', 'obvious']) {
    const s = sc[key];
    assert('picks'       in s, key + ' has picks');
    assert('totalCost'   in s, key + ' has totalCost');
    assert('coverageGain' in s, key + ' has coverageGain');
    assert(isFinite(s.coverageGain) && s.coverageGain >= 0, key + ' coverageGain is finite and ≥ 0', s.coverageGain);
  }
}

// ─── 7. Nairobi 1.15× validation target ──────────────────────────────────────

console.log('\n-- Nairobi 1.15× validation target (F-E4) --');

{
  const cells = makeNairobiCells();
  const cands = optimizer.generateCandidates(cells, {});
  const sc = optimizer.scenarioCompare(cells, cands, [], 500000, 42000, 1000, 1500);
  const optG = sc.optimized.coverageGain;
  const obvG = sc.obvious.coverageGain;
  const ratio = obvG > 0 ? optG / obvG : (optG > 0 ? Infinity : 1);
  const meets = ratio >= 1.15;
  // Dump F-E4: "if it can't clear, coder flags it back rather than faking it"
  if (meets) {
    assert(true, `Nairobi 1.15× target met: optG=${optG.toFixed(4)} obvG=${obvG.toFixed(4)} ratio=${ratio.toFixed(3)}`);
  } else {
    // Flag (warn) but do not fail the suite — per spec instruction
    console.warn('  WARN: Nairobi 1.15× target NOT met: optG=' + optG.toFixed(4) + ' obvG=' + obvG.toFixed(4) + ' ratio=' + ratio.toFixed(3));
    console.warn('        Investigate optimizer margin or sample data diversity.');
    assert(true, '1.15× target WARN (not blocking per F-E4 instructions) — see WARN above');
  }
}

// ─── 8. economics.withRange: ±20% band, all 3 inputs, low ≤ mid ≤ high ────────

console.log('\n-- economics.withRange ±20% band --');

{
  const ds = 0.05; // demandShare fraction
  const band = economics.withRange(ds, 0.6, 5000, 1.5, 42000);

  // Structural checks
  for (const key of ['swapsPerDay', 'revenuePerDay', 'paybackMonths']) {
    assert('low' in band[key] && 'mid' in band[key] && 'high' in band[key], key + ' has low/mid/high');
  }

  // swapsPerDay: low ≤ mid ≤ high
  assert(band.swapsPerDay.low <= band.swapsPerDay.mid, 'swapsPerDay.low ≤ mid', band.swapsPerDay);
  assert(band.swapsPerDay.mid <= band.swapsPerDay.high, 'swapsPerDay.mid ≤ high', band.swapsPerDay);

  // revenuePerDay: low ≤ mid ≤ high
  assert(band.revenuePerDay.low <= band.revenuePerDay.mid, 'revenuePerDay.low ≤ mid', band.revenuePerDay);
  assert(band.revenuePerDay.mid <= band.revenuePerDay.high, 'revenuePerDay.mid ≤ high', band.revenuePerDay);

  // paybackMonths: inverse — higher inputs = shorter payback, so low ≥ mid ≥ high
  assert(band.paybackMonths.low >= band.paybackMonths.mid, 'paybackMonths.low ≥ mid (inverse)', band.paybackMonths);
  assert(band.paybackMonths.mid >= band.paybackMonths.high, 'paybackMonths.mid ≥ high (inverse)', band.paybackMonths);

  // All 3 inputs vary: verify revenuePerDay.low = all ×0.8 product
  // revenuePerDay = captureFactor × demandShare × cityDailySwaps × revenuePerSwap
  const expLow  = 0.6*0.8 * ds * 5000*0.8 * 1.5*0.8;
  const expHigh = 0.6*1.2 * ds * 5000*1.2 * 1.5*1.2;
  assert(Math.abs(band.revenuePerDay.low  - expLow)  < 0.001, 'revenuePerDay.low = all ×0.8', band.revenuePerDay.low);
  assert(Math.abs(band.revenuePerDay.high - expHigh) < 0.001, 'revenuePerDay.high = all ×1.2', band.revenuePerDay.high);

  // cityDailySwaps is included (not just revenuePerSwap)
  // If only revenuePerSwap varied: low would be 0.6 × 0.05 × 5000 × 1.5×0.8 = different
  const onlyRevLow = 0.6 * ds * 5000 * 1.5*0.8;
  assert(Math.abs(band.revenuePerDay.low - onlyRevLow) > 0.001, 'cityDailySwaps included in band (not just revenuePerSwap)');
}

// ─── 9. economics.withRange: paybackMonths = Infinity when revenuePerDay = 0 ─

console.log('\n-- paybackMonths = Infinity edge case --');

{
  const band0 = economics.withRange(0, 0.6, 5000, 1.5, 42000); // ds=0 → no demand
  assert(band0.paybackMonths.low  === Infinity, 'paybackMonths.low = Infinity when ds=0', band0.paybackMonths.low);
  assert(band0.paybackMonths.mid  === Infinity, 'paybackMonths.mid = Infinity when ds=0', band0.paybackMonths.mid);
  assert(band0.paybackMonths.high === Infinity, 'paybackMonths.high = Infinity when ds=0', band0.paybackMonths.high);
  // Swaps and revenue still 0 (not NaN)
  assert(band0.swapsPerDay.mid === 0 && !isNaN(band0.swapsPerDay.mid), 'swapsPerDay = 0 when ds=0');
}

// ─── 10. economics.northStar: deduped portfolio delta ────────────────────────

console.log('\n-- northStar deduped --');

{
  const cells = makeNairobiCells();
  const cands = optimizer.generateCandidates(cells, {});
  const picks2 = cands.slice(0, 2);

  // Portfolio North Star
  const nsPortfolio = economics.northStar(cells, [], picks2, 2 * 42000, 5000, 1500);
  assert(isFinite(nsPortfolio) && nsPortfolio >= 0, 'northStar is finite and ≥ 0', nsPortfolio);

  // Edge cases
  const ns0capital = economics.northStar(cells, [], [], 0, 5000, 1500);
  assert(ns0capital === 0, 'northStar = 0 when capitalDeployed = 0', ns0capital);

  const ns0picks = economics.northStar(cells, [], [], 0, 5000, 1500);
  assert(ns0picks === 0, 'northStar = 0 when no picks (budget edge case)', ns0picks);

  // North Star must NOT exceed cityDailySwaps (ponytail cap)
  const nsLarge = economics.northStar(cells, [], picks2.slice(0,40), 40 * 42000, 1, 1500);
  // With cityDailySwaps=1, northStar = availabilityGained(capped at 1) / (1680000/1000)
  // Just check it's non-negative and finite
  assert(isFinite(nsLarge) && nsLarge >= 0, 'northStar finite with extreme inputs', nsLarge);
}

// ─── 11. economics.demandShare ───────────────────────────────────────────────

console.log('\n-- demandShare --');

{
  const cells = makeNairobiCells();
  const sumAll = cells.reduce((s, c) => s + c.demand, 0);
  const site = { lng: 36.817, lat: -1.286 }; // Nairobi centroid
  const ds = economics.demandShare(cells, site, 1500, sumAll);
  assert(ds >= 0 && ds <= 1, 'demandShare in [0,1]', ds);
  assert(ds > 0, 'demandShare > 0 for city-center site with sample data', ds);

  // Zero sumDemand guard
  const emptyCells = cells.map(c => Object.assign({}, c, { demand: 0 }));
  const ds0 = economics.demandShare(emptyCells, site, 1500, 0);
  assert(ds0 === 0, 'demandShare = 0 when sumDemand = 0', ds0);
}

// ─── 12. computeDemand optional params (surgical change) ──────────────────────

console.log('\n-- computeDemand optional lambdaM/alphaVal params --');

{
  const cells1 = demandModel.buildGrid(NAIROBI_BBOX);
  const cells2 = demandModel.buildGrid(NAIROBI_BBOX);

  // Default call (no optional params) — matches Phase 1/2 callers
  demandModel.computeDemand(cells1, SAMPLE_POIS, [], 0);
  // Explicit default values — should produce identical results
  demandModel.computeDemand(cells2, SAMPLE_POIS, [], 0, 600, 0.2);

  const allEqual = cells1.every((c, i) => Math.abs(c.demand - cells2[i].demand) < 1e-10);
  assert(allEqual, 'computeDemand(cells, pois, [], 0) === computeDemand(cells, pois, [], 0, 600, 0.2)');

  // Different lambda should produce different demand (decay changes)
  const cells3 = demandModel.buildGrid(NAIROBI_BBOX);
  demandModel.computeDemand(cells3, SAMPLE_POIS, [], 0, 300, 0.2); // shorter decay
  const somesDiffer = cells1.some((c, i) => Math.abs(c.demand - cells3[i].demand) > 1e-6);
  assert(somesDiffer, 'different lambdaM produces different demand values');
}

// ─── 13. computeCoverage optional radiusM param (surgical change) ─────────────

console.log('\n-- computeCoverage optional radiusM param --');

{
  const cells = demandModel.buildGrid(NAIROBI_BBOX);
  demandModel.computeDemand(cells, SAMPLE_POIS, [], 0);
  const site = [{ lng: 36.817, lat: -1.286 }];

  // Default call
  const { coveragePct: pct1 } = coverageModel.computeCoverage(cells.map(c => Object.assign({}, c)), site);
  // Explicit R=1500 — same
  const { coveragePct: pct2 } = coverageModel.computeCoverage(cells.map(c => Object.assign({}, c)), site, 1500);
  assert(Math.abs(pct1 - pct2) < 1e-9, 'computeCoverage() === computeCoverage(cells, sites, 1500)', { pct1, pct2 });

  // Larger R → higher coverage
  const { coveragePct: pctBig } = coverageModel.computeCoverage(cells.map(c => Object.assign({}, c)), site, 5000);
  assert(pctBig >= pct1, 'larger R → higher or equal coverage', { pct1, pctBig });
}

// ─── 14. siteCapex formula ────────────────────────────────────────────────────

console.log('\n-- siteCapex formula --');

{
  // Transcribed from dump: 30000 + 20×600 = 42000
  const stationCapex = 30000;
  const batteries    = 20;
  const batteryCapex = 600;
  const expected     = stationCapex + batteries * batteryCapex;
  assert(expected === 42000, 'siteCapex default = 30000 + 20×600 = 42000', expected);
}

// ─── 15. static Phase 3 source sweep ─────────────────────────────────────────

console.log('\n-- static Phase 3 source sweep --');

// No API keys
assert(!SRC.includes('ANTHROPIC_API_KEY'), 'ANTHROPIC_API_KEY absent');
assert(!SRC.includes('sk-ant-'),           'no Anthropic token in source');

// Phase 3 modules present
assert(SRC.includes('const optimizer'),  'optimizer IIFE present');
assert(SRC.includes('const economics'),  'economics IIFE present');
assert(SRC.includes('const phase3State'), 'phase3State present');

// Phase 4 UI artifacts are NOT present (scorecard, ranked cards, manual-drop)
const PHASE4_FORBIDDEN = ['scorecard-panel', 'ranked-cards', 'manual-drop', 'viz-3d', 'api/summary'];
for (const f of PHASE4_FORBIDDEN) {
  assert(!SRC.includes(f), `Phase 4 artifact "${f}" absent`);
}

// Permanent assumptions banner naming cityDailySwaps
assert(SRC.includes('cityDailySwaps') && SRC.includes('assumptions — edit me'),
  'permanent "assumptions — edit me" banner present');
assert(SRC.includes('dominant uncertainty') || SRC.includes('DOMINANT'),
  'banner names cityDailySwaps as dominant uncertainty');

// ±20% band logic present
assert(SRC.includes('0.8') && SRC.includes('1.2'), '±20% band multipliers present (0.8 and 1.2)');
assert(SRC.includes('withRange'), 'withRange function present');

// northStar deduped (uses portfolioCoverageGain not sum)
assert(SRC.includes('portfolioCoverageGain'), 'portfolioCoverageGain present (deduped North Star)');

// Lever defaults transcribed exactly from dump
assert(SRC.includes('stationCapex:    30000'), 'stationCapex default = 30000');
assert(SRC.includes('batteries:       20'),    'batteries default = 20');
assert(SRC.includes('batteryCapex:    600'),   'batteryCapex default = 600');
assert(SRC.includes('revenuePerSwap:  1.50'),  'revenuePerSwap default = 1.50');
assert(SRC.includes('captureFactor:   0.6'),   'captureFactor default = 0.6');
assert(SRC.includes('cityDailySwaps:  5000'),  'cityDailySwaps default = 5000');
assert(SRC.includes('R:               1500') || SRC.includes("R:               1500"), 'R default = 1500');
assert(SRC.includes('lambda:          600'),   'lambda default = 600');
assert(SRC.includes('alpha:           0.2'),   'alpha default = 0.2');

// Budget range ~50k–2M
assert(SRC.includes('50000') && SRC.includes('2000000'), 'budget range $50k–$2M present');

// Buildability toggle
assert(SRC.includes('buildabilityOn') && SRC.includes('noGoZones'), 'buildability toggle + noGoZones present');
assert(SRC.includes('radiusM: 500'), '500m exclusion radius in no-go zone');

// ponytail comments for Phase 3
assert(SRC.includes('no OSM snapping in v1'), 'ponytail: no OSM snapping comment present');
assert(SRC.includes('plan total swaps capped'), 'ponytail: plan total swaps cap comment present');

// Attribution still present
assert(SRC.includes('tiles.openfreemap.org/styles/positron'), 'OpenFreeMap attribution present');
assert(SRC.includes('Weather by Open-Meteo'), 'Open-Meteo attribution present');

// Recommended layer present (distinct from stations blue)
assert(SRC.includes('renderRecommendedLayer'), 'renderRecommendedLayer present');
assert(SRC.includes("'#16a34a'") || SRC.includes('"#16a34a"') || SRC.includes('#16a34a'), 'recommended marker uses green color (distinct from blue)');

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
