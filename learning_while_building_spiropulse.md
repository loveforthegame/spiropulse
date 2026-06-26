# Learning while building SpiroPulse

One plain-language line per change, decision, or thing Abhinav points out. What it is, then why it mattered.

## 2026-06-25 — Spec realignment
- We keep the plan in two files: `dump.md` holds all the detail, `ROADMAP.md` breaks it into phases with a go/no-go gate. The build tool reads both and writes its own per-phase to-do list. Why: detail and phase-plan have different jobs, so splitting them keeps each clean.
- We chose not to add a third folder of per-phase docs. Why: the build tool doesn't read them automatically, so they'd be a third copy to keep in sync by hand — extra work, easy to let drift.
- We deleted the 5 old planning docs (still named "CapaCity"). Why: they were written before the spec was updated and now disagreed with it, so the build tool could have picked up the wrong, outdated instructions.
- We answered all 5 open questions inside the spec instead of leaving them for later. Why: leaving them open means guessing in the middle of the build, which is where mistakes creep in.
- The headline number is now tied to a real city-wide daily swap figure (a new setting, default 5000 swaps/day). Why: without it, the "availability gained" number was just an abstract 0-to-1 score that meant nothing to a reader.
- That real-swaps figure has to feed the headline number, not just the individual station cards. Why: otherwise the main "availability per $1,000" stays an abstract score and the whole point is lost. The behind-the-scenes ranking can stay abstract; only the number we show the user gets converted to real swaps.
- That city-wide daily swap figure is the most uncertain input (it could plausibly be 20x off), so it's included in the ±20% "these are estimates" range. Why: leaving the biggest unknown out of the range would make the numbers look more certain than they are.
- When two stations sit close together their service areas overlap, so adding up each station's swaps double-counts demand. The plan's total is counted once across the whole map instead, and capped so it can never exceed the city's total daily swaps. Why: a plan total bigger than the whole city's swaps would obviously be wrong.
- Map bounding boxes are stored in one fixed corner-order, then flipped to whatever order each data service expects. Why: the different data sources disagree on coordinate order, and getting it wrong silently pulls data for the wrong area — so we wrote down the right order for each one.
- "Road density" (how busy the roads in an area are) stays in version 1, even though it needs a second, heavier data fetch. Why: it's a useful demand signal, and it reuses the same fallback-to-sample-data safety net, so the cost is low.
- The claim "our smart plan beats the obvious plan by 15%" is a target to check on Nairobi during the build, not a fact we assert up front. Why: if Nairobi can't actually hit 15%, we'd rather adjust the target or the method than ship a false claim.
- "Buildability" (marking places you can't build) is, in version 1, just zones the user paints by hand. Why: there's no public data source for where the power grid can support a station, so hand-painting is the honest version-1 option.

## 2026-06-25 — Phase 1 built (data layer on the map)
- Phase 1 shipped: pick a city and see real OpenStreetMap demand places and current weather on a map, with a live badge showing how many places, the source, and the pull time. Why: this is the foundation everything else sits on, and seeing real data builds trust right away.
- Nairobi loads by default with its map box built in, so it needs no city-name lookup on first load. Why: faster first paint and one less outside call to depend on.
- Every outside data pull has a backup: if a source is slow or down, the app loads a bundled Nairobi sample and labels it "cached sample" so the screen never goes blank. Why: a demo that blanks on a flaky network kills trust in the first 10 seconds.
- Known small issue (not fixed yet): after you *search* for a city, the preset dropdown still shows the old city name. Why it's parked: it's cosmetic, the map and data are correct, so it's logged for a later polish pass.
- It was built and checked by the build pipeline (plan → code → test → review → QA): 144 automated checks pass, all 8 Phase 1 goals met, no API keys anywhere. Why: the checks are the proof the foundation is solid before we build on it.

## 2026-06-25 — Phase 5 built (3D globe toggle)
- Phase 5 shipped: a "View: 3D" button flips the screen to a spinning globe showing the same plan — taller spikes where demand is higher, lines from the city center to each recommended new station, and a fly-in to the city. Why: the globe is the presentation view that makes the plan feel real in a pitch; the 2D map stays the workhorse.
- We had a real fork in the road: upgrade the map engine to get a built-in globe, or add a separate globe library on top and leave the map engine alone. Abhinav chose to leave the map untouched. Why: the 2D map already works and shipped through four phases, so we picked the safer "add alongside" path over risking the thing that already works.
- Switching to 3D never re-downloads anything; it reuses the data already on screen. Why: re-fetching would be slow, pointless, and could change numbers mid-demo.
- The globe comes from a free library loaded over the internet. We added a check: if that library is slow or blocked, clicking "View: 3D" simply does nothing instead of crashing. Why: the tester caught that without the check a blocked download would freeze the page with an error — exactly the "never go blank" promise. This was the one real bug found and fixed before sign-off.
- 2D is always what loads first; the globe is opt-in, and it stops spinning when you switch browser tabs. Why: 2D is the dependable default, and a globe spinning in a hidden tab just drains the laptop battery.
- Checked by the full pipeline (plan→code→test→review→QA): 499 automated checks pass, all 5 Phase 5 goals met, and the map credits also show on the globe view.
- Note: the build logs for Phases 2, 3, and 4 never made it into this file — they were shipped but not written up here. Parked, not backfilled, to avoid inventing the story after the fact.

## 2026-06-26 — Phase 6 built (AI summary + ready to deploy) — FINAL phase
- Phase 6 shipped: an "AI Summary" button writes a plain-English paragraph about the current plan plus a one-line "why" for each recommended station. Why: it turns the numbers on screen into something a human can read out loud in a pitch.
- The AI key lives ONLY on a small server file, never in the page the browser downloads. The browser asks our own server ("/api/summary"), the server talks to the AI with the key, the browser never sees the key. Why: a key shipped in a web page is a key anyone can steal — this is the one rule the whole project is built around.
- If there's no AI key, or the AI is slow/down, the app writes the same summary itself from a fixed template — no blank, no error. Why: the promise is the app works end-to-end with zero keys; the AI is a nice-to-have on top, never a dependency.
- The server only accepts a short list of plan numbers and clamps each to a sane range before sending anything to the AI. Why: never trust whatever the browser sends — a safety check at the door, even for our own front end.
- We hit a real snag mid-build: the model provider's monthly spend limit blocked the planning helper. The plan was rewritten by hand from the same spec docs, the limit reset, and the build/test/review helpers then ran normally and independently. Why noted: Abhinav asked the fair question "if the planner failed, how did you move ahead?" — the honest answer is the plan step was done by hand that one time; everything after was checked independently.
- A tiny but real defect caught after merge: the server file had a stray invisible "null" character inside a text-cleaning rule, which made the tools treat a normal code file as a binary blob. Replaced with the proper written-out form. Why it mattered: invisible junk in source can quietly break build tools and deploys even when the code "runs."
- Checked by the full pipeline (plan→code→test→review→QA): 647 automated checks pass, all 5 build-able goals met. The 6th goal — going live on a public URL — is deliberately left for Abhinav to do with his own hosting account and key.
