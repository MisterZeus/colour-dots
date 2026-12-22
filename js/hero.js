// The header's background: a copy of the playground's starting setup (three
// colours taking turns on one square grid, painted over white) drawn with the
// same renderer, with a few of its "sliders" drifting slowly on their own.
//
// Each setting follows a slow sine wave around the playground's value, with
// periods that don't line up (js/drift.js), so the picture never quite repeats:
//   - Grid angle turns back and forth by up to ±12°.
//   - Each colour's size breathes between about 4.5 and 9.5.
//   - Grid spacing drifts between 16 and 20.
// Readers who ask for reduced motion get one still frame; everyone else gets a
// Pause button, because the movement never ends on its own (WCAG 2.2.2).
//
// It draws in the "like the browser" mode: the dots are tens of device pixels
// across, so the real-light renderer's edge correction makes no visible
// difference here, and skipping it keeps each frame cheap.

import { drawField } from "./renderer.js";
import { latticeCell, layerOnly } from "./lattice.js";
import { cellCoverage, regionColours, fieldAverage } from "./coverage.js";
import { wave, ANGLE_PERIOD, SPACING_PERIOD, RADIUS_PERIODS } from "./drift.js";

// Copied from the playground's config in main.js (its first three colours).
const BASE = {
  spacing: 18,
  lattice: "square",
  arrangement: "interleaved",
  blend: "source-over",
  zoom: 1,
  layers: [
    { colour: "#e63946", radius: 7 },
    { colour: "#1d4ed8", radius: 7 },
    { colour: "#ffd400", radius: 7 },
  ],
};

const FPS = 30;  // slow motion doesn't need more, and it halves the work


/** The setup at time t (seconds). */
function stateAt(t, background) {
  const spacing = BASE.spacing + wave(t, SPACING_PERIOD) * 2;
  const angle = wave(t, ANGLE_PERIOD) * 12;
  return {
    ...BASE,
    background,
    spacing,
    layers: BASE.layers.map((l, i) => ({
      ...l,
      angle,
      alpha: 1,
      // Scale with spacing so the gaps keep their proportions.
      radius: (l.radius + wave(t, RADIUS_PERIODS[i], i * 2.1) * 2.5) * (spacing / BASE.spacing),
    })),
  };
}

export function initHero(hero) {
  if (!hero) return;
  const canvas = document.createElement("canvas");
  canvas.className = "hero-dots";
  canvas.setAttribute("aria-hidden", "true");
  hero.prepend(canvas);
  const ctx = canvas.getContext("2d");

  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const dark = matchMedia("(prefers-color-scheme: dark)");
  const start = performance.now();
  let dpr = 1, visible = true, frame = 0, last = -Infinity;
  let paused = false, pausedAt = 0, pausedFor = 0;

  const button = document.createElement("button");
  button.type = "button";
  button.className = "hero-pause";
  hero.append(button);
  const label = () => {
    button.textContent = paused ? "Play" : "Pause";
    button.setAttribute("aria-label", paused ? "Play background animation" : "Pause background animation");
    button.hidden = still.matches;
  };
  button.addEventListener("click", () => {
    paused = !paused;
    // Leave the paused time out of the clock, so playing carries on where it stopped.
    if (paused) pausedAt = performance.now();
    else pausedFor += performance.now() - pausedAt;
    label();
    restart();
  });

  function draw(now) {
    // A still frame is taken from a moment where the sizes are varied.
    const t = still.matches ? 8 : ((paused ? pausedAt : now) - start - pausedFor) / 1000;
    const bg = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() || "#ffffff";
    const st = stateAt(t, bg);
    const cell = latticeCell(st.lattice, st.spacing, st.layers.length, st.arrangement);
    const radii = st.layers.map(l => Math.min(l.radius, cell.maxR));
    st.layers.forEach((l, i) => (l.radius = radii[i]));
    const cov = cellCoverage(cell, radii, 60);
    const cols = regionColours(st.layers.map(l => l.colour), bg, st.blend, cov.regions.length);
    const first = cell.dots.find(d => d[2] === 0);
    drawField(ctx, canvas.width, canvas.height, dpr,
      st.layers.map((_, l) => layerOnly(cell, l)), [first[0], first[1]], st,
      fieldAverage(cov.regions, cols, false));
  }

  function tick(now) {
    frame = 0;
    if (!visible || paused || still.matches) return;
    if (now - last >= 1000 / FPS - 2) {
      last = now;
      draw(now);
    }
    frame = requestAnimationFrame(tick);
  }

  function restart() {
    cancelAnimationFrame(frame);
    frame = 0;
    draw(performance.now());
    if (visible && !paused && !still.matches) frame = requestAnimationFrame(tick);
  }

  function resize() {
    dpr = window.devicePixelRatio || 1;
    const r = hero.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
    restart();
  }

  new ResizeObserver(resize).observe(hero);
  // Stop animating once the header has scrolled away.
  new IntersectionObserver(([e]) => {
    const was = visible;
    visible = e.isIntersecting;
    if (visible && !was) restart();
  }).observe(hero);
  label();
  still.addEventListener("change", () => { label(); restart(); });
  dark.addEventListener("change", restart);
}
