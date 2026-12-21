// A DotSection = state + canvas + controls + readout, built from config.
//
// State shape:
//   { background, spacing, zoom, blur, lattice: "square", blend,
//     layers: [{ name, colour, radius }, ...] }
// Layers are drawn in order with the blend mode: "source-over" (later layers
// paint over earlier ones), "lighter" (add light) or "multiply" (ink).

import * as ui from "./controls.js";
import { drawField } from "./renderer.js";
import { squareCell } from "./lattice.js";
import { cellCoverage, regionColours, fieldAverage } from "./coverage.js";

// Zoom slider runs on a log scale: position 0 → 100%, position 100 → ~2%.
const ZOOM_DECADES = 1.7;
const zoomToSlider = z => (-Math.log10(z) / ZOOM_DECADES) * 100;
const sliderToZoom = v => 10 ** (-(v / 100) * ZOOM_DECADES);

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
  colours: { kind: "colours", label: "Colours" },
  blend: {
    kind: "select", key: "blend", label: "Overlaps",
    options: [["source-over", "Paint over"], ["lighter", "Add light"], ["multiply", "Multiply ink"]],
  },
};

/** Controls that act on one layer, written "radius:0", "colour:1" in config. */
const LAYER_CONTROLS = {
  radius: name => ({ kind: "range", key: "radius", label: name ? `${name} size` : "Dot size", min: 0, max: 17, step: 0.1 }),
  colour: name => ({ kind: "colour", key: "colour", label: name ? `${name} colour` : "Dot colour" }),
};

const DEFAULT_STATE = {
  background: "#ffffff",
  spacing: 24,
  zoom: 1,
  blur: false,
  lattice: "square",
  blend: "source-over",
  layers: [{ name: "", colour: "#e63946", radius: 7 }],
};

export class DotSection {
  /**
   * @param {HTMLElement} root  the <section>; its .text stays as written
   * @param {{ state?: object, controls: string[], label?: string }} config
   */
  constructor(root, config) {
    this.root = root;
    this.state = structuredClone({ ...DEFAULT_STATE, ...config.state });
    this.initial = structuredClone(this.state);
    this.visible = false;
    this.dirty = true;

    const stage = document.createElement("div");
    stage.className = "stage";
    stage.innerHTML = `
      <div class="canvas-wrap"><canvas role="img"></canvas></div>
      <div class="controls"></div>
      <div class="readout">
        <div class="swatch-wrap">
          <div class="swatch" title="Predicted colour seen from a distance"></div>
          <span>seen from afar</span>
        </div>
        <dl></dl>
        <button type="button" class="reset">Reset</button>
      </div>`;
    root.append(stage);

    this.wrap = stage.querySelector(".canvas-wrap");
    this.canvas = stage.querySelector("canvas");
    this.canvas.setAttribute("aria-label", config.label ?? "Grid of coloured dots");
    this.ctx = this.canvas.getContext("2d");
    this.swatch = stage.querySelector(".swatch");
    this.buildReadout(stage.querySelector("dl"));

    // Controls bind to an object (the section state or one layer) and a key.
    const controlsEl = stage.querySelector(".controls");
    const onInput = key => this.onInput(key);
    this.controls = [];
    this.radiusControls = [];
    for (const spec of config.controls) {
      const [name, idx] = spec.split(":");
      if (idx !== undefined) {
        const layer = this.state.layers[+idx];
        const d = LAYER_CONTROLS[name](layer.name);
        const c = ui[d.kind](controlsEl, layer, d, onInput);
        this.controls.push(c);
        if (name === "radius") this.radiusControls.push([layer, c]);
      } else {
        const d = SECTION_CONTROLS[name];
        this.controls.push(ui[d.kind](controlsEl, this.state, d, onInput));
      }
    }

    stage.querySelector(".reset").addEventListener("click", () => this.reset());

    this.updateCell();
    new ResizeObserver(() => this.resize()).observe(this.canvas);
    new IntersectionObserver(([e]) => {
      this.visible = e.isIntersecting;
      if (this.visible && this.dirty) this.schedule();
    }, { rootMargin: "200px" }).observe(this.canvas);
  }

  buildReadout(dl) {
    const multi = this.state.layers.length > 1;
    // Multi-colour labels say "shows" (top colour wins) or "covers" (colours
    // blend), set in draw() because the blend mode can change.
    const rows = this.state.layers.map((l, i) => {
      const label = multi
        ? `<i class="chip" data-chip="${i}"></i>${l.name || `Colour ${i + 1}`} <span class="verb"></span>`
        : "Area covered";
      return `<dt>${label}</dt><dd data-cov="${i}"></dd>`;
    });
    if (multi) rows.push(`<dt>Gaps show</dt><dd data-out="gap"></dd>`);
    rows.push(`<dt>Dots overlapping?</dt><dd data-out="overlap"></dd>`);
    dl.innerHTML = rows.join("");
    this.covEls = [...dl.querySelectorAll("[data-cov]")];
    this.chipEls = [...dl.querySelectorAll("[data-chip]")];
    this.verbEls = [...dl.querySelectorAll(".verb")];
    this.out = Object.fromEntries([...dl.querySelectorAll("[data-out]")].map(e => [e.dataset.out, e]));
  }

  onInput(key) {
    if (key === "spacing") this.updateCell();
    else this.schedule();
  }

  // Rebuild lattice geometry and clamp dot sizes to the largest useful radius
  // (the point where the dots cover everything).
  updateCell() {
    const s = this.state;
    this.cell = squareCell(s.spacing, s.layers.length);
    const maxR = s.layers.length === 1 ? s.spacing / Math.SQRT2 : s.spacing;
    for (const [layer, c] of this.radiusControls) {
      c.setMax(maxR);
      if (layer.radius > maxR) layer.radius = maxR;
      c.sync();
    }
    this.schedule();
  }

  reset() {
    const fresh = structuredClone(this.initial);
    // Copy values into the existing objects: controls hold references to them.
    fresh.layers.forEach((l, i) => Object.assign(this.state.layers[i], l));
    delete fresh.layers;
    Object.assign(this.state, fresh);
    for (const c of this.controls) c.sync();
    this.updateCell();
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const r = this.canvas.getBoundingClientRect();
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(r.width * dpr));
    this.canvas.height = Math.max(1, Math.round(r.height * dpr));
    this.schedule();
  }

  schedule() {
    this.dirty = true;
    if (!this.visible || this.pending) return;
    this.pending = true;
    requestAnimationFrame(() => {
      this.pending = false;
      this.draw();
    });
  }

  draw() {
    this.dirty = false;
    const s = this.state;
    const cov = cellCoverage(this.cell, s.layers.map(l => l.radius));
    const cols = regionColours(s.layers.map(l => l.colour), s.background, s.blend, cov.regions.length);
    drawField(this.ctx, this.canvas.width, this.canvas.height, this.dpr || 1, this.cell, s,
      fieldAverage(cov.regions, cols, false));

    // "Squint": blur by about one on-screen dot spacing so the dots melt.
    const blurPx = s.blur ? Math.max(1, s.spacing * s.zoom * 0.6) : 0;
    this.canvas.style.filter = blurPx ? `blur(${blurPx.toFixed(1)}px)` : "";
    this.wrap.style.background = s.background;

    const pct = f => `${(f * 100).toFixed(1)}%`;
    const painted = s.blend === "source-over";
    (painted ? cov.shows : cov.covers).forEach((f, i) => (this.covEls[i].textContent = pct(f)));
    this.verbEls.forEach(e => (e.textContent = painted ? "shows" : "covers"));
    this.chipEls.forEach((e, i) => (e.style.background = s.layers[i].colour));
    if (this.out.gap) this.out.gap.textContent = pct(cov.gap);
    this.out.overlap.textContent = cov.overlap > 0.0005 ? `yes, ${pct(cov.overlap)}` : "no";
    this.swatch.style.background = fieldAverage(cov.regions, cols, true);
  }
}
