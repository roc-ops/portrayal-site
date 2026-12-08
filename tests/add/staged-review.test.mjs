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
