// THE STAGED ADD A DEVICE PAGE'S SESSION (Portrayal #1989, spec #1984): what
// an agent connection attaches to. Driven from outside, as an agent and a
// visitor would: tools are called, messages typed, verdicts given, and the
// asserts are on what comes back and on what the page is told to show. The
// stages are the vendored build's own (assets/dist/proposal/stages.json); lint
// is scripted, so no Python and no model runs here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createSession, knownDevice} from '../../site/add/staged-session.js';

const STAGES = JSON.parse(readFileSync(new URL('../../assets/dist/proposal/stages.json', import.meta.url), 'utf8'));
const SHEET = 'datasheet.pdf';
const DEVICE = {vendor: 'acme', name: 'sw-48', manufacturer: 'Acme', model: 'SW-48'};
const SET_DEVICE = {...DEVICE, form: 'fixed', document: SHEET, page: 1};
const FACTS = {'part-numbers': 'SW-48-AC', width: '440 mm', height: '43.6 mm', depth: '300 mm', 'rack-units': '1',
  power: '150 W', airflow: 'front to back'};
const PANEL = {width: 440, height: 43.6, depth: 300, ru: 1, source: 'Datasheet p. 2, table 1'};
// A figure of a 440 x 43.6 mm panel drawn at 10 px/mm, its top-left corner at pixel (100, 50).
const FIGURE = {width: 4700, height: 700, dpi: 600};
const SCALE = {fit: [{a: {x: 100, y: 50}, b: {x: 4500, y: 50}, mm: 440}], proof: {a: {x: 100, y: 50}, b: {x: 100, y: 486}, mm: 43.6}};

// What the page answers the kit's tools, scripted: the library holds nothing,
// and one document with one figure on page 2.
const host = (over = {}) => ({
  known: async () => null,
  figure: async () => FIGURE,
  list: async () => [{document: SHEET, kind: 'pdf', pages: 4}],
  text: async ({document, page}) => ({document, page, text: 'Dimensions: 440 x 43.6 x 300 mm'}),
  look: async ({document, page}) => ({document, page, width: 4700, height: 700, reduction: 3, image: {mediaType: 'image/png', data: 'AAAA'}}),
  ...over,
});

// A store that keeps what it is given, as the browser's does.
function memory() {
  let doc = null;
  return {load: async () => doc, save: async d => { doc = structuredClone(d); }, saves: () => doc};
}
const clean = async () => ({problems: []});
const open = (over = {}) => createSession({stages: STAGES, lint: clean, store: memory(), host: host(), ...over});

// The device named and every fact stated: the sources stage, short of its figure.
async function stated(s) {
  assert.equal((await s.call('set_device', SET_DEVICE)).ok, true);
  for (const [fact, value] of Object.entries(FACTS)) await s.call('set_fact', {fact, value, document: SHEET, page: 3});
}
// The sources stage approved, with its figure aligned or with none, so the panel stage is open.
async function sourced(s, {figure = false} = {}) {
  await stated(s);
  if (figure) {
    await s.call('choose_figure', {document: SHEET, page: 2, view: 'face-on'});
    await s.call('underlay_set_scale', SCALE);
    await s.call('underlay_orthographic', {box: [100, 50, 4500, 486], width: 440, height: 43.6});
    await s.call('underlay_set_origin', {x: 100, y: 50});
  } else await s.call('no_figure', {reason: 'only a photograph'});
  assert.equal((await s.call('submit_stage_for_review', {})).result.review, 'open');
  assert.equal(s.verdict({approved: true}).ok, true);
  assert.deepEqual(await s.next({timeoutMs: 5}), {type: 'verdict', stage: 'sources', approved: true, next: 'panel'});
}

const SOURCE_TOOLS = ['list_sources', 'read_page', 'look_at_page', 'set_device', 'set_fact', 'set_gap', 'choose_figure',
  'no_figure', 'underlay_set_scale', 'underlay_measure', 'underlay_orthographic', 'underlay_set_origin', 'underlay_shift',
  'underlay_rescale', 'underlay_status', 'submit_stage_for_review'];
const PANEL_TOOLS = ['set_panel', 'underlay_measure', 'underlay_status', 'submit_stage_for_review'];

test('the work opens on the sources stage with no start form: the agent names the device by a tool', async () => {
  const s = await open();
  assert.equal(s.view().device, null);
  assert.equal(s.view().stage.id, 'sources');
  assert.deepEqual(s.tools().map(t => t.name), SOURCE_TOOLS);
  assert.match((await s.call('set_panel', PANEL)).refused, /belongs to the panel stage, which is not open yet/);
  const named = await s.call('set_device', SET_DEVICE);
  assert.deepEqual(named.result.device, {...DEVICE, profile: 'networking'});
  assert.deepEqual(s.view().device, {...DEVICE, profile: 'networking'});
  await s.call('set_fact', {fact: 'power', value: '150 W', document: SHEET, page: 3});
  await s.call('set_gap', {fact: 'airflow', note: 'no document states it'});
  assert.deepEqual(s.view().sources.facts, [{fact: 'power', value: '150 W', document: SHEET, page: 3}]);
  assert.deepEqual(s.view().sources.gaps, [{fact: 'airflow', note: 'no document states it'}]);
});

test('the person is told before anything is drawn when the library holds the device or it is a modular chassis', async () => {
  const held = await open({host: host({known: async () => ({ref: 'acme/sw-48'})})});
  await held.call('set_device', SET_DEVICE);
  assert.deepEqual(held.view().sources.stops.map(x => x.id), ['in-library']);
  assert.match(held.view().sources.stops[0].says, /Acme SW-48 is already in the library, as acme\/sw-48/);
  const modular = await open();
  await modular.call('set_device', {...SET_DEVICE, form: 'modular'});
  assert.deepEqual(modular.view().sources.stops.map(x => x.id), ['modular']);
  for (const [fact, value] of Object.entries(FACTS)) await modular.call('set_fact', {fact, value, document: SHEET, page: 3});
  await modular.call('no_figure', {reason: 'none'});
  const r = await modular.call('submit_stage_for_review', {});
  assert.equal(r.result.review, 'not open', 'the panel stage cannot be reached');
  assert.equal(modular.view().files.length, 0);
});

test('the library is searched by the folder the agent chose and by the maker and model as printed', async () => {
  const devices = [{ns: 'acme', name: 'sw-48-ac', manufacturer: 'Acme', model: 'SW-48'}, {ns: 'cisco', name: 'n9k', manufacturer: 'Cisco', model: 'N9K'}];
  assert.deepEqual(knownDevice(devices, {vendor: 'cisco', name: 'n9k', manufacturer: 'Cisco Systems', model: 'Nexus'}), {ref: 'cisco/n9k'});
  assert.deepEqual(knownDevice(devices, {vendor: 'acme', name: 'sw-48', manufacturer: 'ACME', model: 'sw-48'}), {ref: 'acme/sw-48-ac'});
  assert.equal(knownDevice(devices, {vendor: 'acme', name: 'sw-24', manufacturer: 'Acme', model: 'SW-24'}), null);
});

test('the person is told once that the pages are sent to their model provider, and no page is read before', async () => {
  const store = memory();
  const s = await open({store});
  assert.equal(s.view().told.provider, false);
  const early = await s.call('read_page', {document: SHEET, page: 3});
  assert.match(early.refused, /has not been told yet that the pages you read are sent to their model provider/);
  assert.match((await s.call('look_at_page', {document: SHEET, page: 2})).refused, /has not been told yet/);
  assert.equal((await s.call('list_sources', {})).ok, true, 'naming the documents sends no page');
  s.tell('provider');
  assert.equal(s.view().told.provider, true);
  assert.equal((await s.call('read_page', {document: SHEET, page: 3})).result.text, 'Dimensions: 440 x 43.6 x 300 mm');
  assert.equal((await s.call('look_at_page', {document: SHEET, page: 2})).result.image.data, 'AAAA');
  await s.saved();
  assert.ok(!JSON.stringify(store.saves()).includes('Dimensions: 440'), 'no page text is saved with the work');
  const again = await open({store});
  assert.equal(again.view().told.provider, true, 'told once: a reload does not ask again');
  await again.startOver();
  assert.equal(again.view().told.provider, true, 'nor does a new device');
});

test('an agent is given the open stage\'s tools, and a call changes what the page shows', async () => {
  const s = await open();
  await sourced(s);
  const names = s.tools().map(t => t.name);
  assert.deepEqual(names, PANEL_TOOLS);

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
  assert.deepEqual(s.tools({chat: true}).map(t => t.name), ['wait_for_person', 'say', ...SOURCE_TOOLS]);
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
  await sourced(s);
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
  assert.match(s.verdict({approved: true}).refused, /No stage review is open/);
  await sourced(s);
  await s.call('set_panel', PANEL);
  await s.call('submit_stage_for_review', {});
  assert.equal(s.verdict({notes: 'About 2 mm too wide.'}).ok, true);
  assert.deepEqual(await s.next({timeoutMs: 5}),
                   {type: 'verdict', stage: 'panel', approved: false, notes: 'About 2 mm too wide.'});
  assert.equal(s.view().review, null);
  assert.deepEqual(s.tools().map(t => t.name), PANEL_TOOLS, 'the stage is open again');
  await s.call('set_panel', {...PANEL, width: 438});
  await s.call('submit_stage_for_review', {});
  s.verdict({approved: true});
  assert.deepEqual(await s.next({timeoutMs: 5}), {type: 'verdict', stage: 'panel', approved: true, next: null});
  assert.equal(s.view().stage, null, 'every stage is approved');
  assert.deepEqual(s.view().chat.map(c => [c.from, c.text]), [
    ['review', 'Sources stage approved.'],
    ['review', 'Panel stage, not approved: About 2 mm too wide.'],
    ['review', 'Panel stage approved.'],
  ]);
});

test('the action list is the open stage\'s calls, each with words and with what it changed', async () => {
  const lint = failing();
  const s = await open({lint});
  await sourced(s);
  const at = s.record().actions.length;
  await s.call('set_panel', PANEL);
  await s.call('set_panel', {...PANEL, width: -1});
  await s.call('submit_stage_for_review', {});
  lint.fail = false;
  await s.call('set_panel', {width: 438, height: 43.6, depth: 300, mount: 'desktop', source: PANEL.source});
  await s.call('submit_stage_for_review', {});
  s.verdict({notes: 'Too wide.'});
  assert.deepEqual(s.view().actions, [
    {index: at + 0, stage: 'panel', kind: 'call', ok: true, words: 'set_panel: 440 x 43.6 x 300 mm, 1 RU, rack',
     detail: 'Datasheet p. 2, table 1', change: {face: 'front', box: {x: 0, y: 0, w: 440, h: 43.6}}},
    {index: at + 1, stage: 'panel', kind: 'call', ok: false, words: 'set_panel was refused',
     detail: 'set_panel: `width` must be more than 0, got -1.', change: null},
    {index: at + 2, stage: 'panel', kind: 'submit', ok: false, words: 'Submitted for review: 1 check failure, no review opened',
     detail: 'L125 line 9: no rack units', change: null},
    {index: at + 3, stage: 'panel', kind: 'call', ok: true, words: 'set_panel: 438 x 43.6 x 300 mm, desktop',
     detail: 'Datasheet p. 2, table 1', change: {face: 'front', box: {x: 0, y: 0, w: 438, h: 43.6}}},
    {index: at + 4, stage: 'panel', kind: 'submit', ok: true, words: 'Submitted for review: checks passed, review opened',
     detail: '', change: null},
    {index: at + 5, stage: 'panel', kind: 'verdict', ok: false, words: 'Not approved', detail: 'Too wide.', change: null},
  ]);
});

test('the action list of the sources stage says what was named, stated, missing and aligned', async () => {
  const s = await open();
  await s.call('set_device', SET_DEVICE);
  await s.call('set_fact', {fact: 'power', value: '150 W', document: SHEET, page: 3, where: 'Table 2'});
  await s.call('set_gap', {fact: 'airflow', note: 'no document states it'});
  s.tell('provider');
  await s.call('read_page', {document: SHEET, page: 3});
  await s.call('choose_figure', {document: SHEET, page: 2, figure: 'Figure 1', view: 'face-on'});
  await s.call('underlay_set_scale', SCALE);
  await s.call('underlay_set_origin', {x: 100, y: 50});
  assert.deepEqual(s.view().actions.map(a => [a.words, a.detail]), [
    ['set_device: Acme SW-48, a fixed device, as acme/sw-48', 'datasheet.pdf, page 1'],
    ['set_fact: power is 150 W', 'datasheet.pdf, page 3, Table 2'],
    ['set_gap: airflow was not found', 'no document states it'],
    ['read_page: datasheet.pdf, page 3', ''],
    ['choose_figure: datasheet.pdf, page 2, Figure 1, face-on', '4700 x 700 px'],
    ['underlay_set_scale: 10 pixels to the millimetre, proved', 'A known 43.6 mm measures 43.6 mm.'],
    ['underlay_set_origin: the face corner is at pixel 100, 50', ''],
  ]);
});

test('work is saved after every step, and a reload returns to the same stage and the same pending review', async () => {
  const store = memory();
  const s = await open({store});
  assert.equal(s.view().device, null);
  await sourced(s);
  await s.saved();
  assert.deepEqual(store.saves().record.device.name, 'sw-48', 'saved in the first stage');
  const at = s.record().actions.length;
  await s.call('set_panel', PANEL);
  await s.saved();
  assert.equal(store.saves().record.actions.length, at + 1, 'saved after a call');
  s.person('Is that the chassis or the rack face?');
  s.say('The chassis.');
  s.person('Fine, submit it.');
  await s.next({timeoutMs: 5});                         // the agent took the first message only
  await s.call('submit_stage_for_review', {});
  await s.saved();

  // a reload asks the page nothing again: no host is given
  const again = await open({store, host: {}});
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
  const kept = {format: 2, record: {format: 2, device: null, actions: [{stage: 'sources', type: 'call', tool: 'gone', args: {}, ok: true, result: 1}]}, chat: [], inbox: []};
  await store.save(kept);
  const s = await open({store});
  assert.equal(s.view().device, null);
  assert.equal(s.view().stage.id, 'sources', 'the page opens on a new work');
  assert.match(s.view().notice, /could not be reopened/);
  assert.match(s.view().notice, /action 1 of 1/);
  // nothing is built over it, because nothing built now would be saved
  assert.deepEqual(s.tools(), []);
  assert.match((await s.call('set_device', SET_DEVICE)).refused, /saved work that could not be reopened.*start a new device/);
  await s.saved();
  assert.deepEqual(store.saves(), kept, 'and the saved work is untouched until the person starts over');
  await s.startOver();
  assert.equal((await s.call('set_device', SET_DEVICE)).ok, true);
  await s.saved();
  assert.equal(store.saves().record.actions.length, 1);
  // work saved before the device was named by a tool says so, too
  await store.save({format: 1, record: {format: 1, device: DEVICE, actions: []}, chat: [], inbox: []});
  assert.match((await open({store})).view().notice, /could not be reopened: it is in format 1/);
});

test('the agent chooses the figure and aligns it: the page shows it under the model, and it survives a reload', async () => {
  const store = memory();
  const asked = [];
  const s = await open({store, host: host({figure: async a => { asked.push(a); return FIGURE; }})});
  assert.equal(s.view().underlay, null);
  assert.match((await s.call('underlay_measure', {a: {x: 0, y: 0}, b: {x: 1, y: 1}})).refused, /no figure is chosen/);
  await s.call('choose_figure', {document: SHEET, page: 2, view: 'face-on'});
  assert.deepEqual(asked, [{document: SHEET, page: 2}]);
  assert.deepEqual(s.view().underlay.figure, {name: SHEET, page: 2, ...FIGURE});
  assert.equal(s.view().underlay.placement, null, 'no scale yet, so no place under the model');
  const scaled = await s.call('underlay_set_scale', SCALE);
  assert.equal(scaled.result.pxPerMm, 10);
  await s.call('underlay_orthographic', {box: [100, 50, 4500, 486], width: 440, height: 43.6});
  await s.call('underlay_set_origin', {x: 100, y: 50});
  assert.deepEqual(s.view().underlay.placement, {x: -10, y: -5, width: 470, height: 70, mmPerPx: 0.1});
  assert.equal(s.view().underlay.use, 'measure');
  assert.deepEqual((await s.call('underlay_measure', {a: {x: 100, y: 50}, b: {x: 4500, y: 50}})).result, {ok: true, mm: 440, dx: 440, dy: 0});
  assert.match((await s.call('underlay_measure', {a: {x: -1, y: 0}, b: {x: 1, y: 1}})).refused, /outside the figure/);
  // aligning is the stage's work: it is in the action list, and it stops while the review waits
  assert.ok(s.view().actions.some(a => a.words.startsWith('underlay_set_scale')));
  await stated(s);
  await s.call('submit_stage_for_review', {});
  assert.match((await s.call('underlay_shift', {dx: 2})).refused, /waiting for its stage review/);
  // the person corrects it in words, and the agent moves it
  s.verdict({notes: 'The figure is about 2 mm too far right.'});
  assert.equal((await s.call('underlay_shift', {dx: -2})).result.placement.x, -12);
  await s.saved();
  const again = await open({store, host: {}});
  assert.deepEqual(again.view().underlay, s.view().underlay);
});

test('with no face-on figure, or an angled one, the work goes on and the face is marked', async () => {
  const none = await open();
  await sourced(none);
  assert.equal(none.view().underlay, null);
  assert.equal(none.view().sources.unchecked, 'Not checked against a drawing: there is no face-on figure (only a photograph).');
  assert.equal(none.view().stage.id, 'panel');
  const angled = await open();
  await angled.call('choose_figure', {document: SHEET, page: 2, view: 'angled'});
  assert.equal(angled.view().underlay.use, 'count');
  assert.match(angled.view().sources.unchecked, /used to count and order ports only/);
  assert.match((await angled.call('underlay_set_scale', SCALE)).refused, /cannot be scaled or measured/);
});

test('starting over gives a new work on the sources stage and forgets the chat', async () => {
  const store = memory();
  const s = await open({store});
  await sourced(s);
  s.person('Hello.');
  await s.startOver();
  assert.equal(s.view().device, null);
  assert.equal(s.view().stage.id, 'sources');
  assert.deepEqual(s.view().chat, []);
  assert.equal(await s.next({timeoutMs: 5}), null);
  await s.saved();
  assert.deepEqual(store.saves().record.actions, []);
});

test('a connection can tell a new work from the same work whose device was just named', async () => {
  const store = memory();
  const s = await open({store});
  const first = s.view().work;
  await s.call('set_device', SET_DEVICE);
  assert.equal(s.view().work, first, 'naming the device is the same work');
  await s.saved();
  assert.equal((await open({store})).view().work, first, 'and so is a reload');
  await s.startOver();
  assert.notEqual(s.view().work, first);
  await s.saved();
  assert.equal((await open({store})).view().work, s.view().work);
});

test('every tool the session can ever offer is listed once, for a connection that declares its tools once', async () => {
  const s = await open();
  const names = s.tools({all: true}).map(t => t.name);
  assert.deepEqual(names, [...SOURCE_TOOLS.slice(0, -1), 'set_panel', 'submit_stage_for_review']);
});
