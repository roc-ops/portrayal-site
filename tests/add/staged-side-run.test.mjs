// A PART THE LIBRARY LACKS, BUILT IN A SIDE RUN ON THE PAGE (Portrayal #1997,
// spec #1984). The parts check answers a part the library does not hold as a
// new vendor component or as a shared candidate, and either is built inside
// the components stage through stages of its own, each with a stage review.
// Driven from outside, as an agent and a visitor would: tools are called,
// verdicts given, and the asserts are on what comes back and on what the page
// is told to show. Lint is scripted, so no Python and no model runs here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSession} from '../../site/add/staged-session.js';
import {reviewShown} from '../../site/add/staged-review.js';
import {STAGES, PSU, CAGE, host, lacking, toComponents} from './staged-work.mjs';

const memory = () => { let doc = null; return {load: async () => doc, save: async d => { doc = structuredClone(d); }}; };
const BODY = {class: 'psu', kind: 'module', w: 14.5, h: 10, description: 'Acme 150 W AC power supply.', source: 'Datasheet p. 7, figure 4'};
const GRILLE = {id: 'grille', shape: 'rect', x: 1.5, y: 1.5, w: 6, h: 7, fill: '#2a2d31'};

const approve = async s => {
  assert.equal((await s.call('submit_stage_for_review', {})).result.review, 'open');
  assert.equal(s.verdict({approved: true}).ok, true);
  return s.next({timeoutMs: 5});
};
// A work at the components stage, with two openings and the parts check run.
async function atComponents(over = {}) {
  const s = await createSession({stages: STAGES, lint: async () => ({problems: []}), store: memory(), host: host(lacking), ...over});
  await toComponents(s);
  return s;
}

test('a new vendor component is built in a side run: the tools follow the run, and each of its stages waits for the person', async () => {
  const s = await atComponents();
  const started = await s.call('build_component', {ref: PSU});
  assert.equal(started.result.stage, 'part-body');
  // the page is told which part the open stage is of, and the stage that waits for it
  assert.deepEqual([s.view().stage.id, s.view().stage.part], ['part-body', PSU]);
  assert.deepEqual(s.view().stages.at(-1), {id: 'components', title: 'The components', state: 'paused'});
  assert.deepEqual(s.view().runs.map(r => [r.part, r.state, r.stages.map(x => x.state)]), [[PSU, 'open', ['open', 'waiting']]]);
  assert.deepEqual(s.tools().map(t => t.name), ['set_part_body', 'set_part_element', 'remove_part_elements', 'drop_component', 'submit_stage_for_review']);
  assert.match((await s.call('place_component', {id: 'p1', ref: PSU})).refused, /waits while the part acme\/psu-150w@1 is built/);

  await s.call('set_part_body', BODY);
  assert.equal((await s.call('submit_stage_for_review', {})).result.review, 'open');
  assert.deepEqual([s.view().review.stage, s.view().review.part], ['part-body', PSU]);
  assert.equal(s.verdict({approved: true}).ok, true);
  // the verdict reaches the agent as every verdict does, and names the part
  assert.deepEqual(await s.next({timeoutMs: 5}), {type: 'verdict', stage: 'part-body', part: PSU, approved: true, next: 'part-face'});
  assert.equal(s.view().chat.at(-1).text, 'Part-body stage of acme/psu-150w@1 approved.');

  await s.call('draw_part_shape', GRILLE);
  assert.equal((await s.call('submit_stage_for_review', {})).result.review, 'open');
  s.verdict({approved: true});
  // the last approval ends the run: the agent is told the part is built and where the work is
  assert.deepEqual(await s.next({timeoutMs: 5}), {type: 'verdict', stage: 'part-face', part: PSU, approved: true, next: 'components',
    built: {part: PSU, run: 'component'},
    say: 'The part acme/psu-150w@1 is built, and the components stage is open again. Place the part with the tools of that stage.'});
  assert.equal(s.view().chat.at(-1).text, 'Part-face stage of acme/psu-150w@1 approved. The part is built.');
  assert.equal(s.view().stage.id, 'components');
  assert.deepEqual(s.view().runs.map(r => [r.part, r.state]), [[PSU, 'built']]);

  // the built part is placed, passes the parts check, and travels with the proposal
  assert.deepEqual((await s.call('place_component', {id: 'p1', ref: PSU})).result.component.at, [46, 12]);
  assert.deepEqual(s.view().files.map(f => [f.box, f.path]), [['device', 'acme/sw-48/device.yaml'],
    ['component', 'acme/psu-150w/v1/contract.yaml'], ['skin', 'acme/psu-150w/v1/skins/default.svg']]);
  assert.equal((await s.call('submit_stage_for_review', {})).result.passed, true);
});

test('a shared candidate goes through the same side run, and the action list says what was stated and drawn', async () => {
  const s = await atComponents();
  const started = await s.call('build_component', {ref: CAGE});
  assert.deepEqual(started.result.marks, ['shared candidate', 'new standard needed']);
  assert.match(started.result.say, /It may be redrawn after the proposal is submitted/);
  await s.call('set_part_body', {class: 'port', w: 14.5, h: 10, description: 'Acme OSFP-XD cage cutout.', source: 'no document states it', confidence: 'estimated'});
  await s.call('set_part_element', {id: 'opening', x: 0, y: 0, w: 14.5, h: 10, class: 'cutout'});
  assert.deepEqual(s.view().actions.map(a => [a.words, a.detail, a.change]), [
    ['set_part_body: port, 14.5 x 10 mm, is placed', 'no document states it (estimated)', null],
    ['set_part_element: opening, cutout, 14.5 x 10 mm at 0, 0', '1 element', null]]);
  await approve(s);
  await s.call('draw_part_shape', {id: 'collar', shape: 'path', x: 0, y: 0, path: 'M 0.4 0.4 h 13.7 v 9.2 h -13.7 z', stroke: '#8a4fd0', width: 0.7});
  await s.call('print_part_text', {id: 'name', text: 'XD', x: 7.25, y: 6, size: 2});
  await s.call('move_part_drawing', {ids: ['name'], dy: -0.5});
  await s.call('remove_part_drawing', {ids: ['name']});
  assert.deepEqual(s.view().actions.map(a => [a.words, a.detail]), [
    ['draw_part_shape: collar, a path at 0, 0', '1 shape or text on the part'],
    ['print_part_text: name, "XD" at 7.25, 6', '2 shapes and texts on the part'],
    ['move_part_drawing: name moved 0 mm right, -0.5 mm down', '2 shapes and texts on the part'],
    ['remove_part_drawing: name', '1 shape or text on the part']]);
  assert.equal((await approve(s)).built.part, CAGE);
  // back in the components stage the list is that stage's again, and starts with the run it opened
  assert.deepEqual(s.view().actions.map(a => a.words).slice(-1), ['build_component: acme/osfp-xd@1, a shared candidate in place of osfp-xd']);
  assert.deepEqual(s.view().candidates, [{ref: CAGE, for: 'osfp-xd', newStandard: true, marks: ['shared candidate', 'new standard needed'], built: true}]);
  // centred by the opening it draws, with no size from the library
  assert.deepEqual((await s.call('place_component', {id: 'p2', ref: CAGE})).result.component.at, [62, 12]);
});

test('a review of the run shows the part alone, as a picture that is never put in the page as markup', async () => {
  const s = await atComponents();
  await s.call('build_component', {ref: PSU});
  await s.call('set_part_body', BODY);
  await s.call('submit_stage_for_review', {});
  const render = async () => { throw new Error('a review of a part draws no device'); };
  const [outline, figures] = await reviewShown({view: s.view(), render});
  assert.deepEqual([outline.id, figures.id], ['part-outline', 'part-figures']);
  // the part's skin, whole, for the page to show as an image
  assert.match(outline.image, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" class="stage-picture part-picture" data-frame="mm" viewBox="0 0 14.5 10">/);
  assert.equal(outline.drawn, true);
  assert.deepEqual(figures.rows, [
    ['Part', 'acme/psu-150w@1, a module that seats in a bay'],
    ['Class', 'psu'],
    ['Size', '14.5 x 10 mm'],
    ['Source', 'Datasheet p. 7, figure 4 (datasheet)'],
    ['Elements', 'none named']]);
});

test('a part half built survives a reload, and only the person reopens a stage of a built one', async () => {
  const store = memory();
  const s = await atComponents({store});
  await s.call('build_component', {ref: PSU});
  await s.call('set_part_body', BODY);
  await s.saved();
  const again = await createSession({stages: STAGES, lint: async () => ({problems: []}), store, host: {}});
  assert.deepEqual([again.view().stage.id, again.view().stage.part], ['part-body', PSU]);
  assert.deepEqual(again.view().files.map(f => f.box), ['device', 'component', 'skin']);

  await approve(s);
  await s.call('draw_part_shape', GRILLE);
  await approve(s);
  assert.match((await s.call('build_component', {ref: PSU})).refused, /Only the person reopens a stage of a part/);
  assert.deepEqual(s.reopen('part-face', {part: PSU}), {ok: true, reopened: 'part-face', part: PSU, closed: null, kept: []});
  const told = await s.next({timeoutMs: 5});
  assert.deepEqual([told.type, told.stage, told.part], ['reopened', 'part-face', PSU]);
  assert.match(told.say, /^The person reopened the part-face stage of acme\/psu-150w@1, and its tools work again\./);
  assert.equal(s.view().chat.at(-1).text, 'Part-face stage of acme/psu-150w@1 reopened.');
  assert.equal(s.view().stage.id, 'part-face');
});

test('every tool of the side run is offered to a connection that declares its tools once', async () => {
  const s = await atComponents();
  const names = s.tools({all: true}).map(t => t.name);
  for (const name of ['build_component', 'set_part_body', 'set_part_element', 'remove_part_elements', 'drop_component',
    'draw_part_shape', 'print_part_text', 'move_part_drawing', 'remove_part_drawing', 'plain_part_face']) {
    assert.equal(names.filter(n => n === name).length, 1, name);
  }
  assert.equal(names.includes('add_candidate'), false, 'the whole-file hand-in is gone');
  assert.equal(names.at(-1), 'submit_stage_for_review');
});

// ---- the two connections ------------------------------------------------------------
// The provider, scripted: each request takes the next reply. No model is called.
function provider(replies) {
  const requests = [];
  const fetch = async (url, init) => {
    requests.push(JSON.parse(init.body));
    const r = replies.shift();
    if (!r) throw new Error('the script has no more replies');
    return new Response(JSON.stringify({id: `msg_${requests.length}`, type: 'message', role: 'assistant', model: 'claude-opus-5-5',
      stop_reason: 'end_turn', usage: {input_tokens: 100, output_tokens: 10}, ...r}), {status: 200});
  };
  return {fetch, requests};
}
const use = (id, name, input) => ({stop_reason: 'tool_use', content: [{type: 'tool_use', id, name, input}]});
const said = t => ({content: [{type: 'text', text: t}]});
async function until(what, cond) {
  for (let i = 0; i < 500; i++) {
    if (await cond()) return;
    await new Promise(r => setTimeout(r, 2));
  }
  assert.fail(`never happened: ${what}`);
}
// the text of the last user turn the provider was sent
const lastTurn = requests => requests.at(-1).messages.filter(m => m.role === 'user').at(-1).content
  .filter(c => c.type === 'text').map(c => c.text).join('\n');

test('by API key, the model is briefed on each stage of the run, told the part is built, and not given the components stage twice', async t => {
  const {createApiConnection} = await import('../../site/add/staged-api.js');
  const s = await atComponents();
  const p = provider([
    use('tu_1', 'build_component', {ref: PSU}), use('tu_2', 'set_part_body', BODY), use('tu_3', 'submit_stage_for_review', {}), said('The body is ready for your review.'),
    use('tu_4', 'draw_part_shape', GRILLE), use('tu_5', 'submit_stage_for_review', {}), said('The face is ready for your review.'),
    said('The supply is built. I will place it next.')]);
  const connection = createApiConnection({session: s, fetch: p.fetch, waitMs: 20, retryMs: 1});
  t.after(() => connection.stop());
  connection.connect('sk-ant-test-not-a-key');
  s.person('Build the power supply.');
  await until('the body went to review', () => s.view().review?.stage === 'part-body' && s.view().chat.at(-1).from === 'agent');
  // the run's tools were declared with the rest, at the conversation's first request
  assert.ok(p.requests[0].tools.some(x => x.name === 'set_part_body') && p.requests[0].tools.some(x => x.name === 'draw_part_shape'));
  // the stage the run opened on was briefed with the tool's answer, from the stage definitions
  const opened = p.requests[1].messages.at(-1).content;
  assert.equal(opened[0].type, 'tool_result');
  assert.match(opened.at(-1).text, /^\[From the page\]\n<stage id="part-body" title="The part's body">/);
  assert.match(opened.at(-1).text, /The body is the contract/);

  s.verdict({approved: true});
  await until('the face went to review', () => s.view().review?.stage === 'part-face' && s.view().chat.at(-1).from === 'agent');
  const face = p.requests.find(r => /approved the part-body stage of acme\/psu-150w@1/.test(lastTurn([r])));
  assert.match(lastTurn([face]), /The next stage is "The part's face"\./);
  assert.match(lastTurn([face]), /<stage id="part-face" title="The part's face">/);

  s.verdict({approved: true});
  await until('the model heard the part is built', () => s.view().chat.at(-1).text === 'The supply is built. I will place it next.');
  const back = lastTurn(p.requests);
  assert.match(back, /The person approved the part-face stage of acme\/psu-150w@1\. The part acme\/psu-150w@1 is built, and the components stage is open again\./);
  // the components stage was open before the run: its tools are named, and its long instructions are not sent again
  assert.match(back, /Tools open in this stage: check_parts, build_component/);
  assert.doesNotMatch(back, /Reuse before building/);
});
