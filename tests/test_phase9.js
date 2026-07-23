// test_phase9.js — Phase v2-3 F-E6: three-scenario baseline (optimized/competent/obvious)
// Tests: scenarioCompare returns { optimized, competent, obvious }; competent enforces spacing;
//        obvious/competent both present and differ when spacing matters; each has picks/totalCost/coverageGain/servedGained.
// Run: node test_phase9.js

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

// ─── turf stub ────────────────────────────────────────────────────────────────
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
  bbox: function(f) {
    if (f.bbox) return f.bbox;
    const c=f.geometry.coordinates[0];
    const lons=c.map(x=>x[0]),lats=c.map(x=>x[1]);
    return [Math.min(...lons),Math.min(...lats),Math.max(...lons),Math.max(...lats)];
  },
  point: function(coords) { return { type:'Feature', geometry:{ type:'Point', coordinates:coords } }; },
  centroid: function(f) {
    const c=f.geometry.coordinates[0];
    const lng=c.reduce((s,x)=>s+x[0],0)/c.length;
    const lat=c.reduce((s,x)=>s+x[1],0)/c.length;
    return { type:'Feature', geometry:{ type:'Point', coordinates:[lng,lat] } };
  },
  distance: function(a, b, opts) {
    const [aLon,aLat]=a.geometry.coordinates;
    const [bLon,bLat]=b.geometry.coordinates;
    const units=(opts&&opts.units)||'kilometers';
    const m=haversineMeters(aLon,aLat,bLon,bLat);
    return units==='meters' ? m : m/1000;
  },
  bboxClip: function() { return null; },
  length: function() { return 0; },
  lineString: function(c) { return { type:'Feature', geometry:{ type:'LineString', coordinates:c } }; },
  booleanPointInPolygon: function() { return false; },
};

// ─── IIFE extractor ───────────────────────────────────────────────────────────
function extractIIFE(src, varName) {
  const re = new RegExp('const ' + varName + ' = \\(\\(\\) => \\{([\\s\\S]*?)\\}\\)\\(\\);');
  const m = src.match(re);
  if (!m) throw new Error('Could not find ' + varName);
  return m[1];
}

let coverageModel, optimizer;
{
  const cmBody = extractIIFE(SRC, 'coverageModel');
  coverageModel = new Function('turf', 'const coverageModel = (() => {' + cmBody + '})(); return coverageModel;')(turfStub);

  const optBody = extractIIFE(SRC, 'optimizer');
  optimizer = new Function('turf', 'coverageModel',
    'const optimizer = (() => {' + optBody + '})(); return optimizer;')(turfStub, coverageModel);
}

function makeCells(n, demands) {
  return Array.from({ length: n }, (_, i) => ({
    row: 0, col: i,
    centerLng: 36.80 + i * 0.02,  // spaced further so spacing matters
    centerLat: -1.28,
    polygon: turfStub.bboxPolygon([36.80+i*0.02-0.005,-1.285,36.80+i*0.02+0.005,-1.275]),
    demand: demands[i] !== undefined ? demands[i] : 0.5,
    roadDensity: 0, nearestSiteDist: Infinity, covered: false, gap: 0,
  }));
}

// 8 cells, varied demand
const cells = makeCells(8, [0.3, 0.4, 0.15, 0.05, 0.02, 0.03, 0.03, 0.02]);
const candidates = cells.map((c, i) => ({
  lat: c.centerLat, lng: c.centerLng, batteries: 20,
  cellRef: { row: 0, col: i }, demand: c.demand,
}));
const sc = optimizer.scenarioCompare(cells, candidates, [], 90000, 30000, optimizer.MIN_SPACING_M, 1500, 5000, 3.5, 20);

// ─── 1. three scenarios present ───────────────────────────────────────────────
console.log('\n-- three scenarios present --');
{
  assert('optimized' in sc, '"optimized" scenario exists');
  assert('competent' in sc, '"competent" scenario exists');
  assert('obvious'   in sc, '"obvious" scenario exists');
}

// ─── 2. each scenario has required fields ─────────────────────────────────────
console.log('\n-- each scenario has required fields --');
{
  for (const key of ['optimized', 'competent', 'obvious']) {
    const s = sc[key];
    assert(Array.isArray(s.picks),        key + ': picks is array');
    assert(typeof s.totalCost === 'number', key + ': totalCost is number');
    assert(typeof s.coverageGain === 'number', key + ': coverageGain is number');
    assert(typeof s.servedGained === 'number', key + ': servedGained is number');
  }
}

// ─── 3. obvious: demand-rank, NO spacing enforcement ─────────────────────────
console.log('\n-- obvious: demand-ranked, may cluster --');
{
  // obvious picks should be the top-N demand cells (unrestricted by spacing)
  const obvPicks = sc.obvious.picks;
  assert(obvPicks.length >= 1, 'obvious has at least one pick');
  // All picks cost within budget
  assert(sc.obvious.totalCost <= 90000 + 1, 'obvious totalCost ≤ budget');
}

// ─── 4. competent: demand-rank WITH spacing ────────────────────────────────────
console.log('\n-- competent: enforces MIN_SPACING_M --');
{
  const compPicks = sc.competent.picks;
  assert(compPicks.length >= 1, 'competent has at least one pick');
  // Verify spacing constraint: no two picks within MIN_SPACING_M
  for (let i = 0; i < compPicks.length; i++) {
    for (let j = i+1; j < compPicks.length; j++) {
      const distM = haversineMeters(compPicks[i].lng, compPicks[i].lat, compPicks[j].lng, compPicks[j].lat);
      assert(distM >= optimizer.MIN_SPACING_M - 1,
        'competent picks[' + i + ',' + j + '] spaced >= MIN_SPACING_M (' + optimizer.MIN_SPACING_M + 'm)',
        { distM, min: optimizer.MIN_SPACING_M });
    }
  }
}

// ─── 5. optimized: also enforces spacing ─────────────────────────────────────
console.log('\n-- optimized: also enforces spacing --');
{
  const optPicks = sc.optimized.picks;
  for (let i = 0; i < optPicks.length; i++) {
    for (let j = i+1; j < optPicks.length; j++) {
      const distM = haversineMeters(optPicks[i].lng, optPicks[i].lat, optPicks[j].lng, optPicks[j].lat);
      assert(distM >= optimizer.MIN_SPACING_M - 1,
        'optimized picks[' + i + ',' + j + '] spaced >= MIN_SPACING_M', { distM });
    }
  }
}

// ─── 6. scenario toggle source: cycles 3 states ───────────────────────────────
console.log('\n-- source: 3-state toggle cycle --');
{
  assert(SRC.includes("'optimized': 'competent'") || SRC.includes('"optimized": "competent"') ||
         SRC.includes('optimized: \'competent\'') || SRC.includes("optimized: 'competent'"),
    'toggle cycle includes optimized→competent transition');
  assert(SRC.includes("'competent': 'obvious'") || SRC.includes('competent: \'obvious\'') ||
         SRC.includes("competent: 'obvious'"),
    'toggle cycle includes competent→obvious transition');
  assert(SRC.includes("'obvious': 'optimized'") || SRC.includes('obvious: \'optimized\''),
    'toggle cycle includes obvious→optimized transition');
}

// ─── 7. competent scenario label in toggle source ─────────────────────────────
console.log('\n-- source: "competent" in toggle labels --');
{
  assert(SRC.includes('View: Competent'), 'toggle label "View: Competent" present');
  assert(SRC.includes('View: Naive'), 'toggle label "View: Naive" present (obvious renamed)');
  assert(SRC.includes('View: Optimized'), 'toggle label "View: Optimized" present');
}

// ─── 8. scenarioCompare returns servedGained per scenario ─────────────────────
console.log('\n-- servedGained non-negative in all scenarios --');
{
  for (const key of ['optimized', 'competent', 'obvious']) {
    assert(sc[key].servedGained >= 0, key + '.servedGained >= 0', sc[key].servedGained);
    assert(!isNaN(sc[key].servedGained), key + '.servedGained not NaN');
  }
}

// ─── 9. optimized beats BOTH baselines on served/$ ────────────────────────────
// Spec: "on a Nairobi-shaped fixture, LIVE-computed: optimized.servedPerDollar ≥ competent.servedPerDollar
//        AND ≥ naive.servedPerDollar"
console.log('\n-- optimized served/$ >= obvious AND >= competent (beats both baselines) --');
{
  const optSD  = sc.optimized.totalCost  > 0 ? sc.optimized.servedGained  / (sc.optimized.totalCost  / 1000) : 0;
  const obvSD  = sc.obvious.totalCost    > 0 ? sc.obvious.servedGained    / (sc.obvious.totalCost    / 1000) : 0;
  const compSD = sc.competent.totalCost  > 0 ? sc.competent.servedGained  / (sc.competent.totalCost  / 1000) : 0;
  assert(optSD >= obvSD - 1e-9,  'optimized served/$1k >= obvious (naive) served/$1k',    { optSD, obvSD  });
  assert(optSD >= compSD - 1e-9, 'optimized served/$1k >= competent served/$1k',           { optSD, compSD });
}

// ─── 10. backward compat: obvious key survives (v1 tests still reference it) ──
console.log('\n-- backward compat: "obvious" key present --');
{
  assert(sc.obvious !== undefined, '"obvious" key present in scenarioCompare result');
}

// ─── 11. updateAhaExplain source: shows three scenarios ───────────────────────
console.log('\n-- updateAhaExplain source references all three scenarios --');
{
  const ahaFnStart = SRC.indexOf('function updateAhaExplain(');
  const ahaFnEnd   = SRC.indexOf('\nfunction ', ahaFnStart + 1);
  const ahaFn      = SRC.slice(ahaFnStart, ahaFnEnd > 0 ? ahaFnEnd : ahaFnStart + 2000);
  assert(ahaFn.includes('competent'), 'updateAhaExplain references competent scenario');
  assert(ahaFn.includes('obvious'),   'updateAhaExplain references obvious scenario');
  assert(ahaFn.includes('optimized'), 'updateAhaExplain references optimized scenario');
  assert(ahaFn.includes('servedGained') || ahaFn.includes('servedSD'),
    'updateAhaExplain shows served-swaps metric');
}

// ─── summary ──────────────────────────────────────────────────────────────────
console.log('\n' + (failed===0?'ALL PASS':'FAILURES: '+failed)+' ('+passed+' passed, '+failed+' failed)');
process.exit(failed > 0 ? 1 : 0);
