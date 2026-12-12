// TIDELINE maze generation: a seeded flooded-city street maze.
// Cells are open water; walls between cells are rooftops. The generator
// carves a spanning tree, braids in loops, then places tide-charts in
// dead ends, currents on channels and whirlpools in open water.

export const COLS = 21;
export const ROWS = 15;
export const CHARTS_TOTAL = 5;
export const CHARTS_TO_OPEN_GATE = 3;
export const START_HULL = 3;

// Direction table: name, dx, dy, opposite index, wall bit.
export const DIRS = [
  { name: "north", dx: 0, dy: -1, opp: 2, bit: 1 },
  { name: "east", dx: 1, dy: 0, opp: 3, bit: 2 },
  { name: "south", dx: 0, dy: 1, opp: 0, bit: 4 },
  { name: "west", dx: -1, dy: 0, opp: 1, bit: 8 },
];

// Small deterministic PRNG so a seed always builds the same city.
export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}

export function cellIndex(x, y) {
  return y * COLS + x;
}

export function inBounds(x, y) {
  return x >= 0 && y >= 0 && x < COLS && y < ROWS;
}

// Carve the maze: walls[i] is a bitmask of standing walls around cell i.
function carveMaze(rng) {
  const walls = new Array(COLS * ROWS).fill(15);
  const visited = new Array(COLS * ROWS).fill(false);
  const stack = [{ x: 0, y: ROWS - 1 }];
  visited[cellIndex(0, ROWS - 1)] = true;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = [];
    for (let d = 0; d < 4; d++) {
      const nx = cur.x + DIRS[d].dx;
      const ny = cur.y + DIRS[d].dy;
      if (inBounds(nx, ny) && !visited[cellIndex(nx, ny)]) options.push(d);
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const d = options[Math.floor(rng() * options.length)];
    const nx = cur.x + DIRS[d].dx;
    const ny = cur.y + DIRS[d].dy;
    walls[cellIndex(cur.x, cur.y)] &= ~DIRS[d].bit;
    walls[cellIndex(nx, ny)] &= ~DIRS[DIRS[d].opp].bit;
    visited[cellIndex(nx, ny)] = true;
    stack.push({ x: nx, y: ny });
  }
  return walls;
}

// Knock down some extra walls so the city has loops, not one true path.
function braidLoops(walls, rng, fraction) {
  const candidates = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      for (const d of [1, 2]) {
        const nx = x + DIRS[d].dx;
        const ny = y + DIRS[d].dy;
        if (inBounds(nx, ny) && (walls[cellIndex(x, y)] & DIRS[d].bit)) {
          candidates.push({ x, y, d });
        }
      }
    }
  }
  shuffle(candidates, rng);
  const knock = Math.floor(candidates.length * fraction);
  for (let i = 0; i < knock; i++) {
    const { x, y, d } = candidates[i];
    walls[cellIndex(x, y)] &= ~DIRS[d].bit;
    walls[cellIndex(x + DIRS[d].dx, y + DIRS[d].dy)] &= ~DIRS[DIRS[d].opp].bit;
  }
}

export function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// Open neighbours of a cell, as {x, y, dir} entries.
export function openNeighbours(walls, x, y) {
  const out = [];
  for (let d = 0; d < 4; d++) {
    if (walls[cellIndex(x, y)] & DIRS[d].bit) continue;
    const nx = x + DIRS[d].dx;
    const ny = y + DIRS[d].dy;
    if (inBounds(nx, ny)) out.push({ x: nx, y: ny, dir: d });
  }
  return out;
}

// Breadth-first distances from a cell across open water.
export function floodDistances(walls, sx, sy) {
  const dist = new Array(COLS * ROWS).fill(-1);
  const queue = [{ x: sx, y: sy }];
  dist[cellIndex(sx, sy)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const n of openNeighbours(walls, cur.x, cur.y)) {
      if (dist[cellIndex(n.x, n.y)] === -1) {
        dist[cellIndex(n.x, n.y)] = dist[cellIndex(cur.x, cur.y)] + 1;
        queue.push(n);
      }
    }
  }
  return dist;
}

// Shortest open-water path between two cells (list of cells, start first).
export function shortestPath(walls, sx, sy, tx, ty) {
  const prev = new Array(COLS * ROWS).fill(-2);
  const queue = [{ x: sx, y: sy }];
  prev[cellIndex(sx, sy)] = -1;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    if (cur.x === tx && cur.y === ty) break;
    for (const n of openNeighbours(walls, cur.x, cur.y)) {
      if (prev[cellIndex(n.x, n.y)] === -2) {
        prev[cellIndex(n.x, n.y)] = cellIndex(cur.x, cur.y);
        queue.push(n);
      }
    }
  }
  if (prev[cellIndex(tx, ty)] === -2) return null;
  const path = [];
  let at = cellIndex(tx, ty);
  while (at !== -1) {
    path.push({ x: at % COLS, y: Math.floor(at / COLS) });
    at = prev[at];
  }
  return path.reverse();
}

// Where one sail action ends up, currents included, with every cell
// traversed on the way (push-through cells count for whirlpools).
export function sailOutcome(city, x, y, dir, gateShut) {
  const { walls, currents, exit } = city;
  if (walls[cellIndex(x, y)] & DIRS[dir].bit) return { x, y, through: [] };
  let cx = x + DIRS[dir].dx;
  let cy = y + DIRS[dir].dy;
  if (!inBounds(cx, cy)) return { x, y, through: [] };
  if (cx === exit.x && cy === exit.y && gateShut) return { x, y, through: [] };
  const through = [{ x: cx, y: cy }];
  let pushes = 0;
  while (pushes < 2) {
    const pushDir = currents.get(cellIndex(cx, cy));
    if (pushDir === undefined) break;
    const px = cx + DIRS[pushDir].dx;
    const py = cy + DIRS[pushDir].dy;
    if (walls[cellIndex(cx, cy)] & DIRS[pushDir].bit) break;
    if (!inBounds(px, py)) break;
    if (px === x && py === y) break;
    if (px === exit.x && py === exit.y && gateShut) break;
    cx = px;
    cy = py;
    through.push({ x: cx, y: cy });
    pushes += 1;
  }
  return { x: cx, y: cy, through };
}

// Cells reachable by sailing (currents included, gate assumed open).
function sailReachable(city) {
  const seen = new Set([cellIndex(city.start.x, city.start.y)]);
  const queue = [{ ...city.start }];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (let dir = 0; dir < 4; dir++) {
      const out = sailOutcome(city, cur.x, cur.y, dir, false);
      const idx = cellIndex(out.x, out.y);
      if (!seen.has(idx)) {
        seen.add(idx);
        queue.push(out);
      }
    }
  }
  return seen;
}

function deadEnds(walls) {
  const ends = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (openNeighbours(walls, x, y).length === 1) ends.push({ x, y });
    }
  }
  return ends;
}

// Build one complete city for a seed: maze, charts, currents, whirlpools.
export function buildCity(seed) {
  const rng = makeRng(seed * 2654435761);
  const walls = carveMaze(rng);
  braidLoops(walls, rng, 0.14);
  const start = { x: 0, y: ROWS - 1 };
  const exit = { x: COLS - 1, y: 0 };
  const distFromStart = floodDistances(walls, start.x, start.y);

  // Tide-charts hide in far dead ends, spread apart from each other.
  const ends = deadEnds(walls)
    .filter((c) => !(c.x === start.x && c.y === start.y))
    .filter((c) => !(c.x === exit.x && c.y === exit.y))
    // Never hide a chart beyond the lighthouse: if the only way in
    // sails through the exit cell, the chained gate seals it off.
    .filter((c) => {
      const path = shortestPath(walls, start.x, start.y, c.x, c.y);
      return path && !path.some((p) => p.x === exit.x && p.y === exit.y);
    })
    .sort((a, b) => distFromStart[cellIndex(b.x, b.y)] - distFromStart[cellIndex(a.x, a.y)]);
  const charts = [];
  for (const end of ends) {
    if (charts.length >= CHARTS_TOTAL) break;
    const farEnough = charts.every(
      (c) => Math.abs(c.x - end.x) + Math.abs(c.y - end.y) >= 6,
    );
    if (farEnough) charts.push({ x: end.x, y: end.y, taken: false });
  }
  // Top up from any remaining dead end if spacing was too strict.
  for (const end of ends) {
    if (charts.length >= CHARTS_TOTAL) break;
    if (!charts.some((c) => c.x === end.x && c.y === end.y)) {
      charts.push({ x: end.x, y: end.y, taken: false });
    }
  }

  const chartCells = new Set(charts.map((c) => cellIndex(c.x, c.y)));
  const reserved = new Set([
    cellIndex(start.x, start.y),
    cellIndex(exit.x, exit.y),
    ...chartCells,
  ]);

  // Currents: channels that shove the boat one extra cell downstream.
  const currentCells = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (reserved.has(cellIndex(x, y))) continue;
      if (distFromStart[cellIndex(x, y)] < 5) continue;
      const open = openNeighbours(walls, x, y);
      if (open.length >= 2) currentCells.push({ x, y, open });
    }
  }
  shuffle(currentCells, rng);
  const currents = new Map();
  for (const cell of currentCells.slice(0, 14)) {
    const dir = cell.open[Math.floor(rng() * cell.open.length)].dir;
    currents.set(cellIndex(cell.x, cell.y), dir);
  }

  // Whirlpools: open water that costs hull and time.
  const poolCells = currentCells.filter(
    (c) => !currents.has(cellIndex(c.x, c.y)),
  );
  const whirlpools = new Set(
    poolCells.slice(0, 5).map((c) => cellIndex(c.x, c.y)),
  );

  const city = { seed, walls, start, exit, charts, currents, whirlpools };
  // Currents must never seal off a chart or the lighthouse: drop them
  // one by one until every prize is reachable by sailing.
  const prizes = [...charts, exit];
  while (currents.size > 0) {
    const reachable = sailReachable(city);
    if (prizes.every((p) => reachable.has(cellIndex(p.x, p.y)))) break;
    const lastKey = [...currents.keys()].pop();
    currents.delete(lastKey);
  }
  return city;
}
