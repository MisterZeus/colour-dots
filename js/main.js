import { DotSection } from "./section.js";

// One entry per <section data-section="…"> in index.html. The prose lives in
// the HTML; this config only says how each demo starts and which controls it
// shows.
const SECTIONS = {
  "one-colour": {
    label: "Square grid of coloured dots on white",
    state: { colour: "#e63946", background: "#ffffff", spacing: 24, radius: 7 },
    controls: ["radius", "spacing", "zoom", "blur", "colour"],
  },
  "on-black": {
    label: "Square grid of coloured dots on black",
    state: { colour: "#e63946", background: "#000000", spacing: 24, radius: 7 },
    controls: ["radius", "spacing", "zoom", "blur", "colour"],
  },
};

for (const root of document.querySelectorAll("section[data-section]")) {
  const config = SECTIONS[root.dataset.section];
  if (config) new DotSection(root, config);
  else console.warn(`No config for section "${root.dataset.section}"`);
}
