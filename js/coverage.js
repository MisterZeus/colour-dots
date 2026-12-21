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
 * Visible area of each layer for any periodic cell, found by sampling a
 * regular grid of points across one period. Layers later in the list sit on
 * top, matching the draw order. Works for overlapping dots and any lattice
 * (dots must be smaller than one period, which the radius limits ensure).
 *
 * @param {{ w:number, h:number, dots:[number,number,number][] }} cell
 * @param {number[]} radii  radius of each layer
 * @param {number} n  samples per side (n² points; 240 → error well under 0.1%)
 * @returns {{ layers: number[], gap: number, overlap: number }}
 *   Fraction of area showing each layer, showing background, and covered by
 *   more than one dot.
 */
export function cellCoverage(cell, radii, n = 240) {
  // For each sample point, track the topmost layer covering it and how many
  // dots cover it. Each dot only visits the samples inside its bounding box,
  // wrapping round the period edges, so cost scales with dot area.
  const top = new Int8Array(n * n).fill(-1);
  const hits = new Uint8Array(n * n);
  const sx = cell.w / n, sy = cell.h / n;
  // Draw order: layer 0 first, so a later layer overwrites "top".
  const order = cell.dots
    .filter(([, , l]) => radii[l] > 0)
    .sort((p, q) => p[2] - q[2]);
  for (const [x, y, l] of order) {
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
        top[k] = l;
        hits[k]++;
      }
    }
  }
  const counts = new Array(radii.length).fill(0);
  let gap = 0, overlap = 0;
  for (let k = 0; k < n * n; k++) {
    if (top[k] < 0) gap++;
    else counts[top[k]]++;
    if (hits[k] > 1) overlap++;
  }
  const N = n * n;
  return { layers: counts.map(c => c / N), gap: gap / N, overlap: overlap / N };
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
 * Colour the eye sees from a distance: coverage-weighted mix of dot and
 * background, averaged in linear light (how light physically adds up).
 */
export function opticalMix(dotHex, bgHex, coverage) {
  return opticalMixMany([dotHex], [coverage], bgHex);
}

/**
 * Same, for several colours: each colour weighted by the fraction of area it
 * visibly covers, the background filling the rest.
 */
export function opticalMixMany(hexes, fractions, bgHex) {
  const bg = hexToRgb(bgHex).map(toLinear);
  const gap = Math.max(0, 1 - fractions.reduce((s, f) => s + f, 0));
  const sum = bg.map(v => v * gap);
  hexes.forEach((h, k) => {
    hexToRgb(h).map(toLinear).forEach((v, i) => (sum[i] += v * fractions[k]));
  });
  return rgbToHex(sum.map(toSrgb));
}

/**
 * Coverage-weighted average done directly on sRGB values (no linear-light
 * conversion). This is what a browser shows when it antialiases dots smaller
 * than a pixel, so it's what the zoomed-out canvas should look like. It is
 * darker than opticalMixMany, which is how light really adds up.
 */
export function srgbMixMany(hexes, fractions, bgHex) {
  const gap = Math.max(0, 1 - fractions.reduce((s, f) => s + f, 0));
  const sum = hexToRgb(bgHex).map(v => v * gap);
  hexes.forEach((h, k) => hexToRgb(h).forEach((v, i) => (sum[i] += v * fractions[k])));
  return rgbToHex(sum);
}
