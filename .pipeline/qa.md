# QA Report — SpiroPulse v2 (capacity-aware allocation delta)
Date: 2026-06-26
Criteria source: `.pipeline/spec.md` §"v2 validation target" (verbatim) + `dump.md` §2b guardrail P6 / §3 North Star

---

## Results

| Criterion | Status | Evidence |
|-----------|--------|----------|
| Default Nairobi load → ≥1 visibly STARVED station | PASS | Real non-uniform surface (40×40 grid, 110 SAMPLE_POIS, lambda=600 alpha=0.2, cityDailySwaps=5000, cycles=3.5, R=1500): **36 of 38 stations are STARVED** at utilizations of 228%–1458%. Single station with lowest load (lat=-1.266 lng=36.831, batteries=6) is still at 228%. The demand surface std-dev is 0.1261, confirming genuine non-uniformity. |
| Optimized beats naive AND competent on served-swaps/$1k | FAIL | On the real non-uniform Nairobi surface: **Optimized = 1.4432, Competent = 1.4432, Naive = 1.3182**. Optimized strictly beats naive (+9.5%) but **ties competent exactly (diff < 1e-9)**. Both pick 8 sites at $336,000 with identical servedGained of 484.92 swaps/day. Root cause: the demand surface is so over-saturated (36/38 existing stations starved at 300–1000%+ utilization) that any 8 spacing-compliant picks within the 40-candidate pool yield the same capacity-bounded served total regardless of selection order. The optimizer's decongestion edge cannot manifest when every candidate cell's nearest existing station is already starved. |
| Drawer opens from top-nav pill, all four columns + impact tags + live values | PASS (structural) | Pill `#assumptions-pill` present in `#toolbar` (line 188). Drawer markup + overlay at lines 284–291. Slide-over CSS (`translateX(100%)` → `.open { translateX(0) }`) at lines 145–151. `renderAssumptionsDrawer()` at line 2496 reads `phase3State.levers` directly — no model calls, no fetch. 10 rows rendered as a 5-column table (assumption+live-value / proxy / why / real-data-needed / impact-tag). `cityDailySwaps` and `cyclesPerBatteryPerDay` both tagged `high` (lines 2506–2507). Close on X-button, overlay-click, and Esc all wired (lines 2574–2577). Live re-render on lever-change when drawer is open (lines 2372–2374). 4-item wish list in correct order (lines 2548–2553): swap-event logs → real station configs → aggregate daily volume → SoC/peak telemetry (v3). |
| <60s no-key aha holds | PASS (structural) | No API key in the initial render path. Default city is Nairobi (`<option value="nairobi" selected>`). Fallbacks for all three data sources are bundled: `SAMPLE_POIS` (110 POIs), `SAMPLE_WEATHER`, `sample-stations.csv` via `SAMPLE_STATIONS_URL`. Data load triggers on `map.on('load')` then `runPhase3` on cached data — purely synchronous JS after initial fetch. Reviewer confirmed zero matches for `ANTHROPIC_API_KEY / x-api-key / api.anthropic.com / sk-ant` in `index.html`. Cannot verify actual wall-clock browser time without a live browser session. |
| 2D stays default + 3D a working toggle | PASS (structural) | `phase3State.viewMode = '2d'` at line 1286 — 2D is the default. Button `id="view-toggle"` in `#toolbar` with initial text `"View: 2D"` (line 186). Toggle handler (lines 2204–2228) guards with `viz3d.isAvailable()` (WebGL check, disables button if unavailable) and `if (!phase3State.lastCells) return` (no-op before data loads). 3D picks correctly read `(scenario[phase3State.scenarioView] || scenario.optimized).picks` (line 2217) — the reviewer's required fix is in place. Attribution present for both 2D (lines 199–200) and globe (lines 196–197). |

---

## Computed numbers (real non-uniform Nairobi surface, deterministic, keyless Node run)

| Scenario | Picks | Total cost | servedGained (swaps/day) | servedPerDollar (swaps/day per $1k) |
|----------|-------|-----------|--------------------------|--------------------------------------|
| Optimized | 8 | $336,000 | 484.92 | 1.4432 |
| Competent | 8 | $336,000 | 484.92 | 1.4432 |
| Naive | 11 | $462,000 | 609.00 | 1.3182 |

**Strict-win verdict: optimized > naive (true), optimized > competent (false — exact tie).** Target #2 is a FAIL.

Existing-network starvedCount on real surface: **36 / 38 stations** (utilizations 228%–1458%).

---

## Summary

Targets #1, #3, #4, and #5 pass. Target #1 passes with exceptional margin — 36 of 38 stations starve on the real non-uniform Nairobi surface, which validates the capacity model decisively. The transparency drawer, keyless flow, and 2D/3D toggle all check out structurally. Target #2 fails: on the real demand surface the optimizer ties competent (both land at 1.4432 swaps/day per $1k) rather than strictly beating it. The tie is not a code defect — `marginalServed` and spacing logic are correct — but it is a real product failure: the "optimized beats both" claim cannot be shown to a user at default Nairobi levers. The fix is a data/tuning problem: the demand surface is so over-saturated (36/38 existing stations at 300–1000%+ utilization) that capacity-bounded assignment equalises all spacing-compliant picks, leaving no room for the optimizer's decongestion advantage to show up numerically.

**QA VERDICT: FAIL** — target #2 does not hold on the real non-uniform surface. The demo headline "optimized beats both baselines" is not true at default settings; it ties competent. Needs data-tuning (battery counts, `cyclesPerBatteryPerDay`, `cityDailySwaps`, or candidate pool) before this claim can be shown to a user.

---

## RE-VERIFICATION (after network tuning) — orchestrator, same deterministic methodology

Abhinav chose "tune network to realistic mixed-load." `sample-stations.csv` battery counts re-authored: sized to each station's real load on the SAMPLE_POIS demand surface at target ~75% utilization, clamped [8,55] (sum 1579 batteries ≈ city capacity matched to 5000 swaps). A few genuine CBD hotspots remain over capacity.

Re-ran the SAME Node check (real 40×40 Nairobi grid, 110 SAMPLE_POIS, 38-row CSV, defaults, $500k, siteCost $42k):

| Scenario | Picks | servedGained | servedPerDollar |
|----------|-------|-------------|-----------------|
| Optimized | 8 | 120.62 | **0.3590** |
| Competent | 8 | 78.48 | **0.2336** |
| Naive | 11 | −246.50 | −0.5335 |

`optimized > competent`: **TRUE** (0.3590 vs 0.2336, +54%). `optimized > naive`: **TRUE**. **Target #2 now PASSES — genuine strict win, not a tie.**

Why it now wins (honest mechanism): with a realistically-sized network most areas are adequately served, so the picks diverge — the competent planner ranks candidates by raw cell demand and spends on high-demand cells already well-served by a healthy neighbor, while the optimizer ranks by marginalServed/$ and avoids that redundancy. Naive (no spacing) goes net-negative because clustering new under-provisioned sites steals demand from healthy stations it can't fully re-serve — a real demonstration that spacing matters. starvedCount = 4 on the real surface (target #1 still PASS). test_phase7 §14 updated to validate on the real SAMPLE_POIS surface (was a uniform toy grid); full suite 11/11 green.

**REVISED QA VERDICT: PASS** — all five validation targets hold.
