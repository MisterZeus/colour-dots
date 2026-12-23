# Colour Dots

A scrollable, interactive web page that demonstrates colour-mixing theory with
lattices of coloured dots. Drag the sliders to make the dots bigger or smaller
and watch how the perceived colour changes — starting with one colour, then
two, three and four, then non-square grids, overlap and transparency.

See [PLAN.md](PLAN.md) for the full plan and milestones.

## Status

Milestones 1–8 done: ten sections. One colour on white, the same dots on black, two
colours on a checkerboard (blue and yellow make grey, not green), red/green/blue
light on black, cyan/magenta/yellow/black ink on white, a hexagonal grid
(dots pack to 90.7% before touching, vs 78.5% on a square grid), moiré from
two slightly rotated grids, printing's screen angles and rosettes,
see-through dots, and a playground with every setting. The header has a
slowly drifting field of the playground's dots behind the title (with a
Pause button), and every
section has an "Animate!" button under its canvas that sets its sliders
drifting the same way (touch any control to stop).

Every section has an "Open in playground" button. The playground's
"Copy link" button (and the address bar) give a link to the exact setup,
for example
`https://greeky.org/colour-dots/#playground?n=4&g=square&a=o&b=m&bg=ffffff&s=12&z=1&q=0&c=00aeef,ec008c,fff200,231f20&r=4.2,4.2,4.2,2.4&o=1,1,1,1&t=15,75,0,45`
(the format is described at the top of `js/share.js`).

Controls vary by section: each colour's dot size, grid spacing, log-scale
"Step back" zoom, "Squint" blur, colour pickers, blend mode for overlaps
(paint over / add light / multiply ink), grid type (square / hexagonal),
grid angle, screen-angle presets, each colour's opacity, and "Mix colours":
like real light (default) or like the browser. Each section has a coverage readout per
colour, a predicted "seen from afar" swatch (mixed in linear light), its
perceived lightness (CIE L*, 0–100) and a Reset button.

### Colour accuracy

The swatch averages colours in linear light, which is how the eye mixes
dots too small to see. In the default "like real light" mode, Step back
and Squint match it too (to within 1–2 levels of 255 at every zoom): tiles
are supersampled and shrunk in linear light, faded to the average in linear
light, Squint is an SVG blur in linearRGB, and canvas pixels are shown
unsmoothed. "Like the browser" shows the usual shortcut of averaging gamma-
encoded sRGB numbers, which comes out visibly darker. "Add light" and
opacity still composite on sRGB numbers, like the rest of the web.

## Code layout

| File | Role |
|---|---|
| `js/hero.js` | The header's background: the playground's starting dots, with grid angle, sizes and spacing drifting slowly (one still frame for reduced motion) |
| `js/drift.js` | Slow sine waves shared by the header and the Animate! buttons |
| `js/main.js` | Section config: starting state (background, spacing, colour layers) and which controls each section shows |
| `js/section.js` | `DotSection`: state, canvas, controls, readout, visibility-aware redraw |
| `js/abbr-tips.js` | Tap (or Enter on) a dotted-underlined term to see its explanation; shared with Oggrok |
| `js/address.js` | The address bar, and staying put after a refresh |
| `js/share.js` | Encode a setup as a link, and decode (and validate) links |
| `js/controls.js` | Slider / colour / colour-row / menu / toggle builders |
| `js/renderer.js` | Draws each colour layer as one repeated tile (a canvas pattern that can be rotated), blended onto the background |
| `js/lattice.js` | Lattice geometry: one period of a square or hexagonal lattice, colours interleaved or overlaid |
| `js/coverage.js` | Area covered by each combination of colours (sampled exactly, or estimated for rotated layers), region colours per blend mode, averages in linear light and sRGB |

To add a section: add a `<section class="demo" data-section="name">` with its
prose to `index.html`, and a matching entry in `SECTIONS` in `js/main.js`.

## Live site

<https://greeky.org/colour-dots/>, served by GitHub Pages from the root of
`main` (pushing to `main` publishes). There's no build step; the
`.nojekyll` file tells Pages to serve the files as they are.

`tools/og-image.html` draws the link-preview image `og-image.png` with the
same renderer.

## Run it locally

ES modules need to be served over HTTP, not opened as a file:

```sh
python3 -m http.server
# then open http://localhost:8000
```

## Licence

[Mozilla Public License 2.0](LICENSE).
