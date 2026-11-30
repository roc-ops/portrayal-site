// THE PROPOSAL DRAWN on /add (Portrayal #1949). renderProposal (the kit, the
// library's own renderer in Pyodide) returns the faces, the configurations and
// the faces a draft is missing; these hold the page's words and layout for
// them. The drawing itself needs Pyodide and WebGL, so it is held in the
// browser check, check_add_drawn.
import test from 'node:test';
import assert from 'node:assert/strict';
import {faceLayout, missingNotice, configLabel, faceFileName, BAND} from '../../site/add/drawing.js';

const six = {front: '<svg/>', rear: '<svg/>', top: '<svg/>', bottom: '<svg/>', left: '<svg/>', right: '<svg/>'};

test('front and rear are drawn large, the other four small, in the library order', () => {
  assert.deepEqual(faceLayout({faces: six}), {large: ['front', 'rear'], small: ['top', 'bottom', 'left', 'right']});
});

test('only the faces the device draws are laid out', () => {
  assert.deepEqual(faceLayout({faces: {rear: '<svg/>', front: '<svg/>'}}), {large: ['front', 'rear'], small: []});
  assert.deepEqual(faceLayout({faces: {front: '<svg/>', left: '<svg/>'}}), {large: ['front'], small: ['left']});
  assert.deepEqual(faceLayout({}), {large: [], small: []});
});

test('a draft names the faces it is missing; a six-face device says nothing', () => {
  assert.equal(missingNotice(['top', 'bottom', 'left', 'right']),
    'Not yet modelled: these faces are missing: top, bottom, left and right.');
  assert.equal(missingNotice(['top']), 'Not yet modelled: this face is missing: top.');
  assert.equal(missingNotice(['left', 'right']), 'Not yet modelled: these faces are missing: left and right.');
  assert.equal(missingNotice([]), '');
  assert.equal(missingNotice(undefined), '');
});

test('a configuration reads as its name, whether it is the default, and what it is', () => {
  assert.equal(configLabel({name: 'base', default: true, description: 'two supplies'}), 'base (default): two supplies');
  assert.equal(configLabel({name: 'one-psu', default: false, description: 'one supply'}), 'one-psu: one supply');
  assert.equal(configLabel({name: 'bare', default: false}), 'bare');
});

test("a face downloads under the name the proposal's own build gives it, shared faces included", () => {
  const index = {device: 'overlay-switch', configs: [
    {name: 'base', files: {front: 'overlay-switch.base.front.svg', rear: 'overlay-switch.base.rear.svg'}},
    {name: 'one-psu', files: {front: 'overlay-switch.base.front.svg', rear: 'overlay-switch.one-psu.rear.svg'}}]};
  const r = {device: 'overlay-switch', config: 'one-psu', dist: {'overlay-switch.configs.json': JSON.stringify(index)}};
  assert.equal(faceFileName(r, 'rear'), 'overlay-switch.one-psu.rear.svg');
  assert.equal(faceFileName(r, 'front'), 'overlay-switch.base.front.svg', 'drawn once, under the base name');
  assert.equal(BAND, 'PROPOSAL, not reviewed');
});

test('a proposal lint finds unsafe SVG in is never drawn in 3D, and the page says which files', async () => {
  const {unsafeSvg, skip3d} = await import('../../site/add/drawing.js');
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
