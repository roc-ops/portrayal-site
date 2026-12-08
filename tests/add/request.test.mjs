// THE ZIP'S LAYOUT AND THE ISSUE FORM (Portrayal #1954, #1998): a proposal's
// files go into the zip laid out as the library lays them out, and the request
// link opens the device-request issue form in roc-ops/Portrayal with what the
// page knows filled in. These hold the zip's paths (through fflate, as the
// page writes it), the link, and when the request is open.
import test from 'node:test';
import assert from 'node:assert/strict';
import {zipEntries, zipName, requestUrl, REQUEST_FORM, FORM_FIELDS, INTENT, zipHolds} from '../../site/add/request.js';
import {proposalZip} from '../../site/add/zip.js';
import {unzipSync, strFromU8} from '../../vendor/three/addons/libs/fflate.module.js';

const SET = [
  {box: 'device', path: 'example/overlay-switch/device.yaml', text: 'format: 1\n'},
  {box: 'component', path: 'example/psu-650w/v1/contract.yaml', text: 'kind: module\n'},
  {box: 'skin', path: 'components/example/psu-650w/v1/skins/default.svg', text: '<svg/>\n'},
];

test('the zip lays the files out as the library does: devices/ and components/', () => {
  assert.deepEqual(zipEntries(SET).map(e => e.name), [
    'components/example/psu-650w/v1/contract.yaml',
    'components/example/psu-650w/v1/skins/default.svg',
    'devices/example/overlay-switch/device.yaml',
  ]);
});

test('the zip the page writes holds those paths and those bytes', () => {
  const files = unzipSync(proposalZip(zipEntries(SET)));
  assert.deepEqual(Object.keys(files).sort(), zipEntries(SET).map(e => e.name));
  assert.equal(strFromU8(files['devices/example/overlay-switch/device.yaml']), 'format: 1\n');
});

test("the zip is named for the device's folder", () => {
  assert.equal(zipName(SET), 'example-overlay-switch-proposal.zip');
  assert.equal(zipName([]), 'proposal.zip');
});

const SUB = {
  device: {vendor: 'example', name: 'overlay-switch', manufacturer: 'Example', model: 'OVERLAY-SWITCH'},
  library: {date: '2026-11-30', commit: 'cc604c0ef'},
  stage: null,
  finished: {maturity: 'modelled', clean: true, missing: [], faces: {}},
  unchecked: [], sharedCandidates: [], newStandards: [],
  citations: {documents: [{document: 'ds.pdf', kind: 'datasheet', title: 'Overlay Switch Data Sheet', link: 'https://example.com/ds.pdf'},
    {document: 'guide.pdf', kind: 'guide', title: 'Overlay Switch Installation Guide'}]},
};
const params = sub => new URL(requestUrl({submission: sub, zip: 'example-overlay-switch-proposal.zip'})).searchParams;

test('the request opens the device-request form with the device, its sources and the zip to attach filled in', () => {
  const url = new URL(requestUrl({submission: SUB, zip: 'example-overlay-switch-proposal.zip'}));
  assert.equal(`${url.origin}${url.pathname}`, REQUEST_FORM);
  const q = url.searchParams;
  assert.equal(q.get('template'), 'device-request.yml');
  assert.equal(q.get('device'), 'Example OVERLAY-SWITCH');
  assert.equal(q.get('title'), 'Example OVERLAY-SWITCH: proposal from portrayal.dev/add');
  // the form asks for public sources: each cited document by its title, with its link when the visitor gave one
  assert.equal(q.get('sources'), 'Overlay Switch Data Sheet: https://example.com/ds.pdf\nOverlay Switch Installation Guide (no link given)');
  assert.equal(q.get('intent'), INTENT);
  assert.equal(q.get('notes'),
    'A proposal built in stages on portrayal.dev/add, against the library as of 2026-11-30 (cc604c0ef). '
    + 'Finished as modelled: a clean proposal.\n\n'
    + 'Attach example-overlay-switch-proposal.zip to this issue: drag it into this box. It holds the proposal, the action record, '
    + 'the stage reviews with the notes given in them, and the citations, and no vendor document. '
    + 'What was typed in the chat on the page is left out.');
  // a zip the visitor chose to put the chat in is said to hold it, in the issue everyone can read
  assert.ok(params({...SUB, chat: true}).get('notes').endsWith(
    'and no vendor document. It also holds what was typed in the chat on the page, which the sender chose to include.'));
  assert.equal(zipHolds({chat: false}).includes('left out'), true);
});

test('a draft is labelled with what is missing, and the request lists what a maintainer owes it', () => {
  const q = params({...SUB,
    finished: {maturity: 'draft', clean: false, missing: ['The rear face is left out: no document shows it. Wanted: A photograph of the rear.'], faces: {}},
    unchecked: [{face: 'front', says: 'Not checked against a drawing: there is no face-on figure (only a photograph).'}],
    sharedCandidates: [{ref: 'example/osfp-xd@1', for: 'osfp-xd', newStandard: true, built: true}],
    newStandards: ['osfp-xd']});
  assert.equal(q.get('title'), 'Example OVERLAY-SWITCH: draft proposal from portrayal.dev/add');
  const notes = q.get('notes');
  assert.ok(notes.includes('Finished as draft: not a clean proposal.\n'), notes);
  assert.ok(notes.includes('\nMissing: The rear face is left out: no document shows it. Wanted: A photograph of the rear.\n'), notes);
  assert.ok(notes.includes('\nNot checked against a drawing: the front face.\n'), notes);
  assert.ok(notes.includes('\nShared candidates: example/osfp-xd@1 in place of osfp-xd.\n'), notes);
  assert.ok(notes.includes('\nNew standards needed: osfp-xd.\n'), notes);
});

test('a proposal that cites no document still fills the required sources field, and a long list does not outgrow the link', () => {
  assert.equal(params({...SUB, citations: {documents: []}}).get('sources'), 'Cited in SUBMISSION.md, in the attached zip.');
  const many = {...SUB, finished: {...SUB.finished, maturity: 'draft', clean: false, missing: Array.from({length: 60}, (_, i) => `Thing ${i} is missing: ${'x'.repeat(120)}.`)}};
  const url = requestUrl({submission: many, zip: 'z.zip'});
  assert.ok(url.length < 6000, `the link is ${url.length} characters`);
  assert.ok(new URL(url).searchParams.get('notes').includes('The rest is in SUBMISSION.md, in the zip.'));
  assert.ok(new URL(url).searchParams.get('notes').includes('Attach z.zip to this issue'));
});

// GitHub fills an issue form's fields from query parameters named by the
// fields' ids. The form is .github/ISSUE_TEMPLATE/device-request.yml in
// roc-ops/Portrayal, where spec/tests/test_issue_form_for_proposals.py holds
// the same ids and the same option: change both together.
test('the request fills only fields the device-request form has', () => {
  assert.deepEqual(FORM_FIELDS, ['device', 'sources', 'intent', 'notes']);
  assert.equal(INTENT, 'I built a proposal on portrayal.dev and attach its zip');
  assert.deepEqual([...params(SUB).keys()].sort(), ['template', 'title', ...FORM_FIELDS].sort());
});
