// A LAYOUT IN THE DEVICE BOX on /add (Portrayal #1950). The device box takes a
// layout.yaml as well as a device.yaml; the kit expands the layout and lints
// what it became, and its findings point back at the layout. These hold the
// page's half: telling a layout from a device, filing it where the library
// keeps it, and carrying the expanded file's line into what the visitor sees
// and copies. The expansion itself is the kit's (and needs Pyodide, so it is
// held in the browser check, check_add_layout).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {boxOf, devicePath, errorsBlock, expandedMarks} from '../../site/add/model.js';

const fixture = path => readFileSync(new URL(`./fixtures/${path}`, import.meta.url), 'utf8');
const LAYOUT = fixture('layout/layout.yaml');
const DEVICE = fixture('all-in-library/device.yaml');
const VENDORS = {vendors: {juniper: {display: 'Juniper Networks', aka: ['Juniper']}}};

test('a layout is told from a device by its top-level layout-format key', () => {
  assert.equal(boxOf(LAYOUT), 'layout');
  assert.equal(boxOf(DEVICE), 'device');
  assert.equal(boxOf('format: 1\nlayout-format: 1\n'), 'layout');
  assert.equal(boxOf('# layout-format: 1\nformat: 1\n'), 'device', 'a comment is not the key');
  assert.equal(boxOf('views:\n  layout-format: 1\n'), 'device', 'a nested key is not the top-level one');
  assert.equal(boxOf(''), 'device');
});

test('a layout is filed beside where its device.yaml would be', () => {
  assert.equal(devicePath(LAYOUT, VENDORS), 'example/layout-switch/layout.yaml');
  assert.equal(devicePath(DEVICE, VENDORS), 'juniper/ex3300-24t/device.yaml');
  assert.equal(devicePath('layout-format: 1\n', VENDORS), 'layout.yaml');
});

const onLayout = (line, expandedLine, severity = 'error') => ({
  box: 'layout', path: 'example/layout-switch/layout.yaml', line, severity, rule: 'L5',
  meaning: 'refs resolve', hint: 'fix the ref', message: 'unresolvable ref common/no-such-jack@1 (port-1)',
  expanded: {path: 'example/layout-switch/device.yaml', line: expandedLine},
});

test('a finding on an expanded placement is copied against the layout line, with the device.yaml line it became', () => {
  const text = errorsBlock([onLayout(111, 101)]);
  assert.match(text, /^- layout box, example\/layout-switch\/layout\.yaml, line 111: L5 refs resolve\. Lint said: unresolvable ref common\/no-such-jack@1 \(port-1\)\. In the device\.yaml it became: line 101\. Fix: fix the ref\.$/m);
});

test('an expanded finding with no device.yaml line says nothing about one', () => {
  assert.doesNotMatch(errorsBlock([onLayout(111, null)]), /it became/);
});

test('a layout that did not expand is copied as the layout box, on its line', () => {
  const text = errorsBlock([{box: 'layout', path: 'example/layout-switch/layout.yaml', line: 111, severity: 'error',
    rule: 'expand', meaning: "A layout must expand into a device.yaml with the library's expansion tool.",
    hint: 'Fix the block or key the message names.', message: "block 'rj45' in view front: needs `ref`"}]);
  assert.match(text, /^- layout box, example\/layout-switch\/layout\.yaml, line 111: /m);
  assert.match(text, /needs `ref`/);
});

test('the expanded device.yaml is marked on each line a finding names, worst severity wins', () => {
  const marks = expandedMarks([onLayout(111, 101), onLayout(126, 150, 'warning'), onLayout(111, 150),
                               onLayout(111, null), {box: 'device', path: 'a/b/device.yaml', line: 3, severity: 'error'}]);
  assert.deepEqual([...marks.entries()].sort((a, b) => a[0] - b[0]), [[101, 'error'], [150, 'error']]);
});

// A FOLDED FINDING (Portrayal cc604c0ef): one bad ref in a block of 24 ports is
// one finding with count 24 and every expanded place in expandedAll.
const folded = (n = 3) => ({
  ...onLayout(111, 101), count: n,
  expandedAll: Array.from({length: n}, (_, i) => ({path: 'example/layout-switch/device.yaml', line: 101 + i,
                                                   message: `unresolvable ref common/no-such-jack@1 (port-${i + 1})`})),
});

test('a folded finding is copied once, saying how many places it was found and where the first is', () => {
  const text = errorsBlock([folded(24)]);
  assert.equal(text.split('\n').filter(l => l.startsWith('- ')).length, 1);
  assert.match(text, /In the device\.yaml it became: line 101, and 23 more places like it \(lines 102-124\)\./);
});

test('a folded finding marks every expanded line it names', () => {
  const marks = expandedMarks([folded(3)]);
  assert.deepEqual([...marks.keys()].sort((a, b) => a - b), [101, 102, 103]);
});

test('a finding folded from one place reads as an unfolded one', () => {
  assert.match(errorsBlock([folded(1)]), /In the device\.yaml it became: line 101\. Fix/);
});
