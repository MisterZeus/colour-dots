// Lattice geometry.
//
// Every lattice we draw is periodic, so the renderer draws one rectangular
// tile (a block of whole periods) and repeats it with a canvas pattern. This
// keeps drawing cost bounded no matter how many dots are on screen.
//
// A cell describes ONE period: its size, and the dots inside it, each tagged
// with the layer (colour) it belongs to.

/**
 * Square lattice with nearest-neighbour spacing s, shared out between
 * `layers` colours so that a dot's left/right and up/down neighbours are
 * always a different colour.
 *
 * - 1 layer: every dot the same colour; period s × s.
 * - 2 layers: checkerboard; period 2s × 2s.
 * - 3 layers: diagonal stripes, colour = (column + row) mod 3; period 3s × 3s.
 * - 4 layers: 2 × 2 blocks, colour = (column mod 2) + 2·(row mod 2);
 *   period 2s × 2s.
 *
 * @returns {{ w: number, h: number, dots: [number, number, number][] }}
 *   Period size and the dot centres [x, y, layer] within one period.
 */
export function squareCell(s, layers = 1) {
  const rule = {
    1: { n: 1, colour: () => 0 },
    2: { n: 2, colour: (i, j) => (i + j) % 2 },
    3: { n: 3, colour: (i, j) => (i + j) % 3 },
    4: { n: 2, colour: (i, j) => (i % 2) + 2 * (j % 2) },
  }[layers];
  if (!rule) throw new Error(`squareCell: ${layers} layers not supported`);
  const dots = [];
  for (let j = 0; j < rule.n; j++)
    for (let i = 0; i < rule.n; i++)
      dots.push([(i + 0.5) * s, (j + 0.5) * s, rule.colour(i, j)]);
  // Keep a layer-0 dot first: the renderer centres the field on dots[0].
  return { w: rule.n * s, h: rule.n * s, dots };
}
