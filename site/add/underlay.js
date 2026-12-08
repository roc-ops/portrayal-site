// THE SOURCE UNDERLAY (Portrayal #1987, spec #1984): a face-on figure from the
// visitor's sources, scaled to millimetres, that a proposal is built over. This
// module is the arithmetic and the state, with no DOM: source-load.js makes the
// raster it describes and underlay-view.js draws it.
//
// Every call takes and returns plain JSON, so a later ticket can hand these to
// an agent as tools unchanged. A call that cannot do what it was asked answers
// {ok: false, error}, in words an agent can act on; none of them throws.
//
// TWO FRAMES. A point given to a call is in FIGURE PIXELS: x right and y down
// from the top-left of the rendered page or image. What comes back is in
// millimetres. Where the figure sits under a model is the MODEL frame, also
// millimetres, x right and y down from the face's top-left corner: setOrigin
// says which pixel is that corner, shift and rescale correct it from there.
//
// THE SCALE IS FITTED, THEN PROVED. setScale fits one px/mm on features of
// known size and measures a second known size the fit did not use. A fit's own
// residuals cannot show a wrong ruler; a separate size that lands does. Until
// the proof passes, nothing is measured.

const round = (v, n = 3) => { const k = 10 ** n; return Math.round((v + Number.EPSILON) * k) / k || 0; };
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const no = (error, more) => ({ok: false, error, ...more});

// The proof passes inside 1% of the known size, "about a percent" in the
// modelling guide's Gate 1, and never tighter than two pixels: neither end of a
// feature can be placed closer than a pixel.
const PROOF_PCT = 1;
const PROOF_PX = 2;
// Portrayal's spec/tools/dev/measure.py `panel` turns its verdict here.
export const ORTHOGRAPHIC_PCT = 2;

export function createUnderlay(init = {}) {
  const s = {
    width: init.width, height: init.height,
    fit: init.fit || null, proof: init.proof || null,
    fitted: init.fitted || null,           // px/mm as fitted
    factor: init.factor || 1,              // every rescale since, multiplied
    origin: init.origin || {x: 0, y: 0},   // the figure pixel at the model's (0, 0), before any shift
    shift: init.shift || {x: 0, y: 0},     // mm
    orthographic: init.orthographic || null,
  };
  if (!(num(s.width) && num(s.height) && s.width > 0 && s.height > 0)) {
    throw new TypeError('createUnderlay needs the figure\'s width and height in pixels');
  }

  const pxPerMm = () => s.fitted / s.factor;
  const point = (p, name) => {
    if (!(p && num(p.x) && num(p.y))) return `${name} is not a point: give {x, y} in figure pixels`;
    if (p.x < 0 || p.y < 0 || p.x > s.width || p.y > s.height) {
      return `${name} (${p.x}, ${p.y}) is outside the figure, which is ${s.width} x ${s.height} px`;
    }
    return null;
  };
  const feature = (f, name) => {
    if (!f) return `${name} is missing: give {a, b, mm}`;
    const bad = point(f.a, `${name}.a`) || point(f.b, `${name}.b`);
    if (bad) return bad;
    if (!(num(f.mm) && f.mm > 0)) return `${name}.mm is not a size in millimetres`;
    if (px(f) === 0) return `${name} has both ends on one pixel`;
    return null;
  };
  const px = (f) => Math.hypot(f.b.x - f.a.x, f.b.y - f.a.y);
  const same = (f, g) => {
    const eq = (p, q) => p.x === q.x && p.y === q.y;
    return (eq(f.a, g.a) && eq(f.b, g.b)) || (eq(f.a, g.b) && eq(f.b, g.a));
  };

  function proved() {
    if (!s.fitted) return null;
    const measured = px(s.proof) / pxPerMm();
    const error = measured - s.proof.mm;
    const allowed = Math.max(s.proof.mm * PROOF_PCT / 100, PROOF_PX / pxPerMm());
    return {mm: s.proof.mm, measured: round(measured), error: round(error),
      errorPct: round(error / s.proof.mm * 100, 2), allowed: round(allowed), ok: Math.abs(error) <= allowed};
  }
  const proofError = (p) => `proof failed: the feature known to be ${p.mm} mm measures ${p.measured} mm at this scale, `
    + `${Math.abs(p.error)} mm (${Math.abs(p.errorPct)}%) out where ${p.allowed} mm is allowed. `
    + 'Check the points and the sizes, or fit on other features.';

  function scaleAnswer() {
    const p = proved();
    const residuals = s.fit.map(f => {
      const measured = px(f) / pxPerMm();
      return {mm: f.mm, measured: round(measured), error: round(measured - f.mm)};
    });
    const out = {ok: p.ok, pxPerMm: round(pxPerMm(), 4), residuals, proof: p};
    if (!p.ok) out.error = proofError(p);
    return out;
  }

  // Why the figure may not be measured, or null when it may.
  function blocked() {
    if (!s.fitted) return 'no scale is set: call setScale with features of known size first';
    const p = proved();
    if (!p.ok) return proofError(p);
    if (s.orthographic && s.orthographic.verdict === 'count') {
      return `this figure can only be counted on, not measured: ${s.orthographic.message}`;
    }
    return null;
  }

  return {
    // Fit px/mm on `fit`, a list of {a, b, mm}, and prove it on `proof`, one
    // more {a, b, mm} that is not in the list. Least squares through zero:
    // sum(px * mm) / sum(mm * mm). Answers the scale, each fitted feature's
    // miss and the proof; ok is the proof's.
    setScale({fit, proof} = {}) {
      if (!Array.isArray(fit) || !fit.length) return no('fit is empty: give at least one feature of known size as {a, b, mm}');
      for (const [i, f] of fit.entries()) { const bad = feature(f, `fit[${i}]`); if (bad) return no(bad); }
      if (!proof) return no('proof is missing: the scale is proved on a second known size, given as {a, b, mm}');
      const bad = feature(proof, 'proof');
      if (bad) return no(bad);
      if (fit.some(f => same(f, proof))) return no('proof is one of the fitted features: prove the scale on a size not used for the fit');
      const fitted = fit.reduce((t, f) => t + px(f) * f.mm, 0) / fit.reduce((t, f) => t + f.mm * f.mm, 0);
      const copy = (f) => ({a: {x: f.a.x, y: f.a.y}, b: {x: f.b.x, y: f.b.y}, mm: f.mm});
      Object.assign(s, {fit: fit.map(copy), proof: copy(proof), fitted, factor: 1});
      return scaleAnswer();
    },

    // Millimetres between two figure pixels: the straight distance, and the
    // signed run across (dx) and down (dy) from a to b.
    measure({a, b} = {}) {
      const why = blocked();
      if (why) return no(why);
      const bad = point(a, 'a') || point(b, 'b');
      if (bad) return no(bad);
      const k = pxPerMm();
      return {ok: true, mm: round(Math.hypot(b.x - a.x, b.y - a.y) / k), dx: round((b.x - a.x) / k), dy: round((b.y - a.y) / k)};
    },

    // GATE 1 of the modelling guide, as Portrayal's measure.py `panel` works
    // it: the panel's box in pixels against the device's stated width and
    // height gives a px/mm across and one down, and the figure may be measured
    // when they agree inside 2%. `box` is [x0, y0, x1, y1]; this module does
    // not find the panel, the caller says where it is.
    orthographic({box, width, height} = {}) {
      if (!(Array.isArray(box) && box.length === 4 && box.every(num))) return no('box is not [x0, y0, x1, y1] in figure pixels');
      const bad = point({x: box[0], y: box[1]}, 'box corner') || point({x: box[2], y: box[3]}, 'box corner');
      if (bad) return no(bad);
      if (!(num(width) && num(height) && width > 0 && height > 0)) return no('width and height are the face\'s stated size in millimetres');
      const sx = Math.abs(box[2] - box[0]) / width, sy = Math.abs(box[3] - box[1]) / height;
      if (!(sx > 0 && sy > 0)) return no('box is empty');
      const skew = Math.abs(sx - sy) / Math.max(sx, sy) * 100;
      const verdict = skew < ORTHOGRAPHIC_PCT ? 'measure' : 'count';
      const message = verdict === 'measure'
        ? 'orthographic: both axes may be measured here'
        : `not orthographic: the two axes are ${round(skew, 1)}% apart, so the face is foreshortened or the box is not the face. `
          + 'Use this figure to count and order ports only.';
      s.orthographic = {box: [...box], width, height, pxPerMm: {x: round(sx, 4), y: round(sy, 4)},
        disagreementPct: round(skew, 2), verdict, message};
      return {ok: true, ...s.orthographic};
    },

    // Say which figure pixel is the face's top-left corner, the model's (0, 0).
    setOrigin(p) {
      const bad = point(p, 'origin');
      if (bad) return no(bad);
      s.origin = {x: p.x, y: p.y};
      s.shift = {x: 0, y: 0};
      return {ok: true, placement: s.fitted ? this.placement() : null};
    },

    // Move the figure under the model by millimetres: dx right, dy down.
    shift({dx = 0, dy = 0} = {}) {
      if (!s.fitted) return no('no scale is set: there are no millimetres to shift by yet');
      if (!(num(dx) && num(dy))) return no('dx and dy are millimetres, as numbers');
      s.shift = {x: s.shift.x + dx, y: s.shift.y + dy};
      return {ok: true, placement: this.placement()};
    },

    // Draw the figure `factor` times its size, holding the model point `about`
    // still (the model's origin if none is given). This changes the scale, so
    // the proof is run again and its answer comes back: a rescale that breaks
    // the proof says so and the figure stops being measurable.
    rescale({factor, about = {x: 0, y: 0}} = {}) {
      if (!s.fitted) return no('no scale is set: call setScale first');
      if (!(num(factor) && factor > 0)) return no('factor is a number above zero: 1.02 draws the figure 2% larger');
      if (!(about && num(about.x) && num(about.y))) return no('about is a model point {x, y} in millimetres');
      s.factor *= factor;
      s.shift = {x: about.x + (s.shift.x - about.x) * factor, y: about.y + (s.shift.y - about.y) * factor};
      return {...scaleAnswer(), placement: this.placement()};
    },

    // Where the whole figure lies in the model frame, in millimetres: what an
    // <image> under the model takes as x, y, width and height.
    placement() {
      if (!s.fitted) return null;
      const m = 1 / pxPerMm();
      return {x: round(-s.origin.x * m + s.shift.x), y: round(-s.origin.y * m + s.shift.y),
        width: round(s.width * m), height: round(s.height * m), mmPerPx: round(m, 6)};
    },

    // A figure pixel in the model frame, and back.
    toMm(p) {
      if (!s.fitted) return null;
      const m = 1 / pxPerMm();
      return {x: round((p.x - s.origin.x) * m + s.shift.x), y: round((p.y - s.origin.y) * m + s.shift.y)};
    },
    toPx(p) {
      if (!s.fitted) return null;
      const k = pxPerMm();
      return {x: round((p.x - s.shift.x) * k + s.origin.x), y: round((p.y - s.shift.y) * k + s.origin.y)};
    },

    // Everything a page or a reviewer needs to say how far to trust the
    // figure. `measurable` is false until a scale is proved, and false again
    // when the orthographic check says count.
    status() {
      return {
        width: s.width, height: s.height,
        pxPerMm: s.fitted ? round(pxPerMm(), 4) : null,
        rescaled: round(s.factor, 6),
        proof: proved(),
        orthographic: s.orthographic ? {...s.orthographic} : null,
        measurable: blocked() === null,
        why: blocked(),
        placement: this.placement(),
      };
    },

    // The whole underlay as JSON; createUnderlay(state) reopens it.
    state() { return JSON.parse(JSON.stringify(s)); },
  };
}

// The grid drawn over the figure: a line at every `step` mm of the model frame
// that falls on the figure, whose placement is `at`.
export function gridLines(at, step = 10) {
  const run = (from, len) => {
    const out = [];
    for (let v = Math.ceil(round(from / step, 6)) * step; v <= from + len + 1e-9; v += step) out.push(round(v));
    return out;
  };
  return {x: run(at.x, at.width), y: run(at.y, at.height), step};
}

// The calls by name, each with what it is for: what a later ticket hands an
// agent as tools. callUnderlay runs one with its JSON arguments.
export const CALLS = {
  setScale: 'Fit px/mm on features of known size and prove it on a second known size: {fit: [{a, b, mm}], proof: {a, b, mm}}.',
  measure: 'Millimetres between two figure pixels: {a, b}.',
  orthographic: 'Whether the figure may be measured or only counted: {box: [x0, y0, x1, y1], width, height}.',
  setOrigin: 'Say which figure pixel is the face\'s top-left corner: {x, y}.',
  shift: 'Move the figure under the model by millimetres: {dx, dy}.',
  rescale: 'Draw the figure larger or smaller and re-run the proof: {factor, about}.',
  status: 'The scale, the proof, the orthographic verdict and where the figure sits.',
};

export function callUnderlay(underlay, name, args) {
  if (!Object.hasOwn(CALLS, name)) return no(`there is no call named ${name}: the calls are ${Object.keys(CALLS).join(', ')}`);
  return underlay[name](args);
}
