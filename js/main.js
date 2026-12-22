import { DotSection } from "./section.js";
import { encode, decode } from "./share.js";
import { initAbbrTips } from "./abbr-tips.js";
import { initHero } from "./hero.js";

// One entry per <section data-section="…"> in index.html. The prose lives in
// the HTML; this config only says how each demo starts and which controls it
// shows. Per-layer controls are written "radius:0", "colour:1", etc.
const SECTIONS = {
  "one-colour": {
    label: "Square grid of coloured dots on white",
    state: {
      background: "#ffffff", spacing: 24,
      layers: [{ name: "", colour: "#e63946", radius: 7 }],
    },
    controls: ["radius:0", "spacing", "zoom", "blur", "mixing", "colour:0"],
  },
  "on-black": {
    label: "Square grid of coloured dots on black",
    state: {
      background: "#000000", spacing: 24,
      layers: [{ name: "", colour: "#e63946", radius: 7 }],
    },
    controls: ["radius:0", "spacing", "zoom", "blur", "mixing", "colour:0"],
  },
  "two-colours": {
    label: "Checkerboard grid of blue and yellow dots on white",
    state: {
      background: "#ffffff", spacing: 20,
      layers: [
        { name: "A", colour: "#1f4bd8", radius: 9.5 },
        { name: "B", colour: "#ffd400", radius: 9.5 },
      ],
    },
    controls: ["radius:0", "radius:1", "spacing", "zoom", "blur", "mixing", "colours", "background"],
  },
  "three-colours": {
    label: "Grid of red, green and blue dots on black, in diagonal stripes",
    state: {
      background: "#000000", spacing: 16, blend: "lighter",
      layers: [
        { name: "Red", colour: "#ff0000", radius: 5.5 },
        { name: "Green", colour: "#00ff00", radius: 5.5 },
        { name: "Blue", colour: "#0000ff", radius: 5.5 },
      ],
    },
    controls: ["radius:0", "radius:1", "radius:2", "spacing", "zoom", "blur", "mixing", "colours", "blend"],
  },
  "four-colours": {
    label: "Grid of cyan, magenta, yellow and black dots on white",
    state: {
      background: "#ffffff", spacing: 16, blend: "multiply",
      layers: [
        { name: "Cyan", colour: "#00aeef", radius: 7 },
        { name: "Magenta", colour: "#ec008c", radius: 7 },
        { name: "Yellow", colour: "#fff200", radius: 7 },
        { name: "Black", colour: "#231f20", radius: 3.5 },
      ],
    },
    controls: ["radius:0", "radius:1", "radius:2", "radius:3", "spacing", "zoom", "blur", "mixing", "colours", "blend"],
  },
  "hex-grid": {
    label: "Hexagonal grid of coloured dots on white",
    state: {
      background: "#ffffff", spacing: 24, lattice: "hex",
      layers: [{ name: "", colour: "#2a9d8f", radius: 10 }],
    },
    controls: ["lattice", "radius:0", "spacing", "zoom", "blur", "mixing", "colour:0"],
  },
  "moire": {
    label: "Two overlaid grids of dark dots, the top one slightly rotated",
    state: {
      background: "#ffffff", spacing: 10, arrangement: "overlaid", blend: "multiply",
      layers: [
        { name: "Bottom grid", colour: "#1d1d1f", radius: 3, angle: 0 },
        { name: "Top grid", colour: "#1d1d1f", radius: 3, angle: 3 },
      ],
    },
    controls: ["angle:1", "radius:0", "radius:1", "spacing", "zoom", "blur", "mixing", "colours"],
  },
  "rosettes": {
    label: "Cyan, magenta, yellow and black dot grids overlaid at different angles",
    state: {
      background: "#ffffff", spacing: 12, arrangement: "overlaid", blend: "multiply",
      layers: [
        { name: "Cyan", colour: "#00aeef", radius: 4.2 },
        { name: "Magenta", colour: "#ec008c", radius: 4.2 },
        { name: "Yellow", colour: "#fff200", radius: 4.2 },
        { name: "Black", colour: "#231f20", radius: 2.4 },
      ],
    },
    presetLabel: "Screen angles",
    presets: [
      {
        label: "Print standard (C 15°, M 75°, Y 0°, K 45°)",
        title: "C cyan, M magenta, Y yellow, K key (black): the traditional angles for each ink's screen",
        angles: [15, 75, 0, 45],
      },
      { label: "All at 0°", angles: [0, 0, 0, 0] },
      { label: "All at 0°, magenta 2° off", angles: [0, 2, 0, 0] },
    ],
    controls: ["presets", "radius:0", "radius:1", "radius:2", "radius:3", "spacing", "zoom", "blur", "mixing", "colours"],
  },
  "see-through": {
    label: "Checkerboard of overlapping red and blue see-through dots on white",
    state: {
      background: "#ffffff", spacing: 20, blend: "source-over",
      layers: [
        { name: "Red", colour: "#e63946", radius: 13, alpha: 1 },
        { name: "Blue", colour: "#1d4ed8", radius: 13, alpha: 0.5 },
      ],
    },
    controls: ["alpha:0", "alpha:1", "radius:0", "radius:1", "spacing", "zoom", "blur", "mixing", "colours", "blend"],
  },
  "playground": {
    label: "Playground: grid of coloured dots with every setting adjustable",
    pool: [
      { name: "Colour 1", colour: "#e63946", radius: 7 },
      { name: "Colour 2", colour: "#1d4ed8", radius: 7 },
      { name: "Colour 3", colour: "#ffd400", radius: 7 },
      { name: "Colour 4", colour: "#1d1d1f", radius: 4 },
    ],
    state: { background: "#ffffff", spacing: 18, count: 3 },
    shortLayerLabels: true,
    share: true,
    controls: st => [
      "count", "lattice", "arrangement", "blend", "background", "spacing", "zoom", "blur", "mixing",
      ...(st.arrangement === "interleaved" ? ["gridAngle"] : []),
      ...st.layers.flatMap((_, i) => [
        `heading:${i}`, `colour:${i}`, `radius:${i}`, `alpha:${i}`,
        ...(st.arrangement === "overlaid" ? [`angle:${i}`] : []),
      ]),
    ],
  },
};

// --- sharing ------------------------------------------------------------------

const PREFIX = "#playground?";
const linkFor = section => location.href.split("#")[0] + PREFIX + encode(section.state);

let playground;
let hashTimer;

function onPlaygroundChange(section) {
  section.shareInput.value = linkFor(section);
  // Keep the address bar in step (without adding history entries), so the
  // page's own URL can be bookmarked or shared too.
  clearTimeout(hashTimer);
  hashTimer = setTimeout(() => history.replaceState(null, "", PREFIX + encode(section.state)), 250);
}

function openInPlayground(state) {
  playground.loadState(state);
  onPlaygroundChange(playground);
  showPlayground();
}

// Scrolls to the playground, gliding unless the reader asks for reduced motion.
// Keyboard focus moves too, so Tab carries on from the playground's controls.
function showPlayground() {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById("playground-heading").focus({ preventScroll: true });
  playground.root.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
}

function loadFromHash() {
  if (!location.hash.startsWith(PREFIX)) return false;
  const partial = decode(location.hash.slice(PREFIX.length));
  if (!partial) return false;
  playground.loadState(partial);
  playground.shareInput.value = linkFor(playground);
  return true;
}

// --- build the page -----------------------------------------------------------

initHero(document.querySelector(".hero"));

for (const root of document.querySelectorAll("section[data-section]")) {
  const key = root.dataset.section;
  const config = SECTIONS[key];
  if (!config) {
    console.warn(`No config for section "${key}"`);
    continue;
  }
  if (key === "playground") {
    playground = new DotSection(root, { ...config, onChange: onPlaygroundChange });
  } else {
    new DotSection(root, { ...config, openInPlayground: st => openInPlayground(st) });
  }
}

if (playground) {
  playground.shareInput.value = linkFor(playground);
  if (loadFromHash()) playground.root.scrollIntoView({ block: "start" });
  window.addEventListener("hashchange", () => {
    if (loadFromHash()) showPlayground();
  });
}

// Tap a dotted-underlined term to read its explanation (touch has no hover).
// Terms in the running text can also be reached with Tab.
initAbbrTips({ focusable: ".text abbr" });
