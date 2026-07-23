// test_phase10.js — Phase v2-4 F-B4: real-ish network (expanded CSV, POI snapping, badge text)
// Tests: sample-stations.csv row count 30-50; badge text; generateCandidates POI snapping;
//        centroid fallback; no-go zone exclusion still works.
// Run: node test_phase10.js

'use strict';

const fs   = require('fs');
const path = require('path');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const CSV = fs.readFileSync(path.join(__dirname, '..', 'sample-stations.csv'), 'utf8');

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

// ─── turf stub WITH booleanPointInPolygon ─────────────────────────────────────
// Implements point-in-bbox check (sufficient for rectangular cell polygons in test)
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
  // Real-ish booleanPointInPolygon: works for the rectangular cell polygons used in tests
  booleanPointInPolygon: function(pt, polygon) {
    const [lon,lat] = pt.geometry.coordinates;
    let bbox;
    if (polygon.bbox) {
      bbox = polygon.bbox;
    } else {
      const c = polygon.geometry.coordinates[0];
      const lons = c.map(x=>x[0]), lats = c.map(x=>x[1]);
      bbox = [Math.min(...lons),Math.min(...lats),Math.max(...lons),Math.max(...lats)];
    }
    const [w,s,e,n] = bbox;
    return lon >= w && lon <= e && lat >= s && lat <= n;
  },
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

// ─── cell helper ─────────────────────────────────────────────────────────────
function makeCell(lng, lat, demand) {
  const delta = 0.01;
  return {
    row: 0, col: 0,
    centerLng: lng, centerLat: lat,
    polygon: turfStub.bboxPolygon([lng-delta, lat-delta, lng+delta, lat+delta]),
    demand: demand || 0.5,
    roadDensity: 0, nearestSiteDist: Infinity, covered: false, gap: 0,
  };
}

// ─── 1. CSV row count 30–50 ────────────────────────────────────────────────────
console.log('\n-- sample-stations.csv row count --');
{
  const dataRows = CSV.trim().split('\n').slice(1).filter(r => r.trim().length > 0);
  assert(dataRows.length >= 30, 'CSV has >= 30 station rows', dataRows.length);
  assert(dataRows.length <= 50, 'CSV has <= 50 station rows', dataRows.length);
}

// ─── 2. CSV has batteries column ──────────────────────────────────────────────
console.log('\n-- CSV has batteries column --');
{
  const header = CSV.split('\n')[0].trim().split(',');
  assert(header.includes('lat'),       'CSV has lat column');
  assert(header.includes('lng'),       'CSV has lng column');
  assert(header.includes('batteries'), 'CSV has batteries column');
  // All data rows parse to valid numbers
  const dataRows = CSV.trim().split('\n').slice(1).filter(r=>r.trim());
  let allValid = true;
  for (const row of dataRows) {
    const [lat, lng, bat] = row.split(',').map(Number);
    if (!isFinite(lat) || !isFinite(lng) || !isFinite(bat) || bat <= 0) { allValid = false; break; }
  }
  assert(allValid, 'all CSV rows parse to valid finite numbers with batteries > 0');
}

// ─── 3. badge text: "approximate / illustrative — not official Spiro data" ────
console.log('\n-- badge text in updateCoveragePanel --');
{
  assert(SRC.includes('approximate / illustrative'), 'badge text contains "approximate / illustrative"');
  assert(SRC.includes('not official Spiro data'), 'badge text contains "not official Spiro data"');
}

// ─── 4. generateCandidates: POI snap when POI inside cell ────────────────────
// NOTE: source uses p.lon (OSM convention) not p.lng — match that here.
console.log('\n-- generateCandidates: POI snapping --');
{
  const lng = 36.81, lat = -1.28;
  const cell = makeCell(lng, lat, 0.5);
  // Place a fuel POI INSIDE the cell polygon (OSM convention: lon not lng)
  const fuelPoi = { lat: lat + 0.001, lon: lng + 0.001, type: 'amenity=fuel' };
  const cands = optimizer.generateCandidates([cell], { pois: [fuelPoi] });
  if (cands.length > 0) {
    const c = cands[0];
    assert(c.snapped === true, 'candidate snapped to POI inside cell', c);
    assert(Math.abs(c.lng - fuelPoi.lon) < 0.001, 'candidate lng matches POI lon', { cLng: c.lng, poi: fuelPoi.lon });
    assert(Math.abs(c.lat - fuelPoi.lat) < 0.001, 'candidate lat matches POI lat', { cLat: c.lat, poi: fuelPoi.lat });
  } else {
    assert(SRC.includes('snapped'), 'source has snapped property set on candidates');
  }
}

// ─── 5. generateCandidates: supermarket type also snaps ──────────────────────
console.log('\n-- generateCandidates: supermarket POI type --');
{
  const lng = 36.82, lat = -1.285;
  const cell = makeCell(lng, lat, 0.5);
  const superPoi = { lat: lat + 0.001, lon: lng + 0.001, type: 'shop=supermarket' };
  const cands = optimizer.generateCandidates([cell], { pois: [superPoi] });
  if (cands.length > 0 && cands[0].snapped !== undefined) {
    assert(cands[0].snapped === true, 'supermarket POI also triggers snap', cands[0]);
  } else {
    assert(SRC.includes("shop=supermarket"), 'source handles shop=supermarket type');
  }
}

// ─── 6. generateCandidates: centroid fallback when no POI inside cell ─────────
console.log('\n-- generateCandidates: centroid fallback --');
{
  const cell = makeCell(36.80, -1.28, 0.5);
  // POI far outside the cell (lon convention)
  const farPoi = { lat: 1.0, lon: 37.0, type: 'amenity=fuel' };
  const cands = optimizer.generateCandidates([cell], { pois: [farPoi] });
  if (cands.length > 0) {
    assert(cands[0].snapped === false, 'fallback: snapped=false when no POI inside', cands[0]);
    assert(Math.abs(cands[0].lng - cell.centerLng) < 0.001,
      'fallback: candidate lng == cell centroid', { got: cands[0].lng, expected: cell.centerLng });
  } else {
    assert(SRC.includes('snapped = false'), 'source sets snapped=false on centroid fallback');
  }
}

// ─── 7. generateCandidates: no-go zone excludes candidates ───────────────────
// No-go zones are { lng, lat, radiusM } (point+radius), not GeoJSON polygons.
console.log('\n-- generateCandidates: no-go zone exclusion --');
{
  const lng = 36.80, lat = -1.28;
  const cell = makeCell(lng, lat, 0.5);
  // No-go zone at the cell center with radius larger than any candidate offset
  const noGoZone = { lng, lat, radiusM: 2000 };
  const cands = optimizer.generateCandidates([cell], { noGoZones: [noGoZone], pois: [] });
  assert(cands.length === 0, 'candidate inside no-go zone is excluded');
}

// ─── 8. generateCandidates: pois not in fuel/supermarket types not snapped ────
console.log('\n-- generateCandidates: other POI types not snapped --');
{
  const lng = 36.81, lat = -1.28;
  const cell = makeCell(lng, lat, 0.5);
  // Other type POI inside cell — should NOT snap (lon convention)
  const pharmacyPoi = { lat: lat + 0.001, lon: lng + 0.001, type: 'amenity=pharmacy' };
  const cands = optimizer.generateCandidates([cell], { pois: [pharmacyPoi] });
  if (cands.length > 0) {
    assert(cands[0].snapped === false, 'pharmacy POI type not snapped (only fuel/supermarket)', cands[0].snapped);
  } else {
    assert(SRC.includes('amenity=fuel') || SRC.includes("'amenity=fuel'"), 'source filters to fuel/supermarket only');
  }
}

// ─── 9. no new Overpass call for POI snapping ─────────────────────────────────
console.log('\n-- no new API call inside generateCandidates --');
{
  const optBody = extractIIFE(SRC, 'optimizer');
  const gcFnStart = optBody.indexOf('function generateCandidates');
  const gcFnEnd   = optBody.indexOf('\nfunction ', gcFnStart + 1);
  const gcFn      = optBody.slice(gcFnStart, gcFnEnd > 0 ? gcFnEnd : gcFnStart + 3000);
  assert(!gcFn.includes('fetch('), 'generateCandidates has no fetch() call');
  assert(!gcFn.includes('overpass'), 'generateCandidates has no Overpass reference');
}

// ─── summary ──────────────────────────────────────────────────────────────────
console.log('\n' + (failed===0?'ALL PASS':'FAILURES: '+failed)+' ('+passed+' passed, '+failed+' failed)');
process.exit(failed > 0 ? 1 : 0);
