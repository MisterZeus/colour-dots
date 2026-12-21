import { DotSection } from "./section.js";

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
    controls: ["radius:0", "spacing", "zoom", "blur", "colour:0"],
  },
  "on-black": {
    label: "Square grid of coloured dots on black",
    state: {
      background: "#000000", spacing: 24,
      layers: [{ name: "", colour: "#e63946", radius: 7 }],
    },
    controls: ["radius:0", "spacing", "zoom", "blur", "colour:0"],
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
    controls: ["radius:0", "radius:1", "spacing", "zoom", "blur", "colours", "background"],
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
    controls: ["radius:0", "radius:1", "radius:2", "spacing", "zoom", "blur", "colours", "blend"],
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
    controls: ["radius:0", "radius:1", "radius:2", "radius:3", "spacing", "zoom", "blur", "colours", "blend"],
  },
  "hex-grid": {
    label: "Hexagonal grid of coloured dots on white",
    state: {
      background: "#ffffff", spacing: 24, lattice: "hex",
      layers: [{ name: "", colour: "#2a9d8f", radius: 10 }],
    },
    controls: ["lattice", "radius:0", "spacing", "zoom", "blur", "colour:0"],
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
    controls: ["angle:1", "radius:0", "radius:1", "spacing", "zoom", "blur", "colours"],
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
      { label: "Print standard (C 15°, M 75°, Y 0°, K 45°)", angles: [15, 75, 0, 45] },
      { label: "All at 0°", angles: [0, 0, 0, 0] },
      { label: "All at 0°, magenta 2° off", angles: [0, 2, 0, 0] },
    ],
    controls: ["presets", "radius:0", "radius:1", "radius:2", "radius:3", "spacing", "zoom", "blur", "colours"],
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
    controls: ["alpha:0", "alpha:1", "radius:0", "radius:1", "spacing", "zoom", "blur", "colours", "blend"],
  },
};

for (const root of document.querySelectorAll("section[data-section]")) {
  const config = SECTIONS[root.dataset.section];
  if (config) new DotSection(root, config);
  else console.warn(`No config for section "${root.dataset.section}"`);
}
