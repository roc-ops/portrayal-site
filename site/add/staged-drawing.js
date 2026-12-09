// THE STAGE DRAWING (Portrayal #1989): the proposal's face over the source
// underlay, in one SVG in the face's millimetres. Bottom to top: the figure
// with its grid (underlay-view.js), the model, and the highlight of what one
// action changed.
//
// THE MODEL IS AN IMAGE, NEVER MARKUP IN THE PAGE. A proposal is a stranger's
// file (its skins come from a model that read a vendor's documents), so the
// face the kit drew goes in as an <image> of a blob, where nothing in it runs.
// Leaving silkscreen out is the renderer's to do (renderProposal's `without`),
// so the page draws what the library draws and cuts nothing out of it.
//
// AN IMAGE CANNOT BE CLICKED INTO, SO WHAT CAN BE POINTED AT LIES OVER IT. Each
// opening, legend and part the tools made has a box in the face's millimetres
// (the kit's build.pointable()), and the drawing lays one clear rectangle over
// the model for each. They are the page's own nodes: nothing of the proposal's
// markup is in them. A click on one points at it for the person's next message.
import {underlayLayer} from './underlay-view.js';

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, kids = []) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
};

/** {x, y, width, height} of a face's SVG text, from its viewBox: where the
 *  drawing sits in the face's millimetres. null when it has none. */
export function faceBox(text) {
  const root = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
  const vb = (root.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number);
  if (vb.length !== 4 || vb.some(v => !Number.isFinite(v))) return null;
  return {x: vb[0], y: vb[1], width: vb[2], height: vb[3]};
}

// The box that holds every box given, with a margin, as a viewBox.
function around(boxes, margin = 4) {
  const x0 = Math.min(...boxes.map(b => b.x)), y0 = Math.min(...boxes.map(b => b.y));
  const x1 = Math.max(...boxes.map(b => b.x + b.width)), y1 = Math.max(...boxes.map(b => b.y + b.height));
  return `${x0 - margin} ${y0 - margin} ${x1 - x0 + 2 * margin} ${y1 - y0 + 2 * margin}`;
}

/**
 * The stage drawing, as one <svg>, or null when there is nothing to draw.
 *   model      {href, box} or null: the face as a blob URL and its faceBox
 *   underlay   {href, placement} or null: the figure and where it sits (mm)
 *   fade       0 to 1: 0 is the figure alone, 1 the model alone
 *   highlight  {box: {x, y, w, h}, index} or null
 *   parts      [{kind, id, box: {x, y, w, h}, says, pointed}]: what can be
 *              pointed at, in drawing order, so a part lies over its opening
 */
export function stageDrawing({model, underlay, fade = 0.35, highlight = null, parts = []}) {
  const placed = underlay?.placement ? underlay : null;
  if (!model && !placed) return null;
  const boxes = [model?.box, placed?.placement].filter(Boolean);
  const kids = [];
  if (placed) {
    const layer = underlayLayer({href: placed.href, placement: placed.placement, grid: 10});
    // with a model over it, the figure goes as the model comes: at fade 1 the model is alone
    layer.setAttribute('opacity', model ? String(Math.min(1, 2 - 2 * fade)) : '1');
    kids.push(layer);
  }
  if (model) {
    const {x, y, width, height} = model.box;
    kids.push(svg('image', {class: 'staged-model', href: model.href, x, y, width, height,
                            opacity: placed ? String(Math.min(1, 2 * fade)) : '1'}));
  }
  if (highlight) {
    const {x, y, w, h} = highlight.box;
    kids.push(svg('g', {class: 'staged-highlight', 'data-action': String(highlight.index)},
                  [svg('rect', {x, y, width: w, height: h})]));
  }
  if (model && parts.length) {
    kids.push(svg('g', {class: 'staged-parts'}, parts.map(p => {
      const title = document.createElementNS(NS, 'title');
      title.textContent = p.says;
      return svg('rect', {class: 'staged-part', 'data-kind': p.kind, 'data-part': p.id, x: p.box.x, y: p.box.y, width: p.box.w, height: p.box.h,
                          role: 'button', tabindex: '0', 'aria-pressed': String(!!p.pointed), 'aria-label': `Point at ${p.says}`}, [title]);
    })));
  }
  return svg('svg', {xmlns: NS, viewBox: around(boxes), 'data-frame': 'mm'}, kids);
}

/**
 * A face's source alone, cut to the face's own box, for the audit: `box` is the
 * faceBox of the face it is shown beside, so the two pictures hold the same
 * millimetres and can be compared side by side (Portrayal #1996). No grid.
 */
export function sourcePicture({href, placement, box}) {
  const {x, y, width, height} = box;
  return svg('svg', {xmlns: NS, viewBox: `${x} ${y} ${width} ${height}`, 'data-frame': 'mm'},
             [underlayLayer({href, placement, grid: false})]);
}
