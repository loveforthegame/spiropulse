# SpiroPulse

**Spend network capital where it earns the most coverage.**

SpiroPulse is a browser-based planning tool for battery-swap networks. You set a capital budget and it returns the smartest set of new station sites to build for a real city — ranked by *demand-weighted swap availability gained per dollar* — with transparent economics, on a live map and a 3D globe.

Built entirely on open, keyless public data (OpenStreetMap, Open-Meteo, OpenFreeMap). Design partner / target customer: **Spiro** (Africa's largest e-mobility company).

---

## The product in one screen

- **Input:** a city, a budget slider, and editable cost/revenue assumptions.
- **Engine:** pulls live demand signals + weather, models coverage gaps, and runs a budget-constrained optimizer.
- **Output:** a ranked list of "build here next" sites, each with payback and a plain-English reason, plus a coverage scorecard (now → after).
- **The aha:** a toggle that races the obvious "stack them downtown" plan against SpiroPulse's optimized plan — same budget, visibly more coverage.
- **The showpiece:** a 2D work map that flips into a 3D globe for the leadership-deck view.

---

## In plain words (start here)

**What it is:** a single web page that helps you decide where to build the next battery-swap stations in a city, using only free public map data — no login, no API key, no database.

**What it does, in 5 steps:**
1. You pick a city (Nairobi by default) and set a budget.
2. It pulls real places and roads from OpenStreetMap to estimate where demand is.
3. It looks at the existing stations and finds where demand is under-served.
4. It picks the best new sites for your budget and shows each one's payback and reason.
5. It races its plan against simpler plans so you can see it win — same budget, more swaps served.

### What's new in v2

v1 asked *"is there a station nearby?"* v2 asks the real question: **"can that station actually charge enough batteries for the demand around it?"** Five additions:

1. **Capacity-aware coverage** — every station has a daily limit (its batteries × charges-per-battery-per-day). If more demand is routed to it than it can serve, it's flagged **"starved" (red)**.
2. **A better score** — the headline number is now *extra swaps actually **served** per $1,000*, not just map coverage. Coverage you can't charge for doesn't count.
3. **A fair comparison** — the optimized plan is now raced against a *competent human planner*, not just a dumb one. You see the full spectrum: naive → competent → optimized.
4. **A realistic demo network** — ~38 approximate Nairobi stations, sized to demand with a few overloaded hotspots. Permanently labelled *"approximate / illustrative — not official Spiro data."*
5. **An "Assumptions & Data" panel** — one button opens a side panel listing every assumption, its live value, the public data standing in for the real thing, why that's reasonable, and exactly what Spiro data would replace it.

### What's missing, and why

Real-time stockout prediction, battery rebalancing, and calibrating against actual swap history are **deliberately not built**. They need Spiro's private swap-event logs, which we don't have. Faking them with public-data guesses would be dishonest, so instead the app shows a *"plug your swap logs here"* hook and a ranked list of the data we'd ask for. Everything you see runs on free public data and editable assumptions — it demonstrates the mechanism; plug in real logs and it becomes exact.

---

## How it's built

- **Stack:** a single `index.html` (no build step, no framework) using MapLibre GL JS for the map and native 2D↔3D globe projection, Turf.js for geo math, and globe.gl for the cinematic globe layer. Data comes straight from the browser — Overpass (OSM points of interest), Open-Meteo (weather), and Nominatim (geocoding) — all keyless, all direct calls, no backend to run for the core product.
- **Why keyless-by-default:** the only thing that ever needs a secret is the optional AI summary, so that's the only thing that gets a server. A tiny Vercel function holds the Anthropic key server-side and the browser never sees it; every other data source is public and called directly, which means the whole demo runs from a static host with zero infrastructure.
- **Why no build step:** the app is meant to be forked, opened, and understood by someone in one sitting — one file, CDN dependencies, no `npm install`, no config. That's a tradeoff (no module system, no bundling, no TypeScript) made deliberately for portfolio legibility over production scalability.
- **Modeling approach:** demand, coverage, and site selection are computed as pure functions over cached data — nothing touches the DOM or the network — so the whole model layer is unit-testable in Node without a browser, and lever changes (budget, assumptions) re-run instantly on already-fetched data instead of re-fetching.
- **Resilience pattern:** every external call (POIs, weather, geocoding) has a bundled sample-data fallback, so a slow or rate-limited public API degrades gracefully to labeled sample data instead of leaving the screen blank — important for a live demo in front of a room.
- **Honesty as a design constraint:** economics are always shown as ranges over editable assumptions, never single fabricated numbers, and anything that would require Spiro's private operational data (real swap logs, live stockouts) is explicitly left as an integration hook rather than faked.

## Demo

https://gist.github.com/user-attachments/assets/2520d62e-4763-4977-bdfd-44e26582ac6e

## Doc map

| Doc | What it covers |
|-----|----------------|
| [CLAUDE.md](./CLAUDE.md) | Project hard rules the reviewer enforces |
| [docs/PM_translations_spiropulse.md](./docs/PM_translations_spiropulse.md) | Plain-English explainer of the product, pipeline, and dependencies |

## Status

Concept / portfolio prototype. Not affiliated with or endorsed by Spiro. All economics are editable benchmark assumptions, not Spiro's figures. Demand is a public-data proxy, not observed swap data.
