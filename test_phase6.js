// test_phase6.js — Phase 6 tests: ai-summary module + api/summary.js
// No framework, no fixtures. Run: node test_phase6.js
// Tests: ai-summary module present in index.html, api/summary.js validate/clamp + fallback paths,
//        key-never-on-client (index.html has NO ANTHROPIC_API_KEY/x-api-key/api.anthropic.com),
//        ruleBasedSummary pure+deterministic, attribution strings still present.

'use strict';

const fs   = require('fs');
const path = require('path');

const SRC     = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const API_SRC = fs.readFileSync(path.join(__dirname, 'api', 'summary.js'), 'utf8');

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

// ─── 1. ai-summary module present in index.html ───────────────────────────────

console.log('\n-- ai-summary module present in index.html --');

{
  assert(SRC.includes('ai-summary'), 'ai-summary identifier present in index.html');
  assert(SRC.includes('const aiSummary'), 'aiSummary IIFE present in index.html');
  assert(SRC.includes('summary-btn'), 'summary-btn button element present');
  assert(SRC.includes('id="summary-btn"') || SRC.includes("id='summary-btn'"),
    '#summary-btn element in HTML');
  assert(SRC.includes('AI Summary'), '"AI Summary" button label present');
  assert(SRC.includes('ai-summary-panel'), '#ai-summary-panel div present');
  assert(SRC.includes('Generate summary') || SRC.includes('generate()') || SRC.includes('aiSummary.generate'),
    'generate() call present in button handler');
}

// ─── 2. /api/summary fetch in index.html (client only ever hits this path) ────

console.log('\n-- client fetches /api/summary (not Anthropic directly) --');

{
  assert(SRC.includes('/api/summary'), '/api/summary fetch path present in index.html');
  assert(SRC.includes("fetch('/api/summary'") || SRC.includes('fetch("/api/summary"'),
    'fetch call to /api/summary present in index.html');
}

// ─── 3. KEY NEVER ON CLIENT: index.html must not contain key-bearing strings ──

console.log('\n-- KEY NEVER ON CLIENT: no key artifacts in index.html --');

{
  assert(!SRC.includes('ANTHROPIC_API_KEY'), 'ANTHROPIC_API_KEY absent from index.html (HR)');
  assert(!SRC.includes('x-api-key'),         'x-api-key absent from index.html (HR)');
  assert(!SRC.includes('api.anthropic.com'), 'api.anthropic.com absent from index.html (HR)');
}

// ─── 4. api/summary.js exists and contains required tokens ────────────────────

console.log('\n-- api/summary.js: required tokens present --');

{
  assert(API_SRC.includes('process.env.ANTHROPIC_API_KEY'), 'process.env.ANTHROPIC_API_KEY in api/summary.js');
  assert(API_SRC.includes('https://api.anthropic.com/v1/messages'), 'Anthropic endpoint in api/summary.js');
  assert(API_SRC.includes('claude-haiku-4-5'), 'model claude-haiku-4-5 in api/summary.js');
  assert(API_SRC.includes('fallback: true') || API_SRC.includes('fallback:true'),
    'fallback:true response in api/summary.js');
  assert(API_SRC.includes("method !== 'POST'") || API_SRC.includes('405'),
    '405 method-not-allowed guard in api/summary.js');
  assert(API_SRC.includes('ponytail:'), 'ponytail: comment present in api/summary.js');
}

// ─── 5. api/summary.js: validate + clamp logic present ────────────────────────

console.log('\n-- api/summary.js: validate/clamp logic --');

{
  assert(API_SRC.includes('clampNum') || API_SRC.includes('clamp'),
    'clamp helper present in api/summary.js');
  assert(API_SRC.includes('stripCtrl') || API_SRC.includes('control'),
    'control-char strip present in api/summary.js');
  assert(API_SRC.includes('slice(0, 30)') || API_SRC.includes('.slice(0,30)'),
    'sites array capped at 30 in api/summary.js');
  // Coerce to number (Number() or parseFloat)
  assert(API_SRC.includes('Number(') || API_SRC.includes('parseFloat'),
    'numeric coercion present in api/summary.js');
  // Clamping ranges present (0..1 for coverage, 0..500 for stations, etc.)
  assert(API_SRC.includes('1e9') || API_SRC.includes('1000000000'),
    'upper-bound clamp (1e9) present for northStar/capitalDeployed');
}

// ─── 6. api/summary.js: fallback paths ────────────────────────────────────────

console.log('\n-- api/summary.js: fallback paths --');

{
  // Missing key → fallback (not error)
  const missingKeyPath = API_SRC.includes('!process.env.ANTHROPIC_API_KEY')
    && (API_SRC.includes('fallback: true') || API_SRC.includes('fallback:true'));
  assert(missingKeyPath, 'missing-key → fallback:true path present');

  // Non-200 from Anthropic → fallback
  assert(API_SRC.includes('fetchRes.ok') || API_SRC.includes('.ok'),
    'non-200 upstream → fallback path present');

  // fetch throw → fallback (try/catch around fetch)
  assert(API_SRC.includes('try {') || API_SRC.includes('try{'),
    'try/catch around fetch (network error → fallback) present');

  // JSON parse fail → fallback
  assert(API_SRC.includes('JSON.parse'),
    'JSON.parse of model response present (parse-fail path)');
}

// ─── 7. ruleBasedSummary: pure deterministic, never throws ────────────────────
// This is the ONE runnable check for non-trivial logic per CLAUDE.md.
// Extract ruleBasedSummary from index.html and exercise it.

console.log('\n-- ruleBasedSummary: pure + deterministic + never throws --');

{
  // Extract the function body from the aiSummary IIFE
  // Look for the function definition pattern; trim trailing closing brace
  const fnMatch = SRC.match(/function ruleBasedSummary\(payload\)\s*\{([\s\S]*?)(?=\n  (?:\/\/ |function |return \{))/);
  assert(fnMatch !== null, 'ruleBasedSummary function found in index.html source');

  if (fnMatch) {
    // The regex captures through the closing `}` of the function; trim the final function-closing `}`.
    // The function body ends with `\n  }` (2-space indent closing brace) — strip that.
    let body = fnMatch[1];
    const lastFnClose = body.lastIndexOf('\n  }');
    if (lastFnClose !== -1) body = body.slice(0, lastFnClose);

    let ruleBasedSummary;
    try {
      ruleBasedSummary = new Function('payload', body);
    } catch (e) {
      assert(false, 'ruleBasedSummary evaluates without syntax error', e.message);
    }

    if (ruleBasedSummary) {
      // 1. Non-empty text for a sample payload
      const samplePayload = {
        city: 'Nairobi',
        coverageNow: 0.30,
        coverageAfter: 0.55,
        stations: 5,
        capitalDeployed: 210000,
        northStar: 1.2,
        paybackLow: 8.5,
        paybackHigh: 14.2,
        sites: [
          { rank: 1, label: '-1.286, 36.817', payback: 8.5,  incCoverage: 12 },
          { rank: 2, label: '-1.300, 36.800', payback: 10.1, incCoverage: 8  },
        ],
      };

      let result1;
      try {
        result1 = ruleBasedSummary(samplePayload);
        assert(typeof result1.executiveSummary === 'string' && result1.executiveSummary.length > 0,
          'ruleBasedSummary returns non-empty executiveSummary for sample payload');
        assert(typeof result1.perSiteRationale === 'object',
          'ruleBasedSummary returns perSiteRationale object');
        assert(Object.keys(result1.perSiteRationale).length === 2,
          'ruleBasedSummary per-site rationale has 2 entries (one per site)', Object.keys(result1.perSiteRationale).length);
      } catch (e) {
        assert(false, 'ruleBasedSummary does not throw on sample payload', e.message);
      }

      // 2. Never throws on missing/null fields
      const missingFields = [
        null,
        undefined,
        {},
        { city: null, coverageNow: null, coverageAfter: NaN, stations: undefined, sites: null },
        { city: '', coverageNow: -5, coverageAfter: Infinity, stations: -1, sites: [] },
      ];
      for (const p of missingFields) {
        let threw = false;
        try {
          const r = ruleBasedSummary(p);
          assert(typeof r.executiveSummary === 'string',
            `ruleBasedSummary returns string executiveSummary for payload: ${JSON.stringify(p)}`);
        } catch (e) {
          threw = true;
          assert(false, `ruleBasedSummary must not throw on missing fields (payload: ${JSON.stringify(p)})`, e.message);
        }
      }

      // 3. Deterministic: same input → same output
      const r1 = ruleBasedSummary(samplePayload);
      const r2 = ruleBasedSummary(samplePayload);
      assert(r1.executiveSummary === r2.executiveSummary,
        'ruleBasedSummary is deterministic: same input → same output');
    }
  }
}

// ─── 8. Clamp logic: out-of-range inputs handled ──────────────────────────────
// Extract validatePayload from api/summary.js and exercise clamp/coerce.

console.log('\n-- api/summary.js: clamp/coerce out-of-range inputs --');

{
  // Extract clampNum from api/summary.js
  const clampMatch = API_SRC.match(/function clampNum\(val, min, max\)\s*\{([\s\S]*?)\n\}/);
  assert(clampMatch !== null, 'clampNum function extractable from api/summary.js');

  if (clampMatch) {
    let clampNum;
    try {
      clampNum = new Function('val', 'min', 'max', clampMatch[1]);
    } catch (e) {
      assert(false, 'clampNum evaluates without error', e.message);
    }

    if (clampNum) {
      assert(clampNum(-5, 0, 1) === 0,                  'clampNum(-5, 0, 1) = 0 (negative clamped to min)');
      assert(clampNum(999, 0, 1) === 1,                 'clampNum(999, 0, 1) = 1 (too large clamped to max)');
      assert(clampNum(Infinity, 0, 1) === 0 || clampNum(Infinity, 0, 1) === 1,
        'clampNum(Infinity, 0, 1) is finite (Infinity clamped to min or max)');
      assert(!isFinite(NaN) && clampNum(NaN, 0, 1) === 0, 'clampNum(NaN, 0, 1) = 0 (NaN → min)');
      assert(clampNum('0.5', 0, 1) === 0.5,             'clampNum("0.5", 0, 1) = 0.5 (string coerced)');
    }
  }

  // Verify sites array cap at 30 (string assertion)
  assert(API_SRC.includes('slice(0, 30)') || API_SRC.includes('.slice(0,30)'),
    'sites array capped at 30 in validatePayload');
}

// ─── 9. Attribution: all 4 strings still present in index.html ────────────────

console.log('\n-- attribution strings still present in index.html --');

{
  assert(SRC.includes('Map © OpenFreeMap'),                '(re-check) Map © OpenFreeMap present');
  assert(SRC.includes('© OpenMapTiles'),                   '(re-check) © OpenMapTiles present');
  assert(SRC.includes('Data © OpenStreetMap contributors'), '(re-check) Data © OpenStreetMap contributors present');
  assert(SRC.includes('Weather by Open-Meteo'),            '(re-check) Weather by Open-Meteo present');
}

// ─── 10. .gitignore exists and contains .env ──────────────────────────────────

console.log('\n-- .gitignore present and correct --');

{
  let gitignore = '';
  try { gitignore = fs.readFileSync(path.join(__dirname, '.gitignore'), 'utf8'); } catch (_) {}
  assert(gitignore.includes('.env'),        '.gitignore contains .env');
  assert(gitignore.includes('.env.local'),  '.gitignore contains .env.local');
  assert(gitignore.includes('.vercel'),     '.gitignore contains .vercel');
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
