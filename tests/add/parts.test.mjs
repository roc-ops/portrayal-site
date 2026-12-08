// THE PARTS PANEL on /add (Portrayal #1951): what the page says about the
// parts answer @portrayal/kit/proposal's partsCheck returns. The sorting is the
// kit's; these hold the page's words for it - the groups, what blocks and why,
// what is only flagged, and what each line asks the visitor to do. Run over
// the real parts check and the vendored index (assets/dist/), so the page's
// words are held against answers the kit really gives.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {partsCheck, DIST_URL} from '../../site/add/kit.js';
import {GROUP_LABEL, partsSummary, lineAdvice} from '../../site/add/parts.js';

const fixture = name => readFileSync(new URL(`./fixtures/parts/${name}`, import.meta.url), 'utf8');
const answerFor = name => partsCheck(fixture(name), {distUrl: DIST_URL});

test('the parts check ran over the vendored index (not vacuously)', async () => {
  const a = await answerFor('all-in-library.txt');
  assert.equal(a.format, 2);
  assert.equal(a.lines.length, 3);
  assert.deepEqual(a.counts, {'in-library': 3, 'new-vendor-component': 0, 'shared-candidate': 0, 'unsure': 0});
});

test('every group the kit can answer has words on the page', async () => {
  const a = await answerFor('every-group.txt');
  for (const g of Object.keys(a.counts)) assert.ok(GROUP_LABEL[g], `no label for ${g}`);
});

test('an all-in-library list neither stops nor flags anything', async () => {
  const s = partsSummary(await answerFor('all-in-library.txt'));
  assert.equal(s.stop, '');
  assert.deepEqual(s.flags, []);
});

test('a part the library lacks stops nothing: it is flagged as a shared candidate, with what it stands in for', async () => {
  const s = partsSummary(await answerFor('every-group.txt'));
  assert.equal(s.stop, '');
  assert.ok(s.flags.some(f => /acme-networks\/fan-77mm-acme@1 is a shared candidate for common\/fan-77mm-acme/.test(f)), s.flags.join(' / '));
  assert.ok(s.flags.some(f => /shared candidate for osfp-xd, which also needs a new standard/.test(f)), s.flags.join(' / '));
});

test('an unknown vendor and an unread line are flagged, not blocking', async () => {
  const s = partsSummary(await answerFor('every-group.txt'));
  assert.ok(s.flags.some(f => /acme-networks/.test(f) && /maintainer/.test(f)), s.flags.join(' / '));
  assert.ok(s.flags.some(f => /line 9/.test(f)), s.flags.join(' / '));
});

test('each line says what to do: write this ref, choose from the photo, or pick from the list under it', async () => {
  const a = await answerFor('every-group.txt');
  const by = n => lineAdvice(a.lines.find(l => l.n === n));
  assert.match(by(3), /^Write std\/rj45-ganged@2/);
  const photo = by(4);
  assert.match(photo, /single: std\/sfp@1/);
  assert.match(photo, /ganged: std\/sfp-ganged@\d/);
  assert.match(by(5), /^Write acme-networks\/ax-psu-150w@1 with the proposal/);
  assert.equal(by(7), 'Pick one of these:');
});

test('a pick list longer than the kit sends says how many more there are', () => {
  const line = {group: 'unsure', choose: 'pick', candidates: ['a/b@1', 'a/c@1'], more: 5, reason: 'r'};
  assert.equal(lineAdvice(line), 'Pick one of these, or ask a maintainer about the 5 more that fit:');
});

test('a shared candidate line says to write it under the vendor, and what it stands in for', async () => {
  const a = await answerFor('every-group.txt');
  assert.equal(lineAdvice(a.lines.find(l => l.n === 6)),
               'Write acme-networks/fan-77mm-acme@1 with the proposal, as a shared candidate for common/fan-77mm-acme; a maintainer may redraw it.');
});
