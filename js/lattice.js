// Lattice geometry.
//
// Every lattice we draw is periodic, so the renderer draws one rectangular
// tile (a block of whole periods) and repeats it with a canvas pattern. This
// keeps drawing cost bounded no matter how many dots are on screen.

/**
 * Square lattice with spacing s.
 * @returns {{ w: number, h: number, dots: [number, number][] }}
 *   Period size and the dot centres within one period.
 */
export function squareCell(s) {
  return { w: s, h: s, dots: [[s / 2, s / 2]] };
}
