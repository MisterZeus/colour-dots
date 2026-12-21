// A DotSection = state + canvas + controls + readout, built from config.
//
// State shape:
//   { background, spacing, zoom, blur, blend, preset,
//     lattice: "square" | "hex", arrangement: "interleaved" | "overlaid",
//     layers: [{ name, colour, radius, angle, alpha }, ...] }
// Layers are drawn in order with the blend mode: "source-over" (later layers
// paint over earlier ones), "lighter" (add light) or "multiply" (ink).
// interleaved: colours take turns on one lattice. overlaid: each colour has
// the whole lattice and can be rotated on its own (angle, in degrees).

import * as ui from "./controls.js";
import { drawField } from "./renderer.js";
import { latticeCell, layerOnly } from "./lattice.js";
import { cellCoverage, independentCoverage, regionColours, fieldAverage } from "./coverage.js";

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
  lattice: {
    kind: "select", key: "lattice", label: "Grid",
    options: [["square", "Square"], ["hex", "Hexagonal"]],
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
    min: 0, max: 90, step: 0.5, format: v => `${v.toFixed(1)}°`,
  }),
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
    for (const l of this.state.layers) {
      l.angle ??= 0;
      l.alpha ??= 1;
    }
    this.presets = config.presets ?? [];
    if (this.presets.length) this.applyPreset(false);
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
      } else if (name === "presets") {
        const d = {
          kind: "select", key: "preset", label: config.presetLabel ?? "Preset",
          options: this.presets.map((p, i) => [String(i), p.label]),
        };
        this.controls.push(ui.select(controlsEl, this.state, d, onInput));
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
    if (key === "spacing" || key === "lattice") this.updateCell();
    else if (key === "preset") this.applyPreset(true);
    else this.schedule();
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
    this.dirty = false;
    const s = this.state;
    const cov = this.coverage();
    const cols = regionColours(s.layers.map(l => l.colour), s.background, s.blend,
      cov.regions.length, s.layers.map(l => l.alpha));
    drawField(this.ctx, this.canvas.width, this.canvas.height, this.dpr || 1,
      this.layerCells, this.anchor, s, fieldAverage(cov.regions, cols, false));

    // "Squint": blur by about one on-screen dot spacing so the dots melt.
    const blurPx = s.blur ? Math.max(1, s.spacing * s.zoom * 0.6) : 0;
    this.canvas.style.filter = blurPx ? `blur(${blurPx.toFixed(1)}px)` : "";
    this.wrap.style.background = s.background;

    // Rotated layers: coverage per layer is exact, combinations are estimates.
    const pct = f => `${cov.approximate ? "≈ " : ""}${(f * 100).toFixed(1)}%`;
    // "shows" only when opaque paint means the top colour hides the rest.
    const painted = s.blend === "source-over" && s.layers.every(l => l.alpha >= 1);
    (painted ? cov.shows : cov.covers).forEach((f, i) => (this.covEls[i].textContent = pct(f)));
    this.verbEls.forEach(e => (e.textContent = painted ? "shows" : "covers"));
    this.chipEls.forEach((e, i) => (e.style.background = s.layers[i].colour));
    if (this.out.gap) this.out.gap.textContent = pct(cov.gap);
    this.out.overlap.textContent = cov.overlap > 0.0005 ? `yes, ${pct(cov.overlap)}` : "no";
    this.swatch.style.background = fieldAverage(cov.regions, cols, true);
  }
}
