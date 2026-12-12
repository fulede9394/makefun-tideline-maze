// TIDELINE entry point: keyboard and mouse sailing, the frame loop,
// and deterministic shot modes (?seed=42&shot=cover) that sail a real
// scripted route so screenshots show genuine mid-run states.

import {
  DIRS,
  shortestPath,
  sailOutcome,
  openNeighbours,
  cellIndex,
} from "./city-maze.js";
import { newRun, sail, clickCell } from "./run-rules.js";
import { drawFrame, boardCellAt, VIEW_W, VIEW_H } from "./render-city.js";

const canvas = document.getElementById("sea");
const ctx = canvas.getContext("2d");
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(location.search);
let seed = Number(params.get("seed")) || 42;
const shot = params.get("shot");
let run = newRun(seed);
let frozenTime = null;

// Cheapest route over sail outcomes (Dijkstra; whirlpool water costs
// dear), then sailed for real through run-rules. Shot modes use this
// so staged states are genuine runs, currents and all.
function autoSail(targetX, targetY, maxSteps = 400) {
  let steps = 0;
  while (
    run.status === "sailing" &&
    (run.boat.x !== targetX || run.boat.y !== targetY) &&
    steps < maxSteps
  ) {
    const gateShut = run.chartsFound < 3;
    const startIdx = cellIndex(run.boat.x, run.boat.y);
    const cost = new Map([[startIdx, 0]]);
    const prev = new Map([[startIdx, null]]);
    const queue = [{ x: run.boat.x, y: run.boat.y, c: 0 }];
    while (queue.length > 0) {
      queue.sort((a, b) => a.c - b.c);
      const cur = queue.shift();
      if (cur.c > (cost.get(cellIndex(cur.x, cur.y)) ?? Infinity)) continue;
      if (cur.x === targetX && cur.y === targetY) break;
      for (let dir = 0; dir < 4; dir++) {
        const out = sailOutcome(run.city, cur.x, cur.y, dir, gateShut);
        const idx = cellIndex(out.x, out.y);
        let stepCost = 1;
        for (const cell of out.through) {
          if (run.city.whirlpools.has(cellIndex(cell.x, cell.y))) stepCost += 60;
        }
        const nextCost = cur.c + stepCost;
        if (nextCost < (cost.get(idx) ?? Infinity)) {
          cost.set(idx, nextCost);
          prev.set(idx, { from: cellIndex(cur.x, cur.y), dir });
          queue.push({ x: out.x, y: out.y, c: nextCost });
        }
      }
    }
    const targetIdx = cellIndex(targetX, targetY);
    if (!prev.has(targetIdx)) break;
    const route = [];
    let at = targetIdx;
    while (prev.get(at)) {
      route.push(prev.get(at).dir);
      at = prev.get(at).from;
    }
    route.reverse();
    if (route.length === 0) break;
    for (const dir of route) {
      if (run.status !== "sailing" || steps >= maxSteps) break;
      sail(run, dir);
      steps += 1;
      if (run.boat.x === targetX && run.boat.y === targetY) break;
    }
  }
  return steps;
}

function collectCharts(count) {
  let guard = 0;
  const skipped = new Set();
  while (run.chartsFound < count && run.status === "sailing" && guard++ < 12) {
    let best = null;
    let bestLen = Infinity;
    for (const chart of run.city.charts) {
      if (chart.taken || skipped.has(chart)) continue;
      const path = shortestPath(
        run.city.walls,
        run.boat.x,
        run.boat.y,
        chart.x,
        chart.y,
      );
      if (path && path.length < bestLen) {
        bestLen = path.length;
        best = chart;
      }
    }
    if (!best) break;
    const before = run.chartsFound;
    autoSail(best.x, best.y);
    if (run.chartsFound === before) skipped.add(best);
  }
}

// Deterministic screenshot states, reached by really sailing the run.
function stageShot(name) {
  if (name === "cover") {
    collectCharts(3);
    const path = shortestPath(
      run.city.walls,
      run.boat.x,
      run.boat.y,
      run.city.exit.x,
      run.city.exit.y,
    );
    if (path && path.length > 8) {
      const mid = path[Math.floor(path.length * 0.45)];
      autoSail(mid.x, mid.y);
    }
    run.elapsed = 96;
    run.message = "Gate open — 3 charts aboard. The lighthouse is northeast!";
  } else if (name === "chart") {
    autoSail(6, 9, 40);
    run.elapsed = 24;
    run.message = "Your chart inks in every street you sail past.";
  } else if (name === "gate") {
    collectCharts(2);
    const door = openNeighbours(
      run.city.walls,
      run.city.exit.x,
      run.city.exit.y,
    )[0];
    autoSail(door.x, door.y);
    const dx = run.city.exit.x - run.boat.x;
    const dy = run.city.exit.y - run.boat.y;
    sail(run, DIRS.findIndex((d) => d.dx === dx && d.dy === dy));
    run.elapsed = 141;
  } else if (name === "win") {
    collectCharts(4);
    autoSail(run.city.exit.x, run.city.exit.y);
    run.elapsed = 128;
  }
  run.messageUntil = Infinity;
  frozenTime = 2.5;
}

if (shot) stageShot(shot);

const KEY_DIRS = {
  ArrowUp: 0,
  KeyW: 0,
  ArrowRight: 1,
  KeyD: 1,
  ArrowDown: 2,
  KeyS: 2,
  ArrowLeft: 3,
  KeyA: 3,
};

addEventListener("keydown", (event) => {
  if (event.code in KEY_DIRS) {
    event.preventDefault();
    sail(run, KEY_DIRS[event.code]);
  } else if (event.code === "KeyR") {
    run = newRun(seed);
  } else if (event.code === "KeyN") {
    seed = Math.floor(Math.random() * 90000) + 1000;
    run = newRun(seed);
  }
});

canvas.addEventListener("click", (event) => {
  const rect = canvas.getBoundingClientRect();
  const px = ((event.clientX - rect.left) / rect.width) * VIEW_W;
  const py = ((event.clientY - rect.top) / rect.height) * VIEW_H;
  const cell = boardCellAt(px, py);
  if (cell) clickCell(run, cell.x, cell.y);
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!shot && run.status === "sailing") run.elapsed += dt;
  if (run.elapsed > run.messageUntil && run.status === "sailing") {
    run.message = run.chartsFound >= 3
      ? "Gate open — sail for the lighthouse, top-right!"
      : `Find tide-charts in dead ends: ${run.chartsFound}/3 to open the gate.`;
  }
  drawFrame(ctx, run, frozenTime ?? now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Handle for automated playtests.
window.__tideline = {
  get run() {
    return run;
  },
  sail: (dir) => sail(run, dir),
  cellIndex,
};
