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
 * `layers` colours.
 *
 * - 1 layer: every dot the same colour; period s × s.
 * - 2 layers: checkerboard, so every dot's four nearest neighbours are the
 *   other colour; period 2s × 2s.
 *
 * @returns {{ w: number, h: number, dots: [number, number, number][] }}
 *   Period size and the dot centres [x, y, layer] within one period.
 */
export function squareCell(s, layers = 1) {
  if (layers === 1) return { w: s, h: s, dots: [[s / 2, s / 2, 0]] };
  if (layers === 2) {
    const a = s / 2, b = 1.5 * s;
    return {
      w: 2 * s,
      h: 2 * s,
      dots: [[a, a, 0], [b, b, 0], [b, a, 1], [a, b, 1]],
    };
  }
  throw new Error(`squareCell: ${layers} layers not supported yet`);
}
