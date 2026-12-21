// Draws a dot field onto a canvas by repeating one tile.
//
// The tile is a block of N×N lattice periods drawn at (almost exactly) its
// final on-screen size, so the browser's antialiasing decides how much of
// each pixel a dot covers. That stays correct even when dots shrink below a
// pixel with the zoom-out slider. (Drawing a big tile and letting the pattern
// shrink it does not average properly and comes out too dark.)

import { squareCell } from "./lattice.js";

const MIN_TILE_PX = 64;   // grow the tile to at least this many device px
const MAX_PERIODS = 160;  // cap on periods per tile side (bounds draw cost)

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} W  canvas width in device px
 * @param {number} H  canvas height in device px
 * @param {number} dpr
 * @param {{background:string, colour:string, spacing:number, radius:number, zoom:number}} st
 */
export function drawField(ctx, W, H, dpr, st) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = st.background;
  ctx.fillRect(0, 0, W, H);
  if (st.radius <= 0) return;

  const cell = squareCell(st.spacing);
  const period = cell.w * st.zoom * dpr;            // device px per period
  const N = Math.min(MAX_PERIODS, Math.max(1, Math.ceil(MIN_TILE_PX / period)));
  const T = Math.max(1, Math.round(N * period));     // integer tile size
  const k = T / (N * cell.w);                       // lattice units → tile px

  const tile = getTile(T);
  const t = tile.getContext("2d");
  t.setTransform(1, 0, 0, 1, 0, 0);
  t.clearRect(0, 0, T, T);
  t.setTransform(k, 0, 0, k, 0, 0);
  t.fillStyle = st.colour;
  const path = new Path2D();
  // One ring of extra periods round the edge so overlapping dots that spill
  // across the tile boundary are drawn too.
  for (let j = -1; j <= N; j++) {
    for (let i = -1; i <= N; i++) {
      for (const [dx, dy] of cell.dots) {
        const x = i * cell.w + dx, y = j * cell.h + dy;
        path.moveTo(x + st.radius, y);
        path.arc(x, y, st.radius, 0, Math.PI * 2);
      }
    }
  }
  t.fill(path);

  const pattern = ctx.createPattern(tile, "repeat");
  // Tiny correction for rounding T to whole pixels, and put a dot centre at
  // the canvas centre so zooming stays symmetric.
  const scale = (N * period) / T;
  const ox = W / 2 - (cell.dots[0][0] * st.zoom * dpr);
  const oy = H / 2 - (cell.dots[0][1] * st.zoom * dpr);
  pattern.setTransform(new DOMMatrix().translateSelf(ox, oy).scaleSelf(scale));
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, W, H);
}

const tiles = new Map();
function getTile(T) {
  let c = tiles.get(T);
  if (!c) {
    c = typeof OffscreenCanvas !== "undefined"
      ? new OffscreenCanvas(T, T)
      : Object.assign(document.createElement("canvas"), { width: T, height: T });
    if (tiles.size > 32) tiles.clear();
    tiles.set(T, c);
  }
  return c;
}
