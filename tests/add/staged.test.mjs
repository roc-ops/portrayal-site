// THE STAGED ADD A DEVICE PAGE'S SESSION (Portrayal #1989, spec #1984): what
// an agent connection attaches to. Driven from outside, as an agent and a
// visitor would: tools are called, messages typed, verdicts given, and the
// asserts are on what comes back and on what the page is told to show. The
// stages are the vendored build's own (assets/dist/proposal/stages.json); lint
// is scripted, so no Python and no model runs here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createSession, knownDevice, libraryPart, DOC_FORMAT, SAY, SUBMIT, WAIT} from '../../site/add/staged-session.js';
import * as kit from '../../vendor/proposal.js';
import {actionLine} from '../../site/add/staged-actions.js';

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
// the stages after the front face (Portrayal #1996): the rear, the other four faces and the audit
const LATER = ['rear-panel', 'rear-cutouts', 'rear-silkscreen', 'rear-components', 'faces', 'audit'];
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

const SOURCE_TOOLS = ['list_sources', 'read_page', 'look_at_page', 'set_device', 'set_fact', 'set_gap', 'cite_document', 'choose_figure',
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

test('a device the library already holds is told to the person, who may carry on; a modular chassis stops the work', async () => {
  const held = await open({host: host({known: async () => ({ref: 'acme/sw-48'})})});
  await held.call('set_device', SET_DEVICE);
  // told before anything is drawn, and not a stop: the library's device will be used in place of theirs
  assert.deepEqual(held.view().sources.stops, []);
  assert.deepEqual(held.view().sources.notices.map(x => x.id), ['in-library']);
  assert.match(held.view().sources.notices[0].says, /Acme SW-48 is already in the library, as acme\/sw-48\. The work can carry on, and the library's device is then used in place of this one\./);
  for (const [fact, value] of Object.entries(FACTS)) await held.call('set_fact', {fact, value, document: SHEET, page: 3});
  await held.call('no_figure', {reason: 'none'});
  assert.equal((await held.call('submit_stage_for_review', {})).result.review, 'open');
  assert.deepEqual(held.view().review.notices.map(x => x.id), ['in-library'], 'the review says what approving it chooses');
  assert.equal(held.verdict({approved: true}).ok, true);
  assert.equal(held.view().stage.id, 'panel', 'the person carried on');
  const modular = await open();
  await modular.call('set_device', {...SET_DEVICE, form: 'modular'});
  assert.deepEqual(modular.view().sources.stops.map(x => x.id), ['modular']);
  for (const [fact, value] of Object.entries(FACTS)) await modular.call('set_fact', {fact, value, document: SHEET, page: 3});
  await modular.call('no_figure', {reason: 'none'});
  const r = await modular.call('submit_stage_for_review', {});
  assert.equal(r.result.review, 'not open', 'the panel stage cannot be reached');
  assert.equal(modular.view().files.length, 0);
});

test('the page takes the kit\'s facts from the kit: the record format, the library match and the agent rules', async () => {
  // the saved work is in the format of the kit's action record, by reference and not by a second number
  assert.equal(DOC_FORMAT, kit.RECORD_FORMAT);
  // "already in the library" is the kit's own function, so a checkout stops at the same devices
  assert.equal(knownDevice, kit.knownDevice);
  // the rules both connections state, and the rear's sentence in a rear stage only
  const s = await open();
  assert.deepEqual(s.rules(), {rules: STAGES.agent.rules, rear: ''});
  assert.equal(s.rules({face: 'rear'}).rear, STAGES.agent.rear);
  // the chat tools are named once
  assert.deepEqual(s.tools({chat: true}).slice(0, 2).map(t => t.name), [WAIT, SAY]);
  assert.equal(s.tools({all: true}).at(-1).name, SUBMIT);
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
  assert.deepEqual(await s.next({timeoutMs: 5}), {type: 'verdict', stage: 'panel', approved: true, next: 'ears'});
  assert.equal(s.view().stage.id, 'ears', 'the next stage is open');
  assert.deepEqual(s.view().chat.map(c => [c.from, c.text]), [
    ['review', 'Sources stage approved.'],
    ['review', 'Panel stage, not approved: About 2 mm too wide.'],
    ['review', 'Panel stage approved.'],
  ]);
});

const EARS = {ears: 'separate', positions: [{name: 'flush', at: 0, default: true}], source: 'Install guide p. 12, figure 4'};
const approve = async s => {
  assert.equal((await s.call('submit_stage_for_review', {})).result.review, 'open');
  assert.equal(s.verdict({approved: true}).ok, true);
  return s.next({timeoutMs: 5});
};

test('the person reopens an approved stage: the agent is told, and the figure can be moved after its approval', async () => {
  const s = await open();
  await sourced(s, {figure: true});
  await s.call('set_panel', PANEL);
  await s.call('submit_stage_for_review', {});
  // at the panel review the person sees the figure lies 2 mm too far right
  assert.match((await s.call('underlay_shift', {dx: -2})).refused, /belongs to the sources stage, which is approved and protected/);
  assert.match((await s.call('reopen_stage', {stage: 'sources'})).refused, /no tool named reopen_stage/, 'only the person reopens');
  assert.deepEqual(s.view().stages.map(x => [x.id, x.state]), [['sources', 'approved'], ['panel', 'review'], ['ears', 'waiting'], ['cutouts', 'waiting'],
    ['silkscreen', 'waiting'], ['components', 'waiting'], ...LATER.map(id => [id, 'waiting'])]);
  assert.match(s.reopen('ears').refused, /The ears stage is not approved, so there is nothing to reopen/);
  assert.deepEqual(s.reopen('sources'), {ok: true, reopened: 'sources', closed: 'panel', kept: []});
  assert.deepEqual(await s.next({timeoutMs: 5}), {type: 'reopened', stage: 'sources', closed: 'panel', kept: [],
    say: 'The person reopened the sources stage, and its tools work again. Ask what to change if they have not said, make the change, then submit the stage for review. '
      + 'The review of the panel stage was closed: submit that stage again when it is open.'});
  assert.equal(s.view().chat.at(-1).text, 'Sources stage reopened.');
  assert.equal(s.view().review, null);
  assert.equal(s.view().stage.id, 'sources');
  assert.equal((await s.call('underlay_shift', {dx: -2})).result.placement.x, -12);
  assert.equal(s.view().underlay.placement.x, -12, 'the page draws the figure where it now lies');
  assert.deepEqual(s.view().actions.map(a => a.words).slice(-2), ['Reopened by the person', 'underlay_shift: moved -2 mm right, 0 mm down']);
  assert.deepEqual(await approve(s), {type: 'verdict', stage: 'sources', approved: true, next: 'panel'});
  assert.match(s.view().files[0].text, /width: 440/, 'the panel was kept');
});

test('reopening keeps the later stages: their checks run again, and only the one that fails comes back', async () => {
  const lint = async () => ({problems: lint.problems});
  lint.problems = [];
  const store = memory();
  const s = await open({lint, store});
  await sourced(s);
  await s.call('set_panel', PANEL);
  assert.equal((await approve(s)).next, 'ears');
  await s.call('set_ears', EARS);
  assert.equal((await approve(s)).next, 'cutouts');
  await s.call('add_cutout_row', {prefix: 'p', count: 3, x: 46, y: 12, w: 14.25, h: 10.4, pitch: 14.25});
  assert.equal((await approve(s)).next, 'silkscreen');

  assert.deepEqual(s.reopen('panel'), {ok: true, reopened: 'panel', closed: null, kept: ['ears', 'cutouts']});
  assert.match((await s.next({timeoutMs: 5})).say, /The ears and cutouts stages stay approved, and their checks run again when you submit\.$/);
  await s.call('set_panel', {...PANEL, width: 80});
  const off = {rule: 'L150', severity: 'error', line: 31, message: 'front: cutout p3 lies outside the face', hint: 'move it'};
  lint.problems = [off];
  const submitted = (await s.call('submit_stage_for_review', {})).result;
  assert.equal(submitted.review, 'open');
  assert.deepEqual(submitted.later.map(l => [l.stage, l.passed]), [['ears', true], ['cutouts', false]]);
  assert.match(submitted.say, /The stage review is open\..*If the person approves, the cutouts stage comes back to review, because its checks now fail\./);
  assert.deepEqual(s.view().review.later.map(l => [l.stage, l.passed]), [['ears', true], ['cutouts', false]], 'the page says so before the person approves');

  assert.deepEqual(s.verdict({approved: true}), {ok: true, approved: true, next: 'cutouts', returned: ['cutouts']});
  const event = await s.next({timeoutMs: 5});
  assert.deepEqual({...event, returned: event.returned.map(r => [r.stage, r.failures.map(f => f.message)])},
    {type: 'verdict', stage: 'panel', approved: true, next: 'cutouts', returned: [['cutouts', ['front: cutout p3 lies outside the face']]]});
  assert.equal(s.view().chat.at(-1).text, 'Panel stage approved. The cutouts stage comes back to review: its checks now fail.');
  assert.deepEqual(s.view().stages.map(x => x.state).slice(0, 6), ['approved', 'approved', 'approved', 'open', 'waiting', 'waiting']);
  assert.match((await s.call('set_ears', EARS)).refused, /approved and protected/, 'the ears passed, so they stay protected');
  // a reload returns to the same place: the reopening and what the later stages answered are in the saved record
  await s.saved();
  const again = await open({store, host: {}, lint: async () => { throw new Error('a reload asks lint nothing'); }});
  assert.deepEqual(again.view(), s.view());
  // the cutouts are open with what they held, and the agent takes the one off the face away
  lint.problems = [];
  assert.equal((await s.call('remove_cutouts', {ids: ['p3']})).result.count, 2);
  assert.deepEqual(await approve(s), {type: 'verdict', stage: 'cutouts', approved: true, next: 'silkscreen'});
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
  await s.call('cite_document', {document: SHEET, kind: 'datasheet', title: 'SW-48 Data Sheet', link: 'https://example.com/sw-48.pdf'});
  s.tell('provider');
  await s.call('read_page', {document: SHEET, page: 3});
  await s.call('choose_figure', {document: SHEET, page: 2, figure: 'Figure 1', view: 'face-on'});
  await s.call('underlay_set_scale', SCALE);
  await s.call('underlay_set_origin', {x: 100, y: 50});
  assert.deepEqual(s.view().actions.map(a => [a.words, a.detail]), [
    ['set_device: Acme SW-48, a fixed device, as acme/sw-48', 'datasheet.pdf, page 1'],
    ['set_fact: power is 150 W', 'datasheet.pdf, page 3, Table 2'],
    ['set_gap: airflow was not found', 'no document states it'],
    ['cite_document: datasheet.pdf is the datasheet, "SW-48 Data Sheet"', 'https://example.com/sw-48.pdf'],
    ['read_page: datasheet.pdf, page 3', ''],
    ['choose_figure: datasheet.pdf, page 2, Figure 1, face-on', '4700 x 700 px'],
    ['underlay_set_scale: 10 pixels to the millimetre, proved', 'A known 43.6 mm measures 43.6 mm.'],
    ['underlay_set_origin: the face corner is at pixel 100, 50', ''],
  ]);
});

test('the action list says what the ears and the kits are, and outlines each opening a cutout call added or moved', async () => {
  const s = await open();
  await sourced(s);
  await s.call('set_panel', PANEL);
  await approve(s);
  await s.call('set_ears', {...EARS, h: 40, y: 1.8});
  await s.call('add_kit', {ref: 'cisco/nxk-acc-kit-1ru@1', supply: 'optional'});
  await s.call('remove_kit', {ref: 'cisco/nxk-acc-kit-1ru@1'});
  assert.deepEqual(s.view().actions.map(a => [a.words, a.detail, a.change]), [
    ['set_ears: separate ears, 1 position, shipped flush', 'Install guide p. 12, figure 4\n40 mm high, from 1.8 mm above the bottom', null],
    ['add_kit: cisco/nxk-acc-kit-1ru@1, optional', '1 kit listed', null],
    ['remove_kit: cisco/nxk-acc-kit-1ru@1', 'no kit listed', null],
  ]);
  await approve(s);
  await s.call('set_cutout', {id: 'sys', x: 9.5, y: 31.5, w: 3, h: 3, shape: 'circle'});
  await s.call('add_cutout_row', {prefix: 'p', count: 3, x: 46, y: 12, w: 14.25, h: 10.4, pitch: 14.25});
  await s.call('move_cutouts', {ids: ['p1', 'p2', 'p3'], dx: 2});
  await s.call('remove_cutouts', {ids: ['sys']});
  assert.deepEqual(s.view().actions.map(a => [a.words, a.detail, a.change]), [
    ['set_cutout: sys, circle, 3 x 3 mm at 9.5, 31.5', '1 opening on the front face', {face: 'front', box: {x: 9.5, y: 31.5, w: 3, h: 3}}],
    ['add_cutout_row: p1 to p3, 3 openings of 14.25 x 10.4 mm on a 14.25 mm pitch', '4 openings on the front face',
     {face: 'front', box: {x: 46, y: 12, w: 42.75, h: 10.4}}],
    ['move_cutouts: p1, p2, p3 moved 2 mm right, 0 mm down', '4 openings on the front face', {face: 'front', box: {x: 48, y: 12, w: 42.75, h: 10.4}}],
    ['remove_cutouts: sys', '3 openings on the front face', null],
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
  assert.deepEqual(await again.next({timeoutMs: 5}), {type: 'verdict', stage: 'panel', approved: true, next: 'ears'});
});

test('a saved work the kit can no longer replay is kept aside, and the page starts empty and says why', async () => {
  const store = memory();
  const kept = {format: 3, record: {format: 3, device: null, actions: [{stage: 'sources', type: 'call', tool: 'gone', args: {}, ok: true, result: 1}]}, chat: [], inbox: []};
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
  // work an earlier version of the page saved says so, too: its record would not rebuild the same proposal (Portrayal #1998)
  await store.save({format: 2, record: {format: 2, device: DEVICE, actions: []}, chat: [], inbox: []});
  assert.match((await open({store})).view().notice, /could not be reopened: it is in format 2, and this page reads format 3/);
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
  assert.deepEqual(names, [...SOURCE_TOOLS.slice(0, -1), 'set_panel', 'set_ears', 'add_kit', 'remove_kit',
    'set_cutout', 'add_cutout_row', 'move_cutouts', 'remove_cutouts', 'no_cutouts',
    'set_legend', 'add_legend_row', 'set_mark', 'move_legends', 'remove_legends',
    'check_parts', 'build_component', 'set_group', 'place_component', 'fill_cutouts', 'set_bay', 'move_components', 'remove_components',
    // the rear, the other four faces and the audit (Portrayal #1996)
    'leave_face_out', 'state_face', 'cite_ports', 'finish_proposal',
    // the side run's own stages (Portrayal #1997): the part's body, then its face
    'set_part_body', 'set_part_element', 'remove_part_elements', 'drop_component',
    'draw_part_shape', 'print_part_text', 'move_part_drawing', 'remove_part_drawing', 'plain_part_face',
    'submit_stage_for_review']);
});

// ---- the silkscreen and the components (Portrayal #1995) ------------------------
// What the parts check answers the parts list below, as the kit's own check
// gives it: two cages the library holds and one port whose standard it lacks.
const PARTS_LIST = 'vendor: Acme\nmodel: SW-48\n- port: sfp | count: 2 | form: single | face: front\n- port: osfp-xd | count: 1 | form: single | face: front\n';
const line = (n, group, ref, more = {}) => ({n, text: '', kind: 'port', group, ref, marks: [], candidateFor: null, type: null, note: null,
  standard: null, count: 1, rows: 1, face: 'front', form: 'single', forms: null, choose: null, candidates: [], more: 0, reason: '', ...more});
const ANSWER = {format: 2, vendor: {name: 'Acme', ns: 'acme', known: false}, model: 'SW-48',
  lines: [line(3, 'in-library', 'std/sfp@1'),
    line(4, 'shared-candidate', 'acme/osfp-xd@1', {marks: ['shared candidate', 'new standard needed'], candidateFor: 'osfp-xd', type: 'other'})],
  counts: {'in-library': 1, 'new-vendor-component': 0, 'shared-candidate': 1, unsure: 0},
  newVendorComponents: [], sharedCandidates: [{ref: 'acme/osfp-xd@1', for: 'osfp-xd', newStandard: true, lines: [4]}],
  newStandards: ['osfp-xd'], unknownVendors: ['acme'], unread: []};
const parts = {parts: async () => ANSWER, component: async ({ref}) => (ref === 'std/sfp@1' ? {ref, size: {w: 14.5, h: 10}} : null)};

// The front face through its cutouts: three openings for ports, approved.
async function cut(s) {
  await sourced(s);
  await s.call('set_panel', PANEL);
  await approve(s);
  await s.call('set_ears', EARS);
  await approve(s);
  await s.call('add_cutout_row', {prefix: 'p', count: 3, x: 46, y: 12, w: 14.5, h: 10, pitch: 16});
  assert.equal((await approve(s)).next, 'silkscreen');
}

test('the action list says what was printed and what was placed, and outlines each on the drawing', async () => {
  const s = await open({host: host(parts)});
  await cut(s);
  await s.call('add_legend_row', {prefix: 'n', owner: 'p', count: 3, x: 53.25, y: 26, pitch: 16, size: 2});
  await s.call('set_legend', {id: 'model', text: 'SW-48', x: 420, y: 8, for: 'chassis'});
  await s.call('set_mark', {id: 'leader', path: 'M 0 0 H 15', x: 60, y: 27, for: ['p1', 'p2']});
  await s.call('move_legends', {ids: ['n1'], dy: 0.5});
  await s.call('remove_legends', {ids: ['leader']});
  assert.deepEqual(s.view().actions.map(a => [a.words, a.detail, a.change?.box ?? null]), [
    ['add_legend_row: n1 to n3, 3 legends for p1 to p3', '3 legends and marks on the front face', {x: 52.65, y: 24.56, w: 33.2, h: 1.64}],
    ['set_legend: model, "SW-48", for the whole unit', '4 legends and marks on the front face', {x: 416.7, y: 6.416, w: 6.6, h: 1.804}],
    ['set_mark: leader, a line or symbol for p1 and p2', '5 legends and marks on the front face', null],
    ['move_legends: n1 moved 0 mm right, 0.5 mm down', '5 legends and marks on the front face', {x: 52.65, y: 25.06, w: 1.2, h: 1.64}],
    ['remove_legends: leader', '4 legends and marks on the front face', null],
  ]);
  assert.equal((await approve(s)).next, 'components');

  await s.call('check_parts', {list: PARTS_LIST});
  await s.call('set_group', {id: 'sfp-plus', term: 'Port', role: 'traffic', attrs: {media: 'sfp-plus', speed: '10g'}});
  await s.call('fill_cutouts', {ids: ['p1', 'p2'], ref: 'std/sfp@1', group: 'sfp-plus'});
  await s.call('place_component', {id: 'p3', ref: 'acme/osfp-xd@1', x: 78, y: 12});
  await s.call('move_components', {ids: ['p3'], dx: 0.1});
  await s.call('remove_components', {ids: ['p3']});
  assert.deepEqual(s.view().actions.map(a => [a.words, a.detail, a.change?.box ?? null]), [
    ['check_parts: 2 lines: 1 in the library, 1 shared candidate', 'Shared candidate acme/osfp-xd@1, in place of osfp-xd (shared candidate, new standard needed)', null],
    ['set_group: sfp-plus, Port, traffic, numbered from 1', '', null],
    ['fill_cutouts: std/sfp@1 in p1 and p2', '2 parts on the front face', {x: 46, y: 12, w: 30.5, h: 10}],
    ['place_component: p3, acme/osfp-xd@1 at 78, 12', '3 parts on the front face', {x: 78, y: 12, w: 14.5, h: 10}],
    // the candidate is not built yet (tests/add/staged-side-run.test.mjs builds one), so nobody can say its
    // size, and it is outlined by the opening it is in
    ['move_components: p3 moved 0.1 mm right, 0 mm down', '3 parts on the front face', {x: 78, y: 12, w: 14.5, h: 10}],
    ['remove_components: p3', '2 parts on the front face', null],
  ]);
});

test('the person clicks a part to point at it, and their next message names it for the agent', async () => {
  const store = memory();
  const s = await open({host: host(parts), store});
  await cut(s);
  // what can be clicked is what the tools made, each with its box in the face's millimetres
  assert.deepEqual(s.view().pointable.map(x => [x.kind, x.id]), [['cutout', 'p1'], ['cutout', 'p2'], ['cutout', 'p3']]);
  assert.deepEqual(s.view().pointable[2].box, {x: 78, y: 12, w: 14.5, h: 10});
  assert.deepEqual(s.view().pointed, []);
  assert.deepEqual(s.point('cutout', 'p3'), {ok: true, pointed: true});
  assert.deepEqual(s.point('cutout', 'p1'), {ok: true, pointed: true});
  assert.deepEqual(s.point('cutout', 'p1'), {ok: true, pointed: false}, 'a second click takes it back');
  assert.match(s.point('cutout', 'p9').refused, /There is no cutout p9 on the drawing/);
  assert.deepEqual(s.view().pointed, [{kind: 'cutout', id: 'p3', says: 'the opening p3, 14.5 x 10 mm at 78, 12'}]);
  // it survives a reload, like the rest of the work
  await s.saved();
  assert.deepEqual((await open({store, host: {}})).view().pointed, s.view().pointed);

  s.person('this one is about 2 mm too far right');
  assert.deepEqual(await s.next({timeoutMs: 5}), {type: 'message', text: 'this one is about 2 mm too far right',
    pointed: [{kind: 'cutout', id: 'p3', says: 'the opening p3, 14.5 x 10 mm at 78, 12'}]});
  // the chat shows what they pointed at, and the pointing is used up
  assert.deepEqual(s.view().chat.at(-1), {from: 'person', text: 'this one is about 2 mm too far right', pointed: ['the opening p3, 14.5 x 10 mm at 78, 12']});
  assert.deepEqual(s.view().pointed, []);
  s.person('thanks');
  assert.deepEqual(await s.next({timeoutMs: 5}), {type: 'message', text: 'thanks'});

  // a thing that is gone is not pointed at any more
  s.point('cutout', 'p2');
  s.reopen('cutouts');
  assert.equal((await s.call('remove_cutouts', {ids: ['p2']})).ok, true);
  assert.deepEqual(s.view().pointed, []);
});

test('the person is told once that a shared candidate may be redrawn after they submit', async () => {
  const store = memory();
  const s = await open({host: host(parts), store});
  await cut(s);
  await approve(s);                 // nothing is printed on this face
  assert.deepEqual(s.view().candidates, []);
  assert.equal(s.view().told.candidate, false);
  await s.call('check_parts', {list: PARTS_LIST});
  assert.deepEqual(s.view().candidates, [{ref: 'acme/osfp-xd@1', for: 'osfp-xd', newStandard: true,
    marks: ['shared candidate', 'new standard needed'], built: false}]);
  s.tell('candidate');
  assert.equal(s.view().told.candidate, true);
  // told once: it is kept across a reload, and for the next device too
  await s.saved();
  assert.equal((await open({store, host: {}})).view().told.candidate, true);
  await s.startOver();
  assert.equal(s.view().told.candidate, true);
});

test('a library part\'s size is read from the published index, by its exact ref', () => {
  const components = [{ns: 'std', name: 'sfp', major: 'v1', size: {w: 14.5, h: 10, d: 41}}, {ns: 'std', name: 'sfp', major: 'v2', size: {w: 14.25, h: 10}},
    {ns: 'std', name: 'label', major: 'v1'}];
  assert.deepEqual(libraryPart(components, 'std/sfp@1'), {ref: 'std/sfp@1', size: {w: 14.5, h: 10}});
  assert.deepEqual(libraryPart(components, 'std/sfp@2'), {ref: 'std/sfp@2', size: {w: 14.25, h: 10}});
  // a part of the proposal's own, and one with no size, are not the library's to answer
  assert.equal(libraryPart(components, 'acme/osfp-xd@1'), null);
  assert.equal(libraryPart(components, 'std/label@1'), null);
});

// ---- the rear face, the other four faces and the audit (Portrayal #1996) -----------
test('a part that composes its opening off its centre is centred by that opening, as the checkout centres it', async () => {
  // a cage under a lamp band: the index publishes the opening it composes, and the kit centres THAT on the hole
  const components = [{ns: 'common', name: 'qsfp28-cage', major: 'v3', size: {w: 19, h: 14.5}, opening: {at: [0.25, 4.2], size: [18.5, 9.58]}}];
  const cage = libraryPart(components, 'common/qsfp28-cage@3');
  assert.deepEqual(cage, {ref: 'common/qsfp28-cage@3', size: {w: 19, h: 14.5}, opening: {at: [0.25, 4.2], size: [18.5, 9.58]}});
  const answer = {...ANSWER, lines: [line(3, 'in-library', 'common/qsfp28-cage@3')], sharedCandidates: [], counts: {'in-library': 1}};
  const s = await open({host: host({parts: async () => answer, component: async ({ref}) => libraryPart(components, ref)})});
  await sourced(s);
  await s.call('set_panel', PANEL);
  await approve(s);
  await s.call('set_ears', EARS);
  await approve(s);
  await s.call('set_cutout', {id: 'q1', x: 50, y: 20, w: 18.5, h: 9.58});
  await approve(s);
  await approve(s);
  await s.call('check_parts', {list: 'vendor: Acme\nmodel: SW-48\n- port: qsfp28 | count: 1 | face: front\n'});
  // the opening's centre is at 59.25, 24.79; the cage's own corner is 0.25 left of and 4.2 above the opening's
  assert.deepEqual((await s.call('place_component', {id: 'q1', ref: 'common/qsfp28-cage@3'})).result.component.at, [49.75, 15.8]);
});

// The front face approved through its components, with its figure aligned: the rear opens next.
const REAR_ANSWER = {...ANSWER, lines: [line(3, 'in-library', 'std/sfp@1'), line(4, 'in-library', 'common/psu-ac-650@3', {kind: 'part', face: 'rear'})],
  sharedCandidates: [], newStandards: [], counts: {'in-library': 2}};
const whole = {parts: async () => REAR_ANSWER, component: parts.component};
async function fronted(s) {
  await sourced(s, {figure: true});
  await s.call('set_panel', PANEL);
  await approve(s);
  await s.call('set_ears', EARS);
  await approve(s);
  await s.call('add_cutout_row', {prefix: 'p', count: 3, x: 46, y: 12, w: 14.5, h: 10, pitch: 16});
  await approve(s);
  await approve(s);
  await s.call('check_parts', {list: PARTS_LIST});
  await s.call('set_group', {id: 'sfp', term: 'Port', role: 'traffic', attrs: {media: 'sfp-plus'}});
  await s.call('fill_cutouts', {ids: ['p1', 'p2', 'p3'], ref: 'std/sfp@1', group: 'sfp'});
  assert.equal((await approve(s)).next, 'rear-panel');
}

test('the rear face is built after the front, with a figure of its own that the page draws under the rear', async () => {
  const store = memory();
  const s = await open({host: host(whole), store});
  await sourced(s, {figure: true});
  assert.equal(s.view().face, 'front');
  assert.match((await s.call('choose_figure', {document: SHEET, page: 4, view: 'face-on'})).refused, /belongs to the sources stage, which is approved and protected/);
  const t = await open({host: host(whole)});
  await fronted(t);
  // the page turns to the rear with the stage, and the rear has no figure yet: the front's is not drawn under it
  let v = t.view();
  assert.deepEqual([v.stage.id, v.stage.face, v.face, v.underlay], ['rear-panel', 'rear', 'rear', null]);
  assert.equal(v.underlays.front.figure.page, 2);
  assert.equal((await t.call('choose_figure', {document: SHEET, page: 4, view: 'face-on'})).result.face, 'rear');
  await t.call('underlay_set_scale', SCALE);
  await t.call('underlay_orthographic', {box: [100, 50, 4500, 486], width: 440, height: 43.6});
  await t.call('underlay_set_origin', {x: 100, y: 50});
  v = t.view();
  assert.deepEqual([v.underlay.figure.page, v.underlay.use, v.underlays.front.figure.page, v.underlays.rear.figure.page], [4, 'measure', 2, 4]);
  assert.equal(v.actions.at(-4).words, 'choose_figure: datasheet.pdf, page 4, face-on, for the rear face');
  assert.equal((await approve(t)).next, 'rear-cutouts');
  // the front's tools build the rear now, and what they made is outlined and pointed at on the rear
  await t.call('set_cutout', {id: 'gnd', x: 3, y: 30, w: 7, h: 7});
  v = t.view();
  assert.deepEqual(v.actions.at(-1).change, {face: 'rear', box: {x: 3, y: 30, w: 7, h: 7}});
  assert.deepEqual(v.pointable.filter(p => p.face === 'rear').map(p => p.id), ['gnd']);
  assert.equal(v.pointable.filter(p => p.face === 'front').length, 6);
  assert.match(v.files[0].text, /\n  rear:\n    size: \{w: 440, h: 43\.6\}\n    panel:\n      cutouts:\n      - \{id: gnd,/);
});

const SEARCHED = 'No view of this face in the datasheet or the install guide; every figure caption was read.';
// The rear with one supply bay and no figure, and three of the other four faces stated: the audit is open.
async function audited(s) {
  await fronted(s);
  await s.call('no_figure', {reason: 'the rear is only photographed'});
  await approve(s);
  await s.call('no_cutouts', {reason: 'The rear is one supply slot, install guide figure 6.'});
  await approve(s);
  await approve(s);
  await s.call('check_parts', {list: 'vendor: Acme\nmodel: SW-48\n- part: common/psu-ac-650 | count: 1 | face: rear\n'});
  await s.call('set_group', {id: 'psus', term: 'PSU', role: 'service'});
  await s.call('set_bay', {id: 'psu-1', x: 366.6, y: 2, w: 54, h: 40, accepts: ['common/psu-ac-650@3'], default: 'common/psu-ac-650@3', group: 'psus', number: 1});
  assert.equal((await approve(s)).next, 'faces');
  for (const face of ['top', 'left', 'right']) await s.call('state_face', {face, empty: SEARCHED});
  await s.call('leave_face_out', {face: 'bottom', reason: 'vendor-silent', note: 'No document shows the underside.', wanted: 'A photograph of the underside.'});
  assert.equal((await approve(s)).next, 'audit');
}

test('the action list says what a bay holds, what each of the other faces is, which ports were cited and how the proposal is finished', async () => {
  const s = await open({host: host(whole)});
  await audited(s);
  const record = s.record();
  const lines = Object.fromEntries(record.actions.map((a, i) => [a.tool, i]).filter(([tool]) => tool).map(([tool, i]) => [tool, actionLine(record.actions[i], i)]));
  assert.equal(lines.set_bay.words, 'set_bay: psu-1, 54 x 40 mm at 366.6, 2, with common/psu-ac-650@3 in it');
  assert.deepEqual(lines.set_bay.change, {face: 'rear', box: {x: 366.6, y: 2, w: 54, h: 40}});
  assert.equal(lines.no_cutouts.words, 'no_cutouts: the rear face has no opening');
  assert.equal(lines.state_face.words, 'state_face: the right face, 300 x 43.6 mm, nothing documented on it');
  assert.equal(lines.state_face.detail, SEARCHED);
  assert.equal(lines.leave_face_out.words, 'leave_face_out: the bottom face is left out (vendor-silent)');
  assert.equal(lines.leave_face_out.detail, 'No document shows the underside.\nWanted: A photograph of the underside.');
  // the audit: the ports the kit names, cited, and the proposal finished as a draft because a face is left out
  assert.deepEqual(s.view().ports.map(p => [p.face, p.id, p.name, p.source]), [['front', 'p1', 'Port 1', null], ['front', 'p2', 'Port 2', null], ['front', 'p3', 'Port 3', null]]);
  await s.call('cite_ports', {face: 'front', ids: ['p1', 'p2', 'p3'], document: SHEET, page: 2, where: 'Figure 1'});
  assert.match((await s.call('finish_proposal', {maturity: 'modelled'})).refused, /the bottom face is left out, so the proposal is not `modelled`/);
  await s.call('finish_proposal', {maturity: 'draft'});
  const [cited, , finished] = s.view().actions.slice(-3);
  assert.equal(cited.words, 'cite_ports: p1 to p3 on the front face, from datasheet.pdf, page 2, Figure 1');
  assert.equal(cited.detail, 'Every port is named beside a source.');
  assert.equal(finished.words, 'finish_proposal: finished as draft');
  assert.match(finished.detail, /^Missing: The bottom face is left out: No document shows the underside\./);
  const v = s.view();
  assert.deepEqual([v.finished.maturity, v.finished.clean, v.finished.faces.bottom, v.finished.faces.rear], ['draft', false, 'left-out', 'built']);
  assert.match(v.files[0].text, /^maturity: draft$/m);
});
