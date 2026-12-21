// Draws a dot field onto a canvas by repeating one tile.
//
// The tile is a block of N×N lattice periods drawn at (almost exactly) its
// final on-screen size, so the browser's antialiasing decides how much of
// each pixel a dot covers. That stays correct even when dots shrink below a
// pixel with the zoom-out slider. (Drawing a big tile and letting the pattern
// shrink it does not average properly and comes out too dark.)
//
// The tile holds the background too, then each layer is drawn in order with
// the section's blend mode: "source-over" (later layers paint over earlier
// ones), "lighter" (colours add, like light) or "multiply" (colours filter
// each other, like ink).
//
// Below a couple of device pixels between dots, browser antialiasing of tiny
// circles stops being accurate (the field drifts too light). So as dots get
// that small, the renderer fades into a solid fill of the exact average a
// perfect antialiaser would give, worked out from the coverage maths.

const MIN_TILE_PX = 64;   // grow the tile to at least this many device px
const MAX_PERIODS = 160;  // cap on periods per tile side (bounds draw cost)
const FADE_START_PX = 6;  // nearest-dot spacing (device px) where fading begins
const FADE_END_PX = 3;    // …and where the fill is fully solid

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} W  canvas width in device px
 * @param {number} H  canvas height in device px
 * @param {number} dpr
 * @param {{ w:number, h:number, dots:[number,number,number][] }} cell
 * @param {{ background:string, spacing:number, zoom:number, blend:string,
 *            layers:{colour:string, radius:number}[] }} st
 * @param {string} averageColour  exact sRGB average of the field (fieldAverage)
 */
export function drawField(ctx, W, H, dpr, cell, st, averageColour) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = st.background;
  ctx.fillRect(0, 0, W, H);
  if (st.layers.every(l => l.radius <= 0)) return;

  const dotPx = st.spacing * st.zoom * dpr;
  const solid = Math.min(1, Math.max(0, (FADE_START_PX - dotPx) / (FADE_START_PX - FADE_END_PX)));
  if (solid >= 1) {
    ctx.fillStyle = averageColour;
    ctx.fillRect(0, 0, W, H);
    return;
  }

  // Periods are square for every lattice so far; use w for both axes.
  const period = cell.w * st.zoom * dpr;            // device px per period
  const N = Math.min(MAX_PERIODS, Math.max(1, Math.ceil(MIN_TILE_PX / period)));
  const T = Math.max(1, Math.round(N * period));     // integer tile size
  const k = T / (N * cell.w);                       // lattice units → tile px

  const tile = getTile(T);
  const t = tile.getContext("2d");
  t.setTransform(1, 0, 0, 1, 0, 0);
  t.globalCompositeOperation = "source-over";
  t.fillStyle = st.background;
  t.fillRect(0, 0, T, T);
  t.setTransform(k, 0, 0, k, 0, 0);
  t.globalCompositeOperation = st.blend || "source-over";

  st.layers.forEach((layer, li) => {
    const r = layer.radius;
    if (r <= 0) return;
    const path = new Path2D();
    // One ring of extra periods round the edge so dots that spill across the
    // tile boundary are drawn too.
    for (let j = -1; j <= N; j++) {
      for (let i = -1; i <= N; i++) {
        for (const [dx, dy, l] of cell.dots) {
          if (l !== li) continue;
          const x = i * cell.w + dx, y = j * cell.h + dy;
          path.moveTo(x + r, y);
          path.arc(x, y, r, 0, Math.PI * 2);
        }
      }
    }
    t.fillStyle = layer.colour;
    t.fill(path);
  });
  t.globalCompositeOperation = "source-over";

  const pattern = ctx.createPattern(tile, "repeat");
  // Tiny correction for rounding T to whole pixels, and put the first dot's
  // centre at the canvas centre so zooming stays symmetric.
  const scale = (N * period) / T;
  const ox = W / 2 - cell.dots[0][0] * st.zoom * dpr;
  const oy = H / 2 - cell.dots[0][1] * st.zoom * dpr;
  pattern.setTransform(new DOMMatrix().translateSelf(ox, oy).scaleSelf(scale));
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, W, H);

  if (solid > 0) {
    ctx.globalAlpha = solid;
    ctx.fillStyle = averageColour;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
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
