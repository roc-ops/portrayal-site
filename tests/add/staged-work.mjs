// A STAGED WORK, FOR THE CONNECTION TESTS (Portrayal #1992). A work opens on
// the sources stage with no device and no start form, so a test that is about
// the panel stage first has a stand-in agent name the device, state its facts
// and settle the figure, and a stand-in person approve the stage. What the
// page answers the kit's tools is scripted: no document is opened.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

export const STAGES = JSON.parse(readFileSync(new URL('../../assets/dist/proposal/stages.json', import.meta.url), 'utf8'));
export const SHEET = 'datasheet.pdf';
export const DEVICE = {vendor: 'acme', name: 'sw-48', manufacturer: 'Acme', model: 'SW-48'};
const FACTS = {'part-numbers': 'SW-48-AC', width: '440 mm', height: '43.6 mm', depth: '300 mm', 'rack-units': '1',
  power: '150 W', airflow: 'front to back'};
// What look_at_page answers: a picture, and the numbers that go with it.
export const LOOK = {width: 1200, height: 400, reduction: 2, image: {mediaType: 'image/png', data: 'iVBORw0KGgo='}};

// The library holds nothing, and there is one document.
export const host = (over = {}) => ({
  known: async () => null,
  figure: async () => ({width: 4700, height: 700, dpi: 600}),
  list: async () => [{document: SHEET, kind: 'pdf', pages: 4}],
  text: async ({document, page}) => ({document, page, text: 'Dimensions: 440 x 43.6 x 300 mm'}),
  look: async ({document, page}) => ({document, page, ...LOOK}),
  ...over,
});

/** The sources stage built and approved, so the panel stage is open and the
 *  agent has been given the approval. */
export async function sourced(s) {
  assert.equal((await s.call('set_device', {...DEVICE, form: 'fixed', document: SHEET, page: 1})).ok, true);
  for (const [fact, value] of Object.entries(FACTS)) await s.call('set_fact', {fact, value, document: SHEET, page: 3});
  await s.call('no_figure', {reason: 'only a photograph'});
  assert.equal((await s.call('submit_stage_for_review', {})).result.review, 'open');
  assert.equal(s.verdict({approved: true}).ok, true);
  assert.deepEqual(await s.next({timeoutMs: 5}), {type: 'verdict', stage: 'sources', approved: true, next: 'panel'});
}

// ---- a work at the components stage, with parts the library lacks (Portrayal #1997) ----
export const PSU = 'acme/psu-150w@1';
export const CAGE = 'acme/osfp-xd@1';
export const LACKING_LIST = 'vendor: Acme\nmodel: SW-48\n- part: acme/psu-150w | count: 1 | face: front\n- port: osfp-xd | count: 1 | form: single | face: front\n';
const line = (n, group, ref, more = {}) => ({n, text: '', kind: 'part', group, ref, marks: [], candidateFor: null, type: null, note: null,
  standard: null, count: 1, rows: 1, face: 'front', form: null, forms: null, choose: null, candidates: [], more: 0, reason: '', ...more});
// What the parts check answers the list, as the kit's own check gives it: a
// new vendor component, and a shared candidate for a standard nobody lists.
export const LACKING = {format: 2, vendor: {name: 'Acme', ns: 'acme', known: false}, model: 'SW-48',
  lines: [line(3, 'new-vendor-component', PSU),
    line(4, 'shared-candidate', CAGE, {kind: 'port', marks: ['shared candidate', 'new standard needed'], candidateFor: 'osfp-xd', type: 'other'})],
  counts: {'in-library': 0, 'new-vendor-component': 1, 'shared-candidate': 1, unsure: 0},
  newVendorComponents: ['acme/psu-150w'], sharedCandidates: [{ref: CAGE, for: 'osfp-xd', newStandard: true, lines: [4]}],
  newStandards: ['osfp-xd'], unknownVendors: ['acme'], unread: []};
// The part of a host that answers the parts check with it: host(lacking).
export const lacking = {parts: async () => LACKING, component: async () => null};

/** The front face built and approved up to the components stage, with two
 *  openings, nothing printed, and the parts check run. */
export async function toComponents(s) {
  const approve = async () => {
    assert.equal((await s.call('submit_stage_for_review', {})).result.review, 'open');
    assert.equal(s.verdict({approved: true}).ok, true);
    return s.next({timeoutMs: 5});
  };
  await sourced(s);
  await s.call('set_panel', {width: 440, height: 43.6, depth: 300, ru: 1, source: 'Datasheet p. 2, table 1'});
  await approve();
  await s.call('set_ears', {ears: 'separate', source: 'Install guide p. 12'});
  await approve();
  await s.call('add_cutout_row', {prefix: 'p', count: 2, x: 46, y: 12, w: 14.5, h: 10, pitch: 16});
  await approve();
  assert.equal((await approve()).next, 'components');
  assert.equal((await s.call('check_parts', {list: LACKING_LIST})).ok, true);
}

/** The front face approved through all its stages (nothing printed on it and
 *  nothing placed, which scripted lint lets pass), so the stage that opens the
 *  rear face is open (Portrayal #1996). */
export async function fronted(s) {
  await sourced(s);
  const approve = async () => {
    assert.equal((await s.call('submit_stage_for_review', {})).result.review, 'open');
    assert.equal(s.verdict({approved: true}).ok, true);
    return s.next({timeoutMs: 5});
  };
  await s.call('set_panel', {width: 440, height: 43.6, depth: 300, ru: 1, source: 'Datasheet p. 2'});
  await approve();
  await s.call('set_ears', {ears: 'separate', source: 'Install guide p. 12'});
  await approve();
  await s.call('add_cutout_row', {prefix: 'p', count: 2, x: 46, y: 12, w: 14.5, h: 10, pitch: 16});
  await approve();
  await approve();
  assert.equal((await approve()).next, 'rear-panel');
}
