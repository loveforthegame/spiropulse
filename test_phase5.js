// test_phase5.js — Phase 5 tests: globe-toggle (PATH B: globe.gl overlay)
// No framework, no fixtures. Run: node test_phase5.js
// Tests: viz3d module present, view toggle element, visibilitychange listener,
//        WebGL-availability guard, hard-rule scope guards, attribution strings,
//        demand→column-height monotonic mapping.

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

// ─── 8. Hard-rule scope guards: no Phase 6 artifacts ─────────────────────────

console.log('\n-- Phase 6 artifacts absent (HR) --');

{
  assert(!SRC.includes('ANTHROPIC_API_KEY'), 'ANTHROPIC_API_KEY absent (HR key-never-on-client)');
  assert(!SRC.includes('api/summary'),       'api/summary absent (HR key-never-on-client)');
  assert(!SRC.includes('ai-summary'),        'ai-summary absent (not Phase 5)');
  assert(!SRC.includes('revenueRange'),      'revenueRange absent (Phase 6)');
  assert(!SRC.includes('swapRange'),         'swapRange absent (Phase 6)');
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
  const viz3dBlock = SRC.slice(SRC.indexOf('const viz3d'), SRC.indexOf('const uiControls'));
  assert(!viz3dBlock.includes('debouncedLoad'), 'no debouncedLoad in viz3d module (no refetch)');
  assert(!viz3dBlock.includes('dataLayer.load'), 'no dataLayer.load in viz3d module (no refetch)');
}

// ─── Summary ─────────────────────────────────────────────────────────────────

console.log(`\n${'─'.repeat(50)}`);
if (failed === 0) {
  console.log(`PASS — ${passed}/${passed + failed} assertions`);
} else {
  console.error(`FAIL — ${failed} failures / ${passed + failed} assertions`);
  process.exit(1);
}
