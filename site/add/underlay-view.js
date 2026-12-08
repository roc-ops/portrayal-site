// THE SOURCE UNDERLAY, DRAWN (Portrayal #1987). underlayLayer returns one SVG
// <g> in the model frame (millimetres, the face's top-left at 0, 0): the figure
// as an <image> where the underlay's placement puts it, and a grid over it. A
// page puts a model's drawing above this group and the two line up, because a
// face is drawn in the same millimetres. This file only draws; underlay.js
// holds every number.
import {gridLines} from './underlay.js';

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, kids = []) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
};

// `href` is the rendered figure (a blob: URL of the canvas), `placement` is
// underlay.placement(), `grid` is the step in mm or false for none. Every
// fifth line is a major one and carries its millimetres.
export function underlayLayer({href, placement, grid = 10}) {
  const {x, y, width, height} = placement;
  const g = svg('g', {class: 'source-underlay'}, [svg('image', {href, x, y, width, height, preserveAspectRatio: 'none'})]);
  if (!grid) return g;
  const lines = gridLines(placement, grid);
  const major = (v) => Math.round(v / grid) % 5 === 0;
  const kids = [];
  for (const v of lines.x) {
    kids.push(svg('line', {x1: v, x2: v, y1: y, y2: y + height, 'data-mm-x': v, class: major(v) ? 'major' : 'minor'}));
    if (major(v)) kids.push(svg('text', {x: v + 0.6, y: y + 3.2}, [String(v)]));
  }
  for (const v of lines.y) {
    kids.push(svg('line', {y1: v, y2: v, x1: x, x2: x + width, 'data-mm-y': v, class: major(v) ? 'major' : 'minor'}));
    if (major(v)) kids.push(svg('text', {x: x + 0.6, y: v - 0.6}, [String(v)]));
  }
  g.append(svg('g', {class: 'underlay-grid'}, kids));
  return g;
}

// A whole <svg> of one underlay, for a page that shows nothing else. Before a
// scale is set there are no millimetres, so the figure is shown in its own
// pixels with no grid: `pixels` is {width, height}.
export function underlaySvg({href, placement, pixels, grid = 10}) {
  if (!placement) {
    return svg('svg', {xmlns: NS, viewBox: `0 0 ${pixels.width} ${pixels.height}`, 'data-frame': 'px'},
      [svg('image', {href, x: 0, y: 0, width: pixels.width, height: pixels.height})]);
  }
  const {x, y, width, height} = placement;
  return svg('svg', {xmlns: NS, viewBox: `${x} ${y} ${width} ${height}`, 'data-frame': 'mm'},
    [underlayLayer({href, placement, grid})]);
}
