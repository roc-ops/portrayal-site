// THE PROPOSAL DRAWN on /add (Portrayal #1949): the faces renderProposal
// returns, front and rear large and the other four small, each banded and
// downloadable as it is; the kit's own 3D viewer over the same build; and a
// switcher for the device's other configurations.
//
// The 3D view follows the kit's contract: switching configuration loads on
// the SAME viewer (its dist already holds every configuration); new text
// disposes the viewer and makes a new one over the new build.
import {renderProposal, proposalDist} from './kit.js';
import {faceLayout, missingNotice, configLabel, faceFileName} from './drawing.js';
import {siteDist} from '../dist.js';

const $ = id => document.getElementById(id);
const section = $('addDrawn'), stage = $('add3d'), picker = $('addConfig');
const status = t => { $('addDrawStatus').textContent = t; };
const FACE_NAME = {front: 'Front', rear: 'Rear', top: 'Top', bottom: 'Bottom', left: 'Left', right: 'Right'};

let files = null;        // the file set drawn now
let viewer = null;
let urls = [];           // object URLs of the faces on show, revoked when they change
let run = 0;

// The faces are shown as images of the SVG text the kit returned, never put
// into the page as markup: a proposal is a stranger's file.
function showFaces(r) {
  for (const u of urls) URL.revokeObjectURL(u);
  urls = [];
  const figure = face => {
    const url = URL.createObjectURL(new Blob([r.faces[face]], {type: 'image/svg+xml'}));
    urls.push(url);
    const fig = document.createElement('figure');
    fig.className = 'add-face';
    fig.dataset.face = face;
    const img = Object.assign(document.createElement('img'), {src: url, alt: `${FACE_NAME[face]} of the proposal`});
    const cap = document.createElement('figcaption');
    const a = Object.assign(document.createElement('a'), {href: url, textContent: 'SVG'});
    a.setAttribute('download', faceFileName(r, face));
    cap.append(`${FACE_NAME[face]} `, a);
    fig.append(img, cap);
    return fig;
  };
  const {large, small} = faceLayout(r);
  $('addFacesLarge').replaceChildren(...large.map(figure));
  $('addFacesSmall').replaceChildren(...small.map(figure));
  const notice = missingNotice(r.missing);
  $('addMissing').textContent = notice;
  $('addMissing').hidden = !notice;
}

function showConfigs(r) {
  picker.replaceChildren(...(r.configs ?? []).map(c =>
    Object.assign(document.createElement('option'), {value: c.name, textContent: configLabel(c)})));
  picker.value = r.config;
  $('addConfigWrap').hidden = (r.configs ?? []).length < 2;
}

const imagesIn = () => Promise.all([...section.querySelectorAll('.add-face img')].map(img =>
  img.complete ? null : new Promise(ok => { img.onload = img.onerror = ok; })));

async function show3d(r, fresh) {
  if (fresh || !viewer) {
    viewer?.dispose();
    stage.replaceChildren();
    const {createViewer} = await import('../../vendor/viewer3d.js');
    viewer = createViewer(stage, {dist: proposalDist(r, await siteDist())});
  }
  await viewer.load({device: r.device, config: r.config});
  stage.dataset.device = r.device;
  stage.dataset.config = r.config;
}

// Draw `set` (lintProposal's file set). `config` null is the device's default.
// Resolves when the faces and the 3D view are up; the section's data-drawn is
// the configuration drawn, for the browser check.
async function draw(set, config, fresh) {
  const mine = ++run;
  delete section.dataset.drawn;
  status('Drawing…');
  try {
    const r = await renderProposal(set, config ? {config} : {});
    if (mine !== run) return;
    showFaces(r);
    showConfigs(r);
    section.hidden = false;
    await Promise.all([imagesIn(), show3d(r, fresh)]);
    if (mine !== run) return;
    status('');
    section.dataset.drawn = r.config;
  } catch (e) {
    if (mine !== run) return;
    status(`The proposal could not be drawn: ${e?.message ?? e}`);
  }
}

/** A new proposal: draw it at its default configuration, on a new viewer. */
export function drawProposal(set) {
  files = set;
  return draw(set, null, true);
}

/** Nothing to draw: hide the section and free the viewer. */
export function clearDrawing() {
  ++run;
  files = null;
  section.hidden = true;
  delete section.dataset.drawn;
  viewer?.dispose();
  viewer = null;
  stage.replaceChildren();
  delete stage.dataset.device;
  delete stage.dataset.config;
  for (const u of urls) URL.revokeObjectURL(u);
  urls = [];
}

picker.addEventListener('change', () => { if (files) draw(files, picker.value, false); });
