// WHEN A PROPOSAL IS NOT DRAWN IN 3D on Add a device (Portrayal #1953): the
// kit's viewer reads a proposal's faces as markup, so one lint refused as
// unsafe SVG is never handed to it, and the page says which files.
import test from 'node:test';
import assert from 'node:assert/strict';
import {unsafeSvg, skip3d} from '../../site/add/drawing.js';

test('a proposal lint finds unsafe SVG in is never drawn in 3D, and the page says which files', () => {
  const problems = [
    {box: 'skin', path: 'acme/psu-9/v1/skins/default.svg', rule: 'unsafe-svg', severity: 'error'},
    {box: 'skin', path: 'acme/psu-9/v1/skins/default.svg', rule: 'unsafe-svg', severity: 'error'},
    {box: 'component', path: 'acme/psu-9/v1/contract.yaml', rule: 'L3', severity: 'error'},
  ];
  assert.deepEqual(unsafeSvg(problems), ['acme/psu-9/v1/skins/default.svg']);
  assert.deepEqual(unsafeSvg([{rule: 'L3'}]), []);
  assert.deepEqual(unsafeSvg(undefined), []);
  assert.match(skip3d(['acme/psu-9/v1/skins/default.svg']), /^Not drawn in 3D: acme\/psu-9\/v1\/skins\/default\.svg carries markup that is unsafe/);
  assert.equal(skip3d([]), '');
});
