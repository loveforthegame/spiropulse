# CLAUDE.md — SpiroPulse (project)

> Stacks on top of the global CLAUDE.md. When they conflict, this file wins.
> Source of truth for the build: `docs/dump.md` (detailed spec) + `docs/ROADMAP.md` (phases + acceptance + OPEN QUESTION gate). The `/ship` planner reads both and emits `.pipeline/spec.md` per phase. Tests live in `tests/` (run with `node tests/test_phaseN.js` from the repo root). There is no `docs/phases/` layer.

## Hard Rules (a build FAILS on any violation — the reviewer checks each as pass/fail)
- **Keyless core.** The app runs end-to-end with zero keys. No public API (OpenFreeMap, Overpass, Open-Meteo, Nominatim) requires a key.
- **Key never on the client.** `ANTHROPIC_API_KEY` exists only as a server-side env var in `api/summary.js`. It must never appear in `index.html`, any client bundle, or git.
- **Never dead-end.** Every external fetch has a labeled fallback to bundled sample data ("cached sample"). The app never blanks on a slow/failed/429 call.
- **Economics are ranges, never fabricated points.** Every economic output is shown as a ±20% band on revenue/swap, captureFactor, AND cityDailySwaps, under the permanent "assumptions — edit me" banner. No single number presented as truth.
- **Swap accounting is deduped.** The scorecard total / North Star are computed from the portfolio's coverage delta (each cell counted once via nearest site), never by summing per-site swaps. Plan total swaps never exceed `cityDailySwaps`.
- **No invented numbers.** No state, field, default, or requirement beyond what `docs/dump.md` states. If it's missing, flag an OPEN QUESTION — don't guess.
- **Attribution ships.** Map © OpenFreeMap, © OpenMapTiles. Data © OpenStreetMap contributors. Weather by Open-Meteo. Visible in the UI.

## Conventions
- Mark intentional simplifications with a `ponytail:` comment; name the ceiling and upgrade path.
- Models are pure functions over cached data. Budget/lever changes re-run on cached data, no refetch.
- Single `index.html`, CDN libs, no build step, no database, no accounts.
