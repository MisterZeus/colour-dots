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
// Real-light mode: browsers antialias dot edges and composite colours on the
// encoded sRGB numbers, which makes edge pixels too dark; when dots are only
// a few pixels across, edges are a big share of the picture and the whole
// field looks darker than it should. So when every colour shares one grid
// (same period and angle), the renderer draws one combined tile at up to 8×
// resolution and shrinks it itself, averaging in linear light. Grids rotated
// separately can't share a tile and keep the browser's compositing.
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
 * @param {string} averageColour  the field's average colour, shown once dots
 *   are too small to draw (fieldAverage, in the chosen mixing mode)
 * @param {{ linear?: boolean, cell?: object }} [opts]
 *   linear: mix in linear light where possible; cell: the combined cell of
 *   all layers, used when they share one grid
 */
export function drawField(ctx, W, H, dpr, layerCells, anchor, st, averageColour, opts = {}) {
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

  const a0 = st.layers[0].angle || 0;
  const shared = opts.cell && st.layers.every(l => (l.angle || 0) === a0);
  if (opts.linear && shared) {
    const t = linearTile(opts.cell, st, z, solid, averageColour);
    if (t) {
      const pattern = ctx.createPattern(t.tile, "repeat");
      pattern.setTransform(new DOMMatrix()
        .translateSelf(W / 2, H / 2).rotateSelf(a0)
        .translateSelf(-anchor[0] * z, -anchor[1] * z).scaleSelf(t.sx, t.sy));
      // Nearest-pixel sampling: smoothing would blend neighbouring pixels on
      // sRGB numbers again. The tile is within half a pixel of its true size.
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, W, H);
      ctx.imageSmoothingEnabled = true;
      return;
    }
  }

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
  fade(ctx, W, H, solid, averageColour);
}

function fade(ctx, W, H, solid, colour) {
  if (solid <= 0) return;
  ctx.globalAlpha = solid;
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
}

// --- real-light tiles ----------------------------------------------------------

const MAX_SUPER_PX = 1024;  // cap on the supersampled tile's side
const SUPER_SPAN = 96;      // target supersampling × nearest-dot spacing (device px)

// sRGB byte → linear light, and linear (quantised to 1/4095) → sRGB byte.
const TO_LIN = new Float32Array(256).map((_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const TO_SRGB = new Uint8ClampedArray(4096).map((_, i) => {
  const c = i / 4095;
  return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055));
});

/**
 * One opaque tile of every layer (background, blend mode and opacity
 * included), drawn f× too big and then shrunk by averaging each f×f block
 * in linear light. Fading towards the average colour (for tiny dots) is
 * also done in linear light. f shrinks as dots grow (see SUPER_SPAN).
 * Returns null when the dots are big enough on screen that edge errors
 * don't matter (f would be 1).
 */
function linearTile(cell, st, z, solid, averageColour) {
  const pw = cell.w * z, ph = cell.h * z;
  const Nx = Math.min(MAX_PERIODS, Math.max(1, Math.ceil(MIN_TILE_PX / pw)));
  const Ny = Math.min(MAX_PERIODS, Math.max(1, Math.ceil(MIN_TILE_PX / ph)));
  const Tw = Math.max(1, Math.round(Nx * pw)), Th = Math.max(1, Math.round(Ny * ph));
  // Edge pixels are a share of the picture that falls as dots grow (about
  // 1 / spacing), so big dots need less supersampling: keep f × spacing near
  // SUPER_SPAN device px. At 100% on a phone (spacing ≳ 48 device px) that
  // means none at all, and the cheaper browser compositing is used.
  const f = Math.min(8, Math.ceil(SUPER_SPAN / (st.spacing * z)),
    Math.floor(MAX_SUPER_PX / Math.max(Tw, Th)));
  if (f < 2) return null;

  const big = getTile("super", Tw * f, Th * f);
  const b = big.getContext("2d", { willReadFrequently: true });
  b.setTransform(1, 0, 0, 1, 0, 0);
  b.globalAlpha = 1;
  b.globalCompositeOperation = "source-over";
  b.fillStyle = st.background;
  b.fillRect(0, 0, Tw * f, Th * f);
  b.setTransform((Tw * f) / (Nx * cell.w), 0, 0, (Th * f) / (Ny * cell.h), 0, 0);
  b.globalCompositeOperation = st.blend || "source-over";
  st.layers.forEach((layer, l) => {
    const r = layer.radius;
    if (r <= 0) return;
    const path = new Path2D();
    for (let j = -1; j <= Ny; j++)
      for (let i = -1; i <= Nx; i++)
        for (const [dx, dy, dl] of cell.dots) {
          if (dl !== l) continue;
          const x = i * cell.w + dx, y = j * cell.h + dy;
          path.moveTo(x + r, y);
          path.arc(x, y, r, 0, Math.PI * 2);
        }
    b.globalAlpha = layer.alpha ?? 1;
    b.fillStyle = layer.colour;
    b.fill(path);
  });

  const src = b.getImageData(0, 0, Tw * f, Th * f).data;
  const out = new ImageData(Tw, Th);
  const dst = out.data, rowLen = Tw * f * 4;
  const keep = (1 - solid) / (f * f);  // weight of each sample after fading
  const n = parseInt(averageColour.slice(1), 16);
  const [ar, ag, ab] = [n >> 16, (n >> 8) & 255, n & 255].map(v => TO_LIN[v] * solid);
  for (let y = 0; y < Th; y++) {
    for (let x = 0; x < Tw; x++) {
      let r = 0, g = 0, bl = 0;
      for (let v = 0; v < f; v++) {
        let k = (y * f + v) * rowLen + x * f * 4;
        for (let u = 0; u < f; u++, k += 4) {
          r += TO_LIN[src[k]];
          g += TO_LIN[src[k + 1]];
          bl += TO_LIN[src[k + 2]];
        }
      }
      const o = (y * Tw + x) * 4;
      dst[o] = TO_SRGB[Math.round((r * keep + ar) * 4095)];
      dst[o + 1] = TO_SRGB[Math.round((g * keep + ag) * 4095)];
      dst[o + 2] = TO_SRGB[Math.round((bl * keep + ab) * 4095)];
      dst[o + 3] = 255;
    }
  }
  const tile = getTile("linear", Tw, Th);
  tile.getContext("2d").putImageData(out, 0, 0);
  return { tile, sx: (Nx * pw) / Tw, sy: (Ny * ph) / Th };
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
