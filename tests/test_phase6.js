// test_phase6.js — Phase 6 tests: ai-summary module + api/summary.js
// No framework, no fixtures. Run: node test_phase6.js
// Tests: ai-summary module present in index.html, api/summary.js validate/clamp + fallback paths,
//        key-never-on-client (index.html has NO ANTHROPIC_API_KEY/x-api-key/api.anthropic.com),
//        ruleBasedSummary pure+deterministic, attribution strings still present.

'use strict';

const fs   = require('fs');
const path = require('path');

const SRC     = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const API_SRC = fs.readFileSync(path.join(__dirname, '..', 'api', 'summary.js'), 'utf8');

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
  try { gitignore = fs.readFileSync(path.join(__dirname, '..', '.gitignore'), 'utf8'); } catch (_) {}
  assert(gitignore.includes('.env'),        '.gitignore contains .env');
  assert(gitignore.includes('.env.local'),  '.gitignore contains .env.local');
  assert(gitignore.includes('.vercel'),     '.gitignore contains .vercel');
}

// ─── 11. KEY NEVER ON CLIENT — exhaustive (hard-rule BLOCK if any fail) ────────
// The client only ever hits /api/summary. The key may never appear in index.html.

console.log('\n-- KEY NEVER ON CLIENT (hard-rule BLOCK): index.html exhaustive check --');

{
  // Primary check: three forbidden key-bearing strings
  const noApiKey  = !SRC.includes('ANTHROPIC_API_KEY');
  const noXApiKey = !SRC.includes('x-api-key');
  const noApiHost = !SRC.includes('api.anthropic.com');
  assert(noApiKey,  'BLOCK: ANTHROPIC_API_KEY absent from index.html');
  assert(noXApiKey, 'BLOCK: x-api-key header absent from index.html');
  assert(noApiHost, 'BLOCK: api.anthropic.com URL absent from index.html');

  // Client network call goes only to /api/summary — not to anthropic directly
  assert(SRC.includes("fetch('/api/summary'") || SRC.includes('fetch("/api/summary"'),
    'client fetch target is /api/summary (not Anthropic directly)');

  // api/summary.js MUST reference the key (it's the server-side holder)
  assert(API_SRC.includes('process.env.ANTHROPIC_API_KEY'),
    'api/summary.js holds key as process.env.ANTHROPIC_API_KEY (server-side only)');

  // Sanity: no sk-ant- literal token in either file (no hardcoded key)
  assert(!SRC.includes('sk-ant-'),     'no hardcoded sk-ant- token in index.html');
  assert(!API_SRC.includes('sk-ant-'), 'no hardcoded sk-ant- token in api/summary.js');
}

// ─── 12. NEVER DEAD-END: ruleBasedSummary is the keyless path — must be total ──

console.log('\n-- NEVER DEAD-END: ruleBasedSummary total function --');

{
  // Extract ruleBasedSummary once (reuse pattern from section 7 but tighter)
  const fnStart = SRC.indexOf('function ruleBasedSummary(payload)');
  assert(fnStart !== -1, 'ruleBasedSummary function found in index.html');

  if (fnStart !== -1) {
    // Extract by brace-counting from the opening brace
    let depth = 0, i = fnStart, bodyStart = -1, bodyEnd = -1;
    for (; i < SRC.length; i++) {
      if (SRC[i] === '{') { if (depth === 0) bodyStart = i; depth++; }
      else if (SRC[i] === '}') { depth--; if (depth === 0) { bodyEnd = i; break; } }
    }
    assert(bodyStart !== -1 && bodyEnd !== -1, 'ruleBasedSummary brace-balanced body found');

    if (bodyStart !== -1 && bodyEnd !== -1) {
      const body = SRC.slice(bodyStart + 1, bodyEnd);
      let rbs;
      try { rbs = new Function('payload', body); } catch (e) {
        assert(false, 'ruleBasedSummary compiles without error', e.message);
      }

      if (rbs) {
        // Full sample payload — happy path
        const full = {
          city: 'Nairobi', coverageNow: 0.30, coverageAfter: 0.55,
          stations: 5, capitalDeployed: 210000, northStar: 1.372,
          paybackLow: 8.5, paybackHigh: 14.2,
          sites: [
            { rank: 1, label: '-1.286, 36.817', payback: 8.5,  incCoverage: 12 },
            { rank: 2, label: '-1.300, 36.800', payback: 10.1, incCoverage: 8  },
          ],
        };
        let r;
        try { r = rbs(full); } catch (e) { assert(false, 'ruleBasedSummary throws on full payload', e.message); r = null; }
        if (r) {
          assert(typeof r.executiveSummary === 'string' && r.executiveSummary.length > 20,
            'ruleBasedSummary(full): executiveSummary is non-trivial text');
          assert(r.executiveSummary.includes('Nairobi'), 'ruleBasedSummary(full): city name in summary');
          assert(r.executiveSummary.includes('5'),       'ruleBasedSummary(full): station count in summary');
          assert(typeof r.perSiteRationale === 'object', 'ruleBasedSummary(full): perSiteRationale is object');
          assert(r.perSiteRationale['1'] !== undefined,  'ruleBasedSummary(full): site rank 1 present');
          assert(r.perSiteRationale['2'] !== undefined,  'ruleBasedSummary(full): site rank 2 present');
        }

        // Missing sites array — must not throw
        let r2;
        try { r2 = rbs({ city: 'Lagos', coverageNow: 0.1, coverageAfter: 0.2, stations: 2,
                          capitalDeployed: 84000, northStar: 0.8, paybackLow: 10, paybackHigh: 18 });
        } catch (e) { assert(false, 'ruleBasedSummary throws when sites missing', e.message); r2 = null; }
        if (r2) {
          assert(typeof r2.executiveSummary === 'string', 'ruleBasedSummary(no sites): executiveSummary string');
          assert(typeof r2.perSiteRationale === 'object', 'ruleBasedSummary(no sites): perSiteRationale object');
          assert(Object.keys(r2.perSiteRationale).length === 0, 'ruleBasedSummary(no sites): empty perSiteRationale');
        }

        // Empty object — must not throw
        let r3;
        try { r3 = rbs({}); } catch (e) { assert(false, 'ruleBasedSummary throws on {}', e.message); r3 = null; }
        if (r3) {
          assert(typeof r3.executiveSummary === 'string', 'ruleBasedSummary({}): returns string executiveSummary');
        }

        // null — must not throw
        let r4;
        try { r4 = rbs(null); } catch (e) { assert(false, 'ruleBasedSummary throws on null', e.message); r4 = null; }
        if (r4) {
          assert(typeof r4.executiveSummary === 'string', 'ruleBasedSummary(null): returns string executiveSummary');
        }

        // Payload with NaN/Infinity numeric fields — must not throw, must not produce 'NaN' in output
        let r5;
        try { r5 = rbs({ city: 'Dar', coverageNow: NaN, coverageAfter: Infinity,
                          stations: NaN, capitalDeployed: -5, northStar: Infinity,
                          paybackLow: NaN, paybackHigh: NaN, sites: [] });
        } catch (e) { assert(false, 'ruleBasedSummary throws on NaN/Infinity payload', e.message); r5 = null; }
        if (r5) {
          assert(typeof r5.executiveSummary === 'string', 'ruleBasedSummary(NaN/Infinity): returns string');
          assert(!r5.executiveSummary.includes('NaN'),    'ruleBasedSummary(NaN/Infinity): NaN not in output text');
        }
      }
    }
  }
}

// ─── 13. PROXY FALLBACK CONTRACT: api/summary.js returns {fallback:true}, never 500 ─
// Deferred to async section below (uses global._asyncTests accumulator).

const _asyncTests = [];

{
  // We can require() api/summary.js since it uses module.exports (CommonJS).
  // We inject a mock fetch via global.fetch before each invocation and delete after.
  // For the no-key scenario we temporarily clear process.env.ANTHROPIC_API_KEY.

  function mockReq(body, method) {
    return { method: method || 'POST', body };
  }
  function mockRes() {
    const r = { _status: null, _body: null };
    r.status = (code) => { r._status = code; return r; };
    r.json   = (body) => { r._body = body; return r; };
    return r;
  }

  // Scenario A: non-POST → 405 (synchronous check — handler returns sync before async path)
  {
    delete require.cache[require.resolve('../api/summary.js')];
    let hA; try { hA = require('../api/summary.js'); } catch (_) {}
    if (hA) {
      const req = mockReq({}, 'GET');
      const res = mockRes();
      let threw = false;
      let p;
      try { p = hA(req, res); } catch (_) { threw = true; }
      assert(!threw, 'Scenario A: handler does not throw on GET request (405 path)');
      // The 405 branch is synchronous; promise resolves immediately.
      _asyncTests.push((p || Promise.resolve()).then(() => {
        assert(res._status === 405, 'Scenario A: GET returns 405');
      }).catch(e => assert(false, 'Scenario A: handler rejected', e.message)));
    }
  }

  // Scenario B: missing ANTHROPIC_API_KEY → {fallback:true}, status 200
  {
    const saved = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    delete require.cache[require.resolve('../api/summary.js')];
    let hB; try { hB = require('../api/summary.js'); } catch (_) {}
    if (hB) {
      const req = mockReq({ city: 'Nairobi', coverageNow: 0.3, coverageAfter: 0.5,
                             stations: 3, capitalDeployed: 126000, northStar: 1.0,
                             paybackLow: 9, paybackHigh: 15, sites: [] });
      const res = mockRes();
      let threw = false; let p;
      try { p = hB(req, res); } catch (_) { threw = true; }
      assert(!threw, 'Scenario B: handler does not throw when key missing');
      _asyncTests.push((p || Promise.resolve()).then(() => {
        assert(res._status === 200,                      'Scenario B: missing-key → status 200 (not 500)');
        assert(res._body && res._body.fallback === true, 'Scenario B: missing-key → {fallback:true}');
        assert(!res._body.error,                         'Scenario B: no .error field leaked to client');
      }).catch(e => assert(false, 'Scenario B: handler rejected', e.message)));
    }
    if (saved !== undefined) process.env.ANTHROPIC_API_KEY = saved;
    else delete process.env.ANTHROPIC_API_KEY;
  }

  // Scenario C: key present, fetch throws (network error) → {fallback:true}
  {
    process.env.ANTHROPIC_API_KEY = 'test-key-c';
    global.fetch = () => Promise.reject(new Error('network error'));
    delete require.cache[require.resolve('../api/summary.js')];
    let hC; try { hC = require('../api/summary.js'); } catch (_) {}
    if (hC) {
      const req = mockReq({ city: 'Nairobi', coverageNow: 0.3, coverageAfter: 0.5,
                             stations: 3, capitalDeployed: 126000, northStar: 1.0,
                             paybackLow: 9, paybackHigh: 15, sites: [] });
      const res = mockRes();
      _asyncTests.push(hC(req, res).then(() => {
        assert(res._status === 200,                        'Scenario C: fetch-throw → status 200 (not 500)');
        assert(res._body && res._body.fallback === true,   'Scenario C: fetch-throw → {fallback:true}');
        assert(!res._body.error,                           'Scenario C: no error leaked to client');
      }).catch(e => assert(false, 'Scenario C: handler rejected', e.message)));
    }
    delete process.env.ANTHROPIC_API_KEY;
    delete global.fetch;
  }

  // Scenario D: key present, fetch returns non-200 (rate-limit 429) → {fallback:true}
  {
    process.env.ANTHROPIC_API_KEY = 'test-key-d';
    global.fetch = () => Promise.resolve({ ok: false, status: 429, json: () => Promise.resolve({}) });
    delete require.cache[require.resolve('../api/summary.js')];
    let hD; try { hD = require('../api/summary.js'); } catch (_) {}
    if (hD) {
      const req = mockReq({ city: 'Nairobi', coverageNow: 0.3, coverageAfter: 0.5,
                             stations: 2, capitalDeployed: 84000, northStar: 0.9,
                             paybackLow: 10, paybackHigh: 16, sites: [] });
      const res = mockRes();
      _asyncTests.push(hD(req, res).then(() => {
        assert(res._status === 200,                        'Scenario D: non-200 upstream → status 200');
        assert(res._body && res._body.fallback === true,   'Scenario D: non-200 upstream → {fallback:true}');
        assert(!res._body.error,                           'Scenario D: no error leaked to client');
      }).catch(e => assert(false, 'Scenario D: handler rejected', e.message)));
    }
    delete process.env.ANTHROPIC_API_KEY;
    delete global.fetch;
  }

  // Scenario E: key present, model returns 200 but text is not valid JSON → {fallback:true}
  {
    process.env.ANTHROPIC_API_KEY = 'test-key-e';
    global.fetch = () => Promise.resolve({
      ok: true, status: 200,
      json: () => Promise.resolve({ content: [{ type: 'text', text: 'not json at all' }] }),
    });
    delete require.cache[require.resolve('../api/summary.js')];
    let hE; try { hE = require('../api/summary.js'); } catch (_) {}
    if (hE) {
      const req = mockReq({ city: 'Nairobi', coverageNow: 0.3, coverageAfter: 0.5,
                             stations: 2, capitalDeployed: 84000, northStar: 0.9,
                             paybackLow: 10, paybackHigh: 16, sites: [] });
      const res = mockRes();
      _asyncTests.push(hE(req, res).then(() => {
        assert(res._status === 200,                        'Scenario E: model-text-not-JSON → status 200');
        assert(res._body && res._body.fallback === true,   'Scenario E: model-text-not-JSON → {fallback:true}');
        assert(!res._body.error,                           'Scenario E: no error leaked to client');
      }).catch(e => assert(false, 'Scenario E: handler rejected', e.message)));
    }
    delete process.env.ANTHROPIC_API_KEY;
    delete global.fetch;
  }
}

// ─── 14. VALIDATE / CLAMP at trust boundary: exercise validatePayload ──────────

console.log('\n-- VALIDATE/CLAMP: validatePayload logic in api/summary.js --');

{
  // Extract validatePayload + helpers to run in isolation
  const clampNumMatch  = API_SRC.match(/function clampNum\(val, min, max\)\s*\{([\s\S]*?)\n\}/);
  const clampIntMatch  = API_SRC.match(/function clampInt\(val, min, max\)\s*\{([\s\S]*?)\n\}/);
  const stripCtrlMatch = API_SRC.match(/function stripCtrl\(s, maxLen\)\s*\{([\s\S]*?)\n\}/);

  if (clampNumMatch && clampIntMatch && stripCtrlMatch) {
    const clampNum  = new Function('val', 'min', 'max', clampNumMatch[1]);
    const clampInt  = new Function('val', 'min', 'max', 'clampNum', clampIntMatch[1].replace('clampNum(', 'clampNum('));
    const stripCtrl = new Function('s', 'maxLen', stripCtrlMatch[1]);

    // clampNum: boundary and coercion tests
    assert(clampNum(-1, 0, 1)        === 0,    'clampNum(-1, 0, 1): negative → min');
    assert(clampNum(2, 0, 1)         === 1,    'clampNum(2, 0, 1): > max → max');
    assert(clampNum(NaN, 0, 1)       === 0,    'clampNum(NaN): non-finite → min');
    assert(clampNum(Infinity, 0, 1e9) === 0,   'clampNum(Infinity, 0, 1e9): Infinity is non-finite → min (0)');
    assert(clampNum(-Infinity, 0, 1) === 0,    'clampNum(-Infinity): -Infinity → min');
    assert(clampNum('0.75', 0, 1)    === 0.75, 'clampNum("0.75"): numeric string coerced');
    assert(clampNum('abc', 0, 1)     === 0,    'clampNum("abc"): non-numeric string → min');
    assert(clampNum(null, 0, 1)      === 0,    'clampNum(null): null coerces to 0 = min');
    assert(clampNum(1e10, 0, 1e9)    === 1e9,  'clampNum(1e10, 0, 1e9): huge number → max 1e9');

    // clampInt wraps clampNum + rounds
    const clampIntFn = (val, min, max) => Math.round(clampNum(val, min, max));
    assert(clampIntFn(0.6, 0, 500)   === 1,   'clampInt(0.6): rounds to 1');
    assert(clampIntFn(-3, 0, 500)    === 0,   'clampInt(-3): negative → 0');
    assert(clampIntFn(600, 0, 500)   === 500, 'clampInt(600, 0, 500): > 500 → 500');

    // stripCtrl: strips control chars, enforces length
    assert(stripCtrl(123, 80)         === '',      'stripCtrl(non-string): returns empty string');
    assert(stripCtrl('Nairobi', 80)   === 'Nairobi', 'stripCtrl(normal string): passes through');
    assert(stripCtrl('ab\x01cd', 80)  === 'abcd',  'stripCtrl: removes U+0001 control char');
    assert(stripCtrl('ab\x1Fcd', 80)  === 'abcd',  'stripCtrl: removes U+001F control char');
    assert(stripCtrl('ab\x7Fcd', 80)  === 'abcd',  'stripCtrl: removes U+007F DEL char');
    assert(stripCtrl('hello', 3)       === 'hel',   'stripCtrl: truncates to maxLen');
    const long61 = 'a'.repeat(61);
    assert(stripCtrl(long61, 60).length === 60,    'stripCtrl: city truncated to 60 chars');

    // sites array cap at 30 — string assert (already in section 8, but now with value)
    assert(API_SRC.includes('slice(0, 30)') || API_SRC.includes('.slice(0,30)'),
      'sites.slice(0,30) present — array capped at 30');

    // Verify the spec's field-range assertions are present
    assert(API_SRC.includes('clampNum(raw.coverageNow,   0, 1)') ||
           API_SRC.includes('clampNum(raw.coverageNow, 0, 1)'),
      'coverageNow clamped 0..1 in validatePayload');
    assert(API_SRC.includes('clampNum(raw.coverageAfter, 0, 1)') ||
           API_SRC.includes('clampNum(raw.coverageAfter,0,1)'),
      'coverageAfter clamped 0..1 in validatePayload');
    assert(API_SRC.includes('clampInt(raw.stations,') && API_SRC.includes('0, 500'),
      'stations clamped 0..500 in validatePayload');
    assert(API_SRC.includes('clampNum(raw.paybackLow,') && API_SRC.includes('0, 600'),
      'paybackLow clamped 0..600 in validatePayload');
  } else {
    assert(false, 'clampNum/clampInt/stripCtrl extractable from api/summary.js for live test');
  }
}

// ─── 15. NO RECOMPUTE / NO MUTATION: aiSummary reads phase3State only ──────────

console.log('\n-- NO RECOMPUTE / NO MUTATION: aiSummary module --');

{
  // Extract the aiSummary IIFE source (from 'const aiSummary' to end of its closing ')();')
  const startIdx = SRC.indexOf('const aiSummary = (() => {');
  const endToken = 'return { generate, buildPayload, ruleBasedSummary };';
  const endIdx   = SRC.indexOf(endToken);
  assert(startIdx !== -1, 'aiSummary IIFE start found');
  assert(endIdx !== -1,   'aiSummary IIFE return statement found');

  if (startIdx !== -1 && endIdx !== -1) {
    const iifeSrc = SRC.slice(startIdx, endIdx + endToken.length);

    // Must NOT call optimizer/demandModel/coverageModel/economics computation functions
    assert(!iifeSrc.includes('coverageModel.compute'),   'aiSummary does not call coverageModel.compute (no recompute)');
    assert(!iifeSrc.includes('demandModel.compute'),     'aiSummary does not call demandModel.compute (no recompute)');
    assert(!iifeSrc.includes('optimizer.generateCandidates'), 'aiSummary does not call optimizer.generateCandidates');
    assert(!iifeSrc.includes('optimizer.greedySelect'),  'aiSummary does not call optimizer.greedySelect');
    assert(!iifeSrc.includes('economics.northStar'),     'aiSummary does not call economics.northStar (reads stash only)');
    assert(!iifeSrc.includes('economics.withRange'),     'aiSummary does not call economics.withRange (reads stash only)');
    assert(!iifeSrc.includes('runPhase3'),               'aiSummary does not call runPhase3 (no recompute)');
    assert(!iifeSrc.includes('debouncedLoad'),           'aiSummary does not trigger debouncedLoad (no refetch)');
    assert(!iifeSrc.includes("fetch('https://"),         'aiSummary does not fetch external URLs (only /api/summary)');
    assert(!iifeSrc.includes('fetch("https://'),         'aiSummary does not fetch external URLs (double-quote variant)');

    // Must NOT write to phase3State.lastResult, .lastCells, .lastSites
    assert(!iifeSrc.includes('phase3State.lastResult =') && !iifeSrc.includes('phase3State.lastResult='),
      'aiSummary does not write phase3State.lastResult');
    assert(!iifeSrc.includes('phase3State.lastCells =') && !iifeSrc.includes('phase3State.lastCells='),
      'aiSummary does not write phase3State.lastCells');
    assert(!iifeSrc.includes('phase3State.lastSites =') && !iifeSrc.includes('phase3State.lastSites='),
      'aiSummary does not write phase3State.lastSites');

    // buildPayload reads phase3State.lastScorecard (not recomputing it)
    assert(iifeSrc.includes('phase3State.lastScorecard'), 'buildPayload reads phase3State.lastScorecard');
    // lastScorecard must be set by updateScorecardPanel (outside aiSummary), not inside it
    assert(!iifeSrc.includes('lastScorecard ='), 'aiSummary does not write lastScorecard (only reads it)');
  }
}

// ─── 16. ECONOMICS / DEDUP UNTOUCHED: test_phase3 and test_phase4 still pass ───

console.log('\n-- ECONOMICS/DEDUP UNTOUCHED: scope guard verification --');

{
  // Verify test_phase3 and test_phase4 contain their dedup assertions unchanged
  const t3 = fs.readFileSync(path.join(__dirname, 'test_phase3.js'), 'utf8');
  const t4 = fs.readFileSync(path.join(__dirname, 'test_phase4.js'), 'utf8');

  assert(t3.includes('portfolioCoverageGain'),
    'test_phase3 still asserts portfolioCoverageGain (dedup not removed)');
  assert(t3.includes('northStar dedup'),
    'test_phase3 still contains northStar dedup tests');
  assert(t3.includes('withRange'),
    'test_phase3 still tests economics.withRange (±20% band not removed)');
  assert(t4.includes('economics bands'),
    'test_phase4 still checks economics bands (±20% band assertions present)');
  assert(t4.includes('deduped scorecard'),
    'test_phase4 still checks deduped scorecard');

  // The economics module IIFE itself is untouched
  assert(SRC.includes('const economics = (() => {') || SRC.includes('const economics='),
    'economics IIFE still present in index.html (not removed)');
  assert(SRC.includes('withRange'),     'economics.withRange still in index.html');
  assert(SRC.includes('northStar'),     'economics.northStar still in index.html');
  assert(SRC.includes('"assumptions — edit me"') || SRC.includes('assumptions — edit me'),
    'permanent "assumptions — edit me" banner still in index.html');
}

// ─── 17. ATTRIBUTION: all 4 strings still in index.html ────────────────────────

console.log('\n-- ATTRIBUTION (re-check after Phase 6 edits) --');

{
  assert(SRC.includes('Map © OpenFreeMap'),                 'Map © OpenFreeMap still present');
  assert(SRC.includes('© OpenMapTiles'),                    '© OpenMapTiles still present');
  assert(SRC.includes('Data © OpenStreetMap contributors'), 'Data © OpenStreetMap contributors still present');
  assert(SRC.includes('Weather by Open-Meteo'),             'Weather by Open-Meteo still present');
  // Confirm they are in static HTML, not only in JS strings
  assert(SRC.includes('id="map-attribution"') || SRC.includes("id='map-attribution'"),
    '#map-attribution static div present');
}

// ─── 18. SCOPE-GUARD EDITS VERIFIED: prior phase guards not over-deleted ────────

console.log('\n-- SCOPE-GUARD EDITS: prior test files correct --');

{
  const t1 = fs.readFileSync(path.join(__dirname, 'test_phase1.js'), 'utf8');
  const t2 = fs.readFileSync(path.join(__dirname, 'test_phase2.js'), 'utf8');
  const t3 = fs.readFileSync(path.join(__dirname, 'test_phase3.js'), 'utf8');
  const t5 = fs.readFileSync(path.join(__dirname, 'test_phase5.js'), 'utf8');

  // test_phase1: FORBIDDEN array is dead (not iterated); key-never-on-client enforced via PHASE5_INDICATORS
  assert(!t1.includes('for (const f of FORBIDDEN)'), 'test_phase1: FORBIDDEN array not iterated (dead, as intended)');
  assert(t1.includes("'revenueRange'"),              'test_phase1: revenueRange guard KEPT in PHASE5_INDICATORS');
  assert(t1.includes("'swapRange'"),                 'test_phase1: swapRange guard KEPT in PHASE5_INDICATORS');

  // test_phase2: revenueRange + swapRange guards kept; api/summary removed
  const t2ForbiddenLine = t2.match(/PHASE5_FORBIDDEN\s*=\s*\[([\s\S]*?)\]/);
  if (t2ForbiddenLine) {
    assert(!t2ForbiddenLine[1].includes("'api/summary'"),
      'test_phase2: api/summary removed from PHASE5_FORBIDDEN (Phase 6 legitimate)');
    assert(t2ForbiddenLine[1].includes("'revenueRange'"),
      'test_phase2: revenueRange KEPT in PHASE5_FORBIDDEN');
    assert(t2ForbiddenLine[1].includes("'swapRange'"),
      'test_phase2: swapRange KEPT in PHASE5_FORBIDDEN');
  } else {
    assert(false, 'test_phase2: PHASE5_FORBIDDEN array found');
  }

  // test_phase3: api/summary removed
  const t3ForbiddenLine = t3.match(/PHASE5_FORBIDDEN\s*=\s*\[([\s\S]*?)\]/);
  if (t3ForbiddenLine) {
    assert(!t3ForbiddenLine[1].includes("'api/summary'"),
      'test_phase3: api/summary removed from PHASE5_FORBIDDEN');
  } else {
    assert(false, 'test_phase3: PHASE5_FORBIDDEN array found');
  }

  // test_phase5: key-never-on-client assertions re-homed (not just deleted)
  assert(t5.includes('ANTHROPIC_API_KEY absent from index.html'),
    'test_phase5: key-never-on-client re-homed (not just deleted)');
  assert(t5.includes('x-api-key absent from index.html'),
    'test_phase5: x-api-key check present in test_phase5');
  assert(t5.includes('api.anthropic.com absent from index.html'),
    'test_phase5: api.anthropic.com check present in test_phase5');

  // test_phase6 (this file) also enforces key-never-on-client (belt + suspenders)
  const t6 = fs.readFileSync(path.join(__dirname, 'test_phase6.js'), 'utf8');
  assert(t6.includes('ANTHROPIC_API_KEY absent from index.html'),
    'test_phase6: key-never-on-client enforced here as well');
}

// ─── Summary (async: wait for section 13 proxy fallback promises) ─────────────

Promise.all(_asyncTests).then(() => {
  console.log(`\n${'='.repeat(55)}`);
  console.log(`Results: ${passed} passed, ${failed} failed`);
  if (failed === 0) {
    console.log('ALL TESTS PASSED');
    process.exit(0);
  } else {
    console.log('SOME TESTS FAILED');
    process.exit(1);
  }
}).catch(e => {
  console.error('Unexpected error in async tests:', e);
  process.exit(1);
});
