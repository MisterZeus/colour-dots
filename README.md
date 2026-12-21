# Colour Dots

A scrollable, interactive web page that demonstrates colour-mixing theory with
lattices of coloured dots. Drag the sliders to make the dots bigger or smaller
and watch how the perceived colour changes — starting with one colour, then
two, three and four, then non-square grids, overlap and transparency.

See [PLAN.md](PLAN.md) for the full plan and milestones.

## Status

Milestone 3: three sections. One colour on white, the same dots on black,
and two colours on a checkerboard (blue and yellow by default: optical mixing
gives a grey, not green). Each section has sliders for dot size(s), grid
spacing and a log-scale "Step back" zoom, a "Squint" blur toggle, colour
pickers, a coverage readout per colour (including overlap), a predicted
"seen from afar" swatch (mixed in linear light) and a Reset button.

## Code layout

| File | Role |
|---|---|
| `js/main.js` | Section config: starting state (background, spacing, colour layers) and which controls each section shows |
| `js/section.js` | `DotSection`: state, canvas, controls, readout, visibility-aware redraw |
| `js/controls.js` | Slider / colour / toggle builders |
| `js/renderer.js` | Draws the field by repeating one tile with a canvas pattern |
| `js/lattice.js` | Lattice geometry: one period of each lattice, dots tagged by colour layer |
| `js/coverage.js` | Coverage per colour (exact for one colour, sampled for any layout), colour mixing |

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
