// TIDELINE run rules: sailing, currents, whirlpools, the lighthouse
// gate, charting (fog of war) and the win/lose verdicts.

import {
  COLS,
  ROWS,
  CHARTS_TO_OPEN_GATE,
  START_HULL,
  DIRS,
  buildCity,
  cellIndex,
  inBounds,
  openNeighbours,
} from "./city-maze.js";

export const WHIRLPOOL_TIME_PENALTY = 5;

// A fresh run through one seeded city.
export function newRun(seed) {
  const city = buildCity(seed);
  const run = {
    city,
    seed,
    boat: { ...city.start },
    facing: 1,
    hull: START_HULL,
    moves: 0,
    chartsFound: 0,
    elapsed: 0,
    status: "sailing", // sailing | won | sunk
    message: "Collect 3 tide-charts, then reach the lighthouse!",
    messageUntil: 0,
    waypoint: null,
    charted: new Set(),
    visited: new Set(),
    trail: [],
    lastPush: null,
  };
  chartAround(run, run.boat.x, run.boat.y);
  run.visited.add(cellIndex(run.boat.x, run.boat.y));
  run.trail.push({ ...run.boat });
  return run;
}

// Charting: the boat inks its own cell and every street within two
// open-water steps, so the parchment fills satisfyingly as you sail.
export function chartAround(run, x, y) {
  let frontier = [{ x, y }];
  run.charted.add(cellIndex(x, y));
  for (let depth = 0; depth < 2; depth++) {
    const next = [];
    for (const cell of frontier) {
      for (const n of openNeighbours(run.city.walls, cell.x, cell.y)) {
        if (!run.charted.has(cellIndex(n.x, n.y))) {
          run.charted.add(cellIndex(n.x, n.y));
          next.push(n);
        }
      }
    }
    frontier = next;
  }
}

export function gateOpen(run) {
  return run.chartsFound >= CHARTS_TO_OPEN_GATE;
}

function say(run, text, seconds = 3.2) {
  run.message = text;
  run.messageUntil = run.elapsed + seconds;
}

function isExit(run, x, y) {
  return x === run.city.exit.x && y === run.city.exit.y;
}

// What happens when the boat arrives on a cell: charts, whirlpools, exit.
function arrive(run, x, y, events) {
  run.boat = { x, y };
  run.visited.add(cellIndex(x, y));
  run.trail.push({ x, y });
  chartAround(run, x, y);

  for (const chart of run.city.charts) {
    if (!chart.taken && chart.x === x && chart.y === y) {
      chart.taken = true;
      run.chartsFound += 1;
      events.push("chart");
      if (gateOpen(run)) {
        say(run, `Chart ${run.chartsFound}/5 — the lighthouse gate is OPEN!`);
      } else {
        say(run, `Tide-chart found! ${run.chartsFound}/5 — gate needs 3.`);
      }
    }
  }

  if (run.city.whirlpools.has(cellIndex(x, y))) {
    run.city.whirlpools.delete(cellIndex(x, y));
    run.hull -= 1;
    run.elapsed += WHIRLPOOL_TIME_PENALTY;
    events.push("whirlpool");
    if (run.hull <= 0) {
      run.status = "sunk";
      say(run, "The whirlpool took the hull. The city keeps its charts.", 99);
    } else {
      say(run, `Whirlpool! Hull ${run.hull}/3, +${WHIRLPOOL_TIME_PENALTY}s lost.`);
    }
  }

  if (isExit(run, x, y) && gateOpen(run) && run.status === "sailing") {
    run.status = "won";
    events.push("win");
    say(run, "Through the lighthouse gate — the city is charted!", 99);
  }
}

// Try to sail one cell in direction d. Returns event names for effects.
// Currents then push the boat downstream, at most twice per move.
export function sail(run, d) {
  const events = [];
  if (run.status !== "sailing") return events;
  run.facing = d;
  const { x, y } = run.boat;
  if (run.city.walls[cellIndex(x, y)] & DIRS[d].bit) {
    events.push("bump");
    say(run, "Rooftops ahead — that street is blocked.", 1.4);
    return events;
  }
  const nx = x + DIRS[d].dx;
  const ny = y + DIRS[d].dy;
  if (!inBounds(nx, ny)) return events;
  if (isExit(run, nx, ny) && !gateOpen(run)) {
    events.push("gate");
    say(
      run,
      `The lighthouse gate is chained: ${run.chartsFound}/3 charts. Find more!`,
    );
    return events;
  }
  run.moves += 1;
  const origin = { x, y };
  arrive(run, nx, ny, events);

  let pushes = 0;
  while (run.status === "sailing" && pushes < 2) {
    const dir = run.city.currents.get(cellIndex(run.boat.x, run.boat.y));
    if (dir === undefined) break;
    const px = run.boat.x + DIRS[dir].dx;
    const py = run.boat.y + DIRS[dir].dy;
    if (run.city.walls[cellIndex(run.boat.x, run.boat.y)] & DIRS[dir].bit) break;
    if (!inBounds(px, py)) break;
    // A current never shoves you straight back where you sailed from,
    // so no channel can trap the boat in a two-cell loop.
    if (px === origin.x && py === origin.y) break;
    if (isExit(run, px, py) && !gateOpen(run)) break;
    run.lastPush = { from: { ...run.boat }, to: { x: px, y: py }, dir };
    events.push("current");
    say(run, "The current shoves you downstream!", 1.6);
    arrive(run, px, py, events);
    pushes += 1;
  }
  return events;
}

// Mouse: click an adjacent open cell to sail there; click farther water
// to drop (or clear) a waypoint flag the chart panel points toward.
export function clickCell(run, x, y) {
  if (!inBounds(x, y) || run.status !== "sailing") return [];
  const dx = x - run.boat.x;
  const dy = y - run.boat.y;
  if (Math.abs(dx) + Math.abs(dy) === 1) {
    const d = DIRS.findIndex((dir) => dir.dx === dx && dir.dy === dy);
    return sail(run, d);
  }
  if (run.waypoint && run.waypoint.x === x && run.waypoint.y === y) {
    run.waypoint = null;
    say(run, "Waypoint cleared.", 1.4);
  } else {
    run.waypoint = { x, y };
    say(run, "Waypoint flagged — sail for the red pennant.", 1.8);
  }
  return ["waypoint"];
}

// Star rating for a finished run: speed, charts and hull all count.
export function rateRun(run) {
  if (run.status !== "won") return 0;
  let stars = 1;
  if (run.chartsFound >= 4) stars += 1;
  if (run.elapsed <= 150 && run.hull >= 2) stars += 1;
  return stars;
}

export function formatTime(seconds) {
  const whole = Math.floor(seconds);
  const m = Math.floor(whole / 60);
  const s = whole % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function chartedPercent(run) {
  return Math.round((run.charted.size / (COLS * ROWS)) * 100);
}
