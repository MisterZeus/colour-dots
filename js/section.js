// A DotSection = state + canvas + controls + readout, built from config.

import * as ui from "./controls.js";
import { drawField } from "./renderer.js";
import { squareCoverage, opticalMix } from "./coverage.js";

// Zoom slider runs on a log scale: position 0 → 100%, position 100 → ~2%.
const ZOOM_DECADES = 1.7;
const zoomToSlider = z => (-Math.log10(z) / ZOOM_DECADES) * 100;
const sliderToZoom = v => 10 ** (-(v / 100) * ZOOM_DECADES);

/** Every control a section can show. A section's config picks a subset. */
const CONTROL_DEFS = {
  radius:  { kind: "range", key: "radius", label: "Dot size", min: 0, max: 17, step: 0.1 },
  spacing: { kind: "range", key: "spacing", label: "Grid spacing", min: 6, max: 60 },
  zoom:    {
    kind: "range", key: "zoom", label: "Step back", min: 0, max: 100, step: 0.5,
    toSlider: zoomToSlider, fromSlider: sliderToZoom,
    format: z => `${Math.round(z * 100)}%`,
  },
  colour:  { kind: "colour", key: "colour", label: "Dot colour" },
  background: { kind: "colour", key: "background", label: "Background" },
  blur:    { kind: "toggle", key: "blur", label: "Squint (blur)" },
};

const DEFAULT_STATE = {
  colour: "#e63946",
  background: "#ffffff",
  spacing: 24,
  radius: 7,
  zoom: 1,
  blur: false,
};

export class DotSection {
  /**
   * @param {HTMLElement} root  the <section>; its .text stays as written
   * @param {{ state?: object, controls: string[], label?: string }} config
   */
  constructor(root, config) {
    this.root = root;
    this.state = { ...DEFAULT_STATE, ...config.state };
    this.initial = { ...this.state };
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
        <dl>
          <dt>Area covered</dt><dd data-out="coverage"></dd>
          <dt>Dots touching?</dt><dd data-out="touching"></dd>
        </dl>
        <button type="button" class="reset">Reset</button>
      </div>`;
    root.append(stage);

    this.wrap = stage.querySelector(".canvas-wrap");
    this.canvas = stage.querySelector("canvas");
    this.canvas.setAttribute("aria-label", config.label ?? "Grid of coloured dots");
    this.ctx = this.canvas.getContext("2d");
    this.swatch = stage.querySelector(".swatch");
    this.out = Object.fromEntries([...stage.querySelectorAll("[data-out]")].map(e => [e.dataset.out, e]));

    const controlsEl = stage.querySelector(".controls");
    const onInput = key => this.onInput(key);
    this.controls = {};
    for (const name of config.controls) {
      const d = CONTROL_DEFS[name];
      this.controls[name] = ui[d.kind](controlsEl, this.state, d, onInput);
    }

    stage.querySelector(".reset").addEventListener("click", () => this.reset());

    this.clampRadius();
    new ResizeObserver(() => this.resize()).observe(this.canvas);
    new IntersectionObserver(([e]) => {
      this.visible = e.isIntersecting;
      if (this.visible && this.dirty) this.schedule();
    }, { rootMargin: "200px" }).observe(this.canvas);
  }

  onInput(key) {
    if (key === "spacing") this.clampRadius();
    this.schedule();
  }

  // Dots can grow until they cover everything: r = spacing / √2.
  clampRadius() {
    const maxR = this.state.spacing / Math.SQRT2;
    this.controls.radius?.setMax(maxR);
    if (this.state.radius > maxR) this.state.radius = maxR;
    this.controls.radius?.sync();
  }

  reset() {
    Object.assign(this.state, this.initial);
    this.clampRadius();
    for (const c of Object.values(this.controls)) c.sync();
    this.schedule();
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const r = this.canvas.getBoundingClientRect();
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(r.width * dpr));
    this.canvas.height = Math.max(1, Math.round(r.height * dpr));
    this.dirty = true;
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
    drawField(this.ctx, this.canvas.width, this.canvas.height, this.dpr || 1, s);

    // "Squint": blur by about one on-screen dot spacing so the dots melt.
    const blurPx = s.blur ? Math.max(1, s.spacing * s.zoom * 0.6) : 0;
    this.canvas.style.filter = blurPx ? `blur(${blurPx.toFixed(1)}px)` : "";
    this.wrap.style.background = s.background;

    const cov = squareCoverage(s.radius, s.spacing);
    this.out.coverage.textContent = `${(cov * 100).toFixed(1)}%`;
    this.out.touching.textContent =
      s.radius * 2 >= s.spacing ? "yes, overlapping" : "no";
    this.swatch.style.background = opticalMix(s.colour, s.background, cov);
  }
}
