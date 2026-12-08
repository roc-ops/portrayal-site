// NEW VENDOR COMPONENTS on /add (Portrayal #1953). The kit's componentBoxes
// says which new vendor parts need a contract box and a skin box; lint says
// when a pasted part is refused (a shared namespace) or set aside (the library
// has it). These hold the page's half: the pairs it offers over this site's
// library, and its words for a refused or set-aside file.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {componentBoxes, partsLibrary, partsCheck, DIST_URL} from '../../site/add/kit.js';
import {fileState, offeredFrom} from '../../site/add/components.js';

const fixture = path => readFileSync(new URL(`./fixtures/${path}`, import.meta.url), 'utf8');

test('one pair per new vendor part and per shared candidate from the parts answer, none for library parts', async () => {
  const library = await partsLibrary();
  const answer = await partsCheck(fixture('parts/every-group.txt'), {distUrl: DIST_URL});
  const pairs = componentBoxes({answer, files: [], library});
  assert.deepEqual(pairs.map(p => [p.ref, p.contract.path, p.skin.path]), [
    ['acme-networks/ax-psu-150w@1', 'acme-networks/ax-psu-150w/v1/contract.yaml', 'acme-networks/ax-psu-150w/v1/skins/default.svg'],
    ['acme-networks/fan-77mm-acme@1', 'acme-networks/fan-77mm-acme/v1/contract.yaml', 'acme-networks/fan-77mm-acme/v1/skins/default.svg'],
    ['acme-networks/osfp-xd@1', 'acme-networks/osfp-xd/v1/contract.yaml', 'acme-networks/osfp-xd/v1/skins/default.svg'],
  ]);
  const clear = componentBoxes({answer: await partsCheck(fixture('parts/all-in-library.txt'), {distUrl: DIST_URL}), files: [], library});
  assert.deepEqual(clear, []);
});

test('a device naming a part the library lacks is offered a pair for it too', async () => {
  const library = await partsLibrary();
  const device = fixture('reply/reply.md').split('```yaml\n')[1].split('```')[0];
  const pairs = componentBoxes({answer: null, files: [{box: 'device', path: 'example/overlay-switch/device.yaml', text: device}], library});
  assert.deepEqual(pairs.map(p => [p.ref, p.from]), [['example/psu-650w@1', ['device']]]);
});

test('why a pair is offered, in words', () => {
  assert.equal(offeredFrom(['parts']), 'new in the parts list');
  assert.equal(offeredFrom(['device']), 'named by the device, not in the library');
  assert.equal(offeredFrom(['parts', 'device']), 'new in the parts list, named by the device, not in the library');
});

const P = 'std/psu-x/v1/contract.yaml';

test('a file in a shared namespace is refused, with why, before and after lint', () => {
  for (const problems of [[], [{box: 'component', path: P, rule: 'shared', severity: 'error'}]]) {
    const s = fileState({box: 'component', path: P}, problems);
    assert.equal(s.state, 'refused');
    assert.match(s.note, /^Refused: std\/ is a shared namespace/);
    assert.match(s.note, /own pull request/);
  }
  assert.equal(fileState({box: 'skin', path: 'components/common/x/v1/skins/default.svg'}, []).state, 'refused');
});

test("a part the library already has is set aside, and the library's part is used", () => {
  const p = 'acme/psu-9/v1/contract.yaml';
  const s = fileState({box: 'component', path: p}, [{box: 'component', path: p, rule: 'library-has', severity: 'warning'}]);
  assert.equal(s.state, 'library');
  assert.match(s.note, /the library's part is used/);
});

test('a vendor part with nothing said about it has no state', () => {
  assert.deepEqual(fileState({box: 'component', path: 'acme/psu-9/v1/contract.yaml'}, []), {state: '', note: ''});
});
