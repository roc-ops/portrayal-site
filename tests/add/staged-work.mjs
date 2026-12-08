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
