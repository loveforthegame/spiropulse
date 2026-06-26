# SpiroPulse v2 — Reviewer verdict (capacity-aware allocation delta)

Read: spec.md, changes.md, test-results.md, journal (RUN START v2-capacity-aware-allocation).
Code inspected against base `7c3f722` — NOTE: the v2 implementation (index.html, sample-stations.csv, dump.md) lives in the **uncommitted working tree** on branch `ship/20260626-140312-...`; HEAD commit `40cc439` only committed the test files. Diffs below are working-tree vs base.

## Hard-rule checklist (pass/fail with evidence)

1. **Keyless core** — PASS. POI snapping reuses already-fetched `opts.pois`, filtered to `amenity=fuel`/`shop=supermarket` only (index.html:757-759); no new fetch in `generateCandidates` (754-793). Drawer `renderAssumptionsDrawer` is pure DOM (2498-2557), zero network. No new API/key introduced.

2. **Key never on client** — PASS. grep of `index.html` for `ANTHROPIC_API_KEY` / `x-api-key` / `api.anthropic.com` / `sk-ant` returns zero matches (exit 1).

3. **Never dead-end** — PASS. `computeCapacity` sumDemand<=0 path zeros every cell, returns stations with no NaN (671-674); no-sites path returns empty stations + totalAbsDemand=cds (679-682); `stationCapacity` falls back to defaultBatteries when `site.batteries` missing/invalid (655). Map starved flag defaults `false` when no capacity array (1494). North Star endpoints guarded by `isFinite(nsVal) && totalCost>0` (1398-1404, 1718-1724).

4. **Economics are ranges** — PASS. North Star band RECOMPUTES `northStarServed` at `cityDailySwaps*0.8` and `*1.2` (1400/1403 panel, 1720/1723 scorecard), NOT the invalid v1 x-result shortcut — verified in source, commented at 1397/1716. Per-site `withRange` bands unchanged (1395). Permanent "assumptions — edit me" banner intact.

5. **Swap accounting deduped** — PASS. `northStarServed` -> `servedSwapsGained` = `servedSwaps(existing+picks) - servedSwaps(existing)` (831-835), a single portfolio computeCapacity delta with nearest-only assignment, never a sum of per-site swaps. `servedSwaps` is bounded by sum of absDemand = cityDailySwaps (per-cell servedSwaps = absDemand*min(1,cap/load), 706-716).

6. **No invented numbers** — PASS. Only new lever is `cyclesPerBatteryPerDay` (3.5, range 2-6), transcribed into dump.md §2b/F-A3 (working-tree dump.md edit is the source-of-truth update the run requested, not code creep). The 38 CSV rows are badged "approximate / illustrative — not official Spiro data" (1856) whenever the default network shows.

7. **Attribution ships** — PASS. `Map © OpenFreeMap, © OpenMapTiles · Data © OpenStreetMap contributors` + `Weather by Open-Meteo` present for both globe (196-197) and 2D static (199-200).

8. **Honesty (v2)** — PASS. Starvation is `load > capacity` computed purely from editable levers (703); no telemetry/observed/peak data anywhere. Drawer wish-list surfaces the F-T1 "plug your swap logs here" hook (2551) and keeps real-time/SoC/peak as v3 (2554). No fabricated calibration.

9. **Scope = exactly five features** — PASS (one minor note, item below). Only F-D3/F-E5/F-E6/F-B4/F-T1 present; drawer is static/derived (no model calls, no fetch). No out-of-scope feature added.

10. **Pure models** — PASS. coverageModel (651-727), optimizer (730-951), economics (954-1024) contain no DOM/fetch. `servedSwaps` operates on a work-copy so `computeCapacity` never mutates the caller (818). Lever changes re-run `runPhase3` on cached cells — no refetch (1340-1377).

11. **Tests** — PASS (relied on tester 847/0 + verified test content; reviewer cannot run node under the read-only allowlist). Deliberate v1->v2 assertion updates are commented, not silently weakened: test_phase3 ponytail string (no-snap -> snap-restricted); test_phase4 §6 and §15 carry BEFORE/AFTER/reason blocks (302-306, 556-560) moving the aha basis from coverage-1.15x to served/$1k with coverage retained as secondary. New test_phase7-11 committed in 40cc439.

## Judgment call 1 — "optimized beats both baselines" tie risk
The tester's served/$ assertion was satisfied only as `>=` (a TIE) because the fixture used a UNIFORM-demand coarse grid where every station is capacity-saturated, so placement cannot move the served total. This is **not a code defect**. `marginalServed` (824-828) = served(sites+cand) - served(sites) over `computeCapacity`'s nearest-only `min(1,cap/load)` allocation; on a NON-uniform surface it structurally captures both (a) newly-served demand and (b) decongestion of a starved neighbour, while `competent` only raw-demand-ranks with spacing and `naive` ignores spacing. The real app feeds the non-uniform OSM demand surface (computeDemand), not a uniform fixture, so the optimizer is structurally capable of a genuine win. The `>=` assertion is honest (it does not fake a win). **Route to product-qa:** verify the headline "optimized beats both" on the REAL default Nairobi load; if it only ties there, that is a demo/data-tuning matter (battery distribution / demand surface), still not a code block. No code change required for this item.

## Judgment call 2 — orchestrator-reconstructed changes.md
Verified accurate against the actual code. Line citations in changes.md match (stationCapacity 654, computeCapacity 663, servedSwaps/marginalServed/servedSwapsGained 815-835, northStarServed 1017, NS band recompute 1400/1403/1720/1723, scenarioCompare {optimized,obvious,competent} 943-947, generateCandidates snap 754-793, renderAssumptionsDrawer 2498). No discrepancy between the reconstructed handoff and the implementation.

## Required change (minor correctness — F-E6 third scenario not fully wired)
The primary map + scorecard + aha panel correctly read `scenario[scenarioView]` for all three states. But three SECONDARY action paths still use a binary `scenarioView === 'obvious' ? obvious : optimized` ternary and silently fall back to **optimized** when the user is viewing **Competent**:
- index.html:2217 — 2D->3D view-toggle initial picks (the 3D re-sync at 2442 is correct, so the two paths disagree).
- index.html:2237-2239 — AI Summary button picks.
- index.html:2467-2468 — manual-drop panel comparison picks.
Fix: replace each with `(scenario[phase3State.scenarioView] || scenario.optimized).picks` so the Competent view is coherent across every action. Degrades to a valid scenario today (no crash, no NaN, no dead-end), hence not a BLOCK — but it is wrong behavior versus the F-E6 "naive -> competent -> optimized" spectrum and is a cheap, precise fix.

## Non-blocking observations
- Working tree is uncommitted: index.html, sample-stations.csv, dump.md are not in HEAD (only test files were committed in 40cc439). Ensure the implementation is committed before any merge.
- Blended-payback row still renders worst-to-best `pbHigh-pbLow` (1760) — pre-existing cosmetic, carried from v1, untouched.

## Verdict rationale
All 11 hard rules PASS. The tie is a QA-verification item, not a code defect. The only code issue is the three Competent-view secondary-path ternaries — minor wrong behavior with an exact, one-line-each fix. Fix those three lines and this ships.

VERDICT: NEEDS WORK
