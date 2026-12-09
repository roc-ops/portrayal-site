// DOWNLOAD AND SUBMIT on Add a device (Portrayal #1998, spec #1984). The whole
// work downloads as one zip: the proposal laid out as the library lays it
// out, the action record it was built by, what was said, and what the page
// says about the proposal for a maintainer. Driven from outside: a stand-in
// agent calls the session's tools, a stand-in person approves, and the asserts
// are on the zip's entries, as fflate reads them back. Lint is scripted, so no
// Python and no model runs here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSession} from '../../site/add/staged-session.js';
import {workEntries, readWork, submitState, SUBMISSION_FORMAT} from '../../site/add/staged-submit.js';
import {zipHolds} from '../../site/add/request.js';
import {proposalZip, readZip} from '../../site/add/zip.js';
import {unzipSync, strFromU8} from '../../vendor/three/addons/libs/fflate.module.js';
import {STAGES, SHEET, DEVICE, CAGE, LACKING_LIST, host, lacking} from './staged-work.mjs';

const memory = () => { let doc = null; return {load: async () => doc, save: async d => { doc = structuredClone(d); }, saves: () => doc}; };
const open = (over = {}) => createSession({stages: STAGES, lint: async () => ({problems: []}), store: memory(), host: host(lacking), ...over});
const LIBRARY = {date: '2026-11-30', commit: '17f95136b'};
const FACTS = {'part-numbers': 'SW-48-AC', width: '440 mm', height: '43.6 mm', depth: '300 mm', 'rack-units': '1', power: '150 W'};
const SCALE = {fit: [{a: {x: 100, y: 50}, b: {x: 4500, y: 50}, mm: 440}], proof: {a: {x: 100, y: 50}, b: {x: 100, y: 486}, mm: 43.6}};
const SEARCHED = 'No view of this face in the datasheet or the install guide; every figure caption was read.';
const NO_REAR = {face: 'rear', reason: 'needs-photo', note: 'The datasheet shows the front only.', wanted: 'A face-on photograph or drawing of the rear.'};

const approve = async s => {
  assert.equal((await s.call('submit_stage_for_review', {})).result.review, 'open');
  assert.equal(s.verdict({approved: true}).ok, true);
  return s.next({timeoutMs: 5});
};
const did = async (s, tool, args) => { const r = await s.call(tool, args); assert.equal(r.ok, true, `${tool}: ${r.refused}`); return r.result; };

/** The sources stage approved: the device, its facts and one gap, the datasheet
 *  cited by its title and link, and the front figure aligned. */
async function sourced(s, {figure = true} = {}) {
  await did(s, 'set_device', {...DEVICE, form: 'fixed', document: SHEET, page: 1});
  for (const [fact, value] of Object.entries(FACTS)) await did(s, 'set_fact', {fact, value, document: SHEET, page: 3, where: 'Table 2'});
  await did(s, 'set_gap', {fact: 'airflow', note: 'No document states a direction.'});
  await did(s, 'cite_document', {document: SHEET, kind: 'datasheet', title: 'SW-48 Data Sheet', link: 'https://example.com/sw-48.pdf'});
  if (figure) {
    await did(s, 'choose_figure', {document: SHEET, page: 2, figure: 'Figure 1', view: 'face-on'});
    await did(s, 'underlay_set_scale', SCALE);
    await did(s, 'underlay_orthographic', {box: [100, 50, 4500, 486], width: 440, height: 43.6});
    await did(s, 'underlay_set_origin', {x: 100, y: 50});
  } else await did(s, 'no_figure', {reason: 'only a photograph'});
  await approve(s);
}

/** A whole work: the front built over its figure with one port, a shared
 *  candidate for a standard nobody lists; no document shows the rear, so the
 *  proposal is finished as a draft and its audit is approved. */
async function finished(s, how) {
  await sourced(s, how);
  await did(s, 'set_panel', {width: 440, height: 43.6, depth: 300, ru: 1, source: 'Datasheet p. 3, Table 2'});
  await approve(s);
  await did(s, 'set_ears', {ears: 'separate', source: 'Install guide p. 12'});
  await approve(s);
  await did(s, 'set_cutout', {id: 'p1', x: 46, y: 12, w: 14.5, h: 10});
  await approve(s);
  await did(s, 'submit_stage_for_review', {});
  assert.equal(s.verdict({notes: 'Look for a legend once more.'}).ok, true);       // a review that was not approved at once
  await s.next({timeoutMs: 5});
  assert.equal((await approve(s)).next, 'components');
  await did(s, 'check_parts', {list: LACKING_LIST});
  await did(s, 'build_component', {ref: CAGE});
  await did(s, 'set_part_body', {class: 'port', w: 14.5, h: 10, description: 'Acme OSFP-XD cage cutout.', source: 'no document states it', confidence: 'estimated'});
  await did(s, 'set_part_element', {id: 'opening', x: 0, y: 0, w: 14.5, h: 10, class: 'cutout'});
  await approve(s);
  await did(s, 'draw_part_shape', {id: 'collar', shape: 'path', x: 0, y: 0, path: 'M 0.4 0.4 h 13.7 v 9.2 h -13.7 z', stroke: '#8a4fd0', width: 0.7});
  assert.equal((await approve(s)).built.part, CAGE);
  await did(s, 'set_group', {id: 'uplinks', term: 'Uplink', role: 'traffic'});
  await did(s, 'place_component', {id: 'p1', ref: CAGE, group: 'uplinks', number: 1});
  assert.equal((await approve(s)).next, 'rear-panel');
  await did(s, 'leave_face_out', NO_REAR);
  assert.equal((await approve(s)).next, 'faces');
  for (const face of ['top', 'bottom', 'left', 'right']) await did(s, 'state_face', {face, empty: SEARCHED});
  assert.equal((await approve(s)).next, 'audit');
  await did(s, 'cite_ports', {face: 'front', ids: ['p1'], document: SHEET, page: 2, where: 'Figure 1, callout 1'});
  await did(s, 'finish_proposal', {maturity: 'draft'});
  assert.equal((await approve(s)).next, null);
}

// `how` is the visitor's choice: {chat: true} is the tick box "Include what I typed on the page".
const entriesOf = (s, how = {}) => workEntries({view: s.view(), record: s.record(), library: LIBRARY, ...how});
const unzipped = (s, how) => Object.fromEntries(Object.entries(unzipSync(proposalZip(entriesOf(s, how)))).map(([name, bytes]) => [name, strFromU8(bytes)]));

test('the zip leaves out what was typed in the chat unless the visitor asks for it, and says which either way', async () => {
  const s = await open();
  await finished(s);
  s.person('My manager wants this by Friday.');
  // by default: the zip is attached to a public issue, so the chat stays in the browser
  const files = unzipped(s);
  assert.equal(files['chat.json'], undefined);
  assert.equal(Object.values(files).some(text => text.includes('My manager wants this by Friday.')), false, 'nothing in the zip quotes the chat');
  assert.equal(JSON.parse(files['submission.json']).chat, false);
  assert.ok(files['SUBMISSION.md'].includes(zipHolds({chat: false})));
  assert.match(zipHolds({chat: false}), /What was typed in the chat on the page is left out\./);
  // with the box ticked it travels, and the zip says so
  const all = unzipped(s, {chat: true});
  assert.deepEqual(JSON.parse(all['chat.json']).at(-1), {from: 'person', text: 'My manager wants this by Friday.'});
  assert.equal(JSON.parse(all['submission.json']).chat, true);
  assert.ok(all['SUBMISSION.md'].includes(zipHolds({chat: true})));
  assert.match(zipHolds({chat: true}), /It also holds what was typed in the chat on the page/);
  // either way the sentence says what a stage review's notes are: they are in the record, whatever the box says
  for (const chat of [false, true]) assert.match(zipHolds({chat}), /the stage reviews with the notes given in them/);
  assert.ok(files['record.json'].includes('Look for a legend once more.'));
});

test('the zip holds the proposal as the library lays it out, the action record, and nothing of a vendor document', async () => {
  const s = await open();
  await finished(s);
  s.person('Thank you.');
  const files = unzipped(s, {chat: true});
  assert.deepEqual(Object.keys(files).sort(), [
    'SUBMISSION.md',
    'chat.json',
    'components/acme/osfp-xd/v1/contract.yaml',
    'components/acme/osfp-xd/v1/skins/default.svg',
    'devices/acme/sw-48/device.yaml',
    'record.json',
    'submission.json',
  ]);
  // the proposal's files are the session's, byte for byte, and the record is the kit's action record
  const view = s.view();
  assert.equal(files['devices/acme/sw-48/device.yaml'], view.files[0].text);
  assert.equal(files['components/acme/osfp-xd/v1/contract.yaml'], view.files[1].text);
  assert.deepEqual(JSON.parse(files['record.json']), s.record());
  assert.deepEqual(JSON.parse(files['chat.json']).at(-1), {from: 'person', text: 'Thank you.'});
  // the zip says which formats it is in, so a later page can refuse one it does not read
  const sub = JSON.parse(files['submission.json']);
  assert.deepEqual([sub.format, sub.record, sub.library], [SUBMISSION_FORMAT, 3, LIBRARY]);
  assert.deepEqual(sub.device, {vendor: 'acme', name: 'sw-48', manufacturer: 'Acme', model: 'SW-48'});
});

const REAR_OUT = 'The rear face is left out: The datasheet shows the front only. Wanted: A face-on photograph or drawing of the rear.';
const UNCHECKED = 'Not checked against a drawing: there is no face-on figure (only a photograph).';

test('the zip lists what a maintainer owes the proposal: what a draft is missing, each shared candidate, each new standard, each face not checked against a drawing', async () => {
  const s = await open();
  await finished(s, {figure: false});
  const files = unzipped(s);
  const sub = JSON.parse(files['submission.json']);
  assert.deepEqual(sub.finished, {maturity: 'draft', clean: false, missing: [REAR_OUT],
    faces: {front: 'built', rear: 'left-out', top: 'stated', bottom: 'stated', left: 'stated', right: 'stated'}});
  assert.deepEqual(sub.unchecked, [{face: 'front', says: UNCHECKED}]);
  assert.deepEqual(sub.sharedCandidates, [{ref: CAGE, for: 'osfp-xd', newStandard: true, built: true}]);
  assert.deepEqual(sub.newStandards, ['osfp-xd']);
  // the same, in words, at the top of the page a maintainer reads first
  const md = files['SUBMISSION.md'];
  assert.match(md, /^# Acme SW-48: a proposal from portrayal\.dev's Add a device page\n/);
  assert.ok(md.includes('Finished as **draft**: not a clean proposal.'));
  assert.ok(md.includes(`## Missing\n\n- ${REAR_OUT}\n`));
  assert.ok(md.includes(`## Faces not checked against a drawing\n\n- front: ${UNCHECKED}\n`));
  assert.ok(md.includes('## Shared candidates\n\n- `acme/osfp-xd@1`, built in place of `osfp-xd`, which is not in the library. New standard needed: `osfp-xd`.\n'));
  assert.ok(md.includes('## New standards needed\n\n- `osfp-xd`\n'));
});

test('a work that is not finished downloads too, and says how far it got', async () => {
  const s = await open();
  await sourced(s);
  const files = unzipped(s);
  const sub = JSON.parse(files['submission.json']);
  assert.deepEqual([sub.finished.maturity, sub.finished.clean, sub.stage], [null, false, 'panel']);
  assert.deepEqual([sub.unchecked, sub.sharedCandidates, sub.newStandards], [[], [], []]);
  assert.ok(files['SUBMISSION.md'].includes('Not finished: the work stopped at the panel stage. It is a download of work in progress, not a submission.'));
  // before the panel there is no file to draw, and the record still travels
  assert.deepEqual(Object.keys(files).sort(), ['SUBMISSION.md', 'record.json', 'submission.json']);
});

test('the zip cites every source by title, link, page and figure, with the marks its scale was fitted and proved on', async () => {
  const s = await open();
  await finished(s);
  const files = unzipped(s);
  const {citations} = JSON.parse(files['submission.json']);
  assert.deepEqual(citations.documents, [{document: SHEET, kind: 'datasheet', title: 'SW-48 Data Sheet', link: 'https://example.com/sw-48.pdf'}]);
  assert.deepEqual(citations.device, {document: SHEET, page: 1});
  assert.deepEqual(citations.facts[0], {fact: 'part-numbers', value: 'SW-48-AC', document: SHEET, page: 3, where: 'Table 2'});
  assert.deepEqual(citations.facts.map(f => f.fact), Object.keys(FACTS));
  assert.deepEqual(citations.gaps, [{fact: 'airflow', note: 'No document states a direction.'}]);
  // the scale marks are the pixels of the figure the fit and its proof were made on
  assert.deepEqual(citations.figures, [{face: 'front', document: SHEET, page: 2, figure: 'Figure 1', view: 'face-on', use: 'measure',
    scale: {pxPerMm: 10, fit: SCALE.fit, proof: {...SCALE.proof, measured: 43.6}}}]);
  assert.deepEqual(citations.ports, [{face: 'front', id: 'p1', name: 'Uplink 1', document: SHEET, page: 2, where: 'Figure 1, callout 1'}]);
  const md = files['SUBMISSION.md'];
  assert.ok(md.includes('## Sources\n\n- SW-48 Data Sheet (the datasheet, `datasheet.pdf`): https://example.com/sw-48.pdf\n'), md);
  assert.ok(md.includes('- front: Figure 1, `datasheet.pdf`, page 2, face-on. Scaled at 10 px/mm on 440 mm (100, 50 to 4500, 50) '
    + 'and proved on 43.6 mm (100, 50 to 100, 486), which measures 43.6 mm.\n'), md);
  assert.ok(md.includes('- Uplink 1 (front, `p1`): `datasheet.pdf`, page 2, Figure 1, callout 1\n'), md);
  // a face with no figure is cited as that: nothing to measure on
  const t = await open();
  await finished(t, {figure: false});
  assert.deepEqual(JSON.parse(unzipped(t)['submission.json']).citations.figures, []);
});

test('the zip lists every stage review: how many times a stage was submitted, each verdict and its notes', async () => {
  const s = await open({lint: (() => { let n = 0; return async () => ({problems: ++n === 1
    ? [{box: 'device', path: 'acme/sw-48/device.yaml', line: null, severity: 'warning', rule: 'L125', meaning: '', hint: '', message: 'a rack device states `ru`.'}] : []}); })()});
  await sourced(s);
  await did(s, 'set_panel', {width: 440, height: 43.6, depth: 300, ru: 1, source: 'Datasheet p. 3'});
  assert.equal((await s.call('submit_stage_for_review', {})).result.review, 'not open');      // the first check fails
  await did(s, 'submit_stage_for_review', {});
  s.verdict({notes: 'About 2 mm too wide.'});
  await did(s, 'set_panel', {width: 438, height: 43.6, depth: 300, ru: 1, source: 'Datasheet p. 3'});
  await approve(s);
  s.reopen('sources');
  await approve(s);
  const files = unzipped(s);
  assert.deepEqual(JSON.parse(files['submission.json']).reviews, [
    {stage: 'sources', submitted: 2, failed: 0, reopened: 1, verdicts: [{approved: true}, {approved: true}]},
    {stage: 'panel', submitted: 3, failed: 1, reopened: 0, verdicts: [{approved: false, notes: 'About 2 mm too wide.'}, {approved: true}]},
  ]);
  const md = files['SUBMISSION.md'];
  assert.ok(md.includes('## Stage reviews\n\n- sources: approved. Submitted 2 times, reopened once.\n'
    + '- panel: approved. Submitted 3 times, 1 of them failing its checks. Notes before the approval: "About 2 mm too wide."\n'), md);
});

test('a stage review of a part built in a side run is listed with the part', async () => {
  const s = await open();
  await finished(s);
  const reviews = JSON.parse(unzipped(s)['submission.json']).reviews;
  assert.deepEqual(reviews.map(r => [r.stage, r.part ?? null]).slice(4, 9), [['silkscreen', null], ['components', null],
    ['part-body', CAGE], ['part-face', CAGE], ['rear-panel', null]]);
  assert.deepEqual(reviews[4].verdicts, [{approved: false, notes: 'Look for a legend once more.'}, {approved: true}]);
  assert.equal(reviews.at(-1).stage, 'audit');
});

// ---- the whole work, reopened on another machine ---------------------------------
test('a downloaded work reopens on another machine at the same stage review, and replaying its record rebuilds the same proposal', async () => {
  const s = await open();
  await sourced(s);
  await did(s, 'set_panel', {width: 440, height: 43.6, depth: 300, ru: 1, source: 'Datasheet p. 3'});
  await did(s, 'submit_stage_for_review', {});
  s.person('Is the depth right?');
  const zip = proposalZip(entriesOf(s, {chat: true}));
  // another machine: no document, no library to ask, and lint that must not be asked anything
  const store = memory();
  const other = await createSession({stages: STAGES, store, host: {}, lint: async () => { throw new Error('a replay asks lint nothing'); }});
  other.say('Something from before.');
  const read = readWork(readZip(zip));
  assert.equal(read.ok, true, read.refused);
  assert.deepEqual(await other.openWork(read.work), {ok: true});
  assert.deepEqual(other.record(), s.record());
  assert.deepEqual(other.view().files, s.view().files);
  assert.deepEqual([other.view().review.stage, other.view().review.passed], ['panel', true]);
  assert.deepEqual(other.view().chat, s.view().chat);
  // it is a new work for a connection, and the zip it would download is the one it came from
  assert.equal(other.view().work, 2);
  assert.deepEqual(workEntries({view: other.view(), record: other.record(), library: LIBRARY, chat: true}), entriesOf(s, {chat: true}));
  // and it is saved there, so a reload on that machine finds it
  await other.saved();
  const again = await createSession({stages: STAGES, store, host: {}, lint: async () => ({problems: []})});
  assert.equal(again.view().review.stage, 'panel');
  assert.equal(again.verdict({approved: true}).ok, true);
});

test('a zip of another format, a zip that is not a work and a record that does not replay are refused in words, and the work here is untouched', async () => {
  const s = await open();
  await sourced(s);
  const entries = entriesOf(s);
  const swap = (name, change) => entries.map(e => (e.name === name ? {name, text: JSON.stringify(change(JSON.parse(e.text)))} : e));
  // the record's format changed while the page was built: an old one would not rebuild the same proposal
  assert.deepEqual(readWork(swap('record.json', r => ({...r, format: 2}))), {ok: false, refused:
    'This download cannot be reopened: its record is not an action record of format 3 (it is format 2, which an earlier version of the '
    + 'staged build wrote: replayed now it would not rebuild the same proposal, so it is not replayed. Build the device again, or replay it '
    + 'with the version that made it).'});
  assert.deepEqual(readWork(swap('submission.json', x => ({...x, format: 2}))), {ok: false, refused:
    'This download is in format 2, and this page reads format 1. A later version of the page made it: reload this page to get that version.'});
  assert.deepEqual(readWork(entries.filter(e => e.name !== 'record.json')), {ok: false, refused:
    'This is not a work downloaded from Add a device: it holds no record.json.'});
  assert.deepEqual(readWork([{name: 'submission.json', text: '{'}, {name: 'record.json', text: '{}'}]), {ok: false, refused:
    'This is not a work downloaded from Add a device: its submission.json cannot be read.'});
  assert.throws(() => readZip(new Uint8Array([1, 2, 3])), /That file is not a zip\./);
  // a record somebody edited so that a call no longer answers as recorded: it is not replayed into something else
  const edited = readWork(swap('record.json', r => ({...r, actions: r.actions.map((a, i) => (i === 0 ? {...a, result: {...a.result, form: 'modular'}} : a))})));
  assert.equal(edited.ok, true);
  const other = await open();
  await did(other, 'set_device', {...DEVICE, form: 'fixed', document: SHEET, page: 1});
  other.person('Mine.');
  const before = other.record();
  const refused = await other.openWork(edited.work);
  assert.equal(refused.ok, false);
  assert.match(refused.refused, /^This download could not be reopened: action 1 of \d+ does not replay: set_device now answers .* The work in this browser is unchanged\.$/);
  assert.deepEqual(other.record(), before);
  assert.deepEqual([other.view().work, other.view().chat.at(-1).text], [1, 'Mine.']);
});

test('a work downloaded without its chat reopens at the same stage review, with an empty chat', async () => {
  const s = await open();
  await sourced(s);
  await did(s, 'set_panel', {width: 440, height: 43.6, depth: 300, ru: 1, source: 'Datasheet p. 3'});
  await did(s, 'submit_stage_for_review', {});
  s.person('Is the depth right?');
  const other = await createSession({stages: STAGES, store: memory(), host: {}, lint: async () => { throw new Error('a replay asks lint nothing'); }});
  other.say('Something from before.');
  const read = readWork(readZip(proposalZip(entriesOf(s))));
  assert.equal(read.ok, true, read.refused);
  assert.deepEqual(read.work.chat, []);
  assert.deepEqual(await other.openWork(read.work), {ok: true});
  assert.deepEqual(other.record(), s.record());
  assert.deepEqual(other.view().files, s.view().files);
  assert.deepEqual([other.view().review.stage, other.view().review.passed], ['panel', true]);
  // the chat that was here went with the work it belonged to, and none came in the zip
  assert.deepEqual(other.view().chat, []);
});

test('only the entries the page reads are unpacked from a zip', async () => {
  const s = await open();
  await finished(s);
  const added = {name: 'datasheet.pdf', text: '%PDF-1.7 a vendor document somebody added by hand'};
  assert.deepEqual(readZip(proposalZip([...entriesOf(s), added])).map(e => e.name).sort(), ['record.json', 'submission.json']);
  assert.deepEqual(readZip(proposalZip([...entriesOf(s, {chat: true}), added])).map(e => e.name).sort(), ['chat.json', 'record.json', 'submission.json']);
});

// ---- when the request opens --------------------------------------------------------
test('the work downloads once a device is named, and the request opens once every stage is approved: clean, or a draft that says what is missing', async () => {
  const s = await open();
  assert.deepEqual(submitState(s.view()), {download: false, request: false, state: 'empty',
    says: 'Nothing to download yet: your AI names the device first.'});
  await did(s, 'set_device', {...DEVICE, form: 'fixed', document: SHEET, page: 1});
  assert.deepEqual(submitState(s.view()), {download: true, request: false, state: 'building',
    says: 'The work is at the sources stage. You can download it now and carry on later, here or on another machine. '
      + 'The request to add the device opens once every stage is approved.'});
  const t = await open();
  await finished(t, {figure: false});
  assert.deepEqual(submitState(t.view()), {download: true, request: true, state: 'draft',
    says: `Every stage is approved. The proposal is finished as draft, so it is sent as a draft that says what is missing: ${REAR_OUT} `
      + 'The front face was not checked against a drawing.'});
});

test('a clean proposal says so', async () => {
  // every stage approved at maturity modelled, as the kit reports it
  const view = {device: DEVICE, stage: null, finished: {maturity: 'modelled', clean: true, missing: [], unchecked: [], faces: {}}};
  assert.deepEqual(submitState(view), {download: true, request: true, state: 'clean',
    says: 'Every stage is approved. This is a clean proposal: it lints with no error and has all six faces.'});
  // a clean proposal built with no figure still says so: the submission marks the face for a maintainer
  const unchecked = {...view, finished: {...view.finished, unchecked: [{face: 'front', says: UNCHECKED}, {face: 'rear', says: UNCHECKED}]}};
  assert.equal(submitState(unchecked).says, 'Every stage is approved. This is a clean proposal: it lints with no error and has all six faces. '
    + 'The front and rear faces were not checked against a drawing, and the submission says so.');
});
