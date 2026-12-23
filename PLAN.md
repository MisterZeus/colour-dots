# Colour Dots — Project Plan

A scrollable, interactive web page that teaches colour-mixing theory with
lattices of coloured dots. Readers scroll through a sequence of sections; each
section has a canvas of dots and a few sliders. Dragging a slider makes the
dots grow or shrink, and the reader watches how the perceived colour of the
whole field changes.

> Status: milestones 1–8 built (one colour on white and on black, section framework, two colours, RGB light and CMYK ink, hexagonal grids, moiré and screen angles, see-through dots, playground with shareable links, and polish: animated header, Animate! buttons, phone layout, performance, copy).

---

## 1. Goals

- **Show, don't tell.** Each idea is demonstrated by a live canvas the reader
  can manipulate, with a short paragraph of explanation beside it.
- **Build up gradually.** Start with one colour on a white background, then add
  colours one at a time (2, 3, 4), then vary the geometry (non-square grids),
  then allow overlap and transparency.
- **Layout:** simple stacked sections (text, canvas, controls), not
  scroll-driven "scrollytelling". Decided for milestone 2.
- **Zero build step.** Plain HTML, CSS and JavaScript. Runs from any static
  file server and deploys to GitHub Pages without tooling.
- **Fast and smooth.** Slider drags redraw at 60 fps on a phone.

## 2. Non-goals (for now)

- Accurate colour science (spectral rendering, colour-managed output). We start
  with sRGB on screen and say so; a later section may discuss the limits.
- A general-purpose drawing tool. Each section is a focused demo.
- Frameworks or bundlers.

---

## 3. Core concepts the page will demonstrate

| Idea | What the reader sees |
|---|---|
| **Area coverage = tint** | One colour of dots on white. Bigger dots → stronger colour from a distance; smaller dots → paler. This is halftoning. |
| **Optical (partitive) mixing** | Two colours of dots side by side, not overlapping. From a distance the eye averages them, e.g. red + green dots read as a muddy yellow. Like pointillism and LCD sub-pixels. |
| **Additive mixing** | Coloured dots on black. Red, green and blue light add up toward white. |
| **Subtractive mixing** | Cyan, magenta, yellow (and black) dots on white with multiply blending where they overlap, like printing inks. |
| **Overlap** | When dots grow past the point where they touch, coverage stops being linear in radius. The readout shows coverage and how much of the area is overlap. |
| **Grid geometry** | Square vs hexagonal vs rotated grids; moiré patterns when two grids at different angles are combined (classic CMYK screen angles). |
| **Alpha / transparency** | Semi-transparent dots: overlap regions blend, giving extra mixed colours. |

---

## 4. Page structure (scroll sections)

Each section = heading, 1–3 short paragraphs, a canvas, controls.

1. **Intro** — a full-width hero canvas of gently animated dots; title and a
   one-line pitch.
2. **One colour** — square lattice of a single colour on white.
   - Sliders: dot radius, grid spacing.
   - Readout: % area covered (computed exactly, see §6).
   - Toggle: "blur / step back" view that shows the averaged colour.
3. **Two colours** — two interleaved sub-lattices (checkerboard arrangement).
   - Sliders: radius of colour A, radius of colour B.
   - Colour pickers for A and B, plus background.
   - Swatch showing the predicted average colour next to the canvas.
   - Default blue + yellow on white: optical mixing gives grey, not paint's
     green. B is drawn on top where dots overlap.
4. **Three colours** — red, green, blue on black, diagonal stripes
   (colour = (column + row) mod 3), overlaps add like light ("lighter").
   "Overlaps" menu can switch to paint over / multiply for comparison.
5. **Four colours** — cyan, magenta, yellow, black on white in 2×2 blocks,
   overlaps multiply like ink. Black starts smaller, for depth.
6. **Hexagonal grid** — one colour, with a Square / Hexagonal switch. Dots
   touch at 90.7% coverage on hex vs 78.5% on square.
7. **Moiré** — two identical dark grids overlaid; "Top grid angle" slider
   (0–90°). Small angles give big moiré.
8. **Screen angles and rosettes** — CMYK, each ink on its own full grid,
   with presets: print standard (C 15°, M 75°, Y 0°, K 45°), all at 0°, and
   all at 0° with magenta 2° off.
9. **See-through dots** — red and blue on a checkerboard, overlapping, with
   an opacity slider per colour (blue starts at 50%) and the Overlaps menu.
   Opacity as a second way to make a tint, alongside dot size.
10. **Playground** — 1–4 colours, square or hex grid, colours taking turns
   on one grid or stacked on one grid each (each then rotatable), blend mode,
   background, and every colour's colour, size, opacity and angle. Its canvas
   stays pinned while you scroll its controls. "Copy link" and the address
   bar hold the setup as `#playground?n=…` (see `js/share.js`; links are
   validated and clamped, never trusted). The address holds it only while the
   playground is on screen, so a refresh elsewhere stays put (`js/address.js`). Every other section has an
   "Open in playground" button.

---

## 5. Technical design

### Stack
- `index.html` — page content and section markup.
- `style.css` — layout, typography, light/dark aware.
- `js/` — ES modules, loaded with `<script type="module">`:
  - `lattice.js` — one period of each lattice type (tile size + dot centres).
  - `renderer.js` — draws a list of dot layers onto a canvas (handles DPR
    scaling, blend modes, alpha).
  - `coverage.js` — maths for area coverage and predicted mixed colour.
  - `controls.js` — builds sliders / pickers from a small config object and
    wires them to a section's state.
  - `section.js` — a `DotSection` class: state + canvas + controls + redraw.
  - `main.js` — creates each section from a config list.

### Data model
```js
// One section's state (as built in milestone 3)
{
  background: "#ffffff",
  spacing: 20,                    // CSS px between nearest dots
  blend: "source-over",           // how overlapping dots combine
  zoom: 1,                        // "Step back" scale
  blur: false,                    // "Squint"
  lattice: "square",
  layers: [                       // drawn in order; later layers on top
    { name: "A", colour: "#1f4bd8", radius: 9.5 },
    { name: "B", colour: "#ffd400", radius: 9.5 },
  ],
}
// Milestone 4 added `blend`: "source-over" | "lighter" | "multiply".
// Milestone 5 added `lattice` ("square" | "hex"), `arrangement`
// ("interleaved" | "overlaid"), per-layer `angle` (degrees) and presets.
// Milestone 6 added per-layer `alpha` (opacity, 0–1).
```
Sections are just different starting states plus a list of which controls are
visible. That keeps the 1→2→3→4 colour progression as configuration rather than
new code.

### Rendering
- Canvas 2D to start. Each redraw: clear to background, then for each layer set
  `globalCompositeOperation` and `globalAlpha`, and fill circles.
- Batch every dot in a tile into one `Path2D` and fill once per layer.
- Scale the backing store by `devicePixelRatio` for crisp dots.
- Redraw only on input (`requestAnimationFrame`-throttled), not in a loop,
  except for the hero.
- Only draw sections near the viewport (`IntersectionObserver`), so a long page
  stays cheap.
- Implemented (milestone 2): draw one tile of N×N lattice periods at its
  final on-screen size to an offscreen canvas and repeat it with
  `createPattern`. Cost is bounded however many dots are on screen, and it
  stays correct when the zoom slider shrinks dots below a pixel (drawing a
  large tile and scaling the pattern down averages wrongly). Valid for any
  periodic lattice. WebGL only if this is ever too slow.
- Hero (milestone 8, `js/hero.js`): a copy of the playground's starting
  setup (three colours taking turns on a square grid, painted over the page
  background) drawn full-bleed behind the title with `drawField`. Grid angle
  (±12°), each colour's size and the spacing drift on slow sine waves with
  periods that don't line up, at 30 fps, only while the header is on screen.
  Drawn "like the browser": the dots are tens of device pixels across, so
  the real-light supersampling would cost a lot per frame for no visible
  change. `prefers-reduced-motion` gets one still frame. Periods live in
  `js/drift.js` (sped up by about 30% after launch: angle 69 s, spacing
  36 s, sizes 18–33 s).
- Animate! (milestone 8): a button under every section's canvas drifts that
  section's own sliders (sizes ±35%, spacing ±11%, grid angle ±12°, layer
  angles ±5°, opacity ±0.25, whichever the section shows) round the values
  they had when pressed, on the hero's waves at twice the speed
  (`ANIMATE_SPEED` in `section.js`), easing in over 2.5 s.
  Sizes scale with spacing. The sliders and readout move with it, so the
  swatch stays the ground truth. Moving any control, Reset or loading a link
  stops it; drawing pauses while the canvas is off screen. Explicitly asked
  for, so it runs even with `prefers-reduced-motion`.
- Performance pass (milestone 8). Measured in Chrome at a phone's size
  (390 px, 3× pixels) with the CPU slowed 4×. The real-light tile was the
  hot spot: 10–33 ms per redraw, because it always supersampled 8×, even
  for dots tens of pixels across. Edge pixels are a share of the picture of
  about 1 / spacing, so the supersampling factor now keeps
  f × spacing ≈ 96 device px (`SUPER_SPAN`): 2× for big dots, up to 8× as
  they shrink. Tile cost fell to 0.3–5 ms at 100% and 7–16 ms when
  stepped back, and the canvas still matches the swatch to within about
  2 levels of 255 (whole-period average, every section and zoom, 1× and
  3× pixels), as before. Filling the canvas is the rest of the cost and
  goes to the graphics card on real devices.
- Phone layout (milestone 8): menus and colour rows span the slider's value
  column, so menu labels aren't cut short at 320 px; readout values don't
  wrap.
- Sub-pixel accuracy (milestone 3): browser antialiasing of circles under
  ~1 device px drifts too light, so as the nearest-dot spacing drops from 6
  to 3 device px the renderer fades into a solid fill of the exact sRGB
  average from the coverage maths. The canvas now holds a steady average at
  every zoom level.

### Lattices
- `latticeCell(type, s, colours, arrangement)` returns one rectangular
  period `{ w, h, dots: [x, y, layer], maxR }`, built by enumerating
  `o + i·a + j·b` inside the rectangle.
- **Square:** period s × s; 2/3/4 colours interleave as checkerboard,
  diagonal stripes, 2×2 blocks.
- **Hexagonal:** rows offset by `s/2`, row height `s·√3/2`, period
  s × s·√3. Colours interleave as: 2 = alternate rows; 3 = `(i − j) mod 3`
  (period 3s × s·√3); 4 = `(i mod 2) + 2·(j mod 2)` (period 2s × 2s·√3).
  With 3 or 4 colours no dot touches its own colour.
- **Overlaid:** every colour gets the whole lattice (for rotating layers
  independently, as in printing).
- **Rotation:** each layer is its own repeating pattern, rotated about the
  canvas centre by the pattern transform (milestone 5).

### Coverage maths (`coverage.js`)
- Square lattice, no overlap (`r ≤ s/2`): coverage = `πr² / s²`.
- Square lattice with overlap (`s/2 < r < s/√2`): exact closed form via
  disc ∩ cell (implemented in milestone 1).
- Hex lattice, no overlap: coverage = `2πr² / (√3·s²)`.
- Any layout, any number of colours, with overlap: `cellCoverage` samples a
  240×240 grid over one period, rasterising each dot's bounding box (~1–2 ms
  per update). It records which combination of colours covers each sample,
  giving the area of every region (bitmask of layers). Matches the exact
  formulas to <0.1%.
- Region colours per blend mode (milestone 4): paint over = top colour; add
  light = background + colours, clipped at 255; multiply ink = background ×
  colours. The swatch averages region colours in linear light; the canvas's
  sub-pixel fill averages them in sRGB. Canvas averages measured in Chrome
  match the maths in all three modes.
- Opacity (milestone 6): each layer is composited at its own opacity a, as a
  whole (a colour's own overlapping dots don't double up). Paint over and
  multiply mix the blended colour back with what's below by a; add light
  adds a × the colour. This is the canvas's own compositing on sRGB values,
  so canvas averages match the maths exactly at every opacity and blend
  mode.
- Rotated layers (milestone 5): layers at different angles aren't jointly
  periodic, so each layer's coverage is computed exactly on its own, and the
  combinations are estimated by treating layers as independent (the Demichel
  equations printers use). The readout marks these with ≈. Canvas averages in
  Chrome match the estimate.
- Predicted optical mix: coverage-weighted average of the layer colours and the
  background, done in **linear light** (convert sRGB → linear, average,
  convert back). Show the naive sRGB average alongside as a teaching point.

### Controls
- Native `<input type="range">` and `<input type="color">`, styled.
- Every slider has a visible label and value; keyboard accessible.
- State can be encoded into the URL hash for sharing (Playground first, maybe
  every section later).

---

## 6. Milestones

| # | Milestone | Done when |
|---|---|---|
| 0 | **Repo scaffold** | README, PLAN, licence, empty `index.html` deployed to GitHub Pages. |
| 1 | **One colour** ✅ | Square lattice, radius + spacing sliders, coverage readout, DPR-correct canvas. |
| 2 | **Section framework** ✅ | `DotSection` + config-driven controls; scroll page with 2+ sections. |
| 3 | **Two colours** ✅ | Interleaved lattices, colour pickers, predicted-mix swatch. |
| 4 | **Three and four colours** ✅ | RGB additive and CMY/CMYK subtractive presets with blend modes. |
| 5 | **Non-square grids** ✅ | Hex and rotated lattices, per-layer angle, moiré demo. |
| 6 | **Overlap and alpha** ✅ | Radius beyond touching, alpha sliders, numeric coverage. |
| 7 | **Playground + sharing** ✅ | All controls, URL-hash state. |
| 8 | **Polish** ✅ | Hero animation, Animate! buttons, copy editing, mobile layout, performance pass. |

---

## 7. Colour-accuracy audit (after milestone 7)

Measured in Chrome, scored with CIEDE2000 (ΔE; about 1–2 is just visible).

- **Correct:** the swatch (linear-light average, standard sRGB transfer
  function). Spatial averaging of unresolved dots is linear in light
  (Grassmann's laws), so it's what a viewer sees from far away.
- **Fixed:** Step back and Squint used to average sRGB numbers (ΔE 6–22 from
  the swatch per section). Now, in "Mix colours: like real light" (default):
  - jointly periodic fields are drawn as one tile at up to 8× and shrunk in
    linear light; the fade to the average colour is also linear;
  - Squint uses an SVG `feGaussianBlur` with `color-interpolation-filters:
    linearRGB` (CSS `blur()` blurs sRGB numbers);
  - canvases use `image-rendering: pixelated`, because the browser's
    smoothing of a sub-pixel size mismatch blends pixels on sRGB numbers.
  Result: perceived canvas colour within 1–2 levels of the swatch at every
  zoom and with Squint. "Like the browser" keeps the old behaviour as a
  teaching contrast. Separately rotated grids (moiré, rosettes) still use
  the browser's compositing at mid zooms.
- **Added:** perceived lightness (CIE L*) of the swatch in every readout.
- **Still sRGB (like all web compositing):** "Add light" adds encoded
  numbers (two 50% greys give white, not grey 176; ΔE up to 18.5) and
  opacity mixes encoded numbers (50% black on white gives 128, not 188).
  Fixing needs a WebGL renderer. "Multiply ink" is effectively gamma-neutral
  (ΔE ≤ 1.1) because multiplication commutes with a power-law curve.
- **Not modelled:** the eye's lower acuity for colour than for lightness
  (colour dots merge sooner), optical dot gain in paper (Yule–Nielsen),
  real ink spectra.

## 8. Open questions

- ~~"Step back" view~~ — decided: keep the swatch, plus a "Squint" blur
  toggle and a log-scale "Step back" zoom slider (milestone 2).
- ~~Zoomed-out canvas darker than the swatch~~ — fixed; see section 7.
  The "Mix colours" toggle now teaches gamma in place.
- ~~Linear-light vs sRGB averaging~~ — linear light is the default; sRGB is
  the "like the browser" option.
- ~~A "zoom" slider separate from spacing?~~ — yes: "Step back" scales the
  whole picture, "Grid spacing" changes the lattice (milestone 2).
- ~~Licence~~ — Mozilla Public License 2.0 for the whole repository,
  code and text (`LICENSE`). It was MIT until 2026-12-22.
- ~~Hosting name~~ — served at https://greeky.org/colour-dots/ (GitHub
  Pages, custom domain).

## 9. References to look into

- Halftoning and amplitude-modulated screening.
- Pointillism (Seurat, Signac) and partitive mixing.
- CMYK screen angles and rosette / moiré patterns.
- sRGB transfer function and why averaging should happen in linear light.
