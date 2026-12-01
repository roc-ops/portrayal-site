// THE ADD A DEVICE PAGE (/add, Portrayal #1948): what the page does with what
// @portrayal/kit/proposal's lintProposal returns. The page only lays results
// out, so these hold the layout's rules: by box and line, errors before
// warnings, and the one plain-text block a visitor pastes back to an assistant.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {groupProblems, errorsBlock, devicePath, filedPath, COPY_LEAD} from '../../site/add/model.js';
import {BUNDLE_URL} from '../../site/add/kit.js';

const p = (box, path, line, severity, rule) =>
  ({box, path, line, severity, rule, meaning: `${rule} means`, hint: `${rule} fix`});

test('problems are grouped by box, device first, and in each box errors come before warnings, each by line', () => {
  const got = groupProblems([
    p('component', 'acme/psu/component.yaml', 3, 'error', 'L9'),
    p('device', 'acme/x1/device.yaml', 40, 'warning', 'L2'),
    p('device', 'acme/x1/device.yaml', 12, 'warning', 'L3'),
    p('device', 'acme/x1/device.yaml', 50, 'error', 'L5'),
    p('device', 'acme/x1/device.yaml', 7, 'error', 'L6'),
  ]);
  assert.deepEqual(got.map(g => [g.box, g.path]),
    [['device', 'acme/x1/device.yaml'], ['component', 'acme/psu/component.yaml']]);
  assert.deepEqual(got[0].problems.map(x => x.rule), ['L6', 'L5', 'L3', 'L2']);
  assert.deepEqual(groupProblems([]), []);
});

test('two files in the same box are two groups', () => {
  const got = groupProblems([
    p('component', 'acme/b/component.yaml', 1, 'error', 'L1'),
    p('component', 'acme/a/component.yaml', 1, 'error', 'L1'),
  ]);
  assert.deepEqual(got.map(g => g.path), ['acme/a/component.yaml', 'acme/b/component.yaml']);
});

test('the copy block begins with the instruction and carries every error by box and line, and no warning', () => {
  const text = errorsBlock([
    p('device', 'acme/x1/device.yaml', 40, 'warning', 'L2'),
    p('device', 'acme/x1/device.yaml', 50, 'error', 'L5'),
    p('component', 'acme/psu/component.yaml', 3, 'error', 'L9'),
  ]);
  assert.ok(text.startsWith('Fix these and send each file again as its own block'), text);
  assert.ok(text.startsWith(COPY_LEAD));
  assert.match(text, /device box, acme\/x1\/device\.yaml, line 50: L5 L5 means\. Fix: L5 fix/);
  assert.match(text, /component box, acme\/psu\/component\.yaml, line 3: L9/);
  assert.doesNotMatch(text, /L2/);
  assert.ok(text.indexOf('line 50') < text.indexOf('line 3'), 'device box first');
});

test('with no errors there is nothing to copy', () => {
  assert.equal(errorsBlock([p('device', 'a/b/device.yaml', 1, 'warning', 'L2')]), '');
  assert.equal(errorsBlock([]), '');
});

test('a problem with no line or no hint still reads as a sentence', () => {
  const text = errorsBlock([{box: 'device', path: 'a/b/device.yaml', severity: 'error', rule: 'L1', meaning: 'bad'}]);
  assert.match(text, /device box, a\/b\/device\.yaml: L1 bad\.$/m);
});

const VENDORS = {vendors: {juniper: {display: 'Juniper Networks', aka: ['Juniper']}, fs: {display: 'FS.com'}}};

test('a pasted device is filed where the library would keep it: vendor, then name', () => {
  assert.equal(devicePath('name: ex3300-24t\nmanufacturer: Juniper\n', VENDORS), 'juniper/ex3300-24t/device.yaml');
  assert.equal(devicePath('manufacturer: FS.com\nname: "cfs-1u"\n', VENDORS), 'fs/cfs-1u/device.yaml');
  assert.equal(devicePath('name: x1\nmanufacturer: New Vendor Inc.\n', VENDORS), 'new-vendor-inc/x1/device.yaml');
  assert.equal(devicePath('not yaml at all', VENDORS), 'device.yaml');
  assert.equal(devicePath('name: x1\n', null), 'device.yaml');
});

test("a finding on no file of the set is its own group, after the files", () => {
  const got = groupProblems([
    {box: null, path: null, line: null, severity: 'error', rule: 'L55', meaning: 'vendor folder'},
    p('device', 'acme/x1/device.yaml', 3, 'error', 'L2'),
  ]);
  assert.deepEqual(got.map(g => g.box), ['device', null]);
});

test('a box with errors comes before a box with only warnings, whatever the box; box order breaks ties', () => {
  const got = groupProblems([
    p('device', 'acme/x1/device.yaml', 3, 'warning', 'L2'),
    p('skin', 'acme/psu/v1/skins/default.svg', 1, 'warning', 'L9'),
    p('component', 'acme/psu/v1/contract.yaml', 1, 'error', 'L3'),
    {box: null, path: null, line: null, severity: 'error', rule: 'L55', meaning: 'vendor folder'},
  ]);
  assert.deepEqual(got.map(g => g.box), ['component', null, 'device', 'skin']);
});

test('a skin box comes after the component boxes', () => {
  const got = groupProblems([p('skin', 'acme/psu/skin.svg', 1, 'error', 'L9'),
                             p('component', 'acme/psu/component.yaml', 1, 'error', 'L9')]);
  assert.deepEqual(got.map(g => g.box), ['component', 'skin']);
});

test("the copy block carries what lint said about the file, not only the rule's meaning", () => {
  const text = errorsBlock([{...p('device', 'a/b/device.yaml', 9, 'error', 'L5'),
                             message: 'component std/nope@1 is not in the library'}]);
  assert.match(text, /line 9: L5 L5 means\. Lint said: component std\/nope@1 is not in the library\. Fix: L5 fix/);
});

test('a finding on no file reads as one in the copy block', () => {
  const text = errorsBlock([{box: null, path: null, line: null, severity: 'error', rule: 'L55', meaning: 'bad'}]);
  assert.match(text, /^- the proposal as a whole: L55 bad\.$/m);
});

test("the page hands the kit this site's own proposal bundle", () => {
  const dir = fileURLToPath(new URL(BUNDLE_URL));
  assert.ok(dir.endsWith('/assets/dist/proposal/'), dir);
  assert.ok(existsSync(`${dir}tools.zip`), `no tools.zip in ${dir}: run ./refresh-assets.sh`);
});

test('in one box, a file with errors comes before a file with only warnings, whatever their paths', () => {
  const got = groupProblems([
    p('layout', 'devices/example', null, 'warning', 'L55'),
    p('layout', 'example/layout-switch/layout.yaml', 111, 'error', 'L5'),
  ]);
  assert.deepEqual(got.map(g => g.path), ['example/layout-switch/layout.yaml', 'devices/example']);
});

test("a reply's device is filed at its heading's path while the text is still that device", () => {
  const dev = 'name: overlay-switch\nmanufacturer: Example\nformat: 1\n';
  const heading = {path: 'example/overlay-switch-24/device.yaml', from: devicePath(dev, VENDORS)};
  assert.equal(filedPath(dev, VENDORS, heading), 'example/overlay-switch-24/device.yaml');
  assert.equal(filedPath(`${dev}# a typo fixed\n`, VENDORS, heading), 'example/overlay-switch-24/device.yaml', 'an edit keeps it');
  assert.equal(filedPath('name: ex3300-24t\nmanufacturer: Juniper\n', VENDORS, heading), 'juniper/ex3300-24t/device.yaml',
               'another device is filed by its own keys');
  assert.equal(filedPath(dev, VENDORS, null), 'example/overlay-switch/device.yaml');
});
