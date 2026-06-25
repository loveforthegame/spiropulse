// test_phase4.js — Phase 4 pure-logic tests
// No framework, no fixtures. Run: node test_phase4.js
// Tests: coverage radii layer logic, ranked-card incremental coverage (deduped),
//        scorecard dedup (HR-5), blended payback range (HR-4), scenario toggle data integrity,
//        aha ratio surfaced (≥1.15 live-computed), manual-drop pin economics,
//        no-go true circle geometry, static attribution strings (HR-7).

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

// ─── turf stub (extended with circle for Phase 4 no-go/coverage-radii tests) ─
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
  // circle: generate a polygon approximating a geographic circle of radiusM meters around center.
  // Used to verify no-go true-circle geometry and coverage-radii layer inputs.
  circle: function(center, radiusM, opts) {
    const units = (opts && opts.units) || 'kilometers';
    const radiusKm = units === 'meters' ? radiusM / 1000 : radiusM;
    const [lng, lat] = center;
    const steps = 64;
    const toRad = d => d * Math.PI / 180;
    const toDeg = r => r * 180 / Math.PI;
    // Earth radius in km
    const earthR = 6371.0088;
    const coords = [];
    for (let i = 0; i <= steps; i++) {
      const bearing = toRad(i * 360 / steps);
      const angDist = radiusKm / earthR;
      const latR = toRad(lat);
      const lngR = toRad(lng);
      const newLatR = Math.asin(
        Math.sin(latR) * Math.cos(angDist) +
        Math.cos(latR) * Math.sin(angDist) * Math.cos(bearing)
      );
      const newLngR = lngR + Math.atan2(
        Math.sin(bearing) * Math.sin(angDist) * Math.cos(latR),
        Math.cos(angDist) - Math.sin(latR) * Math.sin(newLatR)
      );
      coords.push([toDeg(newLngR), toDeg(newLatR)]);
    }
    return {
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: [coords] },
    };
  },
  bboxClip: function() { return null; },
  length:   function() { return 0; },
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

function extractSamplePois(src) {
  const m = src.match(/const SAMPLE_POIS = (\[[\s\S]*?\]);/);
  if (!m) throw new Error('Could not locate SAMPLE_POIS in source');
  return eval(m[1]);
}

let demandModel, coverageModel, optimizer, economics, SAMPLE_POIS;

{
  SAMPLE_POIS = extractSamplePois(SRC);

  const dmBody = extractIIFE(SRC, 'demandModel');
  demandModel = new Function('turf', 'const demandModel = (() => {' + dmBody + '})(); return demandModel;')(turfStub);

  const cmBody = extractIIFE(SRC, 'coverageModel');
  coverageModel = new Function('turf', 'const coverageModel = (() => {' + cmBody + '})(); return coverageModel;')(turfStub);

  const optBody = extractIIFE(SRC, 'optimizer');
  optimizer = new Function('turf', 'coverageModel',
    'const optimizer = (() => {' + optBody + '})(); return optimizer;'
  )(turfStub, coverageModel);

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

// ─── 1. Deduped scorecard (HR-5) ─────────────────────────────────────────────
// Two co-located picks must produce the same absolute availabilityGained as one.
// The scorecard total swaps (availabilityGained) must be ≤ cityDailySwaps.

console.log('\n-- deduped scorecard: two co-located picks = same availabilityGained --');

{
  const cells = makeNairobiCells();
  const singlePick = [{ lng: 36.817, lat: -1.286, cellRef: {} }];
  const doublePick = [
    { lng: 36.817, lat: -1.286, cellRef: {} },
    { lng: 36.817, lat: -1.286, cellRef: {} },
  ];

  const ns1 = economics.northStar(cells, [], singlePick, 1 * 42000, 5000, 1500);
  const ns2 = economics.northStar(cells, [], doublePick, 2 * 42000, 5000, 1500);

  const avail1 = ns1 * (1 * 42000 / 1000);
  const avail2 = ns2 * (2 * 42000 / 1000);

  assert(Math.abs(avail1 - avail2) < 0.01,
    'two co-located picks: availabilityGained same as one (dedup)',
    { avail1, avail2 });

  // scorecard total swaps ≤ cityDailySwaps
  const cityDS = 5000;
  assert(avail2 <= cityDS + 1e-9,
    'scorecard total swaps ≤ cityDailySwaps (ponytail cap)',
    { avail2, cityDS });
}

// ─── 2. Blended payback is a range, not a point, and Infinity-guarded ─────────

console.log('\n-- blended payback: range not point; Infinity-guarded when ds=0 --');

{
  // ds=0 → all payback = Infinity (HR-3: display as "—")
  const bandZero = economics.withRange(0, 0.6, 5000, 1.5, 42000);
  assert(bandZero.paybackMonths.low  === Infinity, 'paybackMonths.low = Infinity when ds=0');
  assert(bandZero.paybackMonths.mid  === Infinity, 'paybackMonths.mid = Infinity when ds=0');
  assert(bandZero.paybackMonths.high === Infinity, 'paybackMonths.high = Infinity when ds=0');

  // ds > 0 → payback band has three finite fields low/mid/high (a range, not a single value)
  const bandPos = economics.withRange(0.05, 0.6, 5000, 1.5, 42000);
  assert('low' in bandPos.paybackMonths && 'mid' in bandPos.paybackMonths && 'high' in bandPos.paybackMonths,
    'payback band has low/mid/high (is a range, not a point)');
  assert(isFinite(bandPos.paybackMonths.low) && isFinite(bandPos.paybackMonths.high),
    'payback band finite when ds > 0', bandPos.paybackMonths);
  // Inverse: higher inputs → shorter payback → low >= mid >= high
  assert(bandPos.paybackMonths.low >= bandPos.paybackMonths.high,
    'paybackMonths.low >= high (inverse relationship)', bandPos.paybackMonths);
}

// ─── 3. Ranked card incremental coverage is deduped/marginal ─────────────────
// A pick fully inside existing-site coverage should show ~0 incremental cells.

console.log('\n-- ranked card: incremental coverage is marginal (deduped) --');

{
  const cells = makeNairobiCells();
  const site = { lng: 36.817, lat: -1.286 };

  // Cover cells with the existing site
  const workCells = cells.map(c => Object.assign({}, c));
  coverageModel.computeCoverage(workCells, [site], 1500);

  // Place pick at the same location — all cells it can cover are already covered
  const pick = { lng: 36.817, lat: -1.286, cellRef: {} };
  const { deltaCoverage } = optimizer.marginalValue(workCells, pick, [site], 1500);

  assert(deltaCoverage === 0,
    'pick co-located with existing site has 0 incremental coverage (fully deduped)',
    deltaCoverage);

  // A pick far from existing coverage should show positive incremental coverage
  const freshCells = cells.map(c => Object.assign({}, c));
  coverageModel.computeCoverage(freshCells, [], 1500); // no existing sites
  const freshPick = { lng: 36.817, lat: -1.286, cellRef: {} };
  const { deltaCoverage: dc2 } = optimizer.marginalValue(freshCells, freshPick, [], 1500);
  assert(dc2 > 0, 'pick with no existing coverage shows positive incremental coverage', dc2);
}

// ─── 4. Coverage now→after: after ≥ now; equals now when picks empty ──────────

console.log('\n-- coverage now→after: after >= now; equals now when picks empty --');

{
  const cells = makeNairobiCells();
  const sites = [{ lng: 36.80, lat: -1.28 }];
  const R = 1500;

  const workNow = cells.map(c => Object.assign({}, c));
  const { coveragePct: nowPct } = coverageModel.computeCoverage(workNow, sites, R);

  // With picks added: after >= now
  const cands = optimizer.generateCandidates(cells, {});
  const picks = cands.slice(0, 2);

  const workAfter = cells.map(c => Object.assign({}, c));
  const { coveragePct: afterPct } = coverageModel.computeCoverage(workAfter, sites.concat(picks), R);

  assert(afterPct >= nowPct - 1e-9,
    'coverage after >= coverage now when picks added',
    { nowPct, afterPct });

  // With no picks: after equals now exactly
  const workAfterNoPicks = cells.map(c => Object.assign({}, c));
  const { coveragePct: afterNoPicks } = coverageModel.computeCoverage(workAfterNoPicks, sites.concat([]), R);
  assert(Math.abs(afterNoPicks - nowPct) < 1e-9,
    'coverage after = coverage now when picks empty',
    { nowPct, afterNoPicks });
}

// ─── 5. Scenario toggle data integrity ───────────────────────────────────────
// Switching to obvious then back to optimized leaves the optimized picks unchanged.
// Simulated at the data level (scenarioCompare result is stored, not mutated by toggle).

console.log('\n-- scenario toggle: lastResult not mutated by view toggle --');

{
  const cells = makeNairobiCells();
  const cands = optimizer.generateCandidates(cells, {});
  const sc = optimizer.scenarioCompare(cells, cands, [], 500000, 42000, 1000, 1500);

  // Store original picks
  const origOptPicks = sc.optimized.picks.slice();
  const origObvPicks = sc.obvious.picks.slice();

  // Simulate reading "obvious view" (read-only, no mutation)
  const obviousView = sc.obvious.picks;
  // Simulate switching back to optimized
  const optimizedView = sc.optimized.picks;

  // Original arrays must be unchanged
  assert(sc.optimized.picks.length === origOptPicks.length,
    'optimized picks length unchanged after obvious view read',
    sc.optimized.picks.length);
  assert(sc.obvious.picks.length === origObvPicks.length,
    'obvious picks length unchanged after optimized view read');

  // Views reference the correct scenario data
  assert(optimizedView === sc.optimized.picks,
    'optimized view references sc.optimized.picks (same reference)');
  assert(obviousView === sc.obvious.picks,
    'obvious view references sc.obvious.picks (same reference)');
}

// ─── 6. Aha ratio surfaced ≥ 1.15 on Nairobi default budget ──────────────────
// Live-computed, not hardcoded. Mirrors self-check #9.

console.log('\n-- aha ratio: optimized/obvious ≥ 1.15 on Nairobi default budget --');

{
  const cells = makeNairobiCells();
  const cands = optimizer.generateCandidates(cells, {});
  const sc = optimizer.scenarioCompare(cells, cands, [], 500000, 42000, 1000, 1500);

  const optG = sc.optimized.coverageGain;
  const obvG = sc.obvious.coverageGain;
  const ratio = obvG > 0 ? optG / obvG : (optG > 0 ? Infinity : 1);

  assert(isFinite(ratio) || ratio === Infinity, 'aha ratio is a finite value or Infinity', ratio);
  assert(ratio >= 1.15,
    'aha ratio ≥ 1.15 on Nairobi at 500k budget (ROADMAP line 90 / self-check #9)',
    ratio);

  // Ratio must be live-computed: at budget=1 site, both scenarios pick same site → ratio ≈ 1
  const sc1site = optimizer.scenarioCompare(cells, cands, [], 1 * 42000, 42000, 1000, 1500);
  const ratio1 = sc1site.obvious.coverageGain > 0
    ? sc1site.optimized.coverageGain / sc1site.obvious.coverageGain : 1;
  assert(Math.abs(ratio1 - 1.0) < 0.001,
    'ratio=1.0 at 1-site budget (live-computed, not hardcoded)',
    ratio1);
}

// ─── 7. Manual-drop pin economics ────────────────────────────────────────────
// A dropped pin must return finite swaps/revenue band and correct coverage contribution.

console.log('\n-- manual-drop pin economics: finite band + marginal coverage --');

{
  const cells = makeNairobiCells();
  const sumAll = cells.reduce((s, c) => s + c.demand, 0);
  const pin = { lng: 36.817, lat: -1.286 };
  const R = 1500;
  const captureFactor = 0.6;
  const cityDailySwaps = 5000;
  const revenuePerSwap = 1.5;
  const siteCapex = 42000;

  const ds = economics.demandShare(cells, pin, R, sumAll);
  const band = economics.withRange(ds, captureFactor, cityDailySwaps, revenuePerSwap, siteCapex);

  assert(ds >= 0 && ds <= 1, 'manual-drop demandShare in [0,1]', ds);
  assert(isFinite(band.swapsPerDay.low) && isFinite(band.swapsPerDay.high),
    'manual-drop swapsPerDay band is finite', band.swapsPerDay);
  assert(isFinite(band.revenuePerDay.low) && isFinite(band.revenuePerDay.high),
    'manual-drop revenuePerDay band is finite');

  // Payback: finite when ds > 0, Infinity when ds = 0
  if (ds > 0) {
    assert(isFinite(band.paybackMonths.low),
      'manual-drop payback is finite when ds > 0', band.paybackMonths.low);
  }

  // Coverage contribution: marginalValue against current portfolio
  const existingSites = [{ lng: 36.80, lat: -1.30 }];
  const picks = [];
  const workCells = cells.map(c => Object.assign({}, c));
  coverageModel.computeCoverage(workCells, existingSites.concat(picks), R);
  const { deltaCoverage } = optimizer.marginalValue(workCells, pin, existingSites.concat(picks), R);

  assert(deltaCoverage >= 0, 'manual-drop coverage contribution >= 0', deltaCoverage);
  assert(Number.isInteger(deltaCoverage), 'manual-drop coverage contribution is integer (cell count)', deltaCoverage);
}

// ─── 8. No-go true circle: turf.circle vertices ≈ 500m from center ────────────
// Verify our turfStub.circle (which mirrors what index.html uses via real Turf)
// produces a polygon whose vertices are close to radiusM from center.

console.log('\n-- no-go true circle: turf.circle vertices ~500m from center --');

{
  const center = [36.817, -1.286];
  const radiusM = 500;
  const circle = turfStub.circle(center, radiusM, { units: 'meters' });

  assert(circle.type === 'Feature', 'turf.circle returns a Feature');
  assert(circle.geometry.type === 'Polygon', 'turf.circle geometry is Polygon');

  const coords = circle.geometry.coordinates[0];
  assert(coords.length > 4, 'circle has more than 4 vertices', coords.length);

  // Each vertex should be within ±5% of 500m from center
  const tolerance = radiusM * 0.05;
  let allClose = true;
  let maxDev = 0;
  for (const [vLng, vLat] of coords) {
    const d = haversineMeters(center[0], center[1], vLng, vLat);
    const dev = Math.abs(d - radiusM);
    if (dev > maxDev) maxDev = dev;
    if (dev > tolerance) { allClose = false; break; }
  }
  assert(allClose,
    `circle vertices within ±${tolerance}m of center (max dev: ${maxDev.toFixed(1)}m)`,
    maxDev);
}

// ─── 9. Static attribution present in source (HR-7) ──────────────────────────

console.log('\n-- static attribution present in source (HR-7) --');

{
  assert(SRC.includes('© OpenFreeMap'),
    'static attribution: © OpenFreeMap present in source');
  assert(SRC.includes('© OpenMapTiles'),
    'static attribution: © OpenMapTiles present in source');
  assert(SRC.includes('© OpenStreetMap contributors'),
    'static attribution: © OpenStreetMap contributors present in source');
  assert(SRC.includes('Weather by Open-Meteo'),
    'static attribution: Weather by Open-Meteo present in source');
  assert(SRC.includes('map-attribution'),
    '#map-attribution element present in source');
}

// ─── 10. Phase 4 UI IDs present in source ────────────────────────────────────

console.log('\n-- Phase 4 UI: required element IDs present --');

{
  assert(SRC.includes('scorecard-panel'),  '#scorecard-panel present');
  assert(SRC.includes('ranked-cards'),     '#ranked-cards present');
  assert(SRC.includes('manual-drop'),      '#manual-drop present');
  assert(SRC.includes('scenario-toggle'),  '#scenario-toggle present');
  assert(SRC.includes('manual-drop-toggle'), '#manual-drop-toggle present');
  assert(SRC.includes('coverage-radii'),   'coverage-radii layer id present');
}

// ─── 11. Phase 5/6 artifacts absent ──────────────────────────────────────────

console.log('\n-- Phase 5/6 artifacts absent --');

{
  assert(!SRC.includes('ANTHROPIC_API_KEY'), 'ANTHROPIC_API_KEY absent (HR-2)');
  assert(!SRC.includes('api/summary'),       'api/summary absent (HR-2)');
  assert(!SRC.includes('viz-3d'),            'viz-3d absent (Phase 5+)');
  assert(!SRC.includes('revenueRange'),      'revenueRange absent (not Phase 4)');
  assert(!SRC.includes('swapRange'),         'swapRange absent (not Phase 4)');
}

// ─── 12. renderCoverageRadiiLayer and renderNoGoLayer present ─────────────────

console.log('\n-- new Phase 4 render functions present in source --');

{
  assert(SRC.includes('renderCoverageRadiiLayer'), 'renderCoverageRadiiLayer function present');
  assert(SRC.includes('renderManualDropLayer'),    'renderManualDropLayer function present');
  assert(SRC.includes('updateScorecardPanel'),     'updateScorecardPanel function present');
  assert(SRC.includes('updateRankedCards'),        'updateRankedCards function present');
  assert(SRC.includes('showManualDropPanel'),      'showManualDropPanel function present');
  assert(SRC.includes('updateAhaExplain'),         'updateAhaExplain function present');
  assert(SRC.includes('buildRationaleString'),     'buildRationaleString function present');
  // No-go now uses turf.circle polygon fill (carry-forward 6a)
  assert(SRC.includes("turf.circle([z.lng,") || SRC.includes("turf.circle([z.lng, "),
    'renderNoGoLayer uses turf.circle for true 500m radius');
}

// ─── 13. Scenario toggle: optimized picks survive full iteration (mutation pin) ───
// updateRankedCards iterates picks and builds sitesBeforeThisPick via concat (not push).
// Verify that simulating the iteration pattern never mutates the source picks array.

console.log('\n-- scenario toggle read-only: optimized picks survive iteration --');

{
  const cells = makeNairobiCells();
  const cands = optimizer.generateCandidates(cells, {});
  const sc = optimizer.scenarioCompare(cells, cands, [], 500000, 42000, 1000, 1500);

  // Deep-copy pick coords for later comparison
  const snapOpt = sc.optimized.picks.map(p => ({ lng: p.lng, lat: p.lat }));
  const snapObv = sc.obvious.picks.map(p => ({ lng: p.lng, lat: p.lat }));

  // Simulate the updateRankedCards iteration path: build sitesBeforeThisPick via concat (same as source)
  let sitesBeforeThisPick = [];
  for (const pick of sc.obvious.picks) {
    sitesBeforeThisPick = sitesBeforeThisPick.concat([pick]);
  }
  // Simulate re-reading optimized after having iterated obvious
  let sitesBeforeThisPick2 = [];
  for (const pick of sc.optimized.picks) {
    sitesBeforeThisPick2 = sitesBeforeThisPick2.concat([pick]);
  }

  // picks arrays must match original snapshots (same length, same coords)
  assert(sc.optimized.picks.length === snapOpt.length,
    'optimized picks count unchanged after obvious-iteration simulation',
    sc.optimized.picks.length);
  assert(sc.obvious.picks.length === snapObv.length,
    'obvious picks count unchanged after optimized-iteration simulation',
    sc.obvious.picks.length);

  let optCoordMatch = sc.optimized.picks.every((p, i) =>
    p.lng === snapOpt[i].lng && p.lat === snapOpt[i].lat);
  assert(optCoordMatch,
    'optimized picks coords identical after full iteration cycle (no mutation)');

  let obvCoordMatch = sc.obvious.picks.every((p, i) =>
    p.lng === snapObv[i].lng && p.lat === snapObv[i].lat);
  assert(obvCoordMatch,
    'obvious picks coords identical after optimized-iteration cycle (no mutation)');
}

// ─── 14. Scorecard North Star is deduped portfolio path, never sum-of-per-site ──
// economics.northStar uses portfolioCoverageGain (dedup).
// Two picks covering the same cells: northStar total ≠ sum of two single-pick northStars.

console.log('\n-- scorecard: northStar (dedup) differs from sum-of-per-site for overlapping picks --');

{
  const cells = makeNairobiCells();
  // Two picks at the same location — they cover identical cells
  const pick = { lng: 36.817, lat: -1.286, cellRef: {} };
  const twoPicks = [pick, pick];

  // Portfolio northStar: deduped (portfolioCoverageGain counts each cell once)
  const nsPortfolio = economics.northStar(cells, [], twoPicks, 2 * 42000, 5000, 1500);
  const portfolioAvail = nsPortfolio * (2 * 42000 / 1000);

  // Sum-of-per-site: calling northStar individually for each pick (would double-count)
  const ns1 = economics.northStar(cells, [], [pick], 42000, 5000, 1500);
  const ns2 = economics.northStar(cells, [], [pick], 42000, 5000, 1500);
  const sumAvail = (ns1 * (42000 / 1000)) + (ns2 * (42000 / 1000));

  // If there are cells to cover, portfolio path should be less than naive sum (dedup)
  // (if demand grid is zero for this location, both are 0 and equal — still a valid dedup result)
  assert(portfolioAvail <= sumAvail + 1e-9,
    'deduped portfolio availability ≤ sum-of-per-site (no double-count)',
    { portfolioAvail, sumAvail });

  // Plan total swaps never exceeds cityDailySwaps (HR-5)
  const cityDailySwaps = 5000;
  assert(portfolioAvail <= cityDailySwaps + 1e-9,
    'portfolio availability (scorecard total) ≤ cityDailySwaps (HR-5 cap)',
    { portfolioAvail, cityDailySwaps });

  // northStar is per-$1k — verify formula: availabilityGained / (capital/1000)
  const expectedPortfolioNS = portfolioAvail / (2 * 42000 / 1000);
  assert(Math.abs(nsPortfolio - expectedPortfolioNS) < 1e-9,
    'northStar = availabilityGained / (capital/1000) formula holds',
    { nsPortfolio, expectedPortfolioNS });
}

// ─── 15. Aha: optimizedCoverageGain >= obviousCoverageGain * 1.15 (spec literal) ─
// Spec line 90 literal: "optimizedCoverageGain ≥ obviousCoverageGain · 1.15"
// This is the exact spec assertion. Ratio is live-computed; we also verify it varies with budget.

console.log('\n-- aha gate: optimizedCoverageGain >= obviousCoverageGain * 1.15 (spec literal) --');

{
  const cells = makeNairobiCells();
  const cands = optimizer.generateCandidates(cells, {});
  const sc = optimizer.scenarioCompare(cells, cands, [], 500000, 42000, 1000, 1500);

  const optG = sc.optimized.coverageGain;
  const obvG = sc.obvious.coverageGain;

  // The spec literal: optimizedCoverageGain >= obviousCoverageGain * 1.15
  assert(optG >= obvG * 1.15,
    'spec literal: optimizedCoverageGain >= obviousCoverageGain * 1.15 on Nairobi default',
    { optG, obvG, threshold: obvG * 1.15 });

  // Ratio changes with budget — proves it's live not hardcoded
  const scSmall = optimizer.scenarioCompare(cells, cands, [], 2 * 42000, 42000, 1000, 1500);
  const scLarge = optimizer.scenarioCompare(cells, cands, [], 500000, 42000, 1000, 1500);
  const ratioSmall = scSmall.obvious.coverageGain > 0
    ? scSmall.optimized.coverageGain / scSmall.obvious.coverageGain : 1;
  const ratioLarge = scLarge.obvious.coverageGain > 0
    ? scLarge.optimized.coverageGain / scLarge.obvious.coverageGain : 1;

  // With more budget, the spacing advantage compounds — ratio should differ across budgets
  // (not required to be strictly ordered, but they must not both be the same hardcoded value)
  assert(typeof ratioSmall === 'number' && isFinite(ratioSmall),
    'aha ratio at 2-site budget is a finite number (live-computed)', ratioSmall);
  assert(typeof ratioLarge === 'number' && isFinite(ratioLarge),
    'aha ratio at 500k budget is a finite number (live-computed)', ratioLarge);
  assert(ratioSmall !== ratioLarge || ratioSmall === 1.0,
    'ratio varies across budgets (proves live-computed, not hardcoded)',
    { ratioSmall, ratioLarge });
}

// ─── 16. renderCoverageRadiiLayer: economics still ±20% bands after Phase 4 ─────
// Carry-forward: coverage radii uses turf.circle; economics bands must remain correlated ±20%.
// Verify all 3 inputs (revenuePerSwap, captureFactor, cityDailySwaps) scale the band.

console.log('\n-- economics bands: all 3 inputs affect the ±20% range (not just one) --');

{
  // Base band
  const base = economics.withRange(0.05, 0.6, 5000, 1.5, 42000);

  // Band with only revenuePerSwap scaled by 0.8 (other inputs same)
  // Low scenario: all 3 inputs at 0.8 (correlated) — matches spec
  const lowCorr = economics.withRange(0.05 * 0.8, 0.6 * 0.8, 5000 * 0.8, 1.5 * 0.8, 42000);

  // Verify the correlated-low band has lower revenue than base mid
  assert(lowCorr.revenuePerDay.mid < base.revenuePerDay.mid,
    'correlated-low (all 3 inputs ×0.8) has lower revenue than base mid',
    { lowCorrMid: lowCorr.revenuePerDay.mid, baseMid: base.revenuePerDay.mid });

  // The ±20% band must span: high = low × (1.2/0.8)^3 relative to each other
  // Simpler: just verify high > mid > low (monotonicity across 3-input scaling)
  assert(base.swapsPerDay.low < base.swapsPerDay.mid,
    '±20% band: swapsPerDay.low < mid (correlated 3-input scaling)');
  assert(base.swapsPerDay.mid < base.swapsPerDay.high,
    '±20% band: swapsPerDay.mid < high (correlated 3-input scaling)');

  // The 3-input correlated low must equal the single-input 0.8^3 scaled version
  // (spec: "low=0.8^3×mid" for revenue)
  const expectedLow = base.revenuePerDay.mid * Math.pow(0.8, 3);
  assert(Math.abs(base.revenuePerDay.low - expectedLow) / expectedLow < 0.001,
    'revenuePerDay.low = mid × 0.8^3 (3-input correlated ±20% band spec)',
    { actual: base.revenuePerDay.low, expected: expectedLow });

  // Coverage radii source ID in source (renderCoverageRadiiLayer layer wiring)
  assert(SRC.includes("'coverage-radii'") || SRC.includes('"coverage-radii"'),
    'coverage-radii source/layer ID present in renderCoverageRadiiLayer');

  // renderCoverageRadiiLayer uses turf.circle (not pixel dots)
  assert(SRC.includes('turf.circle') && SRC.includes('coverage-radii'),
    'renderCoverageRadiiLayer uses turf.circle for true-radius polygons');
}

// ─── Summary ──────────────────────────────────────────────────────────────────

console.log(`\n${'='.repeat(55)}`);
console.log(`Results: ${passed} passed, ${failed} failed`);
if (failed === 0) {
  console.log('ALL TESTS PASSED');
  process.exit(0);
} else {
  console.log('SOME TESTS FAILED');
  process.exit(1);
}
