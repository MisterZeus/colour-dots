# Colour Dots

A scrollable, interactive web page that demonstrates colour-mixing theory with
lattices of coloured dots. Drag the sliders to make the dots bigger or smaller
and watch how the perceived colour changes — starting with one colour, then
two, three and four, then non-square grids, overlap and transparency.

See [PLAN.md](PLAN.md) for the full plan and milestones.

## Status

Milestone 4: five sections. One colour on white, the same dots on black, two
colours on a checkerboard (blue and yellow make grey, not green), red/green/blue
light on black (overlaps add up to yellow, cyan, magenta and white), and
cyan/magenta/yellow/black ink on white (overlaps multiply to red, green, blue).
Each section has sliders for each colour's dot size, grid spacing and a
log-scale "Step back" zoom, a "Squint" blur toggle, colour pickers, an
"Overlaps" blend mode (paint over / add light / multiply ink) where relevant,
a coverage readout per colour, a predicted "seen from afar" swatch (mixed in
linear light) and a Reset button.

## Code layout

| File | Role |
|---|---|
| `js/main.js` | Section config: starting state (background, spacing, colour layers) and which controls each section shows |
| `js/section.js` | `DotSection`: state, canvas, controls, readout, visibility-aware redraw |
| `js/controls.js` | Slider / colour / colour-row / menu / toggle builders |
| `js/renderer.js` | Draws the field by repeating one tile (background + blended layers) with a canvas pattern |
| `js/lattice.js` | Lattice geometry: one period of each lattice, dots tagged by colour layer |
| `js/coverage.js` | Area covered by each combination of colours (sampled over one period), region colours per blend mode, averages in linear light and sRGB |

To add a section: add a `<section class="demo" data-section="name">` with its
prose to `index.html`, and a matching entry in `SECTIONS` in `js/main.js`.

## Live site

Once GitHub Pages is on (Settings → Pages → Deploy from a branch → `main`,
`/ (root)`), the page is served at
<https://misterzeus.github.io/colour-dots/>. There's no build step; the
`.nojekyll` file tells Pages to serve the files as they are.

## Run it locally

ES modules need to be served over HTTP, not opened as a file:

```sh
python3 -m http.server
# then open http://localhost:8000
```
