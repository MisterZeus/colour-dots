import { squareLattice } from "./lattice.js";
import { squareCoverage, opticalMix } from "./coverage.js";

const section = document.getElementById("s1-one-colour");
const canvas = section.querySelector("canvas");
const ctx = canvas.getContext("2d");
const controlsEl = section.querySelector(".controls");
const swatch = section.querySelector(".swatch");
const coverageEl = section.querySelector(".coverage");
const touchingEl = section.querySelector(".touching");

const state = {
  colour: "#e63946",
  background: "#ffffff",
  spacing: 24,   // CSS px between dot centres
  radius: 7,     // CSS px
};

let cssW = 0, cssH = 0;
let pending = false;

// --- controls ---------------------------------------------------------------

function addRange({ key, label, min, max, step = 1, unit = "px" }) {
  const id = `one-${key}`;
  const row = document.createElement("div");
  row.className = "control";
  row.innerHTML = `
    <label for="${id}">${label}</label>
    <input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${state[key]}">
    <output for="${id}"></output>`;
  const input = row.querySelector("input");
  const out = row.querySelector("output");
  const show = () => (out.textContent = `${(+input.value).toFixed(step < 1 ? 1 : 0)} ${unit}`);
  input.addEventListener("input", () => {
    state[key] = +input.value;
    show();
    onChange(key);
  });
  show();
  controlsEl.append(row);
  return input;
}

function addColour({ key, label }) {
  const id = `one-${key}`;
  const row = document.createElement("div");
  row.className = "control";
  row.innerHTML = `<label for="${id}">${label}</label><input id="${id}" type="color" value="${state[key]}"><output></output>`;
  row.querySelector("input").addEventListener("input", e => {
    state[key] = e.target.value;
    schedule();
  });
  controlsEl.append(row);
}

const radiusInput = addRange({ key: "radius", label: "Dot size", min: 0, max: 17, step: 0.1 });
const spacingInput = addRange({ key: "spacing", label: "Grid spacing", min: 6, max: 60 });
addColour({ key: "colour", label: "Dot colour" });

// Radius can grow until the dots cover everything (r = spacing / √2).
function onChange(key) {
  if (key === "spacing") {
    const maxR = state.spacing / Math.SQRT2;
    radiusInput.max = maxR.toFixed(1);
    if (state.radius > maxR) {
      state.radius = maxR;
      radiusInput.value = maxR;
      radiusInput.dispatchEvent(new Event("input"));
      return;
    }
  }
  schedule();
}
onChange("spacing");

// --- rendering --------------------------------------------------------------

function resize() {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  cssW = rect.width;
  cssH = rect.height;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  schedule();
}

function draw() {
  const { colour, background, spacing, radius } = state;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, cssW, cssH);

  if (radius > 0) {
    const pts = squareLattice(cssW, cssH, spacing, radius);
    const path = new Path2D();
    for (let k = 0; k < pts.length; k += 2) {
      path.moveTo(pts[k] + radius, pts[k + 1]);
      path.arc(pts[k], pts[k + 1], radius, 0, Math.PI * 2);
    }
    ctx.fillStyle = colour;
    ctx.fill(path, "nonzero");
  }

  const cov = squareCoverage(radius, spacing);
  coverageEl.textContent = `${(cov * 100).toFixed(1)}%`;
  touchingEl.textContent = radius * 2 >= spacing ? "yes, overlapping" : "no";
  swatch.style.background = opticalMix(colour, background, cov);
}

function schedule() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => {
    pending = false;
    draw();
  });
}

new ResizeObserver(resize).observe(canvas);
window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener?.("change", resize);
