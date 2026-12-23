# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Colour Dots is a scrollable, interactive web page that teaches colour mixing with grids of coloured dots. Each section has a canvas, a short explanation and sliders. Readers grow and shrink dots, add colours, change the grid, rotate grids and step back, and watch how the colour seen from a distance changes. Sections run from one colour on white, through RGB light and CMYK ink, hexagonal grids, moiré and screen angles, to see-through dots and a playground with every setting.

**The plan, milestones, technical decisions and the colour-accuracy audit live in [PLAN.md](PLAN.md).** Read it before starting feature work, and record new decisions there. Milestones 1–8 are done (8 was polish: header animation, Animate! buttons, phone layout, performance, copy). [README.md](README.md) is the user-facing overview and code map.

## Build / run / deploy

- No build step and no package manager. Plain HTML + vanilla JS (native ES modules) + CSS.
- **ES modules do not load from `file://`**, so serve the folder: `python3 -m http.server`, then open <http://localhost:8000/>.
- Deployed with GitHub Pages at <https://greeky.org/colour-dots/> (the `github.io` address redirects there). **Pushing to `main` publishes.** Jekyll is disabled (`.nojekyll`).
- `og-image.png` (the link-preview image) is drawn by `tools/og-image.html` with the site's own renderer: serve the repo root, open `/tools/og-image.html` in a 1200×630 window and screenshot it. Update that page if `drawField`'s signature changes.

## Testing

There is no test suite yet. Changes have been checked in headless Chrome (Playwright with the system Chrome), and these are the checks worth repeating:

- **No errors** in the console on desktop (1200 px) and phone (390 px) widths, and the page is no wider than the screen (`document.documentElement.scrollWidth`) at 320, 390, 768 and 1200 px.
- **Canvas matches the maths.** For each section, the average colour of the canvas (centre crop) agrees with `fieldAverage` from `coverage.js`. In "Mix colours: like real light", compare the *linear-light* mean of the on-screen pixels with the swatch (average a crop of a whole number of lattice periods, or the crop's edges bias the mean by several levels at 100%), at every Step back level and with Squint on: they agree to within 1–2 levels of 255. In "like the browser", compare the plain (sRGB) mean. Read the backing store with `getImageData` or `toDataURL`, and the screen with a screenshot; they differ if the canvas is resampled on display.
- **Links round-trip**: a playground link opened in a fresh tab gives the identical canvas, and bad links (`n=9`, junk colours, huge numbers) are ignored or clamped without errors.
- **Refreshing** in any section, several times and after using the playground, returns to the same place.
- **Readout values** after Reset, after changing the colour count, and when the canvas is scrolled off-screen (the readout must still update).
- Browsers pause `requestAnimationFrame` in background tabs, so a test page opened behind another one will look like it stopped drawing.

## Architecture

- `index.html`: the page. Each demo is a `<section class="demo" data-section="name">` whose prose lives in the HTML; JS appends the canvas, controls and readout. Meta description, canonical URL, Open Graph / Twitter tags and the GoatCounter page-view script (`greeky.goatcounter.com`, as on the other greeky.org sites) are in `<head>`. A footer links back to greeky.org.
- `style.css`: layout, light and dark themes (`prefers-color-scheme`), and colour variables: `--accent` (sliders, checkboxes, focus rings), `--link` (red for text), `--control-border` (outlines of controls), `--line` (decorative dividers only).
- `js/main.js`: `SECTIONS`, the config for every section (starting state, which controls it shows, presets), the playground config, and link handling (`#playground?…`, Open in playground, Copy link, keeping the address bar in step).
- `js/hero.js`: the header background. A copy of the playground's starting state, drawn with `drawField` (browser mixing, for speed) while its grid angle, dot sizes and spacing follow slow sine waves; 30 fps, only while on screen, one still frame for `prefers-reduced-motion`.
- `js/drift.js`: the slow sine waves (periods) shared by the hero and the Animate! buttons.
- `js/section.js`: `DotSection`. Holds the state, builds controls from config (rebuilding them when the playground's colour count or layout changes), the readout, Reset, `loadState`, the Animate! button (drifts the section's own sliders; any control input, Reset or `loadState` stops it), and the draw loop (redraws on the next frame; the canvas only while visible, the readout always). State shape is documented at the top of the file.
- `js/lattice.js`: `latticeCell(type, spacing, colours, arrangement)` returns one rectangular period `{ w, h, dots: [[x, y, layer]…], maxR }` of a square or hexagonal lattice, with colours either interleaved (taking turns on one grid) or overlaid (one whole grid each).
- `js/renderer.js`: `drawField` draws each layer as one repeated tile (a canvas pattern that can be rotated), composited onto the background with the blend mode and the layer's opacity. In real-light mode, layers that share a grid are drawn as one tile at up to 8× and shrunk in linear light; the factor shrinks as dots grow (`SUPER_SPAN`), so big dots cost little. Dots too small to draw fade into the field's average colour.
- `js/coverage.js`: the maths. `cellCoverage` samples one period and returns the area of every combination of layers (`regions`, a bitmask per layer); `independentCoverage` estimates combinations for layers at different angles (the Demichel equations); `regionColours` gives each region's colour for paint over / add light / multiply ink with opacity; `fieldAverage` averages in linear light (the swatch) or sRGB (the browser's shortcut); `lightness` is CIE L*.
- `js/controls.js`: builders for sliders, colour pickers, a row of colour pickers, menus (with option tooltips), toggles and headings. Each binds to one key of an object (the section state or a layer).
- `js/share.js`: `encode`/`decode` for playground links. The format is documented at the top of the file. Links come from anywhere, so `decode` validates and clamps every value.
- `js/address.js`: keeps the playground's settings in the address bar while it's on screen, and returns the reader to the same place after a refresh. **The same file is used by Helpful Noise and Sound, Squeezed**; keep the copies identical.
- `js/abbr-tips.js`: tapping an `<abbr title>` on a touch screen shows its explanation in a pop-up. **The same file is used by MisterZeus/Oggrok** (`assets/js/ui/abbr-tips.js`, its D59); keep the two copies identical apart from the first comment line.

## Conventions

- **Content-Security-Policy**: `index.html` has a strict CSP meta tag. Scripts and styles come only from this site (plus GoatCounter), so don't use `style` attributes in HTML strings: set styles through the CSSOM. Add any new external resource to it. `js/csp-report.js` posts violations to report-uri.com, with its settings in the `#csp-report-uri` block. It is a copy of the one on greeky.org and in Oggrok: keep them in step.
- **Movement**: anything that moves on its own needs a visible way to stop it, and stays still under `prefers-reduced-motion`.
- **Adding a section**: write its `<section>` and prose in `index.html`, add a matching entry to `SECTIONS` in `js/main.js`, and describe it in PLAN.md's page structure. Keep the playground able to reproduce it (Open in playground).
- **Colour accuracy is the point of the page.** The swatch is the ground truth: the linear-light average of what's drawn. Any change to drawing, blending or blur must keep the canvas matching it (see Testing). Don't let the browser resample or blend canvas pixels: canvases use `image-rendering: pixelated`, and Squint in real-light mode is an SVG blur with `color-interpolation-filters="linearRGB"` (CSS `blur()` works on sRGB numbers). PLAN.md section 7 lists what is and isn't gamma-correct.
- **Explain technical terms** in the page with `<abbr title="…">` where they're introduced, in plain words; units and symbols in controls (`px`, `≈`) too. Menu options can't hold markup, so give them a `title` instead.
- **Accessibility**: text keeps 4.5:1 contrast and controls 3:1 in both themes (the values are noted beside the colour variables), every control has a label and a visible focus ring, and the canvas has an `aria-label`.
- **Phones first**: check every change at 390 px wide. Grid columns use `minmax(0, …)` so long menu labels can't widen the page.
- **Writing**: British spelling ("colour", "grey"), plain language, short sentences. Hints for things to try go in `<p class="hint">`.
- **Docs**: when a milestone or notable change lands, update README.md (status and code map) and PLAN.md (status line, milestone table, decisions).
