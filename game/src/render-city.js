// TIDELINE rendering: the flooded city board, the filling chart panel
// and the HUD. Everything is drawn with canvas shapes — no image files.

import { COLS, ROWS, DIRS, cellIndex } from "./city-maze.js";
import { formatTime, gateOpen, rateRun, chartedPercent } from "./run-rules.js";

export const VIEW_W = 1280;
export const VIEW_H = 800;
const BOARD_X = 24;
const BOARD_Y = 108;
const CELL = 39;
const PANEL_X = 872;
const PANEL_W = 384;

const INK = "#14323e";
const WATER = "#1b9aaa";
const WATER_DEEP = "#14707e";
const WATER_CHARTED = "#25c2b8";
const ROOF_A = "#e8b04b";
const ROOF_B = "#d97b4f";
const ROOF_C = "#c95d63";
const PARCHMENT = "#f7ead2";
const GOLD = "#ffd23f";
const RED = "#e63946";

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return ((h * 1274126177) >>> 0) / 4294967296;
}

function cellPx(x) {
  return BOARD_X + x * CELL;
}
function cellPy(y) {
  return BOARD_Y + y * CELL;
}

export function boardCellAt(px, py) {
  const x = Math.floor((px - BOARD_X) / CELL);
  const y = Math.floor((py - BOARD_Y) / CELL);
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return { x, y };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawWater(ctx, run, t) {
  ctx.fillStyle = WATER_DEEP;
  ctx.fillRect(BOARD_X - 8, BOARD_Y - 8, COLS * CELL + 16, ROWS * CELL + 16);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const charted = run.charted.has(cellIndex(x, y));
      ctx.fillStyle = charted ? WATER_CHARTED : WATER;
      ctx.fillRect(cellPx(x), cellPy(y), CELL, CELL);
      // Wavelets, offset by a per-cell hash so the water feels alive.
      const h = hash2(x, y);
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      const wx = cellPx(x) + 6 + h * 14;
      const wy = cellPy(y) + 12 + h * 16 + Math.sin(t * 1.6 + h * 9) * 1.5;
      ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + 7, wy - 4, wx + 14, wy);
      ctx.stroke();
      if (!charted) {
        ctx.fillStyle = "rgba(16,48,74,0.38)";
        ctx.fillRect(cellPx(x), cellPy(y), CELL, CELL);
      }
    }
  }
}

// Rooftops: every standing wall is a thick sun-baked roof ridge.
function drawRooftops(ctx, run) {
  const roofs = [ROOF_A, ROOF_B, ROOF_C];
  ctx.lineCap = "round";
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const walls = run.city.walls[cellIndex(x, y)];
      const cx = cellPx(x);
      const cy = cellPy(y);
      const color = roofs[Math.floor(hash2(x * 3, y * 7) * 3)];
      const segments = [
        [1, cx, cy, cx + CELL, cy],
        [2, cx + CELL, cy, cx + CELL, cy + CELL],
        [4, cx, cy + CELL, cx + CELL, cy + CELL],
        [8, cx, cy, cx, cy + CELL],
      ];
      for (const [bit, x1, y1, x2, y2] of segments) {
        if (!(walls & bit)) continue;
        ctx.strokeStyle = "rgba(90,40,20,0.55)";
        ctx.lineWidth = 15;
        ctx.beginPath();
        ctx.moveTo(x1, y1 + 3);
        ctx.lineTo(x2, y2 + 3);
        ctx.stroke();
        ctx.strokeStyle = color;
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.strokeStyle = "rgba(255,240,210,0.8)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    }
  }
}

function drawCurrents(ctx, run, t) {
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 3.5;
  ctx.lineCap = "round";
  for (const [idx, dir] of run.city.currents) {
    const x = idx % COLS;
    const y = Math.floor(idx / COLS);
    const cx = cellPx(x) + CELL / 2;
    const cy = cellPy(y) + CELL / 2;
    const { dx, dy } = DIRS[dir];
    const slide = ((t * 14 + hash2(x, y) * 12) % 12) - 6;
    for (const back of [-7, 5]) {
      const ox = cx + dx * (back + slide * 0.4);
      const oy = cy + dy * (back + slide * 0.4);
      ctx.beginPath();
      ctx.moveTo(ox - dy * 7 - dx * 5, oy - dx * 7 - dy * 5);
      ctx.lineTo(ox + dx * 6, oy + dy * 6);
      ctx.lineTo(ox + dy * 7 - dx * 5, oy + dx * 7 - dy * 5);
      ctx.stroke();
    }
  }
}

function drawWhirlpools(ctx, run, t) {
  for (const idx of run.city.whirlpools) {
    const x = idx % COLS;
    const y = Math.floor(idx / COLS);
    const cx = cellPx(x) + CELL / 2;
    const cy = cellPy(y) + CELL / 2;
    ctx.strokeStyle = "#0b4f63";
    ctx.lineWidth = 3.5;
    for (let arm = 0; arm < 3; arm++) {
      ctx.beginPath();
      for (let s = 0; s <= 10; s++) {
        const a = t * 2.4 + arm * 2.1 + s * 0.42;
        const r = 3 + s * 1.35;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r * 0.82;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.fillStyle = "#083a4a";
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawChartScroll(ctx, cx, cy, t, seedling) {
  const bob = Math.sin(t * 2.2 + seedling) * 2;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.fillStyle = "rgba(20,50,62,0.25)";
  ctx.beginPath();
  ctx.ellipse(0, 13 - bob, 13, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff3cf";
  roundRect(ctx, -12, -10, 24, 20, 4);
  ctx.fill();
  ctx.strokeStyle = "#b8860b";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = "#1b9aaa";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-8, 4);
  ctx.quadraticCurveTo(-3, -5, 2, 1);
  ctx.quadraticCurveTo(5, 5, 8, -2);
  ctx.stroke();
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.arc(6, -5, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawLighthouse(ctx, run, t) {
  const { exit } = run.city;
  const cx = cellPx(exit.x) + CELL / 2;
  const base = cellPy(exit.y) + CELL - 2;
  // Light beam sweeping the water.
  const beam = Math.sin(t * 0.7) * 0.5 - 2.2;
  ctx.fillStyle = "rgba(255,236,150,0.35)";
  ctx.beginPath();
  ctx.moveTo(cx, base - 58);
  ctx.lineTo(cx + Math.cos(beam - 0.16) * 190, base - 58 + Math.sin(beam - 0.16) * 190);
  ctx.lineTo(cx + Math.cos(beam + 0.16) * 190, base - 58 + Math.sin(beam + 0.16) * 190);
  ctx.closePath();
  ctx.fill();
  // Rocky islet and striped tower, sized to clear the header.
  ctx.fillStyle = "#8d99ae";
  ctx.beginPath();
  ctx.ellipse(cx, base, 26, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let band = 0; band < 4; band++) {
    ctx.fillStyle = band % 2 === 0 ? RED : "#ffffff";
    const w = 26 - band * 3;
    ctx.fillRect(cx - w / 2, base - 14 - band * 12, w, 12);
  }
  ctx.fillStyle = INK;
  ctx.fillRect(cx - 9, base - 68, 18, 7);
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.arc(cx, base - 57, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.moveTo(cx - 12, base - 68);
  ctx.lineTo(cx, base - 80);
  ctx.lineTo(cx + 12, base - 68);
  ctx.closePath();
  ctx.fill();
  // Gate state banner under the tower.
  const open = gateOpen(run);
  ctx.font = "bold 15px system-ui, sans-serif";
  ctx.textAlign = "center";
  const label = open ? "GATE OPEN" : `GATE ${run.chartsFound}/3`;
  const w = ctx.measureText(label).width + 16;
  ctx.fillStyle = open ? "#2a9d4a" : "#7a1f2b";
  roundRect(ctx, cx - w / 2, base + 6, w, 22, 6);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.fillText(label, cx, base + 21);
}

function drawBoat(ctx, run, t) {
  const cx = cellPx(run.boat.x) + CELL / 2;
  const cy = cellPy(run.boat.y) + CELL / 2 + Math.sin(t * 2.4) * 1.6;
  const angle = [0, 1, 2, 3].map((d) => Math.atan2(DIRS[d].dy, DIRS[d].dx))[run.facing];
  // White halo so the boat pops at thumbnail size.
  ctx.strokeStyle = "rgba(255,255,255,0.95)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 24 + Math.sin(t * 3) * 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.scale(1.3, 1.3);
  // Wake and hull.
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-16, -7);
  ctx.lineTo(-30, -13);
  ctx.moveTo(-16, 7);
  ctx.lineTo(-30, 13);
  ctx.stroke();
  ctx.fillStyle = "#7c4a21";
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.quadraticCurveTo(8, 13, -14, 11);
  ctx.lineTo(-18, 0);
  ctx.lineTo(-14, -11);
  ctx.quadraticCurveTo(8, -13, 20, 0);
  ctx.fill();
  ctx.fillStyle = "#a9713a";
  ctx.beginPath();
  ctx.moveTo(15, 0);
  ctx.quadraticCurveTo(5, 8, -11, 7);
  ctx.lineTo(-13, 0);
  ctx.lineTo(-11, -7);
  ctx.quadraticCurveTo(5, -8, 15, 0);
  ctx.fill();
  // Mast and sail.
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(1, 0);
  ctx.lineTo(1, -26);
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(3, -25);
  ctx.lineTo(3, -3);
  ctx.lineTo(17, -3);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(20,50,62,0.4)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.moveTo(1, -26);
  ctx.lineTo(13, -22);
  ctx.lineTo(1, -18);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTrailAndWaypoint(ctx, run) {
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  for (const step of run.trail.slice(-40)) {
    ctx.beginPath();
    ctx.arc(cellPx(step.x) + CELL / 2, cellPy(step.y) + CELL / 2, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  if (run.waypoint) {
    const cx = cellPx(run.waypoint.x) + CELL / 2;
    const cy = cellPy(run.waypoint.y) + CELL / 2;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy + 12);
    ctx.lineTo(cx, cy - 16);
    ctx.stroke();
    ctx.fillStyle = RED;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 16);
    ctx.lineTo(cx + 16, cy - 11);
    ctx.lineTo(cx, cy - 6);
    ctx.closePath();
    ctx.fill();
  }
}

function drawHeader(ctx, run) {
  ctx.fillStyle = INK;
  ctx.font = "900 40px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("TIDELINE", 24, 46);
  ctx.font = "600 19px system-ui, sans-serif";
  ctx.fillStyle = "#2c5f6e";
  ctx.fillText(
    "Chart the drowned city: grab 3 tide-charts, dodge whirlpools, reach the lighthouse.",
    24,
    76,
  );
  ctx.textAlign = "right";
  ctx.font = "700 19px system-ui, sans-serif";
  ctx.fillStyle = INK;
  ctx.fillText(`Seed ${run.seed}`, VIEW_W - 24, 42);
  ctx.textAlign = "left";
  ctx.font = "600 17px system-ui, sans-serif";
  ctx.fillStyle = "#2c5f6e";
  ctx.fillText(
    "Arrows / WASD sail · click adjacent water to sail · click far water for a waypoint · R restart · N new city",
    24,
    VIEW_H - 28,
  );
}

function drawHud(ctx, run) {
  const x = PANEL_X;
  ctx.fillStyle = INK;
  roundRect(ctx, x, BOARD_Y, PANEL_W, 128, 14);
  ctx.fill();
  ctx.textAlign = "left";
  ctx.fillStyle = "#9fd8dd";
  ctx.font = "700 15px system-ui, sans-serif";
  ctx.fillText("TIME", x + 20, BOARD_Y + 32);
  ctx.fillText("MOVES", x + 150, BOARD_Y + 32);
  ctx.fillText("CHARTED", x + 258, BOARD_Y + 32);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 40px system-ui, sans-serif";
  ctx.fillText(formatTime(run.elapsed), x + 20, BOARD_Y + 74);
  ctx.fillText(String(run.moves), x + 150, BOARD_Y + 74);
  ctx.fillText(`${chartedPercent(run)}%`, x + 258, BOARD_Y + 74);
  // Charts and hull pips.
  ctx.font = "700 16px system-ui, sans-serif";
  ctx.fillStyle = GOLD;
  ctx.fillText(`Tide-charts ${run.chartsFound}/5`, x + 20, BOARD_Y + 106);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i < run.chartsFound ? GOLD : "rgba(255,255,255,0.25)";
    ctx.beginPath();
    ctx.arc(x + 168 + i * 22, BOARD_Y + 100, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#ff8fa3";
  ctx.fillText(`Hull ${run.hull}/3`, x + 292, BOARD_Y + 106);
}

// The parchment chart: blank until sailed, inked in as you explore.
function drawChartPanel(ctx, run) {
  const x = PANEL_X;
  const y = BOARD_Y + 144;
  const h = 318;
  ctx.fillStyle = PARCHMENT;
  roundRect(ctx, x, y, PANEL_W, h, 14);
  ctx.fill();
  ctx.strokeStyle = "#c9a86a";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = "#6b4f1d";
  ctx.font = "900 20px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText("YOUR CHART — fills as you sail", x + 18, y + 32);
  const mapX = x + 34;
  const mapY = y + 48;
  const mc = 15;
  for (let cy = 0; cy < ROWS; cy++) {
    for (let cx = 0; cx < COLS; cx++) {
      const idx = cellIndex(cx, cy);
      if (!run.charted.has(idx)) continue;
      ctx.fillStyle = run.visited.has(idx) ? "#57b8ad" : "#a8dcd4";
      ctx.fillRect(mapX + cx * mc, mapY + cy * mc, mc - 1, mc - 1);
      const walls = run.city.walls[idx];
      ctx.strokeStyle = "#8a6d3b";
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (walls & 1) { ctx.moveTo(mapX + cx * mc, mapY + cy * mc); ctx.lineTo(mapX + (cx + 1) * mc, mapY + cy * mc); }
      if (walls & 2) { ctx.moveTo(mapX + (cx + 1) * mc, mapY + cy * mc); ctx.lineTo(mapX + (cx + 1) * mc, mapY + (cy + 1) * mc); }
      if (walls & 4) { ctx.moveTo(mapX + cx * mc, mapY + (cy + 1) * mc); ctx.lineTo(mapX + (cx + 1) * mc, mapY + (cy + 1) * mc); }
      if (walls & 8) { ctx.moveTo(mapX + cx * mc, mapY + cy * mc); ctx.lineTo(mapX + cx * mc, mapY + (cy + 1) * mc); }
      ctx.stroke();
    }
  }
  for (const chart of run.city.charts) {
    if (chart.taken || !run.charted.has(cellIndex(chart.x, chart.y))) continue;
    ctx.fillStyle = "#b8860b";
    ctx.beginPath();
    ctx.arc(mapX + chart.x * mc + 7, mapY + chart.y * mc + 7, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  const { exit } = run.city;
  if (run.charted.has(cellIndex(exit.x, exit.y))) {
    ctx.fillStyle = RED;
    ctx.font = "900 17px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("★", mapX + exit.x * mc + 7, mapY + exit.y * mc + 13);
  }
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.arc(mapX + run.boat.x * mc + 7, mapY + run.boat.y * mc + 7, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#6b4f1d";
  ctx.font = "600 15px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText("Blank parchment = uncharted streets. Red dot = you.", x + 18, y + h - 16);
}

function drawMessageAndLegend(ctx, run) {
  const x = PANEL_X;
  const y = BOARD_Y + 478;
  ctx.fillStyle = "#fff8e6";
  roundRect(ctx, x, y, PANEL_W, 74, 12);
  ctx.fill();
  ctx.strokeStyle = "#e3c878";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = "700 18px system-ui, sans-serif";
  ctx.textAlign = "left";
  wrapText(ctx, run.message, x + 16, y + 30, PANEL_W - 32, 23);
  ctx.font = "600 16px system-ui, sans-serif";
  ctx.fillStyle = "#2c5f6e";
  ctx.fillText("» current shoves you · spiral = whirlpool (−1 hull)", x, y + 104);
  ctx.fillText("Gold scroll = tide-chart · 3 charts open the gate", x, y + 128);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "";
  let cy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineHeight;
    } else {
      line = trial;
    }
  }
  if (line) ctx.fillText(line, x, cy);
}

function drawEndOverlay(ctx, run) {
  if (run.status === "sailing") return;
  ctx.fillStyle = "rgba(10,36,48,0.62)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 560;
  const h = 330;
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2;
  ctx.fillStyle = PARCHMENT;
  roundRect(ctx, x, y, w, h, 20);
  ctx.fill();
  ctx.strokeStyle = "#c9a86a";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = INK;
  ctx.font = "900 44px Georgia, serif";
  ctx.fillText(run.status === "won" ? "CITY CHARTED!" : "BOAT SUNK", VIEW_W / 2, y + 72);
  if (run.status === "won") {
    const stars = rateRun(run);
    ctx.font = "52px system-ui, sans-serif";
    ctx.fillStyle = "#e8a812";
    ctx.fillText("★★★".slice(0, stars) + "☆☆☆".slice(0, 3 - stars), VIEW_W / 2, y + 138);
  }
  ctx.fillStyle = INK;
  ctx.font = "700 24px system-ui, sans-serif";
  ctx.fillText(
    `Time ${formatTime(run.elapsed)} · Moves ${run.moves} · Charts ${run.chartsFound}/5`,
    VIEW_W / 2,
    y + 196,
  );
  ctx.font = "600 21px system-ui, sans-serif";
  ctx.fillText(
    `Hull ${run.hull}/3 · Charted ${chartedPercent(run)}% of the city · Seed ${run.seed}`,
    VIEW_W / 2,
    y + 234,
  );
  ctx.font = "700 22px system-ui, sans-serif";
  ctx.fillStyle = "#2c5f6e";
  ctx.fillText("Press N for a new city · R to sail this seed again", VIEW_W / 2, y + 288);
}

// One full frame of the game.
export function drawFrame(ctx, run, t) {
  ctx.fillStyle = "#dff3f0";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawHeader(ctx, run);
  drawWater(ctx, run, t);
  drawCurrents(ctx, run, t);
  drawWhirlpools(ctx, run, t);
  for (const chart of run.city.charts) {
    if (!chart.taken) {
      drawChartScroll(
        ctx,
        cellPx(chart.x) + CELL / 2,
        cellPy(chart.y) + CELL / 2,
        t,
        chart.x + chart.y,
      );
    }
  }
  drawTrailAndWaypoint(ctx, run);
  drawRooftops(ctx, run);
  drawLighthouse(ctx, run, t);
  drawBoat(ctx, run, t);
  drawHud(ctx, run);
  drawChartPanel(ctx, run);
  drawMessageAndLegend(ctx, run);
  drawEndOverlay(ctx, run);
}
