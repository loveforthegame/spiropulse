# Spec — Phase 3: optimizer-and-economics

RESOLVED (user, 2026-06-25) — the three open questions are answered; no OPEN QUESTION remains, pipeline proceeds:
1. **Candidates = top 40 cells by `gap`**, then greedy-selected with ~1km min spacing. Fixed cutoff N=40.
2. **Buildability toggle SHIPS in Phase 3** with a **500m** exclusion radius: a painted no-go zone is a clicked point + 500m radius; any candidate within it is dropped. It is in scope this phase.
3. **No OSM snapping in v1.** Candidate location = high-gap cell centroid `[centerLng, centerLat]`. Snapping is a documented `ponytail:` upgrade (snap to nearest fuel/supermarket POI within cell).

---

## Context (do not re-derive)

- Single-file app: `C:\Users\ue\Desktop\abhinav pending projects\SpiroPulse\index.html`. Phases 1+2 already implemented there (verified). Phase 3 EXTENDS this same file. No new HTML file, no build step, CDN libs only.
- Source of truth: `dump.md` §2 P2 (F-A2, F-A3, F-E1–E4, F-F1, F-F2, F-A5) + §3 North Star + ROADMAP.md Phase 3 (lines 59–75). All defaults below are transcribed from those — do not re-decide them.
- Existing modules in `index.html`: `presets`, `demandModel` (line 245), `coverageModel` (line 369), `dataLayer`, `provenance`, map helpers, `uiControls` (line 820), self-check block (line 998).
- Reuse, do not duplicate: `demandModel.buildGrid`, `demandModel.computeDemand`, `coverageModel.computeCoverage` (line 376), `coverageModel.R` (1500m), `coverageModel.sigmoid`, `turf.distance`. Cells already carry `demand`, `gap`, `nearestSiteDist`, `covered`, `centerLng`, `centerLat`, `polygon`.

## OUT of scope (do NOT build — later phases)

- 3D globe (Phase 5). AI summary / `api/summary.js` (Phase 6). Full 2D work map, ranked site cards, scorecard panel, manual-drop pin, obvious-vs-optimized visual toggle UI (Phase 4 — F-H1, F-G1, F-G2, F-H3). Phase 3 adds ONLY: optimizer model, economics model, budget slider + assumption levers + optional buildability toggle in `ui-controls`, and recommended-site markers on the map. Scorecard rendering and ranked cards are Phase 4; Phase 3 computes the numbers (scenario compare result, North Star) so Phase 4 can render them, but Phase 3's only required UI surface is: the controls + recommended-site markers.

---

## Hard rules this phase ACTIVATES (reviewer will pass/fail each)

Quote, do not paraphrase, from `CLAUDE.md` (project):

1. "**Economics are ranges, never fabricated points.** Every economic output is shown as a ±20% band on revenue/swap, captureFactor, AND cityDailySwaps, under the permanent 'assumptions — edit me' banner. No single number presented as truth." — The banner must name `cityDailySwaps` as the dominant uncertainty (dump F-F2: "20× span").
2. "**Swap accounting is deduped.** The scorecard total / North Star are computed from the portfolio's coverage delta (each cell counted once via nearest site), never by summing per-site swaps. Plan total swaps never exceed `cityDailySwaps`."
3. "**No invented numbers.** No state, field, default, or requirement beyond what `dump.md` states." (Hence the OPEN QUESTIONs above.)
4. Still hold from Phases 1+2: keyless core, key never on client, never dead-end (models run on cached data — no new fetch), attribution stays visible.
5. "Models are pure functions over cached data. Budget/lever changes re-run on cached data, no refetch." (ROADMAP AC: re-run in ~1s.)
6. "Mark intentional simplifications with a `ponytail:` comment; name the ceiling and upgrade path."

---

## Assumption defaults (transcribe EXACTLY — dump F-A3 / ROADMAP line 65)

These become the editable levers, each labeled "assumption", with a resettable visible default:

| Lever | Default | Range / notes |
|---|---|---|
| Budget (slider) | start at a value in range | ~$50k–$2M (dump F-A2) |
| station capex | $30,000 | |
| batteries/station | 20 | |
| battery capex | $600 | per battery |
| revenue/swap | $1.50 | one of the 3 ±20% band inputs |
| captureFactor | 0.6 | one of the 3 ±20% band inputs |
| cityDailySwaps | 5000 | range ~1000–20000; DOMINANT uncertainty; one of the 3 ±20% band inputs |
| service radius R | 1500 m (1.5km) | already `coverageModel.R` |
| demand decay λ | 600 m | already `demandModel.LAMBDA` |
| roadDensity α | 0.2 | already `demandModel.ALPHA` |

siteCapex per site = `station capex + batteries/station × battery capex` = `30000 + 20×600 = 42000` by default. (dump: siteCost used by F-E2 availabilityPerDollar and F-F1 payback.)

NOTE: λ, R, α currently live as module-internal constants (`demandModel.LAMBDA`, `demandModel.ALPHA`, `coverageModel.R`). To make them editable levers that re-run on cached data, the coder must thread them as parameters into `computeDemand`/`computeCoverage` (currently hardcoded). Keep the existing constant as the default value. Surgical change: add optional params defaulting to the current constants so Phase 1/2 callers and tests still pass. Do NOT refactor unrelated code.

---

## Files to modify

### `index.html` — add two pure-function modules + UI + map markers

#### Module `optimizer` (new IIFE, place after `coverageModel`)

Pure functions over cached cells. No DOM, no fetch.

- `generateCandidates(cells, opts)` → array of `{ lng, lat, cellRef }`. RESOLVED: take **top 40** cells by `gap` (after a current coverage pass), candidate location = cell centroid `[centerLng, centerLat]`. `ponytail:` no OSM snapping in v1; upgrade = snap to nearest fuel/supermarket POI within cell.
- `marginalValue(cells, candidate, sites, R)` → `{ marginalAvailability, deltaCoverage }`. Per dump F-E2: `marginalAvailability = Σ_cells(demand · Δcoverage if this candidate built)`. Δcoverage for a cell = becomes-covered (was nearest > R, now <= R given the candidate). Use existing distance math.
- `availabilityPerDollar = marginalAvailability / siteCost`.
- `greedySelect(cells, candidates, sites, budget, siteCost, minSpacingM, R)` → `{ picks, totalCost }`. dump F-E3 / ROADMAP line 68: loop — compute marginalValue for every remaining candidate against the current (existing + already-picked) site set, pick highest availability/$, enforce min spacing (default ~1000m, from dump F-E3; reject candidate within minSpacing of any existing/picked site = non-max suppression), subtract `siteCost` from remaining budget, recompute marginal value for the rest, repeat until next pick would exceed budget or no candidate left. Guarantees: `totalCost ≤ budget`; no two picks within minSpacing.
- `scenarioCompare(cells, candidates, sites, budget, siteCost, minSpacingM, R)` → `{ optimized, obvious }` (dump F-E4 / ROADMAP line 69). `optimized` = greedySelect result. `obvious` = pick by raw demand density (rank candidates by their cell `demand`, ignore overlap), same budget/spacing-free or spacing per dump ("ignore overlap"), then compute the resulting portfolio coverage gain. Each result exposes `coverageGain` (Δ demand-weighted coverage %) and a spacing/overlap delta so Phase 4 can surface why optimized wins. VALIDATION TARGET (not an asserted fact — dump F-E4): on Nairobi at the default budget, `optimized.coverageGain ≥ obvious.coverageGain × 1.15`. This is what the self-check should exercise; if it can't clear, the coder flags it back (revisit margin or optimizer) rather than faking it.

Buildability (RESOLVED — IN SCOPE this phase, 500m radius): `generateCandidates` accepts a `noGoZones` list of `{ lng, lat, radiusM }` (clicked point + 500m default radius); any candidate within `radiusM` of a zone is excluded so excluded zones never appear in recommendations (ROADMAP line 73).

#### Module `economics` (new IIFE, place after `optimizer`)

Pure functions. No DOM, no fetch. Transcribe formulas exactly from dump F-F1 / F-F2 / §3 and ROADMAP lines 70–72.

- `demandShare(cells, site, R, sumAllDemand)` = `Σ demand(cells within R of site) / Σ demand(all cells)`.
- Per-site (STANDALONE — sites may overlap; dump F-F1):
  - `swapsPerDay = captureFactor · demandShare · cityDailySwaps`
  - `revenuePerDay = swapsPerDay · revenuePerSwap`
  - `paybackMonths = siteCapex / (revenuePerDay · 30)`
- `withRange(fn)` / ±20% bands (dump F-F2, hard rule 1): every economic output is a RANGE built by varying the THREE inputs `revenuePerSwap`, `captureFactor`, `cityDailySwaps` each by ±20%, propagated to `swapsPerDay`, `revenuePerDay`, `paybackMonths`. Return `{ low, mid, high }` for each. No economic output may be produced without `cityDailySwaps` in the band. Concretely: compute low = all three at ×0.8, high = all three at ×1.2 (or vary independently and take min/max — coder's call, but the band MUST include all three inputs). Mid = defaults.
- North Star (DEDUPED — dump §3 / F-G2 / ROADMAP line 71): `availabilityGained(swaps/day) = ΔdemandWeightedCoverage · cityDailySwaps`, where ΔdemandWeightedCoverage is computed from the PORTFOLIO's coverage delta — re-run `coverageModel.computeCoverage(cells, existingSites + picks)` minus baseline coverage, each cell counted once via its nearest site. NOT a sum of per-site swaps. `northStar = availabilityGained / (capitalDeployed / 1000)` → swaps/day per $1k.
- `ponytail:` plan total swaps capped so they never exceed `cityDailySwaps` (overlap ceiling; upgrade = per-cell marginal attribution) — dump F-G2 verbatim ceiling.

#### `ui-controls` additions (in existing `uiControls` IIFE + toolbar HTML)

- Budget slider (~$50k–$2M) + a numeric readout.
- Assumption levers: number inputs for each lever in the table above, each visibly labeled "assumption", with a "reset defaults" affordance. Changing any lever (or the slider) re-runs the optimizer + economics on CACHED cells (no refetch) and updates outputs in ~1s (ROADMAP line 74).
- Permanent banner "assumptions — edit me" naming `cityDailySwaps` as the dominant uncertainty (hard rule 1). Must be visible whenever economics are shown.
- Buildability toggle (IN SCOPE): when ON, user clicks the map to paint no-go zones (500m radius each); candidates inside any zone are excluded.
- These reuse the cached `_lastResult` / `_lastBbox` already held in `uiControls` (line 831) and the `phase2State.currentSites`. Add Phase 3 state (e.g. `phase3State`) for levers + last optimizer result; do not mutate Phase 2 state shape.

#### Map: recommended-site markers ONLY (no other new surface — ROADMAP line 62)

- New layer (e.g. `recommended`) rendering `picks` as distinct markers (different color from existing `stations` blue, line 766). Follow the existing `renderStationsLayer` pattern (line 745). Insert/update via `getSource().setData` like the other layers.

---

## Edge cases the implementation must handle

- Zero existing sites: baseline coverage = 0; optimizer still runs; North Star uses portfolio delta from 0.
- Budget smaller than one siteCost: `picks = []`, `totalCost = 0`, North Star defined as 0 (avoid div-by-zero when `capitalDeployed = 0`).
- `revenuePerDay = 0` (cell has no demand in radius) → `paybackMonths = Infinity`; display as "—" / "no payback" downstream, don't NaN.
- Min-spacing rejects all candidates → loop terminates, partial portfolio under budget is valid.
- Plan total swaps would exceed `cityDailySwaps` → cap at `cityDailySwaps` (ponytail ceiling above).
- Lever set to non-numeric / out of range → clamp to the lever's range (dump §Security: "numeric inputs clamped"); never feed NaN into models.
- Sample/fallback data still produces a valid (if synthetic) plan — never dead-end.
- Changing λ / α / R re-runs demand AND coverage (they feed the surface), so a full recompute chain on lever change, all on cached POIs/roads/weather (no refetch).

## Patterns to follow (name the file/section to copy from)

- Module shape: copy the IIFE style of `coverageModel` (`index.html` line 369) — pure functions, returns a small public API object, no DOM.
- Map layer add/update: copy `renderStationsLayer` (line 745) and the `getSource ? setData : addSource+addLayer` idiom.
- Lever clamping + numeric parse: follow `coverageModel.parseCSV` validation style (line 412).
- Self-check: extend the existing `?selftest=1` block (line 998). Add checks for: greedySelect totalCost ≤ budget; no two picks within minSpacing; ±20% band includes all three inputs and low ≤ mid ≤ high; North Star uses portfolio coverage delta not sum-of-sites; Nairobi 1.15× validation target (dump F-E4). This is the ONE runnable check required by CLAUDE.md ("non-trivial logic leaves ONE runnable check"). Keep node-runnable like Phase 1/2 test files; bump the printed pass count.

## Definition of done for Phase 3 (ROADMAP lines 64–74)

- Budget slider + all 9 listed levers editable, labeled, resettable defaults visible.
- Candidates from top 40 high-gap cells, cell centroid (no snapping in v1).
- marginalAvailability + availabilityPerDollar computed as in F-E2.
- Greedy budget-constrained select: totalCost ≤ budget, min spacing enforced, recompute-after-each loop.
- scenarioCompare returns optimized vs obvious; Nairobi default-budget 1.15× validation exercised.
- Per-site economics (standalone) per F-F1.
- North Star anchored + deduped per F-G2; plan total swaps ≤ cityDailySwaps.
- Every economic output a ±20% band on revenue/swap + captureFactor + cityDailySwaps, under the permanent "assumptions — edit me" banner naming cityDailySwaps as dominant.
- Buildability toggle excludes painted no-go zones (500m radius) — IN SCOPE.
- Lever/slider changes re-run on cached data, no refetch, ~1s.
