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

## Doc map

| Doc | What it covers |
|-----|----------------|
| [dump.md](./dump.md) | The full build spec: principles, architecture, features, formulas + defaults, APIs, deploy, North Star |
| [ROADMAP.md](./ROADMAP.md) | The 6 build phases with acceptance criteria; ship one at a time via `/ship` |
| [CLAUDE.md](./CLAUDE.md) | Project hard rules the reviewer enforces |
| [PM_translations_spiropulse.md](./PM_translations_spiropulse.md) | Plain-English explainer of the product, pipeline, and dependencies |

## Status

Concept / portfolio prototype. Not affiliated with or endorsed by Spiro. All economics are editable benchmark assumptions, not Spiro's figures. Demand is a public-data proxy, not observed swap data.
