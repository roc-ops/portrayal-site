// THE STAGED ADD A DEVICE PAGE'S SESSION (Portrayal #1989, spec #1984): what
// an agent connection attaches to. Driven from outside, as an agent and a
// visitor would: tools are called, messages typed, verdicts given, and the
// asserts are on what comes back and on what the page is told to show. The
// stages are the vendored build's own (assets/dist/proposal/stages.json); lint
// is scripted, so no Python and no model runs here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createSession} from '../../site/add/staged-session.js';

const STAGES = JSON.parse(readFileSync(new URL('../../assets/dist/proposal/stages.json', import.meta.url), 'utf8'));
const DEVICE = {vendor: 'acme', name: 'sw-48', manufacturer: 'Acme', model: 'SW-48'};
const PANEL = {width: 440, height: 43.6, depth: 300, ru: 1, source: 'Datasheet p. 2, table 1'};

// A store that keeps what it is given, as the browser's does.
function memory() {
  let doc = null;
  return {load: async () => doc, save: async d => { doc = structuredClone(d); }, saves: () => doc};
}
const clean = async () => ({problems: []});
const open = (over = {}) => createSession({stages: STAGES, lint: clean, store: memory(), ...over});

test('an agent is given the open stage\'s tools, and a call changes what the page shows', async () => {
  const s = await open();
  await s.start(DEVICE);
  const names = s.tools().map(t => t.name);
  assert.deepEqual(names, ['set_panel', 'submit_stage_for_review']);
  assert.ok(s.tools().every(t => t.description && t.inputSchema?.type === 'object'));
  const seen = [];
  s.on(v => seen.push(v));
  const r = await s.call('set_panel', PANEL);
  assert.deepEqual(r, {ok: true, result: {chassis: {width: 440, height: 43.6, depth: 300, ru: 1, mount: 'rack'}, front: {w: 440, h: 43.6}}});
  assert.equal(seen.length, 1, 'the page is told once per call');
  assert.match(seen[0].files[0].text, /width: 440/);
  assert.equal(seen[0].stage.id, 'panel');
});

test('what the person types reaches the agent in order, and what the agent says reaches the chat', async () => {
  const s = await open();
  await s.start(DEVICE);
  assert.equal(await s.next({timeoutMs: 5}), null, 'nothing typed yet: the wait ends with nothing');
  s.person('It is a 1 RU switch.');
  s.person('The datasheet is page 2.');
  assert.deepEqual(await s.next({timeoutMs: 5}), {type: 'message', text: 'It is a 1 RU switch.'});
  assert.deepEqual(await s.next({timeoutMs: 5}), {type: 'message', text: 'The datasheet is page 2.'});
  const waiting = s.next({timeoutMs: 1000});
  s.person('Go on.');
  assert.deepEqual(await waiting, {type: 'message', text: 'Go on.'}, 'a wait already running takes the next message');
  s.say('I read 440 x 43.6 x 300 mm.');
  assert.deepEqual(s.view().chat, [
    {from: 'person', text: 'It is a 1 RU switch.'},
    {from: 'person', text: 'The datasheet is page 2.'},
    {from: 'person', text: 'Go on.'},
    {from: 'agent', text: 'I read 440 x 43.6 x 300 mm.'},
  ]);
});

test('a connection with no chat of its own is given the two chat tools', async () => {
  const s = await open();
  await s.start(DEVICE);
  assert.deepEqual(s.tools({chat: true}).map(t => t.name), ['wait_for_person', 'say', 'set_panel', 'submit_stage_for_review']);
  s.person('Hello.');
  assert.deepEqual(await s.call('wait_for_person', {}), {ok: true, result: {type: 'message', text: 'Hello.'}});
  assert.deepEqual(await s.call('say', {text: 'Hello back.'}), {ok: true, result: 'said'});
  assert.equal(s.view().chat.at(-1).text, 'Hello back.');
  const quiet = await (await open({waitMs: 5})).call('wait_for_person', {});
  assert.deepEqual(quiet, {ok: true, result: {type: 'nothing-yet', say: 'Nobody has typed yet. Call wait_for_person again straight away.'}});
  assert.match((await s.call('say', {})).refused, /`text` is required/);
});

// Lint that fails the panel check (L125: no mount) until told otherwise.
function failing() {
  const f = async () => ({problems: f.fail ? [{rule: 'L125', severity: 'error', line: 9, message: 'no rack units', hint: 'state ru'}] : []});
  f.fail = true;
  return f;
}

test('the page decides when a stage review opens: not while a check fails, and never because the agent says so', async () => {
  const lint = failing();
  const s = await open({lint});
  await s.start(DEVICE);
  assert.equal(s.view().review, null);
  await s.call('set_panel', PANEL);
  const failed = await s.call('submit_stage_for_review', {});
  assert.equal(failed.ok, true);
  assert.equal(failed.result.passed, false);
  assert.equal(failed.result.review, 'not open');
  assert.equal(failed.result.attemptsLeft, 2);
  assert.equal(failed.result.failures[0].rule, 'L125');
  assert.equal(s.view().review, null, 'a failed check opens no review');
  assert.match((await s.call('open_stage_review', {})).refused, /no tool named open_stage_review/);
  lint.fail = false;
  const passed = await s.call('submit_stage_for_review', {});
  assert.deepEqual(passed.result, {passed: true, failures: [], review: 'open',
    say: 'The stage review is open. The person answers it on the page: wait for their verdict.'});
  assert.equal(s.view().review.stage, 'panel');
  assert.deepEqual(s.tools().map(t => t.name), [], 'nothing can be changed while the review waits');
  assert.match((await s.call('set_panel', PANEL)).refused, /waiting for its stage review/);
});

test('a verdict reaches the agent: notes send the stage back, an approval closes it', async () => {
  const s = await open();
  await s.start(DEVICE);
  assert.match(s.verdict({approved: true}).refused, /No stage review is open/);
  await s.call('set_panel', PANEL);
  await s.call('submit_stage_for_review', {});
  assert.equal(s.verdict({notes: 'About 2 mm too wide.'}).ok, true);
  assert.deepEqual(await s.next({timeoutMs: 5}),
                   {type: 'verdict', stage: 'panel', approved: false, notes: 'About 2 mm too wide.'});
  assert.equal(s.view().review, null);
  assert.deepEqual(s.tools().map(t => t.name), ['set_panel', 'submit_stage_for_review'], 'the stage is open again');
  await s.call('set_panel', {...PANEL, width: 438});
  await s.call('submit_stage_for_review', {});
  s.verdict({approved: true});
  assert.deepEqual(await s.next({timeoutMs: 5}), {type: 'verdict', stage: 'panel', approved: true, next: null});
  assert.equal(s.view().stage, null, 'the only stage is approved');
  assert.deepEqual(s.view().chat.map(c => [c.from, c.text]), [
    ['review', 'Panel stage, not approved: About 2 mm too wide.'],
    ['review', 'Panel stage approved.'],
  ]);
});

test('the action list is the open stage\'s calls, each with words and with what it changed', async () => {
  const lint = failing();
  const s = await open({lint});
  await s.start(DEVICE);
  await s.call('set_panel', PANEL);
  await s.call('set_panel', {...PANEL, width: -1});
  await s.call('submit_stage_for_review', {});
  lint.fail = false;
  await s.call('set_panel', {width: 438, height: 43.6, depth: 300, mount: 'desktop', source: PANEL.source});
  await s.call('submit_stage_for_review', {});
  s.verdict({notes: 'Too wide.'});
  assert.deepEqual(s.view().actions, [
    {index: 0, stage: 'panel', kind: 'call', ok: true, words: 'set_panel: 440 x 43.6 x 300 mm, 1 RU, rack',
     detail: 'Datasheet p. 2, table 1', change: {face: 'front', box: {x: 0, y: 0, w: 440, h: 43.6}}},
    {index: 1, stage: 'panel', kind: 'call', ok: false, words: 'set_panel was refused',
     detail: 'set_panel: `width` must be more than 0, got -1.', change: null},
    {index: 2, stage: 'panel', kind: 'submit', ok: false, words: 'Submitted for review: 1 check failure, no review opened',
     detail: 'L125 line 9: no rack units', change: null},
    {index: 3, stage: 'panel', kind: 'call', ok: true, words: 'set_panel: 438 x 43.6 x 300 mm, desktop',
     detail: 'Datasheet p. 2, table 1', change: {face: 'front', box: {x: 0, y: 0, w: 438, h: 43.6}}},
    {index: 4, stage: 'panel', kind: 'submit', ok: true, words: 'Submitted for review: checks passed, review opened',
     detail: '', change: null},
    {index: 5, stage: 'panel', kind: 'verdict', ok: false, words: 'Not approved', detail: 'Too wide.', change: null},
  ]);
});

test('work is saved after every step, and a reload returns to the same stage and the same pending review', async () => {
  const store = memory();
  const s = await open({store});
  assert.equal(s.view().device, null);
  await s.start(DEVICE);
  await s.saved();
  assert.deepEqual(store.saves().record.device.name, 'sw-48', 'saved at the start');
  await s.call('set_panel', PANEL);
  await s.saved();
  assert.equal(store.saves().record.actions.length, 1, 'saved after a call');
  s.person('Is that the chassis or the rack face?');
  s.say('The chassis.');
  s.person('Fine, submit it.');
  await s.next({timeoutMs: 5});                         // the agent took the first message only
  await s.call('submit_stage_for_review', {});
  await s.saved();

  const again = await open({store});
  const was = s.view(), now = again.view();
  assert.deepEqual(now, was);
  assert.equal(now.stage.state, 'review');
  assert.equal(now.review.stage, 'panel');
  assert.deepEqual(await again.next({timeoutMs: 5}), {type: 'message', text: 'Fine, submit it.'},
                   'what the agent had not been given yet is still waiting for it');
  assert.equal(again.verdict({approved: true}).ok, true);
  assert.deepEqual(await again.next({timeoutMs: 5}), {type: 'verdict', stage: 'panel', approved: true, next: null});
});

test('a saved work the kit can no longer replay is kept aside, and the page starts empty and says why', async () => {
  const store = memory();
  await store.save({format: 1, record: {format: 1, device: DEVICE, actions: [{stage: 'panel', type: 'call', tool: 'gone', args: {}, ok: true, result: 1}]}, chat: [], inbox: []});
  const s = await open({store});
  assert.equal(s.view().device, null);
  assert.match(s.view().notice, /could not be reopened/);
  assert.match(s.view().notice, /action 1 of 1/);
});

// A figure of a 440 x 43.6 mm panel drawn at 10 px/mm, its top-left corner at pixel (100, 50).
const FIGURE = {name: 'datasheet.pdf', page: 2, width: 4700, height: 700, dpi: 600};
const SCALE = {fit: [{a: {x: 100, y: 50}, b: {x: 4500, y: 50}, mm: 440}], proof: {a: {x: 100, y: 50}, b: {x: 100, y: 486}, mm: 43.6}};

test('a figure the page opens becomes a source underlay the agent places by tools, and it survives a reload', async () => {
  const store = memory();
  const s = await open({store});
  assert.match((await s.call('set_panel', PANEL)).refused, /No device is started/);
  await s.start(DEVICE);
  assert.equal(s.view().underlay, null);
  assert.ok(!s.tools().some(t => t.name.startsWith('underlay_')), 'no figure, no underlay tools');
  s.figure(FIGURE);
  assert.deepEqual(s.tools().map(t => t.name), ['set_panel', 'submit_stage_for_review', 'underlay_set_scale', 'underlay_measure',
    'underlay_orthographic', 'underlay_set_origin', 'underlay_shift', 'underlay_rescale', 'underlay_status']);
  assert.equal(s.view().underlay.placement, null, 'no scale yet, so no place under the model');
  const scaled = await s.call('underlay_set_scale', SCALE);
  assert.equal(scaled.ok, true);
  assert.equal(scaled.result.pxPerMm, 10);
  await s.call('underlay_set_origin', {x: 100, y: 50});
  assert.deepEqual(s.view().underlay.placement, {x: -10, y: -5, width: 470, height: 70, mmPerPx: 0.1});
  assert.deepEqual((await s.call('underlay_measure', {a: {x: 100, y: 50}, b: {x: 4500, y: 50}})).result, {ok: true, mm: 440, dx: 440, dy: 0});
  assert.match((await s.call('underlay_measure', {a: {x: -1, y: 0}, b: {x: 1, y: 1}})).refused, /outside the figure/);
  await s.call('submit_stage_for_review', {});
  assert.ok(s.tools().some(t => t.name === 'underlay_shift'), 'the underlay can still be put right during a review');
  await s.saved();
  const again = await open({store});
  assert.deepEqual(again.view().underlay, s.view().underlay);
  assert.deepEqual(again.view().underlay.figure, FIGURE);
});
