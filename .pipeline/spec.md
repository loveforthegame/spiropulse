# spec.md — Phase 4: work-map-and-aha-compare

No OPEN QUESTIONS. Phase 4 is a pure UI/presentation layer over Phase 3 outputs that already exist in `index.html`. Every number, formula, and field below is transcribed verbatim from `ROADMAP.md` (Phase 4, lines 79–91) and `dump.md` (P3 section, F-H1/F-G1/F-G2/F-H3, lines 104–111; North Star §3 line 131). Nothing new is invented.

This is a **forward extension** of the single-file `index.html`. The build journal (last entry 2026-06-25 16:02) confirms Phase 3 shipped: `optimizer`, `economics`, `phase3State`, `runPhase3`, scenarioCompare, deduped North Star, ±20% bands, recommended/no-go layers, Phase 3 panel — all present and green (355 assertions). Phase 4 **consumes** these and **adds no new model logic** (ROADMAP line 82).

---

## Hard rules that apply here (from project CLAUDE.md — reviewer checks each pass/fail)

These are presentation rules in Phase 4. Do not weaken any existing guarantee.

- **HR-1 Keyless core.** No new fetch, no new dependency, no key. Phase 4 reads cached state only.
- **HR-2 Key never on client.** No `ANTHROPIC_API_KEY`, no `api/summary` reference — that is Phase 6. (The forward-scope guards currently block these strings; keep them blocked.)
- **HR-3 Never dead-end.** Scorecard / ranked cards must render a graceful empty state when `picks.length === 0` (budget too small) — never blank, never throw. Reuse the existing pattern at `index.html:1083` ("Budget too small for one site").
- **HR-4 Economics are ranges, never points.** Every economic figure on the cards and scorecard is a band. Payback **range**, North Star **range**, swaps/revenue **range** — all derived from the existing `economics.withRange` (±20% on revenue/swap, captureFactor, AND cityDailySwaps) and the existing North Star ±20% display logic at `index.html:1094-1096`. Do NOT introduce a single-point economic number anywhere.
- **HR-5 Swap accounting is deduped.** The scorecard's availability-per-$1k (North Star) and total swaps come from the **portfolio** coverage delta via `economics.northStar` (which calls `optimizer.portfolioCoverageGain`, each cell counted once via nearest site, capped at `cityDailySwaps`). **Never** sum per-site swaps for any scorecard/North Star total. Per-site card swaps stay standalone (dump F-F1: "sites may overlap"); the scorecard total is the deduped portfolio number.
- **HR-6 No invented numbers.** No state/field/default beyond what Phase 3 already holds and what dump/ROADMAP state below.
- **HR-7 Attribution ships.** Add a static attribution `<div>` (carry-forward item 3 below) so it is unconditionally present in static HTML.

---

## What Phase 4 must deliver (ROADMAP acceptance criteria, lines 84–90)

1. **2D work map (default view)** shows demand heat + existing sites + coverage radii + recommended sites **together** (line 85). Today: demand/gap layers, stations, recommended markers, no-go all exist. **Missing: coverage radii.** This is the one new map layer.
2. **Ranked site cards** (line 86): per recommended pick show rank, location label, payback range, incremental coverage, plain-English rationale.
3. **Scorecard** (line 87): coverage now→after, capital deployed, # stations, blended payback range, availability per $1k (North Star) — anchored to cityDailySwaps, deduped at portfolio level.
4. **Manual drop** (line 88): dropping a custom candidate pin shows its economics and coverage contribution.
5. **Obvious-vs-optimized toggle** (line 89): toggling shows optimized winning on the scorecard, same budget, <60s, no login/key.
6. **Aha gate** (line 90): on Nairobi at default budget, `optimizedCoverageGain ≥ obviousCoverageGain · 1.15`; surface the spacing/overlap delta so the win is explainable. (Already validated live in self-check #9 at 1.372; Phase 4 must **surface** the delta in the UI, not just compute it.)

---

## Files

### MODIFY: `C:\Users\ue\Desktop\abhinav pending projects\SpiroPulse\index.html`

Single file, no build step, CDN libs only. All work happens here. Sections referenced by current line numbers.

### MODIFY: `C:\Users\ue\Desktop\abhinav pending projects\SpiroPulse\test_phase1.js`, `test_phase2.js`, `test_phase3.js`

Surgical forward-scope-guard updates only (see "Forward-scope guards" below). This follows the exact pattern the journal records for Phase 2 (removed `tessellat`) and Phase 3 (removed `captureFactor`/`cityDailySwaps`).

### CREATE: `C:\Users\ue\Desktop\abhinav pending projects\SpiroPulse\test_phase4.js`

Node test file in the established style of `test_phase3.js` (plain `assert`, no framework, no fixtures). Plus the in-page `?selftest=1` block gets new Phase 4 checks.

---

## Detailed work

### 1. Coverage radii layer (the one missing map element — ROADMAP line 85)

Render a circle of radius `R` (current `phase3State.levers.R`, default 1500m) around each **existing** site, as a translucent fill below the station dots. Use `turf.circle([lng,lat], R, {units:'meters'})` to build true-radius polygons (Turf is already loaded at `index.html:9`).

- New function `renderCoverageRadiiLayer(sites, radiusM)` following the `renderRecommendedLayer` pattern (`index.html:1206`). Source id `coverage-radii`, fill layer inserted **below** `stations` and `recommended` (use the beforeId arg like the demand layer does at `index.html:1147`).
- Paint: faint blue fill (e.g. `rgba(37,99,235,0.10)`) with a thin stroke, so heat and dots remain readable. Match the existing blue (`#2563eb`) used for stations.
- Call it from `runPhase3` (or a new `runPhase4` it invokes) using `phase3State.levers.R`. Re-render on R lever change (R change already triggers `runPhase3` at `index.html:1482-1487`).
- ponytail: per-site individual circles, not a unioned coverage polygon; name the upgrade path (turf.union) in the comment.

### 2. Ranked site cards (F-G1 / ROADMAP line 86)

dump F-G1 verbatim fields: **rank, location label, payback range, incremental coverage, plain-English rationale**. Example rationale string from dump line 107: `"3 markets + 1 bus hub within 800m; nearest existing site 2.1km away"`.

For each pick in `phase3State.lastResult.scenario.optimized.picks` (in pick order = rank order, since greedySelect appends best-first):

- **rank**: 1-based index.
- **location label**: there is no street geocode available keyless without extra Nominatim calls (HR-1: no new fetch). Use the cell centroid coordinates formatted, e.g. `"-1.283, 36.817"`. ponytail: coordinate label, not reverse-geocoded name; upgrade path = reverse-geocode via Nominatim (rate-limited) if a label service is added. This is a presentation choice consistent with "no new fetch", not an invented requirement.
- **payback range**: from `economics.withRange(ds, captureFactor, cityDailySwaps, revenuePerSwap, siteCapex).paybackMonths`, where `ds = economics.demandShare(cells, pick, R, sumAll)`. Display worst→best, i.e. `paybackMonths.low`–`paybackMonths.high` rendered as `high.toFixed(1)`–`low.toFixed(1)` mo (longer payback first), matching the existing convention at `index.html:1107` (`${pbHigh}–${pbLow} mo`). Guard `Infinity` → `—` exactly like `formatDollar` at `index.html:1026`.
- **incremental coverage**: the per-pick marginal coverage. Compute via `optimizer.marginalValue(cells, pick, sitesBeforeThisPick, R).deltaCoverage` evaluated against existing sites + all earlier picks (so it reflects DEDUPED incremental contribution, not standalone). Express as `deltaCoverage` cells or as a % of total cells. ponytail acceptable: simplest correct expression is "+N cells covered" or recompute portfolio delta per prefix; pick the cheaper one and comment the ceiling.
- **rationale**: build a plain-English string from the cell's nearby POIs. Count POI types within a fixed radius (dump example uses 800m) of the pick centroid using the cached `pois` already in scope in `runPhase3` (`index.html:1041`), and report nearest existing-site distance (already computable from `sites` via `optimizer.haversineM` / `turf.distance`). Format like the dump example: `"{n} markets + {m} bus hubs within 800m; nearest existing site {d}km away"`. Use real counts from cached POIs — do not fabricate. If no existing sites, say "no existing site nearby".

Render cards inside the Phase 3 panel column (or a new `#ranked-cards` container inside `#phase3-panel`). Each card: rank badge + label + the three figures + rationale line. Keep DOM lightweight (innerHTML build like `updatePhase3Panel` at `index.html:1101`).

### 3. Scorecard (F-G2 / ROADMAP line 87)

dump F-G2 verbatim fields: **coverage now→after, capital deployed, # stations, blended payback range, availability per $1k (North Star)**.

- **coverage now→after**: "now" = coverage % with existing sites only; "after" = coverage % with existing + optimized picks. Both already computable: run `coverageModel.computeCoverage(cells, sites, R)` for now and `(sites + picks)` for after — `optimizer.portfolioCoverageGain` already does exactly this delta (`index.html:645`). Display `"{now}% → {after}%"`.
- **capital deployed**: `phase3State.lastResult.totalCost` (already `formatDollar`-formatted).
- **# stations**: `picks.length`.
- **blended payback range**: a single payback band for the whole portfolio. Compute portfolio demandShare as the deduped fraction the portfolio covers (use `portfolioCoverageGain`-style delta) and feed `economics.withRange` once with that aggregate share, OR blend per-site bands weighted by share — choose the simpler that stays DEDUPED (do NOT sum per-site swaps; HR-5). ponytail-comment the chosen blending and its ceiling. Display as a range (low–high mo), Infinity-guarded.
- **availability per $1k (North Star)**: `phase3State.lastResult.northStarVal`, shown as the ±20% band already computed at `index.html:1094-1096` (`nsLow`–`nsHigh`). This MUST be the deduped portfolio number from `economics.northStar` (HR-5). Label "availability per $1k (swaps/day per $1k)".

Render in a `#scorecard-panel` container. Reuse the econ-row layout style.

### 4. Manual drop (F-H3 / ROADMAP line 88)

A toggle/mode where clicking the map drops a **custom candidate pin** and shows its economics + coverage contribution.

- New `phase3State` field is NOT needed beyond a mode flag; add a `manualDropOn` boolean to `phase3State` (consistent with existing `buildabilityOn`). This is a UI mode flag, not an invented model field.
- Add a toolbar/panel button `#manual-drop-toggle` (mirror the `#buildability-toggle` button + active-class pattern at `index.html:1505-1513`).
- On map click when `manualDropOn` (guard against `buildabilityOn` so the two click modes don't collide — only one active at a time): take `e.lngLat`, build a candidate `{lng, lat, cellRef: <nearest cell>}`. Nearest cell: find the cell in `phase3State.lastCells` whose centroid is closest (reuse `turf.distance`).
- Show that pin's economics: `ds = economics.demandShare(cells, pin, R, sumAll)`; `band = economics.withRange(ds, captureFactor, cityDailySwaps, revenuePerSwap, siteCapex)`; coverage contribution = `optimizer.marginalValue(cells, pin, sites+picks, R)` (incremental over current portfolio). Render in a small popup (MapLibre `Popup`) or a dedicated `#manual-drop` panel block. Use ranges (HR-4), Infinity-guarded.
- Render the dropped pin as a distinct marker (new layer `manual-drop`, e.g. amber `#f59e0b`) following `renderRecommendedLayer`.
- ponytail: manual pin is evaluated standalone against the current portfolio; it does not re-run the greedy optimizer. Name that ceiling.

### 5. Obvious-vs-optimized toggle on the scorecard (ROADMAP line 89 + aha gate line 90)

`optimizer.scenarioCompare` already returns both `optimized` and `obvious` with `{picks, totalCost, coverageGain}` (`index.html:678`). Phase 4 surfaces the comparison:

- Add a toggle button `#scenario-toggle` (Optimized | Obvious). Default = Optimized.
- When toggled, re-render the scorecard + recommended markers + ranked cards from the selected scenario's picks (`phase3State.lastResult.scenario.optimized` vs `.obvious`). No recompute/refetch — both scenarios are already in `lastResult.scenario`.
- **Surface the win explicitly (line 90):** show both coverage gains side by side and the ratio, e.g. `"Optimized +{X}% vs Obvious +{Y}% coverage — optimized wins by {ratio}×"`, plus the **spacing/overlap delta**: obvious ignores spacing/overlap (it just takes top-demand cells), optimized enforces ~1km spacing and marginal (non-overlapping) gain. State that in one explanatory line (e.g. "Obvious clusters in the CBD and overlaps; optimized spaces sites ~1km apart for non-overlapping coverage."). This makes the aha **explainable**, which line 90 requires.
- The aha gate value (`optimizedCoverageGain ≥ obviousCoverageGain · 1.15`) is already validated in self-check #9 (live-computed, 1.372 on Nairobi default). Phase 4 must DISPLAY the ratio; it must not hardcode it.

### 6. Carry-forward non-blocking items (fold in — same UI surface)

**6a. No-go zone true 500m circle.** Replace the 14px pixel-dot rendering in `renderNoGoLayer` (`index.html:1237-1263`) with a `turf.circle([z.lng,z.lat], z.radiusM, {units:'meters'})` polygon fill layer (`z.radiusM` is 500, set at `index.html:1518`). Keep the existing haversine exclusion math in `generateCandidates` untouched (`index.html:556-562`) — only the visual changes. Update the existing ponytail comment at `index.html:1234-1236` to note the upgrade is now done (true circle), or move the ponytail to whatever approximation remains.

**6b. `#phase3-panel` max-height + overflow.** The panel (`index.html:55-59`) has `min-width/max-width` but no `max-height` or `overflow`, and Phase 4 adds ranked cards + scorecard rows to the same left column — it will overlap `#provenance` (bottom-left, `index.html:29-34`) on short maps (<~560px). Add to the `#phase3-panel` rule: `max-height: calc(100vh - 120px); overflow-y: auto;` (or similar) so it scrolls instead of overlapping. ponytail acceptable. If scorecard/cards warrant a separate panel, give that panel the same max-height/overflow treatment.

**6c. Static attribution div (HR-7).** Attribution is currently injected at runtime by MapLibre's `attributionControl: true` (`index.html:942`). dump §5 line 151 requires verbatim: **"Map © OpenFreeMap, © OpenMapTiles. Data © OpenStreetMap contributors. Weather by Open-Meteo."** Add a static `<div id="map-attribution">` alongside the existing `#weather-credit` (`index.html:109`) containing exactly: `Map © OpenFreeMap, © OpenMapTiles · Data © OpenStreetMap contributors`. Keep `#weather-credit` ("Weather by Open-Meteo") as-is so all four attributions are present in static HTML. Style it like `#weather-credit` (small, bottom, low-key, `pointer-events:none`). Do NOT remove `attributionControl` — keep both; the static div is the unconditionally-verifiable copy.

---

## Patterns to follow (name the source)

- Map layer add/update: `renderRecommendedLayer` at `index.html:1206` (source-exists check → setData else addSource+addLayer).
- Layer insert order (beforeId): demand layer at `index.html:1147`.
- Panel innerHTML render: `updatePhase3Panel` at `index.html:1077`.
- Empty/graceful state: `index.html:1083`.
- Dollar/Infinity formatting: `formatDollar` / `formatDollarRange` at `index.html:1025-1033`.
- Toggle button + active class + map-click mode: `#buildability-toggle` at `index.html:1505-1521`.
- Re-run wiring on control change: lever handlers at `index.html:1460-1531` (all call `runPhase3` on cached data, no refetch).
- Distance math: `turf.distance(turf.point([lng,lat]), ...,{units:'meters'})` (used throughout) or `optimizer.haversineM` (Node-self-contained).

---

## Edge cases the implementation must handle

- **picks.length === 0** (budget < one site cost): scorecard shows coverage now→now (gain 0), 0 stations, $0 deployed, North Star `—`; ranked cards show the existing "Budget too small" message. No throw, no blank (HR-3).
- **No existing sites** (`sites.length === 0`): coverage "now" = 0%; rationale says "no existing site nearby"; coverage-radii layer renders nothing (empty FeatureCollection). `portfolioCoverageGain` already handles zero-existing-sites (tester verified, journal 15:42).
- **Infinity payback** (revenue/day = 0): display `—`, never `Infinity` or `NaN`.
- **Obvious scenario empty** while optimized non-empty (or vice versa): ratio guard — if `obviousGain === 0`, show ratio as `Infinity`/`—`, don't divide by zero (self-check #9 already guards this at `index.html:1730`).
- **Manual-drop while buildability ON**: only one map-click mode active at a time; turning one on turns the other off (or guard in each click handler). Pick one and be consistent.
- **R lever changed**: coverage-radii circles must re-render at the new radius (R change already re-runs the pipeline).
- **Scenario toggle**: switching to Obvious must not mutate `phase3State.lastResult` (read-only view); North Star/scorecard recompute from the selected scenario's picks but the stored optimized result stays intact.
- **map.isStyleLoaded() false**: guard new layer renders the same way `runPhase3` does at `index.html:1067`.

---

## Forward-scope guards to update (surgical — matches journal precedent)

Phase 4 legitimately introduces the strings these guards currently forbid. Remove ONLY the now-legitimate tokens, exactly as Phase 2/3 did:

- `test_phase1.js:268` PHASE4_INDICATORS — remove `'scorecard'` (now legitimate); keep `'api/summary'`, `'revenueRange'`, `'swapRange'` blocked (those are still Phase 5/6 or never-used names). Also the top-level `FORBIDDEN` list at `test_phase1.js:245` still contains `'scorecard'` (line 255) and `'globe'`/`'viz-3d'`/`'budget'` — `test_phase1.js` asserts Phase-1-era source, but it runs against the CURRENT shared `index.html`. Verify whether `test_phase1.js` reads `index.html`; if it does, remove `'scorecard'` and any other now-legitimate Phase 2/3/4 token from FORBIDDEN too (it should already have had Phase 2/3 tokens removed — confirm and fix only what now fails). Do not remove `'api/summary'`, `'ANTHROPIC_API_KEY'`, `'globe'`, `'viz-3d'` (Phase 5/6).
- `test_phase2.js:379` PHASE4_FORBIDDEN `['scorecard','revenueRange','swapRange','globe','viz-3d','api/summary']` — remove `'scorecard'`; keep the rest (Phase 5/6).
- `test_phase3.js:428` PHASE4_FORBIDDEN `['scorecard-panel','ranked-cards','manual-drop','viz-3d','api/summary']` — remove `'scorecard-panel'`, `'ranked-cards'`, `'manual-drop'` (all now legitimate Phase 4 ids); keep `'viz-3d'`, `'api/summary'` (Phase 5/6).
- After Phase 4, the cross-phase guard for the NEXT phase boundary should block Phase 5/6 tokens (`globe`, `viz-3d`, `api/summary`, `ANTHROPIC_API_KEY`). Keep those blocked everywhere.

All three existing suites must stay green after the surgical edits (journal shows 141/97/117 baseline; coder must re-run and report counts).

---

## test_phase4.js — what to pin (one runnable check per non-trivial behavior)

Plain `assert`, no framework, in `test_phase3.js` style. Pin the load-bearing/risky logic:

- **Deduped scorecard (HR-5):** two co-located picks produce the same scorecard availability/North Star as one (no double-count) — mirrors self-check #8 logic. The scorecard total swaps ≤ `cityDailySwaps`.
- **Blended payback is a range, not a point, and Infinity-guarded** when revenue/day = 0.
- **Ranked card incremental coverage is deduped/marginal** (a pick fully overlapping existing coverage shows ~0 incremental).
- **Coverage now→after**: `after ≥ now`; equals `now` when picks empty.
- **Scenario toggle data integrity**: switching to obvious then back to optimized leaves `phase3State.lastResult.scenario.optimized.picks` unchanged.
- **Aha ratio surfaced**: on Nairobi sample at default budget, the displayed `optimizedGain / obviousGain ≥ 1.15` (live-computed, not hardcoded) — reuse self-check #9 inputs.
- **Manual-drop pin economics**: a dropped pin returns finite swaps/revenue band and a finite (or `—`) payback; coverage contribution is `marginalValue` against current portfolio.
- **No-go true circle**: `turf.circle(...,{units:'meters'})` of radius 500 produces a polygon whose vertices are ~500m from center (sanity: max vertex distance ≈ 500m ± tolerance).
- **Static attribution present in source**: `index.html` contains the literal `© OpenFreeMap`, `© OpenMapTiles`, `© OpenStreetMap contributors`, and `Weather by Open-Meteo` strings (HR-7).

Also extend the in-page `?selftest=1` block (`index.html:1571`) with 2–3 Phase 4 checks (dedup scorecard, range-not-point, aha ratio) and bump the final count log from `9` to the new total.

---

## Out of scope (do NOT build — later phases)

- 3D globe / `viz-3d` / projection toggle → Phase 5.
- AI summary / `ai-summary` / `api/summary.js` / `ANTHROPIC_API_KEY` → Phase 6.
- Any new external fetch, dependency, reverse-geocode service, or model formula. Phase 4 reads cached Phase 3 state only.
- Reverse-geocoded street names for ranked cards (coordinate labels only; ponytail upgrade path noted).
