// WHAT THE AGENT SEES OF A PAGE (Portrayal #1992): the arithmetic of a look.
// A page is rendered at up to 40 megapixels and a model is shown far fewer, so
// a look is a region of the page, reduced, with the numbers that turn a point
// picked on the picture back into figure pixels.
import test from 'node:test';
import assert from 'node:assert/strict';
import {lookSize, MAX_LOOK} from '../../site/add/source-load.js';

test('a whole page is reduced to fit, and the answer says by how much', () => {
  const look = lookSize({width: 5100, height: 6600});
  assert.equal(MAX_LOOK, 1568);
  assert.deepEqual(look.box, [0, 0, 5100, 6600]);
  assert.deepEqual({width: look.width, height: look.height}, {width: 1212, height: 1568});
  assert.equal(look.reduction, 6600 / 1568);
  // a point on the picture, back in figure pixels
  assert.deepEqual(look.toFigure({x: 606, y: 784}), {x: 2551, y: 3300});
});

test('a small region is shown at its own pixels, so a point can be placed exactly', () => {
  const look = lookSize({width: 5100, height: 6600, box: [300.4, 200, 1100, 636.2]});
  assert.deepEqual(look.box, [300, 200, 1100, 637]);
  assert.deepEqual({width: look.width, height: look.height, reduction: look.reduction}, {width: 800, height: 437, reduction: 1});
  assert.deepEqual(look.toFigure({x: 10, y: 20}), {x: 310, y: 220});
});

test('a region is cut to the page, and one that misses it is refused in words', () => {
  assert.deepEqual(lookSize({width: 1000, height: 500, box: [900, 400, 2000, 2000]}).box, [900, 400, 1000, 500]);
  assert.deepEqual(lookSize({width: 1000, height: 500, box: [600, 300, 200, 100]}).box, [200, 100, 600, 300], 'either corner first');
  assert.throws(() => lookSize({width: 1000, height: 500, box: [1200, 0, 1400, 100]}), /outside the page, which is 1000 x 500 px/);
  assert.throws(() => lookSize({width: 1000, height: 500, box: [1, 2, 3]}), /box is \[x0, y0, x1, y1\] in figure pixels/);
});
