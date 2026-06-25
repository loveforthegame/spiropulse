# Reviewer Verdict -- Phase 2: demand-surface-and-coverage

Base ref: a61a6a5ceecfab4ce0296213c7fbef95fea6feb8 to HEAD
Code files changed: index.html (extended), sample-stations.csv (new), test_phase1.js (1-line edit), test_phase2.js (new).
Tests: test_phase2.js 101/101 PASS; test_phase1.js 143/143 PASS (after surgical fix).

## Step 2 -- Hard rules checklist (pass/fail, cited)

Rule: Keyless core. PASS. The only new dependency is Turf.js, a pure-JS geo-math CDN lib with no key (index.html:9, unpkg @turf/turf@7.1.0). The new roads query reuses the existing keyless Overpass endpoints (index.html:494 buildRoadsQuery, posts to OVERPASS_PRIMARY/OVERPASS_MIRROR). No new keyed API.

Rule: Key never on the client. PASS. Grep ANTHROPIC_API_KEY and sk-ant- against index.html returns no matches. Phase 2 did not touch any AI/summary surface (no api/summary string anywhere; test_phase2.js:378-381 sweep confirms). Correctly untouched per spec.

Rule: Never dead-end. PASS. The new roads Overpass query has a two-tier fallback (index.html:530-547 fetchRoads): primary to mirror to return ways empty source fallback. Empty ways causes computeRoadDensity to return immediately at index.html:284, leaving roadDensity=0 on all cells, so demand still renders from the POI term and the heatmap never blanks. The ponytail comment at index.html:525-527 names the ceiling and upgrade path. Additionally the sample-stations.csv fetch has a catch (index.html:976-979) falling back to empty sites with coverage=0, so a CORS failure does not blank the app either.

Rule: Economics are ranges / Swap accounting deduped. PASS (not-applicable, correctly NOT pulled forward). No economics, captureFactor, cityDailySwaps, revenueRange, swapRange, or scorecard exist in the diff (test_phase2.js:378 PHASE3_FORBIDDEN sweep passes). The coder did not pull these forward.

Rule: No invented numbers. PASS. Every constant traces to a dump-stated value or a RESOLVED open question: LAMBDA=600 (dump, index.html:246), ALPHA=0.2 (dump, :247), W type-weights (Q3 resolved, :250-259), W_DEFAULT=0.5 (Q3 resolved, :261), weatherMult 1 + min(p times 0.02, 0.1) (Q4 resolved, :266), R=1500 (dump, :370), TAU=500 (Q5 resolved, :371), per-load min-max roadDensity (Q2 resolved, :306-309). All 5 originated defaults were raised as OPEN QUESTIONs in the planner journal entry and resolved by the user (journal :35). No silent invention found. The 1e9 no-sites distance sentinel (:382) is a placeholder, not a domain number.

Rule: Attribution ships. PASS. Phase 1 attribution untouched: attributionControl true on the OpenFreeMap positron style (index.html:633,636) drives the MapLibre attribution control; Weather by Open-Meteo credit element (:81); provenance panel shows OpenStreetMap (:620). The diff removes none of these.

No hard-rule violations -- not a BLOCK on rules.

## Step 3 -- Phase 2 acceptance criteria (ROADMAP Phase 2)

- 40x40 grid -> PASS. buildGrid N=40, 1600 cells (index.html:269-291); test asserts count=1600 and row/col indexing (test_phase2.js:127-129).
- Demand formula lambda=600 / alpha=0.2, normalized 0-1 -> PASS. raw += w times exp of -dist/LAMBDA, then raw += ALPHA times roadDensity, min-max normalized with div-by-zero guard (index.html:343-360). Decay and normalization tested (test_phase2.js:145-194).
- Separate cached roads Overpass query + Turf clipping + fallback -> PASS. The highway way query with out geom (index.html:496), cached inside dataLayer.load alongside POIs/weather (:581-587), per-cell bboxClip + length with bbox-prefilter and min-max normalize (:282-311), fallback to roadDensity=0.
- Bounded weather multiplier -> PASS. 1 + Math.min of p times 0.02 capped at 0.1, max +10%, NaN-guarded (index.html:264-267); tested for 0/null/undefined/2.5/5/100 (test_phase2.js:108-119).
- sample-stations.csv OR CSV upload with sample badge that disappears on upload -> PASS. 6 in-bbox Nairobi stations (sample-stations.csv), badge sample-data vs uploaded-stations toggled by phase2State.stationsSource (index.html:715-721); on upload, source flips to uploaded and panel re-renders (:858-873). Sample stations all fall inside bbox 36.65,-1.40,37.05,-1.16.
- Demand-weighted coverage percent with R=1.5km -> PASS. covered when minDist <= R of 1500, coveragePct = sumCovered/sumAll times 100 (demand-weighted, not area) with sumAll>0 guard (index.html:388-403); tested with exact ratio (test_phase2.js:252-259).
- Gap layer with sigmoid tau=500m -> PASS. gap = demand times sigmoid of minDist-R over TAU, TAU=500 (index.html:399); tested at/inside/beyond R (test_phase2.js:261-296).

## Step 4 -- Code quality

- Models are pure functions over cached data (no DOM/fetch inside demandModel/coverageModel); CSV upload recomputes on _lastResult/_lastBbox with no refetch (index.html:868-872). Matches the no-refetch core principle.
- Tests are meaningful, not happy-path-only: they exercise the risky paths flagged in changes.md -- div-by-zero guard, zero-sites guard, CSV validation (9 cases incl. lat=200, negative batteries, header skip, mixed valid/invalid), gap sign convention at three distance regimes.
- test_phase1.js edit is LEGITIMATE, not a cover-up. Only tessellat was removed from PHASE2_INDICATORS (test_phase1.js:266-273), with an explanatory comment. tessellat is a genuine Phase 2 term (grid tessellation) that Phase 2 legitimately introduces as a comment; it was a forward-scope guard that is now superseded. The remaining load-bearing Phase 3 guards (api/summary, captureFactor, cityDailySwaps, scorecard, revenueRange, swapRange) are all retained. No real Phase 3 leakage was hidden.
- Scope: clean. No optimizer, economics, scorecard, budget slider, assumption levers, 3D/globe, manual pin, or AI summary in the diff. No refactor of Phase 1 code beyond extending applyResult signature and the load handler, which the spec explicitly authorized.

### Non-blocking observations (do not require rework)

1. Uniform weather multiplier is mathematically invisible on the normalized heatmap. mult is applied to raw demand before min-max normalization (index.html:351-358); since it is uniform across all cells, it cancels in the division, so the 0-1 demand surface and the demand-weighted coverage percent are identical with or without weather. This is consistent with the spec framing of subtle, illustrative, not load-bearing, and the panel still surfaces the percent to the user (index.html:726-731), so it is acceptable as built -- but the user should know the weather term currently changes no visible output.

2. roadDensity accumulation is an acknowledged unit-test gap. The turf stub returns null for bboxClip (test_phase2.js:74), so the clip/length/normalize loop and the live ALPHA times roadDensity contribution are not exercised by unit tests; only ALPHA=0.2 and the W weights are asserted (test_phase2.js:200-219). The coder and tester both disclosed this honestly (changes.md item 2, test-results.md One known gap). The multiplication itself is a trivial one-liner; the non-trivial clipping logic is the untested part and depends on real Turf runtime. A single integration check with a 1-way roads fixture would close it. Not a blocker.

## Step 5 -- Verdict

All six hard rules PASS with cited evidence. All seven Phase 2 acceptance criteria are met in the actual code. Scope is clean -- no Phase 3+ artifacts. The test_phase1.js edit is a legitimate removal of a superseded forward-scope guard, not a concealed regression. Tests are meaningful and exercise the flagged risky paths. The two observations above are illustrative-by-design and an honestly-disclosed test gap, neither of which is wrong behavior or a rule violation.

VERDICT: SHIP
