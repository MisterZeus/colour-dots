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
  const a = hexToRgb(dotHex).map(toLinear);
  const b = hexToRgb(bgHex).map(toLinear);
  return rgbToHex(a.map((v, i) => toSrgb(v * coverage + b[i] * (1 - coverage))));
}
