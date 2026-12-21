// Lattice geometry.
//
// Every lattice we draw is periodic, so the renderer draws one rectangular
// tile (a block of whole periods) and repeats it with a canvas pattern. This
// keeps drawing cost bounded no matter how many dots are on screen.
//
// A cell describes ONE rectangular period: its size, and the dots inside it,
// each tagged with the layer (colour) it belongs to.
//
//   { w, h, dots: [[x, y, layer], ...], maxR }
//
// maxR is the largest useful dot radius (where more growth changes nothing
// or the dots would cover everything).

const SQRT3 = Math.sqrt(3);

/**
 * Enumerate lattice points p = o + i·a + j·b that fall inside a W × H
 * rectangle, tagging each with colour(i, j).
 */
function points(a, b, o, W, H, colour) {
  const dots = [];
  const n = Math.ceil((W + H) / Math.min(Math.hypot(...a), Math.hypot(...b))) + 2;
  for (let j = -n; j <= n; j++) {
    for (let i = -n; i <= n; i++) {
      const x = o[0] + i * a[0] + j * b[0];
      const y = o[1] + i * a[1] + j * b[1];
      if (x >= 0 && x < W && y >= 0 && y < H) dots.push([x, y, colour(i, j)]);
    }
  }
  // Rows top to bottom, left to right: dots[0] is then a top-left dot.
  return dots.sort((p, q) => p[1] - q[1] || p[0] - q[0]);
}

const mod = (v, m) => ((v % m) + m) % m;

/**
 * Square lattice, nearest-neighbour spacing s, shared out between `layers`
 * colours so that left/right and up/down neighbours are different colours.
 * 1: all one colour. 2: checkerboard. 3: diagonal stripes,
 * (column + row) mod 3. 4: 2×2 blocks.
 */
function square(s, layers) {
  const rule = {
    1: { n: 1, colour: () => 0 },
    2: { n: 2, colour: (i, j) => mod(i + j, 2) },
    3: { n: 3, colour: (i, j) => mod(i + j, 3) },
    4: { n: 2, colour: (i, j) => mod(i, 2) + 2 * mod(j, 2) },
  }[layers];
  if (!rule) throw new Error(`square lattice: ${layers} colours not supported`);
  const W = rule.n * s;
  return {
    w: W, h: W,
    dots: points([s, 0], [0, s], [s / 2, s / 2], W, W, rule.colour),
    maxR: layers === 1 ? s / Math.SQRT2 : s,
  };
}

/**
 * Hexagonal (triangular) lattice: every dot has six neighbours at distance
 * s, rows s·√3/2 apart. With one colour the rectangular period is s × s·√3
 * (two rows). Colours share it out as:
 * - 2: alternate rows (each dot has 2 same-colour neighbours, in its row)
 * - 3: (i − j) mod 3, so no dot touches its own colour; period 3s × s·√3
 * - 4: (i mod 2) + 2·(j mod 2), also no dot touches its own colour;
 *      period 2s × 2s·√3
 * where i counts along a row and j counts rows.
 */
function hex(s, layers) {
  const rule = {
    1: { cols: 1, rows: 1, colour: () => 0 },
    2: { cols: 1, rows: 1, colour: (i, j) => mod(j, 2) },
    3: { cols: 3, rows: 1, colour: (i, j) => mod(i - j, 3) },
    4: { cols: 2, rows: 2, colour: (i, j) => mod(i, 2) + 2 * mod(j, 2) },
  }[layers];
  if (!rule) throw new Error(`hex lattice: ${layers} colours not supported`);
  const W = rule.cols * s, H = rule.rows * s * SQRT3;
  return {
    w: W, h: H,
    dots: points([s, 0], [s / 2, (s * SQRT3) / 2], [s / 4, (s * SQRT3) / 4], W, H, rule.colour),
    // One colour covers everything at the triangle's circumradius s/√3.
    maxR: layers === 1 ? s / SQRT3 : s,
  };
}

const LATTICES = { square, hex };

/**
 * @param {"square"|"hex"} type
 * @param {number} s  nearest-neighbour spacing
 * @param {number} layers  number of colours
 * @param {"interleaved"|"overlaid"} arrangement
 *   interleaved: the colours share one lattice, taking turns.
 *   overlaid: every colour gets the whole lattice to itself, stacked on top
 *   of each other (so each layer can be rotated on its own, as in printing).
 */
export function latticeCell(type, s, layers, arrangement = "interleaved") {
  const make = LATTICES[type];
  if (!make) throw new Error(`Unknown lattice "${type}"`);
  if (arrangement === "overlaid") {
    const base = make(s, 1);
    const dots = [];
    for (let l = 0; l < layers; l++) for (const [x, y] of base.dots) dots.push([x, y, l]);
    return { ...base, dots };
  }
  return make(s, layers);
}

/** The part of a cell belonging to one layer (same period). */
export function layerOnly(cell, l) {
  return { ...cell, dots: cell.dots.filter(d => d[2] === l) };
}
