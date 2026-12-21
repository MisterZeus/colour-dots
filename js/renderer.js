// Draws a dot field onto a canvas, one layer (colour) at a time.
//
// Each layer is periodic, so it is drawn as ONE tile (a block of whole
// lattice periods, at almost exactly its final on-screen size) repeated with a
// canvas pattern. The pattern's transform places, scales and rotates it, so
// every layer can sit at its own angle. Drawing cost is bounded no matter how
// many dots are on screen.
//
// Layers are composited onto the background in order, each at its own
// opacity, with the section's blend mode: "source-over" (later layers paint over earlier ones),
// "lighter" (colours add, like light) or "multiply" (colours filter each
// other, like ink).
//
// Below a couple of device pixels between dots, browser antialiasing of tiny
// circles stops being accurate (the field drifts too light). So as dots get
// that small, the renderer fades into a solid fill of the exact average a
// perfect antialiaser would give, worked out from the coverage maths.

const MIN_TILE_PX = 64;   // grow tiles to at least this many device px a side
const MAX_PERIODS = 160;  // cap on periods per tile side (bounds draw cost)
const FADE_START_PX = 6;  // nearest-dot spacing (device px) where fading begins
const FADE_END_PX = 3;    // …and where the fill is fully solid

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} W  canvas width in device px
 * @param {number} H  canvas height in device px
 * @param {number} dpr
 * @param {{w:number,h:number,dots:[number,number,number][]}[]} layerCells
 *   one cell per layer, all in the same lattice coordinates
 * @param {[number, number]} anchor  lattice point to place at the canvas centre
 * @param {{ background:string, spacing:number, zoom:number, blend:string,
 *           layers:{colour:string, radius:number, angle?:number, alpha?:number}[] }} st
 * @param {string} averageColour  exact sRGB average of the field (fieldAverage)
 */
export function drawField(ctx, W, H, dpr, layerCells, anchor, st, averageColour) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = st.background;
  ctx.fillRect(0, 0, W, H);
  if (st.layers.every(l => l.radius <= 0)) return;

  const z = st.zoom * dpr;  // lattice units → device px
  const solid = clamp01((FADE_START_PX - st.spacing * z) / (FADE_START_PX - FADE_END_PX));
  if (solid >= 1) {
    ctx.fillStyle = averageColour;
    ctx.fillRect(0, 0, W, H);
    return;
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.globalCompositeOperation = st.blend || "source-over";
  st.layers.forEach((layer, l) => {
    const cell = layerCells[l];
    if (layer.radius <= 0 || !cell.dots.length) return;
    const { tile, sx, sy } = drawTile(cell, layer, z, l);
    const pattern = ctx.createPattern(tile, "repeat");
    const m = new DOMMatrix()
      .translateSelf(W / 2, H / 2)
      .rotateSelf(layer.angle || 0)
      .translateSelf(-anchor[0] * z, -anchor[1] * z)
      .scaleSelf(sx, sy);
    pattern.setTransform(m);
    ctx.globalAlpha = layer.alpha ?? 1;  // the whole layer is see-through
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, W, H);
  });
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";

  if (solid > 0) {
    ctx.globalAlpha = solid;
    ctx.fillStyle = averageColour;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
}

/**
 * Draw Nx × Ny periods of one layer onto a transparent tile whose size is a
 * whole number of pixels. Returns the tile and the small scale correction
 * (sx, sy) that maps it back to the exact on-screen period size.
 */
function drawTile(cell, layer, z, l) {
  const pw = cell.w * z, ph = cell.h * z;  // device px per period
  const Nx = Math.min(MAX_PERIODS, Math.max(1, Math.ceil(MIN_TILE_PX / pw)));
  const Ny = Math.min(MAX_PERIODS, Math.max(1, Math.ceil(MIN_TILE_PX / ph)));
  const Tw = Math.max(1, Math.round(Nx * pw)), Th = Math.max(1, Math.round(Ny * ph));
  const tile = getTile(l, Tw, Th);
  const t = tile.getContext("2d");
  t.setTransform(1, 0, 0, 1, 0, 0);
  t.clearRect(0, 0, Tw, Th);
  t.setTransform(Tw / (Nx * cell.w), 0, 0, Th / (Ny * cell.h), 0, 0);
  const r = layer.radius;
  const path = new Path2D();
  // One ring of extra periods round the edge so dots that spill across the
  // tile boundary are drawn too.
  for (let j = -1; j <= Ny; j++) {
    for (let i = -1; i <= Nx; i++) {
      for (const [dx, dy] of cell.dots) {
        const x = i * cell.w + dx, y = j * cell.h + dy;
        path.moveTo(x + r, y);
        path.arc(x, y, r, 0, Math.PI * 2);
      }
    }
  }
  t.fillStyle = layer.colour;
  t.fill(path);
  return { tile, sx: (Nx * pw) / Tw, sy: (Ny * ph) / Th };
}

const clamp01 = v => Math.min(1, Math.max(0, v));

// One reusable tile canvas per layer and size.
const tiles = new Map();
function getTile(l, Tw, Th) {
  const key = `${l}:${Tw}x${Th}`;
  let c = tiles.get(key);
  if (!c) {
    c = typeof OffscreenCanvas !== "undefined"
      ? new OffscreenCanvas(Tw, Th)
      : Object.assign(document.createElement("canvas"), { width: Tw, height: Th });
    if (tiles.size > 64) tiles.clear();
    tiles.set(key, c);
  }
  return c;
}
