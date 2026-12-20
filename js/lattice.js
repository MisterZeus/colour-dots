// Dot-centre generation for lattices.
// Milestone 1: square lattice only. Points are centred on the canvas so the
// grid stays symmetric as spacing changes.

/**
 * @param {number} width   canvas width in CSS px
 * @param {number} height  canvas height in CSS px
 * @param {number} spacing distance between neighbouring dot centres (CSS px)
 * @param {number} margin  extra distance beyond the edges to cover (e.g. radius)
 * @returns {Float32Array} flat [x0, y0, x1, y1, ...]
 */
export function squareLattice(width, height, spacing, margin = 0) {
  const cx = width / 2;
  const cy = height / 2;
  const nx = Math.ceil((width / 2 + margin) / spacing);
  const ny = Math.ceil((height / 2 + margin) / spacing);
  const pts = new Float32Array((2 * nx + 1) * (2 * ny + 1) * 2);
  let k = 0;
  for (let j = -ny; j <= ny; j++) {
    for (let i = -nx; i <= nx; i++) {
      pts[k++] = cx + i * spacing;
      pts[k++] = cy + j * spacing;
    }
  }
  return pts;
}
