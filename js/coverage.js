// Area coverage and predicted optical mix.

/**
 * Fraction of the plane covered by circles of radius r on a square lattice of
 * spacing s. Exact for all r (handles overlapping neighbours).
 *
 * Take the s×s cell centred on one dot. Until r reaches s/√2 (full coverage),
 * the part of that cell covered by neighbouring dots is exactly the part of
 * this dot that spills outside the cell, so coverage equals
 * area(disc ∩ cell) / s².
 */
export function squareCoverage(r, s) {
  if (r <= 0) return 0;
  const h = s / 2;
  if (r >= h * Math.SQRT2) return 1;
  if (r <= h) return (Math.PI * r * r) / (s * s);
  // Disc ∩ square, r between h and h√2: disc area minus four circular
  // segments cut off beyond the square's sides.
  const d = h;                       // distance from centre to each side
  const segment = r * r * Math.acos(d / r) - d * Math.sqrt(r * r - d * d);
  return (Math.PI * r * r - 4 * segment) / (s * s);
}

/**
 * Which layers cover how much of the area, for any periodic cell, found by
 * sampling a regular grid of points across one period. Works for overlapping
 * dots and any lattice (dots must be no wider than two periods, which the
 * radius limits ensure).
 *
 * The key result is `regions`: for every combination of layers (a bitmask,
 * bit l = layer l), the fraction of area covered by exactly that combination.
 * regions[0] is bare background. Everything else is derived from it, so the
 * colour of each region can be worked out for any blend mode.
 *
 * @param {{ w:number, h:number, dots:[number,number,number][] }} cell
 * @param {number[]} radii  radius of each layer
 * @param {number} n  samples per side (n² points; 240 → error well under 0.1%)
 * @returns {{ regions: Float64Array, shows: number[], covers: number[],
 *             gap: number, overlap: number }}
 *   shows: area where each layer is the top one (normal painting order);
 *   covers: area each layer's dots cover at all; overlap: area under more
 *   than one dot (including dots of the same colour).
 */
export function cellCoverage(cell, radii, n = 240) {
  // For each sample point, record which layers cover it (bitmask) and how
  // many dots do. Each dot only visits the samples inside its bounding box,
  // wrapping round the period edges, so cost scales with dot area.
  const mask = new Uint8Array(n * n);
  const hits = new Uint8Array(n * n);
  const sx = cell.w / n, sy = cell.h / n;
  for (const [x, y, l] of cell.dots) {
    if (radii[l] <= 0) continue;
    const r = radii[l], r2 = r * r;
    const a0 = Math.ceil((x - r) / sx - 0.5), a1 = Math.floor((x + r) / sx - 0.5);
    const b0 = Math.ceil((y - r) / sy - 0.5), b1 = Math.floor((y + r) / sy - 0.5);
    for (let b = b0; b <= b1; b++) {
      const dy = (b + 0.5) * sy - y;
      const row = (((b % n) + n) % n) * n;
      for (let a = a0; a <= a1; a++) {
        const dx = (a + 0.5) * sx - x;
        if (dx * dx + dy * dy > r2) continue;
        const k = row + (((a % n) + n) % n);
        mask[k] |= 1 << l;
        hits[k]++;
      }
    }
  }
  const L = radii.length, N = n * n;
  const regions = new Float64Array(1 << L);
  let overlap = 0;
  for (let k = 0; k < N; k++) {
    regions[mask[k]]++;
    if (hits[k] > 1) overlap++;
  }
  const shows = new Array(L).fill(0), covers = new Array(L).fill(0);
  for (let m = 0; m < regions.length; m++) {
    regions[m] /= N;
    if (!m) continue;
    shows[31 - Math.clz32(m)] += regions[m];            // highest layer on top
    for (let l = 0; l < L; l++) if (m & (1 << l)) covers[l] += regions[m];
  }
  return { regions, shows, covers, gap: regions[0], overlap: overlap / N };
}

/**
 * Coverage for layers that are NOT locked together, e.g. rotated to
 * different angles. Their dots then land on each other at effectively random
 * offsets, so the layers are treated as independent: the chance of a spot
 * being under exactly the layers in mask m is the product of each layer's
 * coverage (or 1 − coverage). Printers know these as the Demichel equations.
 *
 * @param {number[]} covers  each layer's own coverage (0–1)
 * @param {number[]} selfOverlap  area where a layer's own dots overlap each other
 * @returns same shape as cellCoverage, with approximate: true
 */
export function independentCoverage(covers, selfOverlap = []) {
  const L = covers.length;
  const regions = new Float64Array(1 << L);
  const shows = new Array(L).fill(0);
  let overlap = 0;
  for (let m = 0; m < regions.length; m++) {
    let p = 1, bits = 0;
    for (let l = 0; l < L; l++) {
      const on = m & (1 << l);
      p *= on ? covers[l] : 1 - covers[l];
      if (on) bits++;
    }
    regions[m] = p;
    if (m) shows[31 - Math.clz32(m)] += p;
    if (bits > 1) overlap += p;
  }
  // Add each layer's self-overlap where no other layer is involved.
  covers.forEach((c, l) => {
    const others = covers.reduce((q, d, k) => (k === l ? q : q * (1 - d)), 1);
    overlap += (selfOverlap[l] || 0) * others;
  });
  return { regions, shows, covers: covers.slice(), gap: regions[0], overlap, approximate: true };
}

/**
 * The colour (sRGB 0–255) of every region from cellCoverage, as the canvas
 * draws it: background first, then each layer with the blend mode, at that
 * layer's opacity a (0–1). With B the blended colour:
 * - "source-over": B = layer colour (paint over)
 * - "lighter":     background + every layer's colour, clipped at 255 (light
 *                  adds); a layer at opacity a adds a × its colour
 * - "multiply":    B = below × layer colour (inks filter light)
 * and for paint over and multiply the result is mixed back with what was
 * below: below × (1 − a) + B × a. These match the canvas's own compositing
 * (done on sRGB values), so the zoomed-out canvas and the maths agree.
 *
 * @param {string[]} hexes  layer colours
 * @param {string} bgHex
 * @param {string} blend
 * @param {number} count  number of regions (2^layers)
 * @param {number[]} [alphas]  layer opacities, default 1
 */
export function regionColours(hexes, bgHex, blend, count, alphas = []) {
  const bg = hexToRgb(bgHex), cols = hexes.map(hexToRgb);
  const out = [];
  for (let m = 0; m < count; m++) {
    let c = bg.slice();
    for (let l = 0; l < cols.length; l++) {
      if (!(m & (1 << l))) continue;
      const a = alphas[l] ?? 1, src = cols[l];
      if (blend === "lighter") {
        c = c.map((v, i) => Math.min(255, v + src[i] * a));
      } else {
        const B = blend === "multiply" ? c.map((v, i) => (v * src[i]) / 255) : src;
        c = c.map((v, i) => v * (1 - a) + B[i] * a);
      }
    }
    out.push(c);
  }
  return out;
}

/**
 * Average colour of a field from its regions.
 * linear = true: averaged in linear light, how light really adds up at a
 * distance (the "seen from afar" swatch). linear = false: averaged on sRGB
 * values, which is what the browser shows for dots smaller than a pixel.
 */
export function fieldAverage(regions, colours, linear) {
  const sum = [0, 0, 0];
  regions.forEach((f, m) => {
    if (!f) return;
    colours[m].forEach((v, i) => (sum[i] += f * (linear ? toLinear(v) : v)));
  });
  return rgbToHex(linear ? sum.map(toSrgb) : sum);
}

// --- colour helpers ---------------------------------------------------------

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]) {
  return "#" + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
}

const toLinear = c => {
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const toSrgb = c => {
  const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, v * 255));
};

/**
 * Perceived lightness, CIE L*: 0 is black, 100 is white, and equal steps
 * look like equal steps to the eye (unlike linear light, or area coverage).
 */
export function lightness(hex) {
  const [r, g, b] = hexToRgb(hex).map(toLinear);
  const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b;  // relative luminance
  return Y > 216 / 24389 ? 116 * Math.cbrt(Y) - 16 : (24389 / 27) * Y;
}
