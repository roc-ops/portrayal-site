// WHAT A STAGE REVIEW SHOWS ON THE PAGE (Portrayal #1995): the stage's table,
// from the kit's reviewContent, the code the checkout's local review page is
// made by. Driven from outside: a real session builds a stage to its review,
// the drawing is scripted, and the asserts are on the rows the page shows.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSession} from '../../site/add/staged-session.js';
import {reviewShown} from '../../site/add/staged-review.js';
import {STAGES, host, sourced} from './staged-work.mjs';

const memory = () => { let doc = null; return {load: async () => doc, save: async d => { doc = structuredClone(d); }}; };
const PANEL = {width: 440, height: 43.6, depth: 300, ru: 1, source: 'Datasheet p. 2, table 1'};
const FACE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -8.72 440 52.32"><script>alert(1)</script></svg>';
// stands in for renderProposal: the device as the renderer read it, and a face nobody should put in the page
const drawing = (source, asked = []) => async (files, options) => {
  asked.push(options);
  return {device: 'sw-48', faces: {front: FACE}, dist: {'sw-48.source.json': JSON.stringify(source)}};
};
const approve = async s => { await s.call('submit_stage_for_review', {}); s.verdict({approved: true}); await s.next({timeoutMs: 5}); };

test('a review shows the stage\'s table: the ears and the kits, then every opening', async () => {
  const s = await createSession({stages: STAGES, lint: async () => ({problems: []}), store: memory(), host: host()});
  await sourced(s);
  await s.call('set_panel', PANEL);
  await approve(s);
  await s.call('set_ears', {ears: 'separate', source: 'Install guide p. 12'});
  await s.call('add_kit', {ref: 'cisco/nxk-acc-kit-1ru@1', supply: 'optional'});
  await s.call('submit_stage_for_review', {});
  const device = {name: 'sw-48', chassis: {width: 440, height: 43.6, depth: 300, ru: 1, kits: [{ref: 'cisco/nxk-acc-kit-1ru@1', supply: 'optional'}]},
    provenance: {ears: {note: 'Separate ears. Install guide p. 12'}},
    views: {front: {size: {w: 440, h: 43.6}, panel: {cutouts: [{id: 'p1', at: [46, 12], size: [14.5, 10], shape: 'rect'}]}}}};
  const asked = [];
  const ears = await reviewShown({view: s.view(), render: drawing(device, asked)});
  assert.deepEqual(ears.map(x => x.id), ['ears-and-kits', 'ears-face']);
  assert.equal(ears[0].says, 'How the ears are made, the positions they give with the shipped one marked, and the kits the device takes.');
  assert.deepEqual(ears[0].rows, [
    ['Ears', 'separate from the face, and not drawn on it'],
    ['Positions', 'none named'],
    ['Kit', 'cisco/nxk-acc-kit-1ru@1, optional'],
    ['Source', 'Separate ears. Install guide p. 12'],
  ]);
  // the face is the page's own drawing, shown as an image: no markup of the proposal comes through here
  assert.deepEqual(ears[1], {id: 'ears-face', says: 'The front face as the ears leave it, over the source underlay.', rows: [],
    note: 'Not checked against a drawing: there is no face-on figure (only a photograph).', drawn: true});
  assert.ok(!JSON.stringify(ears).includes('<svg'));
  // the bare panel is asked of the renderer, not cut out of its answer
  assert.deepEqual(asked, [{without: ['silkscreen']}]);

  s.verdict({approved: true});
  await s.call('add_cutout_row', {prefix: 'p', count: 1, x: 46, y: 12, w: 14.5, h: 10, pitch: 16});
  await s.call('submit_stage_for_review', {});
  const cuts = await reviewShown({view: s.view(), render: drawing(device)});
  assert.deepEqual(cuts[1].rows, [['Openings', '1'], ['p1', 'rect, 14.5 x 10 mm, at 46, 12 mm']]);
});

test('the sources review shows the facts with their document and page, and no review shows nothing', async () => {
  const s = await createSession({stages: STAGES, lint: async () => ({problems: []}), store: memory(), host: host()});
  assert.deepEqual(await reviewShown({view: s.view(), render: drawing({})}), []);
  await s.call('set_device', {vendor: 'acme', name: 'sw-48', manufacturer: 'Acme', model: 'SW-48', form: 'fixed', document: 'datasheet.pdf', page: 1});
  for (const fact of ['part-numbers', 'width', 'height', 'depth', 'rack-units', 'power']) await s.call('set_fact', {fact, value: 'x', document: 'datasheet.pdf', page: 3});
  await s.call('set_gap', {fact: 'airflow', note: 'no document says' });
  await s.call('no_figure', {reason: 'only a photograph'});
  await s.call('submit_stage_for_review', {});
  const shown = await reviewShown({view: s.view(), render: () => { throw new Error('nothing is drawn before the panel'); }});
  assert.deepEqual(shown[0].rows.slice(0, 2), [['Manufacturer', 'Acme', 'datasheet.pdf, page 1'], ['Model', 'SW-48', 'datasheet.pdf, page 1']]);
  assert.deepEqual(shown[0].gaps, [['Airflow', 'no document says']]);
});

test('a drawing that fails does not hide the review: the table says it could not be read', async () => {
  const s = await createSession({stages: STAGES, lint: async () => ({problems: []}), store: memory(), host: host()});
  await sourced(s);
  await s.call('set_panel', PANEL);
  await s.call('submit_stage_for_review', {});
  const shown = await reviewShown({view: s.view(), render: async () => { throw new Error('Pyodide did not load'); }});
  assert.deepEqual(shown.map(x => [x.id, x.rows, x.note]), [
    ['panel-over-underlay', [], 'This could not be drawn for the review: Pyodide did not load'],
    ['panel-figures', [], 'This could not be drawn for the review: Pyodide did not load']]);
});

// ---- the rear face and the audit (Portrayal #1996) ---------------------------------
const SCALE = {fit: [{a: {x: 100, y: 50}, b: {x: 4500, y: 50}, mm: 440}], proof: {a: {x: 100, y: 50}, b: {x: 100, y: 486}, mm: 43.6}};
const ANSWER = {format: 2, lines: [{group: 'in-library', ref: 'std/sfp@1'}, {group: 'in-library', ref: 'common/psu-ac-650@3'}], sharedCandidates: [], newStandards: []};
const SEARCHED = 'No view of this face in the datasheet or the install guide; every figure caption was read.';
const both = source => async () => ({device: 'sw-48', config: 'base', missing: [], faces: {front: FACE, rear: FACE},
  dist: {'sw-48.source.json': JSON.stringify(source)}});

test('a rear review shows the rear, and the audit shows every port beside its source, each face with its source, the 3D and how it is finished', async () => {
  const s = await createSession({stages: STAGES, lint: async () => ({problems: []}), store: memory(),
    host: host({parts: async () => ANSWER, component: async ({ref}) => ({ref, size: {w: 14.5, h: 10}})})});
  await sourced(s);
  await s.call('set_panel', PANEL);
  await approve(s);
  await s.call('set_ears', {ears: 'separate', source: 'Install guide p. 12'});
  await approve(s);
  await s.call('add_cutout_row', {prefix: 'p', count: 2, x: 46, y: 12, w: 14.5, h: 10, pitch: 16});
  await approve(s);
  await approve(s);
  await s.call('check_parts', {list: 'vendor: Acme\n- port: sfp | count: 2\n'});
  await s.call('set_group', {id: 'sfp', term: 'Port', role: 'traffic'});
  await s.call('fill_cutouts', {ids: ['p1', 'p2'], ref: 'std/sfp@1', group: 'sfp'});
  await approve(s);
  // the rear: its own figure, aligned
  await s.call('choose_figure', {document: 'datasheet.pdf', page: 4, view: 'face-on'});
  await s.call('underlay_set_scale', SCALE);
  await s.call('underlay_orthographic', {box: [100, 50, 4500, 486], width: 440, height: 43.6});
  await s.call('underlay_set_origin', {x: 100, y: 50});
  await s.call('submit_stage_for_review', {});
  const device = {name: 'sw-48', chassis: {width: 440, height: 43.6, depth: 300}, groups: {psus: {term: 'PSU', role: 'service'}},
    views: {front: {size: {w: 440, h: 43.6}}, rear: {size: {w: 440, h: 43.6}, components: {bays: [
      {id: 'psu-1', at: [366.6, 2], size: {w: 54, h: 40}, accepts: ['common/psu-ac-650@3'], group: 'psus', 'rel-pos': 1, default: 'common/psu-ac-650@3'}]}}}};
  const rear = await reviewShown({view: s.view(), render: both(device)});
  assert.deepEqual(rear.map(x => [x.id, x.face, x.drawn ?? false]), [['figure-alignment', 'rear', true], ['panel-over-underlay', 'rear', true]]);
  assert.deepEqual(rear[0].rows[0], ['Figure', 'datasheet.pdf, page 4']);
  assert.equal(rear[1].note, undefined, 'the rear is checked against its own figure');
  s.verdict({approved: true});
  await s.call('no_cutouts', {reason: 'The rear is one supply slot, install guide figure 6.'});
  await approve(s);
  await approve(s);
  await s.call('check_parts', {list: 'vendor: Acme\n- part: common/psu-ac-650 | count: 1 | face: rear\n'});
  await s.call('set_bay', {id: 'psu-1', x: 366.6, y: 2, w: 54, h: 40, accepts: ['common/psu-ac-650@3'], default: 'common/psu-ac-650@3'});
  await s.call('submit_stage_for_review', {});
  const parts = await reviewShown({view: s.view(), render: both(device)});
  assert.deepEqual(parts[1].rows.at(-1), ['psu-1', 'a bay 54 x 40 mm, PSU 1 of psus, with common/psu-ac-650@3 in it, at 366.6, 2 mm']);
  s.verdict({approved: true});
  for (const face of ['top', 'bottom', 'left', 'right']) await s.call('state_face', {face, empty: SEARCHED});
  await approve(s);

  await s.call('cite_ports', {face: 'front', ids: ['p1'], document: 'datasheet.pdf', page: 2, where: 'Figure 1'});
  await s.call('cite_ports', {face: 'front', ids: ['p2'], document: 'datasheet.pdf', page: 2});
  await s.call('finish_proposal', {maturity: 'modelled'});
  assert.equal((await s.call('submit_stage_for_review', {})).result.review, 'open');
  const [ports, faces, three, state] = await reviewShown({view: s.view(), render: both(device)});
  assert.deepEqual(ports.head, ['Port', 'Where', 'Part', 'Source']);
  assert.deepEqual(ports.rows, [
    ['Port 1', 'p1, on the front face', 'std/sfp@1', 'datasheet.pdf, page 2, Figure 1'],
    ['Port 2', 'p2, on the front face', 'std/sfp@1', 'datasheet.pdf, page 2']]);
  // each built face, and how its source can be put beside it: the page draws both, from its own image of the face
  assert.deepEqual(faces.faces, [
    {face: 'front', figure: 'none', note: 'Not checked against a drawing: there is no face-on figure (only a photograph).'},
    {face: 'rear', figure: 'matched', note: null}]);
  assert.deepEqual(three.three, {device: 'sw-48', config: 'base', missing: []});
  assert.deepEqual(state.rows.slice(0, 3), [
    ['Finished as', 'modelled: a clean proposal'], ['Missing', 'nothing'],
    ['Front', 'built. Not checked against a drawing: there is no face-on figure (only a photograph).']]);
  // nothing of the proposal's markup comes through: the page shows faces as images and builds the 3D itself
  assert.ok(!JSON.stringify([ports, faces, three, state]).includes('<svg'));
});
