// Turn a section's state into a short, readable URL fragment and back.
//
//   #playground?n=3&g=hex&a=i&b=a&bg=000000&s=16&z=1&q=0
//              &c=ff0000,00ff00,0000ff&r=5.5,5.5,5.5&o=1,1,1&t=0,0,0
//
// n colours, g grid (square|hex), a arrangement (i interleaved, o overlaid),
// b blend (p paint over, a add light, m multiply ink), bg background,
// s spacing, z zoom, q squint (0|1), m mixing (l real light, b browser),
// then per colour: c colour, r radius,
// o opacity, t angle.
//
// Links come from anywhere, so decode() checks every value and drops or
// clamps anything out of range instead of trusting it.

const BLEND = { p: "source-over", a: "lighter", m: "multiply" };
const BLEND_KEY = Object.fromEntries(Object.entries(BLEND).map(([k, v]) => [v, k]));
const ARR = { i: "interleaved", o: "overlaid" };
const ARR_KEY = { interleaved: "i", overlaid: "o" };

const num = (v, dp) => String(+v.toFixed(dp));

export function encode(st) {
  const L = st.layers;
  const p = new URLSearchParams();
  p.set("n", L.length);
  p.set("g", st.lattice);
  p.set("a", ARR_KEY[st.arrangement]);
  p.set("b", BLEND_KEY[st.blend]);
  p.set("bg", st.background.slice(1));
  p.set("s", num(st.spacing, 1));
  p.set("z", num(st.zoom, 3));
  p.set("q", st.blur ? 1 : 0);
  p.set("m", st.mixing === "browser" ? "b" : "l");
  p.set("c", L.map(l => l.colour.slice(1)).join(","));
  p.set("r", L.map(l => num(l.radius, 1)).join(","));
  p.set("o", L.map(l => num(l.alpha, 2)).join(","));
  p.set("t", L.map(l => num(l.angle, 1)).join(","));
  // URLSearchParams escapes commas; they're safe in a fragment, so keep them.
  return p.toString().replace(/%2C/gi, ",");
}

/**
 * @param {string} query  the part after "?", e.g. from location.hash
 * @param {number} maxLayers
 * @returns {object|null}  a partial state (only valid fields), or null
 */
export function decode(query, maxLayers = 4) {
  let p;
  try { p = new URLSearchParams(query); } catch { return null; }
  const out = {};
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const number = (v, lo, hi) => {
    const x = parseFloat(v);
    return Number.isFinite(x) ? clamp(x, lo, hi) : undefined;
  };
  const colour = v => (/^[0-9a-f]{6}$/i.test(v ?? "") ? `#${v.toLowerCase()}` : undefined);
  const list = k => (p.get(k) ?? "").split(",");

  const n = parseInt(p.get("n"), 10);
  if (!(n >= 1 && n <= maxLayers)) return null;
  out.count = n;
  if (p.get("g") === "square" || p.get("g") === "hex") out.lattice = p.get("g");
  if (ARR[p.get("a")]) out.arrangement = ARR[p.get("a")];
  if (BLEND[p.get("b")]) out.blend = BLEND[p.get("b")];
  const bg = colour(p.get("bg"));
  if (bg) out.background = bg;
  const s = number(p.get("s"), 6, 60);
  if (s !== undefined) out.spacing = s;
  const z = number(p.get("z"), 0.02, 1);
  if (z !== undefined) out.zoom = z;
  if (p.has("q")) out.blur = p.get("q") === "1";
  if (p.get("m") === "l") out.mixing = "light";
  else if (p.get("m") === "b") out.mixing = "browser";

  const c = list("c"), r = list("r"), o = list("o"), t = list("t");
  out.layers = Array.from({ length: n }, (_, i) => {
    const layer = {};
    const col = colour(c[i]);
    if (col) layer.colour = col;
    const rad = number(r[i], 0, 60);   // clamped to the grid's limit later
    if (rad !== undefined) layer.radius = rad;
    const a = number(o[i], 0, 1);
    if (a !== undefined) layer.alpha = a;
    const ang = number(t[i], 0, 90);
    if (ang !== undefined) layer.angle = ang;
    return layer;
  });
  return out;
}
