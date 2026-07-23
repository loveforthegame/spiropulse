# PM translations — SpiroPulse

Plain-English, one line each. What the tech does, no jargon dump.

## What the product is
- You set a money budget; it tells you where to build new battery-swap stations in an African city to serve the most demand per dollar, and proves it beats the obvious plan, in under a minute, no login, no key.

## The pipeline (what happens when you pick a city)
1. **Pick a city** — preset (Nairobi default) or search. Presets carry their own map box so the default load is instant.
2. **Pull real data** — fetch demand-driver places (markets, transit, fuel, hospitals…) and current weather from public sources. If a source is slow/down, fall back to bundled sample data, clearly labeled.
3. **Build a demand map** — split the city into a grid; each cell scores higher near lots of demand-driver places (and busy roads); weather nudges it slightly.
4. **Measure coverage + gaps** — load existing stations (sample or your CSV); see what share of demand is already within range, and which busy areas are under-served.
5. **Optimize** — for your budget, greedily pick the new sites that add the most newly-served demand per dollar, spaced out so they don't overlap.
6. **Economics** — per site: estimated swaps/day, revenue/day, payback months — always shown as a range, because they're assumptions, not real books.
7. **See it** — a 2D work map + a scorecard (the headline: extra swap availability gained per $1,000). Optional 3D globe for presentation.
8. **Optional AI summary** — a one-paragraph plain-English readout; works without an AI key via rule-based text.

## Built so far
- **Phase 1 — data layer on the map (done).** Pick a city, see real OpenStreetMap demand places + current weather on a free map, with a live "N places · source · pulled HH:MM" badge and a high/medium/low data-confidence read. Four public, keyless sources do the work: OpenFreeMap (map tiles), Overpass/OpenStreetMap (the demand places), Open-Meteo (weather), Nominatim (city-name search; presets skip it). If any source fails, a bundled Nairobi sample loads labeled "cached sample" so it never blanks.
- **Phase 5 — 3D globe toggle (done).** A "View: 3D" button shows the same plan as a spinning globe: demand spikes, arcs from the city center to each recommended station, and a fly-in. It reuses data already loaded (no re-fetch), 2D stays the default, the globe pauses when the tab is hidden, and if the globe library can't load the button safely does nothing instead of crashing. The 2D map engine was left untouched — the globe is a separate layer added on top (the safer of the two paths). Map/data credits show on the globe too. (Phases 2-4 shipped but were not written up here.)
- **Phase 6 — AI summary + ready to deploy (done; FINAL phase).** An "AI Summary" button writes a one-paragraph plain-English summary of the current plan plus a one-line "why" per recommended station. The AI key stays on a tiny server file (`api/summary.js`) — the browser calls our own `/api/summary`, never the AI directly, and never sees the key. With no key or a slow/failed AI, the app writes the same summary from a fixed template, so it always works with zero keys. The server validates and clamps the plan numbers before sending them. Going live on a public URL is left for Abhinav to do with his own hosting account + key. 647 automated checks pass.

## The key number (North Star)
- "Swap availability gained per $1,000." Anchored to a city-wide daily swap volume assumption so it's a real number, and deduped so overlapping stations don't double-count.

## Dependencies (what each piece is for)
- **MapLibre GL JS** — draws the interactive 2D map and the 3D globe, no key.
- **OpenFreeMap** — the free background map tiles.
- **Overpass (OpenStreetMap)** — fetches the real places and roads that signal demand.
- **Open-Meteo** — current weather, a small demand nudge.
- **Nominatim (OpenStreetMap)** — turns a typed city name into map coordinates (presets skip it).
- **Turf.js** — the geometry math (distances, areas, clipping roads to grid cells).
- **globe.gl / three-globe** — the optional cinematic 3D globe view.
- **Vercel proxy + Anthropic Claude** — optional AI summary; the AI key stays on the server, never in the browser.

## v2 — capacity-aware allocation (what changed under the hood)
- **Capacity model** — each station now has a daily ceiling (batteries × cycles/day). Demand is routed to the nearest station; if routed demand tops the ceiling, the station is "starved" and only partly serves its area.
- **Served-swaps score** — the success number is now "extra swaps actually served per $1,000," not "map coverage per $1,000." Counted once per neighbourhood, capped by physical capacity.
- **Three-way compare** — naive (busy spots, no spacing) vs competent (busy spots, spaced out) vs optimized (best swaps-served per dollar). The optimized plan is built to beat both.
- **Decongestion** — the optimizer also values a new station for relieving an overloaded neighbour, not just for covering blank map.
- **Realistic demo network** — 38 approximate Nairobi stations, sized roughly to local demand with a few overloaded hotspots; permanently labelled "approximate / illustrative — not official Spiro data."
- **Partner snapping** — candidate sites snap to a nearby real fuel station or supermarket from the map data already loaded (you build where a partner gives you space). No new data source.
- **Assumptions & Data drawer** — a top-bar button opens a panel: every assumption with its live value, the public-data stand-in, why it's reasonable, and the exact Spiro data that would replace it; plus a ranked "data we'd ask for" list. Reads live values, makes no network calls.
- **New dial: cycles/battery/day** (default 3.5) — turns a station's battery count into its daily swap capacity. One of the two highest-impact assumptions alongside city daily swaps.
- **Deliberately NOT built (needs Spiro's private data → v3):** real-time peak-hour stockout prediction, battery rebalancing, and calibrating the demand map against real swap logs. Surfaced only as a "plug your swap logs here" hook.
