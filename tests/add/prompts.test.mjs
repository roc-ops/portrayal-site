// THE TWO PROMPTS on /add (Portrayal #1952), and the reply they bring back.
// Prompt 1 is the build's (prompts.json / prompt-1.txt, vendored with the
// proposal bundle); prompt 2 is the kit's promptTwo over the parts answer.
// These hold the page's half: that both load over this site's bundle and stay
// under 8,000 characters for the fixtures, the STOP state's words, and how a
// pasted reply is split into the boxes it names.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadPrompts, promptTwo, partsCheck, DIST_URL} from '../../site/add/kit.js';
import {splitReply, promptTwoState, HEADING} from '../../site/add/reply.js';

const fixture = path => readFileSync(new URL(`./fixtures/${path}`, import.meta.url), 'utf8');
const LIMIT = 8000;

test("prompt 1 is the build's, loaded over this site's bundle, and under 8,000 characters", async () => {
  const p = await loadPrompts();
  assert.equal(p.format, 1);
  assert.ok(p.one.length > 500, 'prompt 1 is there');
  assert.ok(p.one.length < LIMIT, `prompt 1 is ${p.one.length} characters`);
  assert.equal(p.one.trim(), fixture('../../../assets/dist/proposal/prompt-1.txt').trim(), 'prompts.json and prompt-1.txt agree');
});

test('prompt 2 for each parts fixture is under 8,000 characters and asks for files under box headings', async () => {
  const prompts = await loadPrompts();
  for (const name of ['every-group.txt', 'all-in-library.txt']) {
    const text = promptTwo(await partsCheck(fixture(`parts/${name}`), {distUrl: DIST_URL}), prompts);
    assert.ok(text.length < LIMIT, `${name}: prompt 2 is ${text.length} characters`);
    assert.match(text, /^### (device|layout) box: \S+/m, name);
  }
});

test('a blocked answer puts prompt 2 in its STOP state; a clear one does not', async () => {
  const blocked = promptTwoState(await partsCheck(fixture('parts/every-group.txt'), {distUrl: DIST_URL}));
  assert.equal(blocked.stop, true);
  assert.match(blocked.note, /^STOP:/);
  assert.match(blocked.note, /left out/);
  assert.match(blocked.copy, /STOP/);
  const clear = promptTwoState(await partsCheck(fixture('parts/all-in-library.txt'), {distUrl: DIST_URL}));
  assert.deepEqual(clear, {stop: false, note: '', copy: 'Copy prompt 2'});
});

test("the heading the page splits on is the kit contract's", () => {
  assert.equal(String(HEADING), String(/^#{1,4}\s*(device|layout|component|skin) box:\s*(\S+)/));
});

test('a pasted reply is split into one file per heading, each the code block under it', () => {
  const files = splitReply(fixture('reply/reply.md'));
  assert.deepEqual(files.map(f => [f.box, f.path]), [
    ['device', 'example/overlay-switch/device.yaml'],
    ['component', 'example/psu-650w/v1/contract.yaml'],
    ['skin', 'example/psu-650w/v1/skins/default.svg'],
  ]);
  const reply = fixture('reply/reply.md');
  const inner = reply.slice(reply.indexOf('```yaml\n', reply.indexOf('### component box')) + 8);
  assert.equal(files[1].text, inner.slice(0, inner.indexOf('```')), 'the block, without its fence, byte for byte');
  assert.match(files[1].text, /^# A TEST FIXTURE/);
  assert.match(files[1].text, /^name: psu-650w$/m);
  assert.ok(files[2].text.startsWith('<svg'), files[2].text.slice(0, 40));
  assert.ok(!files.some(f => /Tell me what/.test(f.text)), 'prose after the last block is not a file');
});

test('a reply with no headings is not split', () => {
  assert.equal(splitReply('format: 1\nkind: device\n'), null);
  assert.equal(splitReply('# device.yaml\nformat: 1\n'), null);
});

test('a heading with no fenced block takes the text up to the next heading', () => {
  const files = splitReply('### layout box: a/b/layout.yaml\nlayout-format: 1\nname: b\n\n## component box: a/p/v1/contract.yaml\n```\nformat: 1\n```\n');
  assert.deepEqual(files, [
    {box: 'layout', path: 'a/b/layout.yaml', text: 'layout-format: 1\nname: b\n'},
    {box: 'component', path: 'a/p/v1/contract.yaml', text: 'format: 1\n'},
  ]);
});

test('a fence of four backticks or of tildes is read too, and a heading inside a block is not a heading', () => {
  const files = splitReply('### device box: a/b/device.yaml\n~~~yaml\nformat: 1\n### skin box: not/a/heading.svg\n~~~\n');
  assert.deepEqual(files, [{box: 'device', path: 'a/b/device.yaml', text: 'format: 1\n### skin box: not/a/heading.svg\n'}]);
});
