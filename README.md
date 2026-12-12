# TIDELINE — Chart the Drowned City

[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/fulede9394/makefun-tideline-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/fulede9394/makefun-tideline-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

A maze game about sailing a survey boat through a flooded city's
rooftop streets. The maze is seeded and procedural: every city is a
21×15 street grid with braided loops, tide-charts hidden in dead
ends, currents that shove you downstream and whirlpools that eat
your hull.

## How to play

- **Goal:** collect at least **3 of the 5 tide-charts**, then sail
  through the lighthouse gate in the top-right corner.
- **Sail:** arrow keys or WASD. Click an adjacent channel to sail
  there; click farther water to drop a waypoint pennant.
- **Chart:** the parchment panel inks in every street you sail past —
  blank parchment is uncharted. The board itself brightens where you
  have charted.
- **Hazards:** `»` currents push you one extra cell; whirlpool
  spirals cost 1 hull and 5 seconds. Lose all 3 hull and you sink.
- **Run:** timed and counted — time, moves, charts, hull and charted
  percentage are always on screen. Finish for a 1–3 star rating.
- **Keys:** `R` restarts the same seed, `N` deals a new city.
  Add `?seed=7` to the URL to sail a specific city.

## Run it

Static files, no build step, no network:

```sh
node serve.ts        # then open http://localhost:8080
```

or serve `game/` with any static HTTP server and open `index.html`.

## Layout

- `game/index.html` — page shell
- `game/src/city-maze.js` — seeded maze generation, charts, currents,
  whirlpools, pathfinding
- `game/src/run-rules.js` — sailing rules, gate, charting, rating
- `game/src/render-city.js` — canvas rendering: board, chart, HUD
- `game/src/main.js` — input, frame loop, deterministic shot modes
- `main.ts` — hand-in: copies `game/` + `screenshots/` to the output
  directory and writes `dossier.json`
- `screenshots/` — real renders of the game (`shots.json` lists the
  `?shot=` states they were captured from)
