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
    controls: ["radius:0", "radius:1", "spacing", "zoom", "blur", "colour:0", "colour:1", "background"],
  },
};

for (const root of document.querySelectorAll("section[data-section]")) {
  const config = SECTIONS[root.dataset.section];
  if (config) new DotSection(root, config);
  else console.warn(`No config for section "${root.dataset.section}"`);
}
