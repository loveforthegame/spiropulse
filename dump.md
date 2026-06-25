# SpiroPulse — Build Dump (end to end)

**One-liner:** A browser-based capital-allocation tool for battery-swap networks. Set a budget, get the smartest set of new station sites to build for a real city, ranked by demand-weighted swap availability gained per dollar — with transparent economics, on a 2D map and a 3D globe.

**Design partner / target:** Spiro (Africa's largest e-mobility company). Not affiliated/endorsed.

**Non-negotiable promise:** A non-technical leader reaches the aha (obvious plan loses to optimized plan), on real data, at a live URL, in **<60s**, with **no login and no API key**.

---

## 0. Core principles (apply to every feature)

- **Keyless by default.** All core data (tiles, POIs, weather, geocode) is public, no key, called direct from browser. Only secret in the system is the optional LLM key — it never touches the client.
- **Honesty over polish.** Demand is a public-data proxy, not observed swaps. Economics are editable assumptions, not Spiro's books. Both stay labeled, permanently.
- **Models are pure functions** over cached data — deterministic, testable, decoupled from rendering.
- **Never dead-end.** Every external call has a fallback to bundled sample data. Every AI output has a deterministic rule-based fallback. App works end-to-end with zero keys.
- **Single `index.html`, CDN libs, no build step, no database, no accounts.** Vite is the upgrade path only if it grows.

---

## 1. Architecture (the shape)

```
Browser (the whole app):
  UI Controls → Data Layer → Demand Model → Coverage → Optimizer → Economics → Viz (2D/3D)
                    │ keyless, direct
   OpenFreeMap (tiles) · Overpass (OSM POIs) · Open-Meteo (weather) · Nominatim (geocode)
                    │ optional
   Serverless proxy (holds LLM key) → LLM API
```

**Stack**

| Layer | Choice | Why |
|---|---|---|
| Map + globe | MapLibre GL JS | native globe projection → 2D↔3D on same map/data, open, no key |
| Tiles | OpenFreeMap (positron/dark) | free, no key, no limits, auto-attribution |
| Cinematic globe (opt) | globe.gl / three-globe | hex columns + arcs + ripple for the Africa-scale shot |
| Geo math | Turf.js | distance, buffers, point-in-polygon |
| POIs | Overpass API (OSM) | real, keyless |
| Weather | Open-Meteo | keyless current conditions |
| Geocode | Nominatim (OSM) | keyless city search |
| AI (opt) | Anthropic Claude via serverless proxy | key (`ANTHROPIC_API_KEY`) stays server-side |
| Host | Vercel (static + one optional function) | serves static `index.html` and runs `api/summary.js` |

**Modules:** `data-layer`, `demand-model`, `coverage-model`, `optimizer`, `economics`, `viz-2d`/`viz-3d`, `ui-controls`, `ai-summary`, `provenance`.

**Data flow:** pick city → resolve bbox/centroid → fetch POIs + weather → cache → grid + demand index → load existing network → coverage + gaps → candidates → marginal availability/$ → greedy budget-constrained select → attach economics ranges → render 2D/3D + scorecard + scenario compare → (optional) LLM summary. Budget/assumption changes re-run on **cached data, no refetch**.

**Security:** keyless core = nothing to leak. LLM key only as server-side env var in the proxy; browser calls `/api/summary` with no key. LLM input is structured plan numbers/labels only (prompt-injection aware), proxy validates/clamps, model never builds outbound calls. CSV parsed client-side never executed, numeric inputs clamped, coords bounds-checked. No tracking, no persistence.

---

## 2. Features in build sequence + the guardrail after each

Build in phase order. Each feature ships only when its guardrail passes.

### P0 — Data layer live on a map

**F-B1 Demand POIs.** On city load, fetch demand-driver POIs from Overpass within city bbox: markets, transit hubs/stops, fuel, fast-food/restaurants, supermarkets/malls, hospitals, universities.
**F-B2 Weather.** Fetch current temp + precipitation for city centroid.
**F-B3 Caching & resilience.** Cache per session, debounce refetches, on API failure fall back to bundled sample POI/weather data (authored in this phase) labeled "cached sample."
**F-A1 City selector.** Fixed preset dropdown — Nairobi (default), Lagos, Kampala, Kigali, Accra, Dar es Salaam — or Nominatim search; selecting recenters map + triggers fresh pull. **Presets ship with hardcoded bbox + centroid so the default Nairobi load needs no geocode call.** Canonical storage: `bbox:[minLon,minLat,maxLon,maxLat]` (GeoJSON/Turf order), `centroid:[lng,lat]` (MapLibre order). Convert per consumer: Overpass needs `south,west,north,east = minLat,minLon,maxLat,maxLon`; MapLibre `center` takes `[lng,lat]` as stored. Preset values (approx metro, refine at implementation):

| City | bbox `[minLon,minLat,maxLon,maxLat]` | centroid `[lng,lat]` |
|---|---|---|
| Nairobi (default) | `[36.65,-1.40,37.05,-1.16]` | `[36.817,-1.286]` |
| Lagos | `[3.10,6.35,3.65,6.70]` | `[3.379,6.524]` |
| Kampala | `[32.45,0.20,32.72,0.45]` | `[32.582,0.347]` |
| Kigali | `[29.95,-2.05,30.20,-1.85]` | `[30.059,-1.949]` |
| Accra | `[-0.35,5.45,0.05,5.75]` | `[-0.187,5.603]` |
| Dar es Salaam | `[39.10,-6.95,39.40,-6.65]` | `[39.208,-6.792]` |

**F-G3 Provenance badge.** Live "{N} places · OpenStreetMap · pulled HH:MM" + weather source + data-confidence indicator. Confidence from POI count in bbox: **high ≥ 300, medium 100–299, low < 100** (thresholds tunable); badge shows level + count.

> **Guardrail P0:** Real POIs render with count/source/timestamp shown. App never dead-ends on a slow/failed API — fallback sample loads and is labeled. Nominatim ≤1 req/s with UA/Referer header; prefer presets to minimize calls.

### P1 — Demand surface + coverage model

**F-C1 Grid.** Tessellate city bbox into ~40×40 cells (tuned for perf).
**F-C2 Demand index.** Per cell: `demand = Σ_poi [ w(type)·exp(−dist/λ) ] + α·roadDensity(cell)`, normalized 0–1. λ default 600m, **α default 0.2**. Type weights favor transport hubs + markets, all tunable. `roadDensity(cell)` = total OSM `highway` way-length intersecting the cell, normalized 0–1 across cells. It comes from a **separate, heavier Overpass geometry query** (the POI `out body 800` cap is node-only), cached per session and sharing the same fallback-to-sample path as POIs; per-cell length via Turf line-to-cell clipping.
**F-C3 Weather modifier.** Bounded multiplier on demand (e.g. precipitation shifts short-trip demand). Subtle, illustrative, not load-bearing.
**F-C4 Population sanity layer (deferred — not in v1).** Would validate surface against open pop-density (bundled clipped GeoJSON) so demand isn't purely amenity-driven. No asset bundled; re-add as a validation overlay only if a clipped GeoJSON (WorldPop/Kontur) is provided.
**F-A4 Existing network input.** Sample default from `sample-stations.csv` (authored in this phase, badged "sample data") OR CSV upload `(lat,lng[,batteries])`.
**F-D1 Coverage.** Cell covered if nearest existing site ≤ service radius R (default 1.5km). `coverage% = Σdemand(covered) / Σdemand(all)` — demand-weighted, not area-weighted.
**F-D2 Gap score.** `gap(cell) = demand · sigmoid((nearestSite − R)/τ)` — high demand AND far = high gap.

> **Guardrail P1:** Demand heatmap visibly tracks real city structure (CBD, markets, corridors). Coverage % and gap layer display for current network. On CSV upload coverage recomputes, "sample" badge disappears, malformed rows rejected with a clear message.

### P2 — Optimizer + economics → ranked portfolio

**F-A2 Budget slider.** Continuous capital budget (~$50k–$2M).
**F-A3 Assumption levers.** Editable, each labeled "assumption": station capex ($30k), batteries/station (20) + battery capex ($600), revenue/swap ($1.50), captureFactor (0.6), **cityDailySwaps (5000, range ~1000–20000)**, service radius (1.5km), demand decay λ (600m), roadDensity weight α (0.2). Defaults visible + resettable. `cityDailySwaps` is the city-wide daily swap volume that anchors normalized demand to absolute swaps — it is the dominant economic assumption (20× span).
**F-E1 Candidate generation.** Candidates = high-gap cells, optionally snapped to real OSM locations (fuel/malls).
**F-E2 Marginal value.** Internal ranking on normalized `marginalAvailability = Σ_cells(demand·Δcoverage if built)`; `availabilityPerDollar = marginalAvailability / siteCost`. Ranking is scale-invariant, so the greedy selection is unchanged by the anchor; the anchor only converts the **reported** number to swaps (see F-G2).
**F-E3 Budget-constrained greedy select.** Pick highest availability/$, enforce min spacing (~1km, non-max suppression), subtract cost, recompute marginal value for rest, repeat until budget exhausted.
**F-E4 Scenario compare.** Optimized (E3) vs Greedy/Obvious (rank by raw demand density, ignore overlap). The aha (optimized beats obvious on the same budget) is **validated during P2/P3 on Nairobi at the default budget**: require `optimizedCoverageGain ≥ obviousCoverageGain · 1.15` (15% margin). If Nairobi can't clear it with these weights, revisit the margin or the optimizer — it is a validation target, not an asserted fact. Surface the spacing/overlap delta so the win is explainable.
**F-F1 Per-site economics.** `demandShare(site) = (Σ demand of cells within R of site) / (Σ demand of all cells)`. Per-site `swaps/day = captureFactor · demandShare · cityDailySwaps`; `revenue/day = swaps/day·revenuePerSwap`; `payback(mo) = siteCapex/(revenue/day·30)`. `captureFactor` (default 0.6) is the tunable share of a site's demand-weighted coverage that converts to swaps; `cityDailySwaps` anchors it to absolute volume. Per-site cards show **standalone** swaps (sites may overlap); the plan total is deduped in F-G2.
**F-F2 Ranges not points.** Every economic output shown as a range from ±20% on the three most uncertain inputs — **revenue/swap, captureFactor, and cityDailySwaps** — propagated to swaps/day, revenue/day, and payback, under permanent "assumptions — edit me" banner. The banner names `cityDailySwaps` as the dominant uncertainty. No economic output is shown without `cityDailySwaps` in the band.
**F-A5 Buildability constraint (optional toggle).** v1: **user-painted no-go zones only** (no grid-availability data source in v1). Painted zones penalize/exclude hard-to-energize candidates. A grid-availability proxy re-enters only if a data source is supplied.

> **Guardrail P2:** Optimizer returns ordered portfolio, total cost ≤ budget, no two picks violate spacing. Optimized coverage gain ≥ obvious plan's, visibly. No single fabricated number presented as truth — sensitivity always visible. When buildability on, excluded zones never appear in recommendations. Slider/lever changes update outputs in ~1s on cached data.

### P3 — 2D UI + scenario compare (the aha)

**F-H1 2D work map (default).** Top-down: demand heat, existing sites, coverage radii, recommended sites. Where measurement + allocation happen.
**F-G1 Ranked site cards.** Per recommendation: rank, location label, payback range, incremental coverage, plain-English rationale ("3 markets + 1 bus hub within 800m; nearest existing site 2.1km away").
**F-G2 Scorecard.** Coverage now→after, capital deployed, # stations, blended payback range, availability per $1k (North Star). The North Star is **anchored and deduped**: `availabilityGained(swaps/day) = ΔdemandWeightedCoverage · cityDailySwaps` computed from the **portfolio's** coverage delta (each cell counted once via its nearest site, never by summing per-site swaps); `North Star = availabilityGained / (capitalDeployed/1000)`. `ponytail:` plan total swaps are capped so they never exceed `cityDailySwaps` (overlap ceiling; upgrade path = per-cell marginal attribution).
**F-H3 Manual drop.** Drop a custom candidate pin → see its economics + coverage contribution.

> **Guardrail P3:** The aha lands — toggling obvious vs optimized shows optimized winning on the same budget, on the scorecard, in <60s from landing, no login/key.

### P4 — 3D globe + polish

**F-H2 3D globe (toggle).** Same data on globe: extruded demand columns, optional station arcs, fly-in to city. Narrative/presentation view.

> **Guardrail P4:** Toggle switches views without refetching. 2D stays default on load. Globe animation pauses when tab hidden. WebGL/3D unavailable → degrade to 2D only, no crash.

### P5 — Optional AI summary + deploy

**F-I1 Executive summary.** One-paragraph NL summary of current plan.
**F-I2 Site rationale.** Per-site "why" text.
**F-I3 Graceful degradation.** No AI key → rule-based text, fully functional.

> **Guardrail P5:** Every AI output has a deterministic fallback; app works end-to-end with zero keys. `ANTHROPIC_API_KEY` only server-side (Vercel env var); payload is structured plan data only, validated/clamped by proxy. Deployed at a public Vercel URL. Attribution block shipped in UI.

---

## 3. North Star + guardrail metrics (the product's own success measures)

- **North Star:** demand-weighted swap availability gained per **$1,000** of capital deployed. Reported in **swaps/day per $1k**: `availabilityGained = ΔdemandWeightedCoverage · cityDailySwaps` (portfolio-deduped, see F-G2), divided by `capitalDeployed/1000`. Not a normalized index — a real, anchored number.
- **Outcome proxy:** Swap Availability Rate — share of demand met within service range by a charged battery.
- **Guardrails:** station utilization (swaps/station/day — don't fund coverage that idles); blended payback period.

---

## 4. Scope boundaries (do not build)

**Out of v1:** real-time peak-hour stockout prediction (needs private battery telemetry — this is the deliberate **v2** data boundary); battery routing/rebalancing engine; financial system of record; replacing the operator's GIS team (we ingest their ground truth, not replace it); free-form chatbot; user accounts; persistent database.

---

## 5. Honesty caveats (must stay visible in UI)

- Demand is a directional public-POI proxy, not observed swaps — weights user-tunable, designed to be replaced by the operator's swap logs.
- Economics are editable assumptions shown as ranges, under a permanent "these are assumptions" banner.
- OSM completeness varies by city — default to data-rich cities, show data-confidence indicator, allow upload.
- Buildability/grid layer can penalize sites that can't be energized.
- 2D is the dependable default; 3D is a toggle.

**Attribution (must ship):** Map © OpenFreeMap, © OpenMapTiles. Data © OpenStreetMap contributors. Weather by Open-Meteo.

---

## 6. APIs reference

| Source | Endpoint | Auth | Notes |
|---|---|---|---|
| OpenFreeMap | `tiles.openfreemap.org/styles/positron` (liberty/bright/3D) | none | globe via projection setting |
| Overpass | `POST overpass-api.de/api/interpreter` (+ mirror fallback) | none | bbox query, `out body 800`; cache/debounce/cap; handle 429/timeout → sample |
| Open-Meteo | `GET api.open-meteo.com/v1/forecast?...current=temperature_2m,precipitation,weather_code,wind_speed_10m` | none | demand modifier + heat-derating note |
| Nominatim | `GET nominatim.openstreetmap.org/search?q={city}&format=json&limit=1` | none | ≤1 req/s, set UA/Referer, cache, prefer presets |
| Population density (deferred) | bundled clipped GeoJSON (WorldPop/Kontur) | none | not in v1 — demand sanity only, add if asset provided |
| LLM (opt) | `/api/summary` Vercel proxy → Anthropic Claude | `ANTHROPIC_API_KEY` server-side only | structured plan only, validated/clamped |

**Overpass query shape** (bbox = south,west,north,east — i.e. convert the canonical `[minLon,minLat,maxLon,maxLat]` preset to `minLat,minLon,maxLat,maxLon`): nodes for `amenity=marketplace|fuel|bus_station|fast_food|restaurant|hospital|university`, `highway=bus_stop`, `shop=supermarket`. **roadDensity** uses a separate `way[highway](bbox); out geom;` query (heavier, geometry not just nodes); cache + debounce + cap, handle 429/timeout → sample, clip lines to cells with Turf for per-cell length.

---

## 7. Project layout + definition of done

```
spiropulse/
├── index.html            # the whole app (CDN libs, no build)
├── sample-stations.csv   # demo existing network (badged "sample")
├── api/summary.js        # optional Vercel proxy → Anthropic Claude
└── docs/                 # the doc set
```

**Run + deploy:**
- **Local (core, no keys):** `npx serve .` or `python3 -m http.server 8000`, open over `http(s)://` (not `file://`) so public APIs respond cleanly.
- **Static deploy (AI disabled):** push to GitHub Pages, or drag the folder into Vercel/Netlify. Shareable URL, zero keys.
- **With AI:** deploy to Vercel/Netlify with the `api/summary` function; set the LLM key as an **encrypted env var on the host — never in front-end code or git**. Front-end and function deploy together; no function configured → app auto-uses rule-based summaries, still fully functional.
- **Local-only demo shortcut:** optional "paste your own key" field held in memory for the session only (never saved); demos only, not a public deploy.

**Done (v1):** loads with no key → pulls live data → renders demand + coverage for a preset city · budget slider returns costed ranked portfolio with payback ranges · greedy-vs-optimized shows optimized winning on same budget · 2D↔3D works, 2D default · provenance badge shows live source/count/timestamp · deployed at a public URL.
