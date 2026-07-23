// test_phase5.js — Phase 5 tests: globe-toggle (PATH B: globe.gl overlay)
// No framework, no fixtures. Run: node test_phase5.js
// Tests: viz3d module present, view toggle element, visibilitychange listener,
//        WebGL-availability guard, hard-rule scope guards, attribution strings,
//        demand→column-height monotonic mapping.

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

// ─── 1. viz3d module present ──────────────────────────────────────────────────

console.log('\n-- viz3d module present --');

{
  assert(SRC.includes('const viz3d'), 'viz3d IIFE present in source');
  assert(SRC.includes('viz-3d') || SRC.includes('viz3d'), 'viz3d identifier in source');
  assert(SRC.includes('isAvailable'), 'viz3d.isAvailable function present');
  assert(SRC.includes('globe.gl'), 'globe.gl CDN script in source');
}

// ─── 2. Globe CDN script tag ──────────────────────────────────────────────────

console.log('\n-- globe.gl CDN script tag --');

{
  assert(SRC.includes('unpkg.com/globe.gl'), 'globe.gl loaded from unpkg CDN');
  assert(SRC.includes('globe.gl@2'), 'globe.gl pinned to major version 2');
  // Keyless: no ?key= or token in the globe.gl script tag
  const globeScriptMatch = SRC.match(/<script[^>]*globe\.gl[^>]*>/);
  assert(globeScriptMatch !== null, 'globe.gl script tag found');
  if (globeScriptMatch) {
    assert(!globeScriptMatch[0].includes('?key='), 'globe.gl script tag has no ?key= (keyless)');
  }
}

// ─── 3. View toggle element ───────────────────────────────────────────────────

console.log('\n-- view toggle element --');

{
  assert(SRC.includes('id="view-toggle"'), '#view-toggle button present in HTML');
  assert(SRC.includes('View: 2D'), 'view toggle default text "View: 2D" present');
  assert(SRC.includes('viewMode'), 'viewMode state variable present');
  assert(SRC.includes("viewMode:       '2d'") || SRC.includes("viewMode: '2d'"),
    'viewMode default is \'2d\' (2D is load default, AC line 103)');
}

// ─── 4. visibilitychange listener ────────────────────────────────────────────

console.log('\n-- visibilitychange listener --');

{
  assert(SRC.includes('visibilitychange'), 'visibilitychange listener present');
  assert(SRC.includes('document.hidden'), 'document.hidden check present in visibilitychange handler');
  assert(SRC.includes('viz3d.pause'), 'viz3d.pause() called in visibilitychange handler');
  assert(SRC.includes('viz3d.resume'), 'viz3d.resume() called in visibilitychange handler');
  // Only ONE visibilitychange listener (count occurrences)
  const vcCount = (SRC.match(/visibilitychange/g) || []).length;
  assert(vcCount === 1, 'exactly one visibilitychange listener (no double-registration)', vcCount);
}

// ─── 5. WebGL-availability guard ─────────────────────────────────────────────

console.log('\n-- WebGL-availability guard --');

{
  // isAvailable() probes WebGL via canvas.getContext
  assert(SRC.includes('getContext') && (SRC.includes("'webgl'") || SRC.includes('"webgl"')),
    'WebGL probe via canvas.getContext("webgl") present');
  // Disabled path when WebGL absent
  assert(SRC.includes('viewToggle.disabled') || SRC.includes('disabled = true') || SRC.includes(".disabled"),
    'toggle disabled when WebGL unavailable');
  assert(SRC.includes('3D unavailable'), 'disabled title/message "3D unavailable" present');
}

// ─── 6. Globe overlay does not block 2D map clicks when 2D active ────────────

console.log('\n-- globe overlay pointer-events / display:none guard --');

{
  // #globe element has display:none by default (not .active)
  assert(SRC.includes('id="globe"'), '#globe div present in HTML');
  assert(SRC.includes("display: none") || SRC.includes("display:none"),
    '#globe default display:none (does not block 2D clicks)');
  // pointer-events also guarded
  assert(SRC.includes('pointer-events: none') || SRC.includes('pointer-events:none'),
    '#globe pointer-events:none by default');
  assert(SRC.includes('globeEl.classList.add') || SRC.includes("classList.add('active')"),
    'globe shown via classList.add (not display:block directly)');
}

// ─── 7. Attribution strings remain visible during globe view ─────────────────

console.log('\n-- attribution strings visible in globe mode --');

{
  assert(SRC.includes('Map © OpenFreeMap'), 'Map © OpenFreeMap attribution string present');
  assert(SRC.includes('© OpenMapTiles'), '© OpenMapTiles attribution string present');
  assert(SRC.includes('Data © OpenStreetMap contributors'), 'Data © OpenStreetMap contributors present');
  assert(SRC.includes('Weather by Open-Meteo'), 'Weather by Open-Meteo present');
  // Globe-specific attribution overlays exist (so they show on top of the globe canvas)
  assert(SRC.includes('globe-attribution'), '#globe-attribution overlay element present');
  assert(SRC.includes('globe-weather'), '#globe-weather overlay element present');
}

// ─── 8. Hard-rule scope guards: key-never-on-client + Phase-6 non-client checks ─
// Phase 6 legitimately introduces api/summary.js (server), ai-summary module (client),
// and /api/summary fetch in index.html. ANTHROPIC_API_KEY, x-api-key, and api.anthropic.com
// must NEVER appear in index.html (client). Re-homed here as client-only assertions.

console.log('\n-- key-never-on-client: no API key artifacts in index.html --');

{
  assert(!SRC.includes('ANTHROPIC_API_KEY'), 'ANTHROPIC_API_KEY absent from index.html (HR key-never-on-client)');
  assert(!SRC.includes('x-api-key'),         'x-api-key absent from index.html (HR key-never-on-client)');
  assert(!SRC.includes('api.anthropic.com'), 'api.anthropic.com absent from index.html (HR key-never-on-client)');
  assert(!SRC.includes('revenueRange'),      'revenueRange absent (not introduced by any phase)');
  assert(!SRC.includes('swapRange'),         'swapRange absent (not introduced by any phase)');
}

// ─── 9. ponytail comments on WebGL fallback + column/arc ceiling ──────────────

console.log('\n-- ponytail comments present --');

{
  assert(SRC.includes('ponytail:'), 'at least one ponytail: comment exists');
  // WebGL probe ponytail
  assert(/ponytail:.*WebGL/i.test(SRC) || /ponytail:.*webgl/i.test(SRC) || /ponytail:.*one-shot/i.test(SRC),
    'ponytail: on WebGL probe shortcut');
  // Column/arc rendering ceiling ponytail
  assert(/ponytail:.*column/i.test(SRC) || /ponytail:.*arc/i.test(SRC) || /ponytail:.*cells\)/i.test(SRC) || /ponytail:.*globe\.gl/i.test(SRC),
    'ponytail: on column/arc rendering ceiling');
}

// ─── 10. Pure-logic: demand→column-height mapping is monotonic ────────────────
// Spec: "Column height ∝ normalized cell.demand (0-1), monotonic."
// Extract the _demandToAlt mapping from source and verify it is monotonic.

console.log('\n-- demand→column-height monotonic mapping --');

{
  // Extract _demandToAlt function body from source for eval
  const fnMatch = SRC.match(/function _demandToAlt\(d\)\s*\{([^}]+)\}/);
  assert(fnMatch !== null, '_demandToAlt function present in source');

  if (fnMatch) {
    // Reconstruct and evaluate the function
    let demandToAlt;
    try {
      // eslint-disable-next-line no-new-func
      demandToAlt = new Function('d', fnMatch[1]);
    } catch (e) {
      assert(false, '_demandToAlt evaluates without error', e.message);
    }

    if (demandToAlt) {
      // Sample 11 points across [0, 1] — each must produce a value >= previous
      const samples = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0];
      const heights = samples.map(d => demandToAlt(d));

      let monotonic = true;
      for (let i = 1; i < heights.length; i++) {
        if (heights[i] < heights[i - 1]) { monotonic = false; break; }
      }
      assert(monotonic,
        '_demandToAlt is monotonic: higher demand → taller column (never inverts)',
        heights);

      // demand=0 produces the minimum height (no negative altitude)
      assert(heights[0] >= 0, '_demandToAlt(0) >= 0 (no negative altitude)', heights[0]);

      // demand=1 produces the maximum height
      const maxH = Math.max(...heights);
      assert(Math.abs(heights[heights.length - 1] - maxH) < 1e-9,
        '_demandToAlt(1) is the maximum (demand=1 → tallest column)', { max: maxH, at1: heights[heights.length - 1] });
    }
  }
}

// ─── 11. MapLibre version untouched (PATH B constraint) ──────────────────────

console.log('\n-- MapLibre v4.7.1 untouched --');

{
  assert(SRC.includes('maplibre-gl@4.7.1'), 'MapLibre pinned at v4.7.1 (PATH B: not bumped)');
  assert(!SRC.includes('maplibre-gl@5'), 'MapLibre v5 NOT present (PATH B: no upgrade)');
  assert(!SRC.includes('setProjection'), 'setProjection NOT present (PATH B: no fill-extrusion)');
}

// ─── 12. No-fetch in toggle path (AC line 102) ───────────────────────────────

console.log('\n-- no fetch in view-toggle handler --');

{
  // The view toggle handler uses phase3State cached data — no debouncedLoad or dataLayer.load call
  // Verify: fetch / debouncedLoad not called from within the view-toggle click handler block.
  // We check that the string 'debouncedLoad' does not appear between 'view-toggle' handler markers.
  const toggleHandlerStart = SRC.indexOf("id='view-toggle'") !== -1
    ? SRC.indexOf("id='view-toggle'")
    : SRC.indexOf('id="view-toggle"');
  const toggleListenerStart = SRC.indexOf("view-toggle'") !== -1
    ? SRC.indexOf("view-toggle'")
    : SRC.indexOf('view-toggle"');

  // Simpler: check that viz3d.show is called in the toggle path
  assert(SRC.includes('viz3d.show'), 'viz3d.show() called in toggle path');
  assert(SRC.includes('viz3d.hide'), 'viz3d.hide() called in toggle path');
  // And that no new fetch is triggered in viz3d.show (it takes cached args)
  // Phase 6 added aiSummary IIFE between viz3d and uiControls — end at aiSummary to isolate viz3d
  const viz3dEnd = SRC.includes('const aiSummary') ? SRC.indexOf('const aiSummary') : SRC.indexOf('const uiControls');
  const viz3dBlock = SRC.slice(SRC.indexOf('const viz3d'), viz3dEnd);
  assert(!viz3dBlock.includes('debouncedLoad'), 'no debouncedLoad in viz3d module (no refetch)');
  assert(!viz3dBlock.includes('dataLayer.load'), 'no dataLayer.load in viz3d module (no refetch)');
}

// ─── 13. No-mutation / no-refetch on toggle (string-level check, AC line 102) ─
// viz3d.show() reads phase3State cached data — assert the toggle click handler
// and the viz3d module body contain no dataLayer.load / debouncedLoad / fetch calls.

console.log('\n-- no mutation / no refetch in toggle path --');

{
  // Isolate the view-toggle click handler block (between 'Phase 5: View toggle' and the CSV upload handler)
  const toggleHandlerStart = SRC.indexOf('Phase 5: View toggle');
  const toggleHandlerEnd   = SRC.indexOf('// CSV upload handler');
  const toggleBlock = (toggleHandlerStart !== -1 && toggleHandlerEnd !== -1)
    ? SRC.slice(toggleHandlerStart, toggleHandlerEnd)
    : '';

  assert(toggleBlock.length > 0, 'Phase 5 view-toggle handler block found in source');
  assert(!toggleBlock.includes('debouncedLoad'),   'toggle handler: no debouncedLoad call (no refetch)');
  assert(!toggleBlock.includes('dataLayer.load'),  'toggle handler: no dataLayer.load call (no refetch)');
  assert(!toggleBlock.includes('fetch('),          'toggle handler: no fetch() call (no refetch)');

  // viz3d module also must not contain any fetch/load
  // Phase 6 added aiSummary IIFE between viz3d and uiControls — end at aiSummary to isolate viz3d
  const viz3dEnd = SRC.includes('const aiSummary') ? SRC.indexOf('const aiSummary') : SRC.indexOf('const uiControls');
  const viz3dBlock = SRC.slice(SRC.indexOf('const viz3d'), viz3dEnd);
  assert(!viz3dBlock.includes('debouncedLoad'),    'viz3d module: no debouncedLoad (no refetch)');
  assert(!viz3dBlock.includes('dataLayer.load'),   'viz3d module: no dataLayer.load (no refetch)');
  assert(!viz3dBlock.includes('fetch('),           'viz3d module: no fetch() call (no refetch)');

  // viz3d.show reads phase3State fields — assert show() signature uses cached params (cells, sites, picks, centroid)
  assert(SRC.includes('show(cells, sites, picks, centroid)') ||
         SRC.includes('show(cells,sites,picks,centroid)'),
    'viz3d.show() signature takes cached (cells, sites, picks, centroid) — no network args');
}

// ─── 14. Globe CDN-undefined / never-dead-end hard rule ───────────────────────
// HARD RULE: app must never dead-end. Coder flagged: if Globe CDN is blocked,
// _ensureGlobe() calls Globe() and THROWS (Globe is not a function).
// The spec requires a typeof Globe guard here (or equivalent try/catch).
// This section checks for that guard and FLAGS the risk clearly if absent.

console.log('\n-- Globe CDN-undefined guard (never-dead-end HR) --');

{
  // Phase 6 added aiSummary IIFE between viz3d and uiControls — end at aiSummary to isolate viz3d
  const viz3dEnd = SRC.includes('const aiSummary') ? SRC.indexOf('const aiSummary') : SRC.indexOf('const uiControls');
  const viz3dBlock = SRC.slice(SRC.indexOf('const viz3d'), viz3dEnd);

  // Check 1: does a typeof Globe guard exist anywhere in viz3d block?
  const hasTypeofGuard = viz3dBlock.includes('typeof Globe');

  // Check 2: does _ensureGlobe have a try/catch that would prevent a throw?
  const ensureGlobeStart = viz3dBlock.indexOf('function _ensureGlobe');
  const ensureGlobeEnd   = viz3dBlock.indexOf('\n  }', ensureGlobeStart) + 4;
  const ensureGlobeBody  = ensureGlobeStart !== -1 ? viz3dBlock.slice(ensureGlobeStart, ensureGlobeEnd) : '';
  const hasEnsureTryCatch = ensureGlobeBody.includes('try {') || ensureGlobeBody.includes('try{');

  // Check 3: does show() have a try/catch around _ensureGlobe call?
  const showStart = viz3dBlock.indexOf('function show(');
  const showEnd   = viz3dBlock.indexOf('\n  }', showStart) + 4;
  const showBody  = showStart !== -1 ? viz3dBlock.slice(showStart, showEnd) : '';
  const hasShowTryCatch = showBody.includes('try {') || showBody.includes('try{');

  const isCDNDeadEndGuarded = hasTypeofGuard || hasEnsureTryCatch || hasShowTryCatch;

  // This assert MUST fail if the guard is absent — it is a hard-rule (never-dead-end) violation.
  // A CDN-blocked Globe() throws TypeError which propagates to the user's click handler uncaught.
  assert(
    isCDNDeadEndGuarded,
    // ponytail: string-level check; upgrade = integration test with Globe=undefined injected
    'HARD RULE (never-dead-end): Globe CDN-undefined guard present — typeof Globe check OR try/catch in _ensureGlobe/show()'
  );

  // Secondary: if guard IS absent, record it explicitly for the reviewer
  if (!isCDNDeadEndGuarded) {
    console.error('  RISK: _ensureGlobe calls Globe() with no typeof Globe guard and no try/catch.');
    console.error('  If CDN is slow/blocked, the user click on View: 3D will throw an uncaught TypeError.');
    console.error('  Fix: wrap _ensureGlobe body in try/catch OR add `if (typeof Globe !== "function") return;`');
  }
}

// ─── 15. 2D is the load default — no auto-switch to 3D on load ───────────────

console.log('\n-- 2D is the load default, no auto-switch to 3D --');

{
  // viewMode in phase3State must default to '2d'
  assert(SRC.includes("viewMode:       '2d'") || SRC.includes("viewMode: '2d'"),
    "phase3State.viewMode defaults to '2d'");

  // viz3d.show() outside toggle handler must always be guarded by viewMode === '3d'.
  // (The re-sync calls in runPhase3 and scenario toggle are only guarded — never unconditional.)
  // This is verified by the guarded-calls assertion below.

  // viz3d.show() is called in runPhase3 and scenario toggle but only guarded by viewMode === '3d'.
  // Verify: every viz3d.show() call outside the toggle handler is gated by the viewMode check.
  // Strategy: find all viz3d.show occurrences and assert each is preceded by viewMode === '3d'
  // within a short context window (200 chars before).
  const showOccurrences = [];
  let searchFrom = 0;
  while (true) {
    const idx = SRC.indexOf('viz3d.show', searchFrom);
    if (idx === -1) break;
    showOccurrences.push(idx);
    searchFrom = idx + 1;
  }
  // Every viz3d.show call outside the toggle handler should be guarded
  const toggleHandlerStartIdx = SRC.indexOf('Phase 5: View toggle');
  const toggleHandlerEndIdx   = SRC.indexOf('// CSV upload handler');
  let ungardedShowFound = false;
  for (const idx of showOccurrences) {
    // Skip the call inside the toggle handler itself
    if (idx >= toggleHandlerStartIdx && idx <= toggleHandlerEndIdx) continue;
    const context = SRC.slice(Math.max(0, idx - 350), idx);
    if (!context.includes("viewMode === '3d'")) {
      ungardedShowFound = true;
    }
  }
  assert(!ungardedShowFound,
    'All viz3d.show() calls outside toggle handler are guarded by viewMode === \'3d\' (no auto-switch on load)');
}

// ─── 16. ONE visibilitychange listener — no-op in 2D ─────────────────────────

console.log('\n-- ONE visibilitychange listener, no-op in 2D --');

{
  // Exactly one registration (already asserted in section 4 — re-assert for clarity)
  const vcCount = (SRC.match(/visibilitychange/g) || []).length;
  assert(vcCount === 1, 'exactly one visibilitychange addEventListener call', vcCount);

  // The handler must guard on viz3d.isActive() OR phase3State.viewMode to be no-op in 2D
  const vcStart = SRC.indexOf("'visibilitychange'");
  const vcBlock = vcStart !== -1 ? SRC.slice(vcStart, vcStart + 300) : '';
  const hasActiveGuard = vcBlock.includes('isActive') || vcBlock.includes("viewMode === '3d'") || vcBlock.includes('viewMode');
  assert(hasActiveGuard,
    'visibilitychange handler guards on 3D-active state (no-op in 2D)');

  // pause() and resume() are called inside the visibilitychange listener
  assert(vcBlock.includes('viz3d.pause') || SRC.slice(vcStart, vcStart + 400).includes('viz3d.pause'),
    'viz3d.pause() called in visibilitychange handler');
  assert(vcBlock.includes('viz3d.resume') || SRC.slice(vcStart, vcStart + 400).includes('viz3d.resume'),
    'viz3d.resume() called in visibilitychange handler');
}

// ─── 17. All 4 attribution strings present AND re-shown in globe overlay ──────

console.log('\n-- All 4 attribution strings present + globe overlay re-shows them --');

{
  // The 4 required strings
  assert(SRC.includes('Map © OpenFreeMap'),               '(re-check) Map © OpenFreeMap present');
  assert(SRC.includes('© OpenMapTiles'),                  '(re-check) © OpenMapTiles present');
  assert(SRC.includes('Data © OpenStreetMap contributors'),'(re-check) Data © OpenStreetMap contributors present');
  assert(SRC.includes('Weather by Open-Meteo'),           '(re-check) Weather by Open-Meteo present');

  // PATH B: globe-attribution and globe-weather overlays carry these strings in the HTML
  // so they are visible while globe canvas covers the static #map-attribution div.
  // The div element (not the CSS rule) contains the text — find the HTML div, not the CSS selector.
  const globeAttrDivIdx = SRC.indexOf('<div id="globe-attribution">');
  const globeAttrDivText = globeAttrDivIdx !== -1 ? SRC.slice(globeAttrDivIdx, globeAttrDivIdx + 200) : '';
  assert(
    globeAttrDivText.includes('OpenFreeMap') || globeAttrDivText.includes('OpenMapTiles') || globeAttrDivText.includes('OpenStreetMap'),
    'globe-attribution div element contains attribution text (visible over globe canvas)'
  );
  const globeWeatherDivIdx = SRC.indexOf('<div id="globe-weather">');
  const globeWeatherDivText = globeWeatherDivIdx !== -1 ? SRC.slice(globeWeatherDivIdx, globeWeatherDivIdx + 100) : '';
  assert(
    globeWeatherDivText.includes('Open-Meteo') || globeWeatherDivText.includes('Weather'),
    'globe-weather div element contains weather attribution text'
  );

  // z-index guard: globe-attribution must have a z-index that places it above the globe canvas
  assert(
    SRC.includes('z-index: 15') || SRC.includes('z-index:15') || SRC.includes('z-index: 1') ,
    'globe-attribution has z-index > 0 (renders above globe canvas)'
  );
}

// ─── 18. Surgical scope-guard edits verified in test_phase2/3/4.js ──────────

console.log('\n-- scope-guard edits in test_phase2/3/4.js correct --');

{
  const t2 = fs.readFileSync(path.join(__dirname, 'test_phase2.js'), 'utf8');
  const t3 = fs.readFileSync(path.join(__dirname, 'test_phase3.js'), 'utf8');
  const t4 = fs.readFileSync(path.join(__dirname, 'test_phase4.js'), 'utf8');

  // test_phase2: globe and viz-3d removed from PHASE5_FORBIDDEN; revenueRange/swapRange KEPT; api/summary removed (Phase 6 legitimate)
  const t2ForbiddenLine = (t2.match(/PHASE5_FORBIDDEN\s*=\s*\[([^\]]*)\]/) || ['',''])[1];
  assert(!t2ForbiddenLine.includes("'globe'"),    'test_phase2: globe removed from PHASE5_FORBIDDEN');
  assert(!t2ForbiddenLine.includes("'viz-3d'"),   'test_phase2: viz-3d removed from PHASE5_FORBIDDEN');
  assert(t2ForbiddenLine.includes("'revenueRange'"), 'test_phase2: revenueRange KEPT in PHASE5_FORBIDDEN');
  assert(t2ForbiddenLine.includes("'swapRange'"),    'test_phase2: swapRange KEPT in PHASE5_FORBIDDEN');

  // test_phase3: viz-3d removed from PHASE5_FORBIDDEN; api/summary also removed (Phase 6 legitimate)
  const t3ForbiddenLine = (t3.match(/PHASE5_FORBIDDEN\s*=\s*\[([^\]]*)\]/) || ['',''])[1];
  assert(!t3ForbiddenLine.includes("'viz-3d'"),    'test_phase3: viz-3d removed from PHASE5_FORBIDDEN');
  assert(!t3ForbiddenLine.includes("'api/summary'"), 'test_phase3: api/summary removed (Phase 6 legitimate)');

  // test_phase4: viz-3d assert line deleted; ANTHROPIC_API_KEY/revenueRange/swapRange KEPT;
  // api/summary absent-check removed (Phase 6 legitimately adds /api/summary fetch to index.html)
  assert(!t4.includes("'viz-3d', 'viz-3d absent"),  'test_phase4: viz-3d assert line deleted');
  assert(t4.includes('ANTHROPIC_API_KEY'),           'test_phase4: ANTHROPIC_API_KEY assert KEPT');
  assert(t4.includes("'revenueRange'"),              'test_phase4: revenueRange assert KEPT');
  assert(t4.includes("'swapRange'"),                 'test_phase4: swapRange assert KEPT');
}

// ─── Summary ─────────────────────────────────────────────────────────────────

console.log(`\n${'─'.repeat(50)}`);
if (failed === 0) {
  console.log(`PASS — ${passed}/${passed + failed} assertions`);
} else {
  console.error(`FAIL — ${failed} failures / ${passed + failed} assertions`);
  process.exit(1);
}
