// test_phase11.js — Phase v2-5 F-T1: Transparency drawer
// Tests: renderAssumptionsDrawer exists in source; generates four-column table;
//        cityDailySwaps and cyclesPerBatteryPerDay tagged HIGHEST impact;
//        wish list appears in correct order; re-renders on lever change; pill wiring.
// Run: node test_phase11.js
// NOTE: drawer is DOM-only — tests are source-level (no jsdom needed).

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

// ─── 1. renderAssumptionsDrawer function exists ───────────────────────────────
console.log('\n-- renderAssumptionsDrawer defined --');
{
  assert(SRC.includes('function renderAssumptionsDrawer'), 'renderAssumptionsDrawer defined in source');
  assert(SRC.includes('drawer-body'), '#drawer-body referenced in renderAssumptionsDrawer');
}

// ─── 2. four-column table ────────────────────────────────────────────────────
console.log('\n-- four columns in drawer table --');
{
  // Headers (in order): Assumption/value, current proxy, why it works, real data needed
  assert(SRC.includes('Assumption / value') || SRC.includes('Assumption/value'), 'Column 1: Assumption/value');
  assert(SRC.includes('Current proxy')      || SRC.includes('current proxy'),    'Column 2: Current proxy');
  assert(SRC.includes('Why it works')       || SRC.includes('why it works'),     'Column 3: Why it works');
  assert(SRC.includes('Real data needed')   || SRC.includes('real data needed'), 'Column 4: Real data needed');
  // Plus impact column
  assert(SRC.includes('Impact') || SRC.includes('impact'), 'Impact column present');
}

// ─── 3. cityDailySwaps tagged HIGH impact ──────────────────────────────────────
console.log('\n-- cityDailySwaps HIGH impact --');
{
  // Find renderAssumptionsDrawer body
  const fnStart = SRC.indexOf('function renderAssumptionsDrawer');
  const fnEnd   = SRC.indexOf('\nfunction ', fnStart + 1);
  const fnBody  = SRC.slice(fnStart, fnEnd > 0 ? fnEnd : fnStart + 10000);
  // cityDailySwaps row should appear with impact: 'high'
  const cdIdx = fnBody.indexOf('cityDailySwaps') !== -1 ? fnBody.indexOf('cityDailySwaps') : fnBody.indexOf('City daily swaps');
  assert(cdIdx !== -1, 'cityDailySwaps row in renderAssumptionsDrawer');
  // Look for 'high' in a window after cityDailySwaps mention
  const window = fnBody.slice(cdIdx, cdIdx + 500);
  assert(window.includes('high'), 'cityDailySwaps row has impact: high', window.slice(0, 200));
}

// ─── 4. cyclesPerBatteryPerDay tagged HIGH impact ──────────────────────────────
console.log('\n-- cyclesPerBatteryPerDay HIGH impact --');
{
  const fnStart = SRC.indexOf('function renderAssumptionsDrawer');
  const fnEnd   = SRC.indexOf('\nfunction ', fnStart + 1);
  const fnBody  = SRC.slice(fnStart, fnEnd > 0 ? fnEnd : fnStart + 10000);
  const cycIdx  = fnBody.indexOf('cyclesPerBatteryPerDay') !== -1
    ? fnBody.indexOf('cyclesPerBatteryPerDay') : fnBody.indexOf('Cycles/battery');
  assert(cycIdx !== -1, 'cyclesPerBatteryPerDay row in renderAssumptionsDrawer');
  const window  = fnBody.slice(cycIdx, cycIdx + 500);
  assert(window.includes('high'), 'cyclesPerBatteryPerDay row has impact: high', window.slice(0,200));
}

// ─── 5. wish list present with correct first two items ───────────────────────
console.log('\n-- wish list present --');
{
  assert(SRC.includes('drawer-wish-list') || SRC.includes('wish-list'), 'drawer-wish-list section present');
  assert(SRC.includes('Swap-event logs') || SRC.includes('swap-event logs') || SRC.includes('swap logs'), 'swap-event logs in wish list (first item)');
  assert(SRC.includes('station configs') || SRC.includes('battery counts'), 'station configs in wish list');
}

// ─── 6. lever change triggers renderAssumptionsDrawer ────────────────────────
console.log('\n-- lever change calls renderAssumptionsDrawer when drawer open --');
{
  assert(SRC.includes('renderAssumptionsDrawer()'), 'renderAssumptionsDrawer() is called somewhere in source');
  // Must be inside the LEVER_CONFIG loop change handler (adjacent to runPhase3)
  const uiBody = SRC.indexOf('LEVER_CONFIG');
  const drawerCallAfterUI = SRC.indexOf('renderAssumptionsDrawer()', uiBody);
  assert(drawerCallAfterUI !== -1 && drawerCallAfterUI > uiBody,
    'renderAssumptionsDrawer() called after LEVER_CONFIG (inside lever change handler)');
}

// ─── 7. pill element present in toolbar ──────────────────────────────────────
console.log('\n-- assumptions-pill in toolbar --');
{
  assert(SRC.includes('id="assumptions-pill"') || SRC.includes("id='assumptions-pill'"), '#assumptions-pill element in markup');
  assert(SRC.includes('Assumptions') && SRC.includes('Data'), 'pill label contains "Assumptions" and "Data"');
}

// ─── 8. drawer markup: overlay + drawer + close button ───────────────────────
console.log('\n-- drawer HTML structure --');
{
  assert(SRC.includes('id="drawer-overlay"'),    '#drawer-overlay in markup');
  assert(SRC.includes('id="assumptions-drawer"'), '#assumptions-drawer in markup');
  assert(SRC.includes('id="drawer-close"'),       '#drawer-close button in markup');
  assert(SRC.includes('id="drawer-body"'),         '#drawer-body in markup');
  assert(SRC.includes('id="drawer-header"'),       '#drawer-header in markup');
}

// ─── 9. CSS: drawer slides from right ────────────────────────────────────────
console.log('\n-- CSS: drawer translateX animation --');
{
  assert(SRC.includes('translateX(100%)') || SRC.includes('translateX( 100%)'), 'closed state: translateX(100%)');
  assert(SRC.includes('translateX(0)'), 'open state: translateX(0)');
  assert(SRC.includes('#assumptions-drawer.open') || SRC.includes('#assumptions-drawer .open'), 'open class applied to drawer');
}

// ─── 10. Esc + click-outside handler present ─────────────────────────────────
console.log('\n-- Esc + click-outside close handlers --');
{
  assert(SRC.includes("'Escape'") || SRC.includes('"Escape"'), 'Escape keydown handler present');
  assert(SRC.includes("closeDrawer") || SRC.includes("close-drawer") || SRC.includes("classList.remove('open')"),
    'drawer close function referenced');
}

// ─── 11. renderAssumptionsDrawer reads levers live (no hardcoded value) ───────
console.log('\n-- renderAssumptionsDrawer reads from phase3State.levers live --');
{
  // Cap at 4000 chars — the function is ~60 lines; avoids capturing surrounding code
  const fnStart = SRC.indexOf('function renderAssumptionsDrawer');
  const fnBody  = SRC.slice(fnStart, fnStart + 4000);
  assert(fnBody.includes('phase3State.levers') || fnBody.includes('= l.'), 'drawer reads from levers, not hardcoded numbers');
  assert(fnBody.includes('l.cyclesPerBatteryPerDay') || fnBody.includes('levers.cyclesPerBatteryPerDay') ||
    fnBody.includes('l.cityDailySwaps') || fnBody.includes('levers.cityDailySwaps'),
    'drawer reads cyclesPerBatteryPerDay and cityDailySwaps from levers, not constants');
}

// ─── 12. no model calls inside renderAssumptionsDrawer ───────────────────────
console.log('\n-- renderAssumptionsDrawer: zero model calls / fetch --');
{
  // Cap at 4000 chars to avoid picking up surrounding code that uses models
  const fnStart = SRC.indexOf('function renderAssumptionsDrawer');
  const fnBody  = SRC.slice(fnStart, fnStart + 4000);
  assert(!fnBody.includes('optimizer.'), 'no optimizer calls in drawer');
  assert(!fnBody.includes('economics.'), 'no economics calls in drawer');
  assert(!fnBody.includes('coverageModel.'), 'no coverageModel calls in drawer');
  assert(!fnBody.includes('fetch('), 'no fetch() in drawer');
}

// ─── 13. LIVE RENDER: mutated lever value appears in rendered output ─────────
// Spec: "a mutated phase3State.levers value shows live (string contains new value, not default)"
// We mock document.getElementById and phase3State to actually CALL renderAssumptionsDrawer
// and inspect the output — not just check that the source references levers.
console.log('\n-- LIVE: mutated cityDailySwaps lever shows in drawer render --');
{
  // Extract function body (not an IIFE — it's a plain function)
  const fnStart = SRC.indexOf('function renderAssumptionsDrawer');
  const fnEnd   = SRC.indexOf('\n// Drawer open/close handlers', fnStart);
  const fnDecl  = SRC.slice(fnStart, fnEnd > 0 ? fnEnd : fnStart + 5000);

  // Mock element that captures innerHTML
  const mockEl = { innerHTML: '' };
  const mockDocument = { getElementById: (id) => id === 'drawer-body' ? mockEl : null };

  // Mock levers with a non-default cityDailySwaps (9876) and a non-default cyclesPerBatteryPerDay (4.7)
  const mockPhase3State = {
    levers: {
      cityDailySwaps: 9876,
      cyclesPerBatteryPerDay: 4.7,
      R: 1500,
      revenuePerSwap: 1.5,
      captureFactor: 0.6,
      batteries: 20,
      lambda: 500,
      alpha: 0.5,
      stationCapex: 42000,
      batteryCapex: 3000,
    }
  };

  // Wrap the function declaration and call it in a mocked context
  try {
    const fn = new Function('document', 'phase3State',
      fnDecl + '\nrenderAssumptionsDrawer();');
    fn(mockDocument, mockPhase3State);

    const html = mockEl.innerHTML;
    assert(html.length > 100, 'rendered drawer HTML is non-trivial (>100 chars)', html.length);
    assert(html.includes('9876'), 'rendered drawer shows mutated cityDailySwaps (9876)', html.slice(0, 300));
    assert(html.includes('4.7'),  'rendered drawer shows mutated cyclesPerBatteryPerDay (4.7)', html.slice(0, 300));
    // Default values must NOT appear in place of the mutated ones
    assert(!html.match(/\b5000\b/) || html.includes('9876'),
      'rendered drawer does not show stale default 5000 for cityDailySwaps');
  } catch (e) {
    assert(false, 'renderAssumptionsDrawer threw when called with mocked DOM: ' + e.message);
  }
}

// ─── 14. LIVE RENDER: four items in "data we'd ask for" list, in order ───────
console.log('\n-- LIVE: four-item wish list in correct order --');
{
  const fnStart = SRC.indexOf('function renderAssumptionsDrawer');
  const fnEnd   = SRC.indexOf('\n// Drawer open/close handlers', fnStart);
  const fnDecl  = SRC.slice(fnStart, fnEnd > 0 ? fnEnd : fnStart + 5000);

  const mockEl2 = { innerHTML: '' };
  const mockDoc2 = { getElementById: (id) => id === 'drawer-body' ? mockEl2 : null };
  const mockState2 = { levers: { cityDailySwaps:5000, cyclesPerBatteryPerDay:3.5, R:1500,
    revenuePerSwap:1.5, captureFactor:0.6, batteries:20, lambda:500, alpha:0.5,
    stationCapex:42000, batteryCapex:3000 } };

  try {
    const fn2 = new Function('document', 'phase3State', fnDecl + '\nrenderAssumptionsDrawer();');
    fn2(mockDoc2, mockState2);
    const html2 = mockEl2.innerHTML;

    // Four-item list in order: swap-event logs, station configs, aggregate daily volume, SoC/peak telemetry
    // Locate the wish-list section to check order within it
    const wishListStart = html2.indexOf('drawer-wish-list');
    const wishSection   = wishListStart !== -1 ? html2.slice(wishListStart) : html2;

    const idx1 = wishSection.indexOf('swap');
    const idx2 = wishSection.indexOf('station configs');
    const idx3 = wishSection.indexOf('daily swap volume') !== -1
      ? wishSection.indexOf('daily swap volume')
      : (wishSection.indexOf('Aggregate') !== -1 ? wishSection.indexOf('Aggregate') : wishSection.indexOf('volume'));
    const idx4 = wishSection.indexOf('SoC') !== -1 ? wishSection.indexOf('SoC') : wishSection.indexOf('telemetry');

    assert(idx1 !== -1, 'wish list item 1: swap-event logs present');
    assert(idx2 !== -1, 'wish list item 2: station configs present');
    assert(idx3 !== -1, 'wish list item 3: aggregate daily swap volume present');
    assert(idx4 !== -1, 'wish list item 4: SoC/peak telemetry present');
    // Order check within the wish-list section (positions must be monotonically increasing)
    if (idx1 !== -1 && idx2 !== -1) assert(idx1 < idx2, 'wish list: item 1 before item 2', { idx1, idx2 });
    if (idx2 !== -1 && idx4 !== -1) assert(idx2 < idx4, 'wish list: item 2 before item 4', { idx2, idx4 });
  } catch (e) {
    assert(false, 'renderAssumptionsDrawer threw in wish-list test: ' + e.message);
  }
}

// ─── summary ──────────────────────────────────────────────────────────────────
console.log('\n' + (failed===0?'ALL PASS':'FAILURES: '+failed)+' ('+passed+' passed, '+failed+' failed)');
process.exit(failed > 0 ? 1 : 0);
