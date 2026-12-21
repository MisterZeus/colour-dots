// Builds slider / colour / toggle rows from small descriptors.
// Each control reads and writes one key of a section's state object.

let uid = 0;

/**
 * Range slider. Optional toSlider/fromSlider map between state values and
 * slider positions (e.g. a log scale for zoom).
 */
export function range(parent, state, d, onInput) {
  const {
    key, label, min, max, step = 1,
    format = v => `${v.toFixed(step < 1 ? 1 : 0)} px`,
    toSlider = v => v, fromSlider = v => v,
  } = d;
  const id = `ctl-${key}-${++uid}`;
  const row = el("div", "control");
  row.innerHTML = `
    <label for="${id}">${label}</label>
    <input id="${id}" type="range" min="${min}" max="${max}" step="${step}">
    <output for="${id}"></output>`;
  const input = row.querySelector("input");
  const out = row.querySelector("output");
  const sync = () => {
    input.value = toSlider(state[key]);
    out.textContent = format(state[key]);
  };
  input.addEventListener("input", () => {
    state[key] = fromSlider(+input.value);
    out.textContent = format(state[key]);
    onInput(key);
  });
  sync();
  parent.append(row);
  return {
    input,
    sync,
    setMax(m) { input.max = toSlider(m); },
  };
}

export function colour(parent, state, { key, label }, onInput) {
  const id = `ctl-${key}-${++uid}`;
  const row = el("div", "control");
  row.innerHTML = `<label for="${id}">${label}</label><input id="${id}" type="color"><output></output>`;
  const input = row.querySelector("input");
  input.value = state[key];
  input.addEventListener("input", () => {
    state[key] = input.value;
    onInput(key);
  });
  parent.append(row);
  return { input, sync() { input.value = state[key]; } };
}

export function toggle(parent, state, { key, label }, onInput) {
  const id = `ctl-${key}-${++uid}`;
  const row = el("div", "control toggle");
  row.innerHTML = `<label for="${id}">${label}</label><input id="${id}" type="checkbox"><output></output>`;
  const input = row.querySelector("input");
  input.checked = !!state[key];
  input.addEventListener("change", () => {
    state[key] = input.checked;
    onInput(key);
  });
  parent.append(row);
  return { input, sync() { input.checked = !!state[key]; } };
}

function el(tag, cls) {
  const e = document.createElement(tag);
  e.className = cls;
  return e;
}
