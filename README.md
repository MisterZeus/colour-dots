# Colour Dots

A scrollable, interactive web page that demonstrates colour-mixing theory with
lattices of coloured dots. Drag the sliders to make the dots bigger or smaller
and watch how the perceived colour changes — starting with one colour, then
two, three and four, then non-square grids, overlap and transparency.

See [PLAN.md](PLAN.md) for the full plan and milestones.

## Status

Milestone 1 prototype: one colour on a square lattice, with sliders for dot
size and grid spacing, a colour picker, an exact area-coverage readout and a
predicted "seen from afar" swatch (mixed in linear light).

## Run it locally

ES modules need to be served over HTTP, not opened as a file:

```sh
python3 -m http.server
# then open http://localhost:8000
```
