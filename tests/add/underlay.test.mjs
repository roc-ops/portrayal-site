// THE SOURCE UNDERLAY (Portrayal #1987): a face-on figure scaled to millimetres.
// These drive the underlay by its calls, as an agent would, on a figure whose
// answers are known beforehand: a 438.4 x 43.1 mm panel drawn at exactly
// 10 px/mm with its top-left corner at pixel (100, 50). Loading a PDF or an
// image and drawing the result need a browser; check_add_underlay holds those.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createUnderlay, gridLines, CALLS, callUnderlay} from '../../site/add/underlay.js';
import {renderSize} from '../../site/add/source-load.js';

const figure = () => createUnderlay({width: 4700, height: 700});
const WIDTH = {a: {x: 100, y: 50}, b: {x: 4484, y: 50}, mm: 438.4};       // the panel's top edge
const HEIGHT = {a: {x: 100, y: 50}, b: {x: 100, y: 481}, mm: 43.1};      // its left edge
const scaled = () => { const u = figure(); u.setScale({fit: [WIDTH], proof: HEIGHT}); return u; };

test('a scale fitted on one known size is proved on a second', () => {
  const got = figure().setScale({fit: [WIDTH], proof: HEIGHT});
  assert.equal(got.ok, true);
  assert.equal(got.pxPerMm, 10);
  assert.deepEqual(got.proof, {mm: 43.1, measured: 43.1, error: 0, errorPct: 0, allowed: 0.431, ok: true});
});

test('a proof that misses is reported with what it measured, and stays on the status', () => {
  const u = figure();
  const got = u.setScale({fit: [WIDTH], proof: {a: {x: 100, y: 50}, b: {x: 100, y: 520}, mm: 43.1}});
  assert.equal(got.ok, false);
  assert.equal(got.proof.ok, false);
  assert.equal(got.proof.measured, 47);
  assert.equal(got.proof.error, 3.9);
  assert.equal(got.proof.errorPct, 9.05);
  assert.match(got.error, /proof failed: .*43\.1 mm.*measures 47 mm/);
  assert.equal(u.status().proof.ok, false);
  assert.equal(u.status().measurable, false);
});

test('a scale fitted on several features is the least-squares one, with each feature\'s miss', () => {
  // 100 mm drawn as 1001 px and 200 mm as 1998 px: sum(px*mm)/sum(mm*mm) = 499700/50000
  const got = figure().setScale({
    fit: [{a: {x: 0, y: 0}, b: {x: 1001, y: 0}, mm: 100}, {a: {x: 0, y: 100}, b: {x: 1998, y: 100}, mm: 200}],
    proof: {a: {x: 0, y: 0}, b: {x: 0, y: 499.7}, mm: 50}});
  assert.equal(got.pxPerMm, 9.994);
  assert.deepEqual(got.residuals.map(r => r.error), [0.16, -0.08]);
  assert.equal(got.ok, true);
});

test('a scale needs a proof, and the proof may not be a feature the fit used', () => {
  const none = figure().setScale({fit: [WIDTH]});
  assert.equal(none.ok, false);
  assert.match(none.error, /second known size/);
  const same = figure().setScale({fit: [WIDTH], proof: {a: WIDTH.b, b: WIDTH.a, mm: 438.4}});
  assert.equal(same.ok, false);
  assert.match(same.error, /not used for the fit/);
  const empty = figure().setScale({fit: [], proof: HEIGHT});
  assert.equal(empty.ok, false);
  const flat = figure().setScale({fit: [{a: {x: 5, y: 5}, b: {x: 5, y: 5}, mm: 10}], proof: HEIGHT});
  assert.equal(flat.ok, false);
});

test('measuring returns millimetres between two points on the figure', () => {
  const got = scaled().measure({a: {x: 100, y: 50}, b: {x: 400, y: 450}});
  assert.deepEqual(got, {ok: true, mm: 50, dx: 30, dy: 40});
});

test('measuring is refused until a scale is set and proved', () => {
  const bare = figure().measure({a: {x: 0, y: 0}, b: {x: 10, y: 0}});
  assert.equal(bare.ok, false);
  assert.match(bare.error, /no scale/);
  const u = figure();
  u.setScale({fit: [WIDTH], proof: {...HEIGHT, mm: 50}});
  const unproved = u.measure({a: {x: 0, y: 0}, b: {x: 10, y: 0}});
  assert.equal(unproved.ok, false);
  assert.match(unproved.error, /proof failed/);
});

test('a point off the figure is refused, not measured', () => {
  const got = scaled().measure({a: {x: 100, y: 50}, b: {x: 4701, y: 50}});
  assert.equal(got.ok, false);
  assert.match(got.error, /outside the figure/);
});

test('a panel whose two axes agree may be measured', () => {
  const u = scaled();
  const got = u.orthographic({box: [100, 50, 4484, 481], width: 438.4, height: 43.1});
  assert.equal(got.ok, true);
  assert.equal(got.verdict, 'measure');
  assert.deepEqual(got.pxPerMm, {x: 10, y: 10});
  assert.equal(got.disagreementPct, 0);
  assert.equal(u.status().measurable, true);
});

test('a panel whose axes disagree by 2% or more may only be counted, and measuring says so', () => {
  // a near-straight-on photograph of a 440 x 87 mm face that reads 4400 x 810 px
  const u = createUnderlay({width: 4700, height: 1000});
  u.setScale({fit: [WIDTH], proof: HEIGHT});
  const got = u.orthographic({box: [100, 50, 4500, 860], width: 440, height: 87});
  assert.equal(got.verdict, 'count');
  assert.equal(got.disagreementPct, 6.9);
  assert.match(got.message, /count/);
  const m = u.measure({a: {x: 100, y: 50}, b: {x: 400, y: 450}});
  assert.equal(m.ok, false);
  assert.match(m.error, /only be counted/);
  assert.equal(u.status().measurable, false);
});

test('the verdict turns at the same 2% the modelling guide\'s tool uses', () => {
  const at = (h) => createUnderlay({width: 1000, height: 1000}).orthographic({box: [0, 0, 1000, h], width: 100, height: 100}).verdict;
  assert.equal(at(981), 'measure');     // 1.9% apart
  assert.equal(at(979), 'count');       // 2.1% apart
});

test('the underlay sits where its origin pixel is put, and moves and grows by a call', () => {
  const u = scaled();
  u.setOrigin({x: 100, y: 50});
  assert.deepEqual(u.placement(), {x: -10, y: -5, width: 470, height: 70, mmPerPx: 0.1});
  assert.deepEqual(u.toMm({x: 4484, y: 481}), {x: 438.4, y: 43.1});
  assert.deepEqual(u.toPx({x: 438.4, y: 43.1}), {x: 4484, y: 481});
  u.shift({dx: 2, dy: -0.5});
  assert.deepEqual(u.placement(), {x: -8, y: -5.5, width: 470, height: 70, mmPerPx: 0.1});
  assert.deepEqual(u.toMm({x: 100, y: 50}), {x: 2, y: -0.5});
});

test('rescaling grows the figure about a point and re-runs the proof against the new scale', () => {
  const u = scaled();
  u.setOrigin({x: 100, y: 50});
  const small = u.rescale({factor: 1.005});
  assert.equal(small.ok, true);
  assert.equal(small.pxPerMm, 9.9502);
  assert.equal(small.proof.ok, true);
  assert.equal(u.placement().width, 472.35);
  assert.deepEqual(u.toMm({x: 100, y: 50}), {x: 0, y: 0});          // the origin stays put
  const big = u.rescale({factor: 1.1, about: {x: 100, y: 0}});
  assert.equal(big.ok, false);
  assert.equal(big.proof.ok, false);
  assert.match(big.error, /proof failed/);
  assert.equal(u.toMm({x: 100, y: 50}).x, -10);                     // 100 mm from the fixed point, grown by a tenth
  assert.equal(u.status().measurable, false);
});

test('a bad shift or rescale is refused and changes nothing', () => {
  const u = scaled();
  const before = u.placement();
  assert.equal(u.shift({dx: 'left'}).ok, false);
  assert.equal(u.rescale({factor: 0}).ok, false);
  assert.equal(u.rescale({factor: -2}).ok, false);
  assert.deepEqual(u.placement(), before);
  assert.equal(figure().shift({dx: 1, dy: 1}).ok, false);          // nothing to move in mm before a scale
});

test('an underlay saved and reopened answers the same', () => {
  const u = scaled();
  u.setOrigin({x: 100, y: 50});
  u.shift({dx: 1, dy: 1});
  u.orthographic({box: [100, 50, 4484, 481], width: 438.4, height: 43.1});
  const again = createUnderlay(JSON.parse(JSON.stringify(u.state())));
  assert.deepEqual(again.status(), u.status());
  assert.deepEqual(again.placement(), u.placement());
  assert.deepEqual(again.measure({a: {x: 100, y: 50}, b: {x: 400, y: 450}}), {ok: true, mm: 50, dx: 30, dy: 40});
});

test('the grid is every 10 mm over the figure, counted from the model\'s origin', () => {
  const g = gridLines({x: -10, y: -5, width: 470, height: 70});
  assert.deepEqual(g.x.slice(0, 3), [-10, 0, 10]);
  assert.equal(g.x.at(-1), 460);
  assert.deepEqual(g.y, [0, 10, 20, 30, 40, 50, 60]);
  assert.deepEqual(gridLines({x: 0, y: 0, width: 25, height: 4}, 5), {x: [0, 5, 10, 15, 20, 25], y: [0], step: 5});
});

test('every call is reachable by name with JSON arguments, and an unknown name is refused', () => {
  const u = figure();
  assert.equal(callUnderlay(u, 'setScale', {fit: [WIDTH], proof: HEIGHT}).ok, true);
  assert.deepEqual(callUnderlay(u, 'measure', {a: {x: 100, y: 50}, b: {x: 400, y: 450}}), {ok: true, mm: 50, dx: 30, dy: 40});
  assert.equal(callUnderlay(u, 'status').measurable, true);
  const bad = callUnderlay(u, 'drag', {});
  assert.equal(bad.ok, false);
  assert.match(bad.error, /setScale.*measure/s);
  for (const name of Object.keys(CALLS)) assert.equal(typeof u[name], 'function', name);
  assert.deepEqual(Object.keys(CALLS), ['setScale', 'measure', 'orthographic', 'setOrigin', 'shift', 'rescale', 'status']);
});

test('a PDF page is rendered at 600 dpi, or as near as a 40-megapixel canvas allows', () => {
  // US Letter, 8.5 x 11 in
  assert.deepEqual(renderSize({widthPt: 612, heightPt: 792}), {dpi: 600, scale: 600 / 72, width: 5100, height: 6600});
  // A1, 594 x 841 mm, would be 14031 x 19866 px
  const a1 = renderSize({widthPt: 1684, heightPt: 2384});
  assert.ok(a1.width * a1.height <= 40e6, `${a1.width} x ${a1.height}`);
  assert.ok(a1.dpi > 220 && a1.dpi < 230, `${a1.dpi}`);
  assert.equal(a1.width, Math.round(1684 * a1.dpi / 72));
  assert.deepEqual(renderSize({widthPt: 612, heightPt: 792, dpi: 300}), {dpi: 300, scale: 300 / 72, width: 2550, height: 3300});
});
