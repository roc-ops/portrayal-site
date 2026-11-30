// THE ADD A DEVICE PAGE (/add, Portrayal #1948): what the page does with what
// @portrayal/kit/proposal's lintProposal returns. The page only lays results
// out, so these hold the layout's rules: by box and line, errors before
// warnings, and the one plain-text block a visitor pastes back to an assistant.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {groupProblems, errorsBlock, devicePath, COPY_LEAD} from '../../site/add/model.js';
import {lintProposal} from '../../site/add/kit.js';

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

// The same shape holds for the stand-in now and the kit's lintProposal later:
// the contract in the add-a-device notes (Portrayal #1948).
function assertContract(r) {
  assert.ok(Array.isArray(r.problems), 'problems');
  for (const x of r.problems) {
    assert.ok(['device', 'layout', 'component'].includes(x.box), `box ${x.box}`);
    assert.equal(typeof x.path, 'string');
    assert.ok(['error', 'warning'].includes(x.severity), `severity ${x.severity}`);
    assert.match(x.rule, /^[A-Z]+\d*$/);
    assert.equal(typeof x.meaning, 'string');
  }
  assert.ok(Array.isArray(r.skipped) && r.skipped.length > 0, 'skipped is listed, never empty');
  for (const s of r.skipped) assert.ok(s.rule && s.reason, JSON.stringify(s));
  assert.match(r.library.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(typeof r.library.commit, 'string');
  assert.equal(r.maturity, 'modelled');
}

test('lintProposal, as the page imports it, answers the all-in-library fixture in the contract shape', async () => {
  const text = readFileSync(new URL('./fixtures/all-in-library/device.yaml', import.meta.url), 'utf8');
  const r = await lintProposal([{box: 'device', path: 'juniper/ex3300-24t/device.yaml', text}]);
  assertContract(r);
  assert.ok(r.skipped.some(s => s.rule === 'L53'), 'the lock check is reported as skipped');
});

test('lintProposal says an empty device box is an error on that box', async () => {
  const r = await lintProposal([{box: 'device', path: 'device.yaml', text: '   \n'}]);
  assertContract(r);
  assert.ok(r.problems.some(x => x.box === 'device' && x.severity === 'error'));
});
