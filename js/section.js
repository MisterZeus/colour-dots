// A DotSection = state + canvas + controls + readout, built from config.
//
// State shape:
//   { background, spacing, zoom, blur, blend, preset, count, gridAngle,
//     lattice: "square" | "hex", arrangement: "interleaved" | "overlaid",
//     layers: [{ name, colour, radius, angle, alpha }, ...] }
// Layers are drawn in order with the blend mode: "source-over" (later layers
// paint over earlier ones), "lighter" (add light) or "multiply" (ink).
// interleaved: colours take turns on one lattice. overlaid: each colour has
// the whole lattice and can be rotated on its own (angle, in degrees).
//
// The layers shown are the first `count` of a pool. Ordinary sections have a
// fixed pool; the playground has a pool of four and lets you pick how many,
// rebuilding its controls when the count or arrangement changes.

import * as ui from "./controls.js";
import { drawField } from "./renderer.js";
import { latticeCell, layerOnly } from "./lattice.js";
import { wave, ANGLE_PERIOD, SPACING_PERIOD, RADIUS_PERIODS, ALPHA_PERIOD } from "./drift.js";
import { cellCoverage, independentCoverage, regionColours, fieldAverage, lightness } from "./coverage.js";

// Zoom slider runs on a log scale: position 0 → 100%, position 100 → ~2%.
const ZOOM_DECADES = 1.7;
const zoomToSlider = z => (-Math.log10(z) / ZOOM_DECADES) * 100;
const sliderToZoom = v => 10 ** (-(v / 100) * ZOOM_DECADES);
// Animate! runs the shared drift waves (js/drift.js) this many times faster
// than the header, so a section's changes are easy to follow.
const ANIMATE_SPEED = 2;
const degrees = v => `${v.toFixed(1)}°`;

/** Controls that act on the whole section. */
const SECTION_CONTROLS = {
  spacing: { kind: "range", key: "spacing", label: "Grid spacing", min: 6, max: 60 },
  zoom: {
    kind: "range", key: "zoom", label: "Step back", min: 0, max: 100, step: 0.5,
    toSlider: zoomToSlider, fromSlider: sliderToZoom,
    format: z => `${Math.round(z * 100)}%`,
  },
  background: { kind: "colour", key: "background", label: "Background" },
  blur: { kind: "toggle", key: "blur", label: "Squint (blur)" },
  mixing: {
    kind: "select", key: "mixing", label: "Mix colours",
    options: [["light", "Like real light"], ["browser", "Like the browser"]],
  },
  colours: { kind: "colours", label: "Colours" },
  blend: {
    kind: "select", key: "blend", label: "Overlaps",
    options: [["source-over", "Paint over"], ["lighter", "Add light"], ["multiply", "Multiply ink"]],
  },
  lattice: {
    kind: "select", key: "lattice", label: "Grid",
    options: [["square", "Square"], ["hex", "Hexagonal"]],
  },
  count: {
    kind: "select", key: "count", label: "Colours",
    options: [["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"]],
  },
  arrangement: {
    kind: "select", key: "arrangement", label: "Layout",
    options: [["interleaved", "Take turns on one grid"], ["overlaid", "Stacked, one grid each"]],
  },
  gridAngle: {
    kind: "range", key: "gridAngle", label: "Grid angle",
    min: 0, max: 90, step: 0.5, format: degrees,
  },
};

/** Controls that act on one layer, written "radius:0", "colour:1" in config. */
const LAYER_CONTROLS = {
  radius: name => ({ kind: "range", key: "radius", label: name ? `${name} size` : "Dot size", min: 0, max: 17, step: 0.1 }),
  colour: name => ({ kind: "colour", key: "colour", label: name ? `${name} colour` : "Dot colour" }),
  alpha: name => ({
    kind: "range", key: "alpha", label: name ? `${name} opacity` : "Opacity",
    min: 0, max: 1, step: 0.01, format: v => `${Math.round(v * 100)}%`,
  }),
  angle: name => ({
    kind: "range", key: "angle", label: name ? `${name} angle` : "Angle",
    min: 0, max: 90, step: 0.5, format: degrees,
  }),
  heading: name => ({ kind: "heading", label: name }),
};

const DEFAULT_STATE = {
  background: "#ffffff",
  spacing: 24,
  zoom: 1,
  blur: false,
  lattice: "square",
  arrangement: "interleaved",
  blend: "source-over",
  preset: "0",
  mixing: "light",
  layers: [{ name: "", colour: "#e63946", radius: 7 }],
};

// Each section gets its own SVG blur filter for "Squint" in real-light mode.
let filterCount = 0;

// Section-wide settings copied when loading a state from elsewhere.
const SCALARS = ["background", "spacing", "zoom", "blur", "mixing", "lattice", "arrangement", "blend", "preset"];

const normaliseLayer = (l, i) => {
  l.name ??= `Colour ${i + 1}`;
  l.colour ??= "#888888";
  l.radius ??= 5;
  l.angle ??= 0;
  l.alpha ??= 1;
  return l;
};

export class DotSection {
  /**
   * @param {HTMLElement} root  the <section>; its .text stays as written
   * @param {object} config
   *   state      starting state (see top of file)
   *   pool       optional: all layers on offer (playground); state.layers is
   *              then ignored and the first state.count of the pool are used
   *   controls   list of control names, or a function of the state
   *   shortLayerLabels  per-layer labels without the colour's name
   *   presets, presetLabel  angle presets for a "presets" menu
   *   openInPlayground  optional callback(state): adds an "Open in playground" button
   *   share      true: adds a "Copy link" row and reports changes via onChange
   *   onChange   optional callback(section) after any user change
   *   label      canvas description for screen readers
   */
  constructor(root, config) {
    this.root = root;
    root.dotSection = this;  // handy for debugging and tests
    this.config = config;
    const st = structuredClone({ ...DEFAULT_STATE, ...config.state });
    this.pool = (config.pool ? structuredClone(config.pool) : st.layers).map(normaliseLayer);
    const n = config.pool ? +(st.count ?? 1) : this.pool.length;
    st.count = String(n);
    st.layers = this.pool.slice(0, n);
    st.gridAngle ??= st.layers[0].angle;
    this.state = st;
    this.presets = config.presets ?? [];
    if (this.presets.length) this.applyPreset(false);
    this.initial = this.snapshot();
    this.visible = false;
    this.dirty = true;

    const stage = document.createElement("div");
    stage.className = "stage";
    stage.innerHTML = `
      <div class="canvas-wrap"><canvas role="img"></canvas></div>
      <div class="canvas-actions"><button type="button" class="animate">Animate!</button></div>
      <div class="controls"></div>
      <div class="readout">
        <div class="swatch-wrap">
          <div class="swatch" title="Predicted colour seen from a distance"></div>
          <span>seen from afar</span>
        </div>
        <dl></dl>
        <div class="actions"><button type="button" class="reset">Reset</button></div>
      </div>`;
    root.append(stage);

    this.wrap = stage.querySelector(".canvas-wrap");
    this.canvas = stage.querySelector("canvas");
    this.canvas.setAttribute("aria-label", config.label ?? "Grid of coloured dots");
    this.ctx = this.canvas.getContext("2d");
    this.swatch = stage.querySelector(".swatch");
    this.dl = stage.querySelector("dl");
    this.buildSquintFilter(stage);
    this.controlsEl = stage.querySelector(".controls");

    this.animateButton = stage.querySelector(".animate");
    this.animateButton.addEventListener("click", () =>
      (this.animating ? this.stopAnimation() : this.startAnimation()));

    const actions = stage.querySelector(".actions");
    actions.querySelector(".reset").addEventListener("click", () => {
      this.stopAnimation();
      this.reset();
      this.changed();
    });
    if (config.openInPlayground) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = "Open in playground";
      b.addEventListener("click", () => config.openInPlayground(structuredClone(this.state)));
      actions.append(b);
    }
    if (config.share) this.buildShareRow(stage);

    this.rebuild();
    this.updateCell();
    new ResizeObserver(() => this.resize()).observe(this.canvas);
    new IntersectionObserver(([e]) => {
      this.visible = e.isIntersecting;
      if (this.visible && this.dirty) this.schedule();
    }, { rootMargin: "200px" }).observe(this.canvas);
  }

  // --- building the UI ------------------------------------------------------

  controlSpecs() {
    const c = this.config.controls;
    return typeof c === "function" ? c(this.state) : c;
  }

  rebuild() {
    this.buildControls();
    this.buildReadout();
  }

  // Controls bind to an object (the section state or one layer) and a key.
  buildControls() {
    const el = this.controlsEl;
    el.replaceChildren();
    const onInput = key => this.onInput(key);
    this.controls = [];
    this.radiusControls = [];
    for (const spec of this.controlSpecs()) {
      const [name, idx] = spec.split(":");
      if (idx !== undefined) {
        const layer = this.state.layers[+idx];
        const label = name === "heading" || !this.config.shortLayerLabels ? layer.name : "";
        const d = LAYER_CONTROLS[name](label);
        const c = ui[d.kind](el, layer, d, onInput);
        this.controls.push(c);
        if (name === "radius") this.radiusControls.push([layer, c]);
      } else if (name === "presets") {
        const d = {
          kind: "select", key: "preset", label: this.config.presetLabel ?? "Preset",
          options: this.presets.map((p, i) => [String(i), p.label, p.title]),
        };
        this.controls.push(ui.select(el, this.state, d, onInput));
      } else {
        const d = SECTION_CONTROLS[name];
        this.controls.push(ui[d.kind](el, this.state, d, onInput));
      }
    }
  }

  buildReadout() {
    const dl = this.dl;
    const multi = this.state.layers.length > 1;
    // Multi-colour labels say "shows" (top colour wins) or "covers" (colours
    // blend), set in draw() because the blend mode can change.
    const rows = this.state.layers.map((l, i) => {
      const label = multi
        ? `<i class="chip" data-chip="${i}"></i>${l.name} <span class="verb"></span>`
        : "Area covered";
      return `<dt>${label}</dt><dd data-cov="${i}"></dd>`;
    });
    if (multi) rows.push(`<dt>Gaps show</dt><dd data-out="gap"></dd>`);
    rows.push(`<dt>Dots overlapping?</dt><dd data-out="overlap"></dd>`);
    rows.push(`<dt><abbr title="How light the colour seen from afar looks: 0 is black, 100 is white, in steps that look even to the eye (CIE L*, from the International Commission on Illumination)">Lightness</abbr></dt><dd data-out="lightness"></dd>`);
    dl.innerHTML = rows.join("");
    this.covEls = [...dl.querySelectorAll("[data-cov]")];
    this.chipEls = [...dl.querySelectorAll("[data-chip]")];
    this.verbEls = [...dl.querySelectorAll(".verb")];
    this.out = Object.fromEntries([...dl.querySelectorAll("[data-out]")].map(e => [e.dataset.out, e]));
  }

  // "Squint" in real-light mode: an SVG Gaussian blur. SVG filters work in
  // linear light by default (color-interpolation-filters: linearRGB), so the
  // dots melt into the colour the eye really sees. CSS blur() works on the
  // encoded sRGB numbers instead and comes out too dark.
  buildSquintFilter(stage) {
    const id = `squint-${++filterCount}`;
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.setAttribute("aria-hidden", "true");
    svg.style.position = "absolute";
    svg.innerHTML = `<filter id="${id}" x="-5%" y="-5%" width="110%" height="110%"
      color-interpolation-filters="linearRGB"><feGaussianBlur stdDeviation="1"/></filter>`;
    stage.append(svg);
    this.squintId = id;
    this.squintBlur = svg.querySelector("feGaussianBlur");
  }

  buildShareRow(stage) {
    const row = document.createElement("div");
    row.className = "share";
    row.innerHTML = `
      <button type="button">Copy link</button>
      <input type="text" readonly aria-label="Link to this setup">
      <span class="share-status" role="status"></span>`;
    stage.append(row);
    this.shareInput = row.querySelector("input");
    const status = row.querySelector(".share-status");
    row.querySelector("button").addEventListener("click", async () => {
      const url = this.shareInput.value;
      try {
        await navigator.clipboard.writeText(url);
        status.textContent = "Copied!";
      } catch {
        // Clipboard can be blocked; leave the link selected to copy by hand.
        this.shareInput.select();
        status.textContent = "Select and copy the link";
      }
      setTimeout(() => (status.textContent = ""), 2500);
    });
    this.shareInput.addEventListener("focus", () => this.shareInput.select());
  }

  // --- reacting to input ------------------------------------------------------

  onInput(key) {
    // Moving a control by hand takes over from the animation.
    this.stopAnimation();
    const s = this.state;
    if (key === "count") {
      s.layers = this.pool.slice(0, +s.count);
      if (s.arrangement === "interleaved") this.setAllAngles(s.gridAngle);
      this.rebuild();
      this.updateCell();
    } else if (key === "arrangement") {
      if (s.arrangement === "interleaved") this.setAllAngles(s.gridAngle);
      this.rebuild();
      this.updateCell();
    } else if (key === "gridAngle") {
      this.setAllAngles(s.gridAngle);
      this.schedule();
    } else if (key === "spacing" || key === "lattice") {
      this.updateCell();
    } else if (key === "preset") {
      this.applyPreset(true);
    } else {
      this.schedule();
    }
    this.changed();
  }

  changed() {
    this.config.onChange?.(this);
  }

  // Interleaved colours share one grid, so they turn together.
  setAllAngles(a) {
    for (const l of this.state.layers) l.angle = a;
  }

  // A preset sets each layer's angle, e.g. printing's standard screen angles.
  applyPreset(redraw) {
    const p = this.presets[+this.state.preset];
    if (!p) return;
    p.angles.forEach((a, i) => (this.state.layers[i].angle = a));
    if (redraw) {
      for (const c of this.controls) c.sync();
      this.schedule();
    }
  }

  // Rebuild lattice geometry and clamp dot sizes to the largest useful radius
  // (the point where the dots cover everything).
  updateCell() {
    const s = this.state;
    this.cell = latticeCell(s.lattice, s.spacing, s.layers.length, s.arrangement);
    this.layerCells = s.layers.map((_, l) => layerOnly(this.cell, l));
    const first = this.cell.dots.find(d => d[2] === 0);
    this.anchor = [first[0], first[1]];
    const maxR = this.cell.maxR;
    for (const [layer, c] of this.radiusControls) {
      c.setMax(maxR);
      if (layer.radius > maxR) layer.radius = maxR;
      c.sync();
    }
    this.schedule();
  }

  // --- whole-state changes ----------------------------------------------------

  snapshot() {
    return structuredClone({ ...this.state, layers: this.pool });
  }

  /**
   * Load settings from another section's state, a shared link (a partial
   * state from share.decode) or a snapshot. Only fields present are changed.
   * Layers are copied into the pool, so a shared link with 2 colours keeps
   * colours 3 and 4 as they were.
   */
  loadState(src) {
    this.stopAnimation();
    const s = this.state;
    for (const k of SCALARS) if (src[k] !== undefined) s[k] = src[k];
    const incoming = src.layers ?? [];
    incoming.slice(0, this.pool.length).forEach((l, i) => {
      Object.assign(this.pool[i], l);
      if (l.name === undefined) this.pool[i].name = `Colour ${i + 1}`;
      normaliseLayer(this.pool[i], i);
    });
    const n = Math.min(this.pool.length, Math.max(1, +(src.count ?? incoming.length ?? s.layers.length)));
    s.count = String(n);
    s.layers = this.pool.slice(0, n);
    s.gridAngle = s.layers[0].angle;
    if (s.arrangement === "interleaved") this.setAllAngles(s.gridAngle);
    this.rebuild();
    this.updateCell();
  }

  reset() {
    this.loadState(structuredClone(this.initial));
  }

  // --- Animate! -----------------------------------------------------------------
  //
  // Drifts this section's own sliders slowly round the values they had when
  // the button was pressed: dot sizes, grid spacing, grid or layer angles and
  // opacities, whichever the section shows. Other settings stay put. Movement
  // eases in over the first couple of seconds, so nothing jumps; touching a
  // control, Reset or loading a link stops it where it is.

  startAnimation() {
    const s = this.state;
    this.animKeys = new Set(this.controlSpecs());
    this.animBase = { spacing: s.spacing, gridAngle: s.gridAngle, layers: s.layers.map(l => ({ ...l })) };
    this.animating = true;
    this.animStart = performance.now();
    this.animLast = -Infinity;
    this.animateButton.textContent = "Stop";
    this.animFrame = requestAnimationFrame(now => this.animate(now));
  }

  stopAnimation() {
    if (!this.animating) return;
    this.animating = false;
    cancelAnimationFrame(this.animFrame);
    this.animateButton.textContent = "Animate!";
    this.changed();  // e.g. the playground's link catches up
  }

  animate(now) {
    if (!this.animating) return;
    this.animFrame = requestAnimationFrame(n => this.animate(n));
    // 30 fps is plenty for slow drift; skip the work while off screen.
    if (!this.visible || now - this.animLast < 1000 / 30 - 2) return;
    this.animLast = now;
    const secs = (now - this.animStart) / 1000;
    const t = secs * ANIMATE_SPEED;  // wave time: sections drift faster than the header
    const u = Math.min(1, secs / 2.5);
    const ease = u * u * (3 - 2 * u);
    const s = this.state, b = this.animBase, k = this.animKeys;
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

    let spacingScale = 1;
    if (k.has("spacing")) {
      s.spacing = clamp(b.spacing * (1 + 0.11 * ease * wave(t, SPACING_PERIOD)), 6, 60);
      spacingScale = s.spacing / b.spacing;
    }
    if (k.has("gridAngle")) {
      s.gridAngle = clamp(b.gridAngle + 12 * ease * wave(t, ANGLE_PERIOD), 0, 90);
      this.setAllAngles(s.gridAngle);
    }
    // Largest useful size, for the spacing this frame will have.
    const maxR = this.cell.maxR * spacingScale;
    s.layers.forEach((l, i) => {
      const bl = b.layers[i];
      if (!bl) return;
      if (k.has(`radius:${i}`)) {
        // Sizes follow the spacing too, so the gaps keep their proportions.
        const p = RADIUS_PERIODS[i % RADIUS_PERIODS.length];
        l.radius = clamp(bl.radius * spacingScale * (1 + 0.35 * ease * wave(t, p, i * 2.1)), 0, maxR);
      }
      if (k.has(`angle:${i}`)) l.angle = clamp(bl.angle + 5 * ease * wave(t, ANGLE_PERIOD / 2, i * 1.3), 0, 90);
      if (k.has(`alpha:${i}`)) l.alpha = clamp(bl.alpha + 0.25 * ease * wave(t, ALPHA_PERIOD, i * 1.7), 0, 1);
    });

    for (const c of this.controls) c.sync();
    if (k.has("spacing")) this.updateCell();  // also clamps sizes and redraws
    else this.schedule();
  }

  // --- drawing ------------------------------------------------------------------

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const r = this.canvas.getBoundingClientRect();
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(r.width * dpr));
    this.canvas.height = Math.max(1, Math.round(r.height * dpr));
    this.schedule();
  }

  // Redraw on the next frame. The readout and swatch always update; the
  // canvas only when it's on screen (it catches up when scrolled back).
  schedule() {
    this.dirty = true;
    if (this.pending) return;
    this.pending = true;
    requestAnimationFrame(() => {
      this.pending = false;
      this.draw();
    });
  }

  // Exact coverage when the layers are locked together (same angle), else
  // treat them as independent (see independentCoverage).
  coverage() {
    const s = this.state;
    const radii = s.layers.map(l => l.radius);
    const a0 = s.layers[0].angle;
    if (s.layers.every(l => l.angle === a0)) return cellCoverage(this.cell, radii);
    const own = s.layers.map((_, l) =>
      cellCoverage(this.layerCells[l], radii.map((r, k) => (k === l ? r : 0))));
    return independentCoverage(own.map((c, l) => c.covers[l]), own.map(c => c.overlap));
  }

  draw() {
    const s = this.state;
    const cov = this.coverage();
    const cols = regionColours(s.layers.map(l => l.colour), s.background, s.blend,
      cov.regions.length, s.layers.map(l => l.alpha));
    // What the eye really sees from afar (linear light), and the browser's
    // shortcut (averaging the encoded sRGB numbers, darker).
    const real = fieldAverage(cov.regions, cols, true);
    const browser = fieldAverage(cov.regions, cols, false);
    const lightMode = s.mixing !== "browser";
    if (this.visible) {
      this.dirty = false;
      // Once dots are too small to draw, the canvas fills with the average.
      drawField(this.ctx, this.canvas.width, this.canvas.height, this.dpr || 1,
        this.layerCells, this.anchor, s, lightMode ? real : browser,
        { linear: lightMode, cell: this.cell });
      // "Squint": blur by about one on-screen dot spacing so the dots melt.
      const blurPx = s.blur ? Math.max(1, s.spacing * s.zoom * 0.6) : 0;
      if (!blurPx) this.canvas.style.filter = "";
      else if (lightMode) {
        this.squintBlur.setAttribute("stdDeviation", blurPx.toFixed(1));
        this.canvas.style.filter = `url(#${this.squintId})`;
      } else {
        this.canvas.style.filter = `blur(${blurPx.toFixed(1)}px)`;
      }
      this.wrap.style.background = s.background;
    }

    // Rotated layers: coverage per layer is exact, combinations are estimates.
    const approx = `<abbr title="About: the colours' grids are at different angles, so this is an estimate">≈</abbr> `;
    const pct = f => `${cov.approximate ? approx : ""}${(f * 100).toFixed(1)}%`;
    // "shows" only when opaque paint means the top colour hides the rest.
    const painted = s.blend === "source-over" && s.layers.every(l => l.alpha >= 1);
    (painted ? cov.shows : cov.covers).forEach((f, i) => (this.covEls[i].innerHTML = pct(f)));
    this.verbEls.forEach(e => (e.textContent = painted ? "shows" : "covers"));
    this.chipEls.forEach((e, i) => (e.style.background = s.layers[i].colour));
    if (this.out.gap) this.out.gap.innerHTML = pct(cov.gap);
    this.out.overlap.innerHTML = cov.overlap > 0.0005 ? `yes, ${pct(cov.overlap)}` : "no";
    this.swatch.style.background = real;
    this.out.lightness.textContent = `${Math.round(lightness(real))} of 100`;
  }
}
