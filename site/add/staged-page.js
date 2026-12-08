// ADD A DEVICE, STAGED: the page (Portrayal #1989, spec #1984). It shows one
// session (staged-session.js): the proposal drawn over the source underlay,
// the open stage, its stage review, the action list and the chat. Everything
// it shows comes from session.view(); everything a person does goes in through
// session.person and session.verdict. It holds no stage instructions.
//
// THE PERSON GIVES DOCUMENTS, NOT A DEVICE (Portrayal #1992). There is no start
// form: the work opens on the sources stage, the person adds their PDFs and
// images, and the agent names the device, states the facts and chooses and
// aligns the figure with that stage's tools. The page keeps the files
// (staged-sources.js) and shows what the agent read from them: the facts with
// their document and page, the gaps, and what stops the work.
//
// A CLICK ON THE DRAWING POINTS AT A PART (Portrayal #1995). The model is an
// image, so the drawing lays a clear hit area over each opening, legend and
// part the tools made (staged-drawing.js). A click sends session.point, and
// the person's next message carries what they pointed at.
//
// A STAGE REVIEW SHOWS THE STAGE'S TABLE, from the kit's own review content
// (staged-review.js): the ears and the kits, every opening, every legend,
// every part. The drawing stays the page's one drawing.
//
// THE DRAWING SHOWS ONE FACE (Portrayal #1996). The rear is built after the
// front, by the same stages, with a figure of its own. The drawing follows the
// open stage to its face, and the Front and Rear buttons let the person look
// at the other one. A click on an action, a part to point at and the figure
// under the model are all of the face shown.
//
// THE AUDIT IS SHOWN UNDER THE DRAWING. Its review lists every port by name
// beside its source (the review's own table), and this page puts each built
// face beside its source, cut to the same millimetres, and the device in 3D,
// in the kit's own viewer. The faces are images of
// blobs, as the drawing's model is.
//
// THE WORK IS DOWNLOADED AND SUBMITTED FROM HERE (Portrayal #1998). The whole
// work is one zip (staged-submit.js says what is in it): the visitor keeps it,
// opens it again on another machine, or attaches it to the request, which is a
// link to the device-request issue form with what the page knows filled in.
// The page posts nothing: GitHub is opened by the visitor following the link.
//
// AN AGENT CONNECTION ATTACHES TO THE SESSION, not to this file: `ready`
// resolves to {session}, and a connection module (the API key, #1990; the
// relay, #1991) takes the session from there. window.addStaged is the same
// object, for the browser check's stand-in agent and for trying a call from
// the console.
import {$, el} from './dom.js';
import {loadStages, lintProposal, renderProposal, proposalDist, partsCheck, partsLibrary, warmUp, DIST_URL} from './kit.js';
import {createSession, knownDevice, libraryPart} from './staged-session.js';
import {browserStore} from './staged-store.js';
import {createSources} from './staged-sources.js';
import {stageDrawing, sourcePicture, faceBox} from './staged-drawing.js';
import {reviewShown} from './staged-review.js';
import {unsafeSvg, skip3d} from './drawing.js';
import {submission, submitState, workEntries, readWork} from './staged-submit.js';
import {requestUrl, zipHolds, zipName} from './request.js';
import {proposalZip, readZip} from './zip.js';
import {siteDist} from '../dist.js';

const WHO = {person: 'You', agent: 'AI', review: 'Review', page: 'Page'};
const FACTS = {'part-numbers': 'Part numbers', width: 'Width', height: 'Height', depth: 'Depth', 'rack-units': 'Rack units',
  weight: 'Weight', power: 'Power', airflow: 'Airflow'};
const STATES = {approved: 'approved', open: 'open', review: 'waiting for your review', waiting: 'not started',
  // a rear no document shows has nothing to build: its other stages are passed over (Portrayal #1996)
  'left-out': 'left out: no document shows the rear',
  paused: 'waiting while a part is built'};
const RUNS = {open: 'being built', left: 'left half built', built: 'built'};
const CARRY_ON = 'You choose at this stage\'s review: approving it carries on.';
const named = ids => ids.map(id => `the ${id} stage`).join(' and ');
const cited = s => (s?.document ? `${s.document}, page ${s.page}${s.where ? `, ${s.where}` : ''}` : '');

const store = browserStore();
const docs = createSources({store});
let session = null;
const figures = {front: null, rear: null};   // each face's {key, href}: its chosen figure's page, rendered, or null while it is not in this browser
let model = null;         // {key, text, href, box}: the face drawn now; key is the files it came from, the face and the silkscreen choice
let chosen = null;        // the face the person asked to look at, until the work moves to the other face
let followed = null;      // the face the open stage was about when they chose
let selected = null;      // the action whose change is highlighted, by index
let drawRun = 0;

// ---- the drawing ---------------------------------------------------------------
const fade = () => +$('stagedFade').value / 100;
const drawStatus = t => { $('stagedDrawStatus').textContent = t; };

// The face the drawing shows: the one the open stage builds, unless the person
// asked for the other. Their choice lasts until the work itself changes face.
function shownFace(view) {
  if (followed !== view.face) { chosen = null; followed = view.face; }
  return chosen ?? view.face;
}

function compose(view) {
  const face = shownFace(view);
  const action = view.actions.find(a => a.index === selected);
  const figure = figures[face], underlay = view.underlays[face];
  const drawing = stageDrawing({
    model: model?.face === face ? {href: model.href, box: model.box} : null,
    // under the model only once it may be measured; an angled figure is never drawn to scale
    underlay: figure && underlay && underlay.use !== 'count' ? {href: figure.href, placement: underlay.placement} : null,
    fade: fade(),
    // an action is outlined on the face it changed
    highlight: action?.change && (action.change.face ?? 'front') === face ? {box: action.change.box, index: action.index} : null,
    // what the person can click to point at, each with whether it is pointed at now
    parts: view.pointable.filter(p => p.face === face).map(p => ({...p, pointed: view.pointed.some(x => x.kind === p.kind && x.id === p.id)})),
  });
  const box = $('stagedDrawing');
  box.replaceChildren(...(drawing ? [drawing] : []));
  box.dataset.face = face;
  for (const b of $('stagedFaces').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.face === face));
}

// Draw the proposal as it stands in `view`, then say which record it shows:
// data-record is the number of actions the drawing has caught up with.
async function draw(view) {
  const run = ++drawRun;
  const silk = $('stagedSilk').checked;
  const text = view.files.map(f => f.text).join('\n');
  const which = shownFace(view);
  const key = `${silk}\n${which}\n${text}`;
  if (view.files.length && model?.key !== key) {
    drawStatus('Drawing…');
    let face = null, failed = false;
    try {
      // the bare panel is the renderer's to draw: nothing is cut out of its answer here
      face = (await renderProposal(view.files, silk ? {} : {without: ['silkscreen']})).faces?.[which] ?? null;
    } catch (e) {
      failed = true;
      if (run === drawRun) drawStatus(`The proposal could not be drawn: ${e.message}`);
    }
    if (run !== drawRun) return;
    if (face) {
      if (model) URL.revokeObjectURL(model.href);
      model = {key, face: which, href: URL.createObjectURL(new Blob([face], {type: 'image/svg+xml'})), box: faceBox(face)};
      drawStatus('');
    } else if (!failed) {
      // a face the proposal does not have yet: the rear before its first stage, or a rear that is left out
      if (model) URL.revokeObjectURL(model.href);
      model = null;
      drawStatus(view.finished.faces[which] === 'left-out' ? `The ${which} face is left out: no document shows it.` : `The ${which} face is not built yet.`);
    }
  } else if (!view.files.length && model) {
    URL.revokeObjectURL(model.href);
    model = null;
  }
  compose(view);
  const box = $('stagedDrawing');
  box.dataset.record = String(session.record()?.actions.length ?? 0);
  box.dataset.silkscreen = silk ? 'on' : 'off';
}

// ---- the figure ----------------------------------------------------------------
function underlayWords(view) {
  const face = shownFace(view);
  const src = view.sources.faces[face];
  const underlay = view.underlays[face];
  if (!underlay) return src.unchecked ?? `No figure is chosen yet. Your AI chooses the figure of the ${face} face from your documents.`;
  const {figure: f, status: st, use} = underlay;
  const lines = [`${f.name}, page ${f.page}: ${f.width} x ${f.height} px${f.dpi ? ` at ${f.dpi} dpi` : ''}`];
  if (!figures[face]) lines.push('That document is not in this browser any more: add it again to see the figure under the model.');
  if (use === 'count') lines.push(src.unchecked);
  else if (!st.pxPerMm) lines.push('Not scaled to millimetres yet, so it is not drawn under the model.');
  else if (st.proof?.ok) lines.push(`Scaled and proved: ${st.proof.mm} mm measures ${st.proof.measured} mm.`);
  else lines.push('The scale is not proved, so nothing is measured on this figure.');
  if (use !== 'count' && st.orthographic) lines.push(st.orthographic.message);
  return lines.join('\n');
}

// The page of the document the agent chose, rendered once and drawn as the
// underlay. Until it is there, and when the file is gone, nothing is drawn.
const figureRun = {front: 0, rear: 0};
async function showFigure(view, face) {
  const f = view.underlays[face]?.figure;
  const key = f ? `${f.name}#${f.page}` : null;
  if ((figures[face]?.key ?? null) === key) return;
  const run = ++figureRun[face];
  figures[face] = null;
  let href = null;
  try { href = f ? await docs.href(f.name, f.page) : null; } catch { href = null; }
  if (run !== figureRun[face]) return;
  figures[face] = href ? {key, href} : null;
  const now = session.view();
  $('stagedUnderlayStatus').textContent = underlayWords(now);
  compose(now);
}

// ---- the documents --------------------------------------------------------------
function showSources(view) {
  const list = docs.listed();
  const box = $('stagedSources');
  box.dataset.count = String(list.length);
  box.replaceChildren(...list.map(d => el('li', {text: `${d.document} (${d.kind === 'pdf' ? `PDF, ${d.pages} page${d.pages === 1 ? '' : 's'}` : 'image'})`})));
  // told once, when there is first something for the AI to read
  const notice = $('stagedProvider');
  notice.dataset.told = String(view.told.provider);
  notice.hidden = view.told.provider || !list.length;
}

async function addSources(files) {
  const status = $('stagedSourceStatus');
  for (const file of files) {
    status.textContent = `Opening ${file.name}…`;
    try { await docs.add(file); } catch (e) { status.textContent = `Could not open: ${e.message}`; return; }
  }
  status.textContent = 'The files you add are opened in this tab and kept in this browser. Portrayal receives nothing.';
  figures.front = figures.rear = null;          // a document added again brings its figure back
  show(session.view());
}

// ---- what the documents say -----------------------------------------------------
function showFacts(view) {
  const src = view.sources;
  const d = src.device;
  const rows = [
    ...(d ? [['Manufacturer', d.manufacturer, cited(d.source)], ['Model', d.model, cited(d.source)]] : []),
    ...src.facts.map(f => [FACTS[f.fact] ?? f.fact, f.value, cited(f)]),
  ];
  $('stagedFactRows').replaceChildren(...rows.map(([name, value, source]) =>
    el('tr', {}, [el('th', {scope: 'row', text: name}), el('td', {text: value}), el('td', {text: source})])));
  $('stagedGaps').replaceChildren(...src.gaps.map(g => el('li', {text: `${FACTS[g.fact] ?? g.fact}: ${g.note}`})));
  $('stagedGapsTitle').hidden = !src.gaps.length;
  const box = $('stagedFacts');
  box.dataset.facts = String(src.facts.length);
  box.dataset.gaps = String(src.gaps.length);
  // what stops the work is said by the page itself, before anything is drawn
  const stops = $('stagedStops');
  stops.replaceChildren(...src.stops.map(x => el('p', {'data-stop': x.id, text: x.says})));
  stops.hidden = !src.stops.length;
  // and so is what the person is told and may carry on past: the library holds the device already
  const notices = $('stagedNotices');
  // the choice is made at the review of the stage that names the device; once made, it is not asked again
  const choosing = !!view.stage?.tools.some(t => t.name === 'set_device');
  notices.replaceChildren(...src.notices.map(x => el('p', {'data-notice': x.id, text: choosing ? `${x.says} ${CARRY_ON}` : x.says})));
  notices.hidden = !src.notices.length;
  $('stagedDevice').textContent = d ? `${d.manufacturer} ${d.model}` : 'The device is not named yet.';
}

// ---- the panels ----------------------------------------------------------------
function showStage(view) {
  const head = $('stagedStage');
  const s = view.stage;
  head.dataset.stage = s?.id ?? '';
  head.dataset.state = s?.state ?? 'done';
  // a stage of a side run is of one part, and says which (Portrayal #1997)
  head.dataset.part = s?.part ?? '';
  $('stagedStageTitle').textContent = s ? `${s.title}${s.part ? `: ${s.part}` : ''}` : 'Every stage is approved';
  $('stagedStageSays').textContent = s ? s.produces : '';
}

// Every stage in order, with its state. An approved stage can be reopened, and
// only by the person: the button is the one way in (Portrayal #1994).
function showStages(view) {
  $('stagedStages').replaceChildren(...view.stages.map(s => {
    const parts = [el('span', {class: 'staged-stage-name', text: s.title}), el('span', {class: 'staged-stage-state', text: STATES[s.state]})];
    if (s.state === 'approved') {
      const b = el('button', {type: 'button', class: 'staged-link', 'data-reopen': s.id, text: 'Reopen', 'aria-label': `Reopen ${s.title}`});
      b.addEventListener('click', () => {
        const r = session.reopen(s.id);
        $('stagedReopenWhy').textContent = r.ok ? '' : r.refused;
      });
      parts.push(b);
    }
    return el('li', {'data-stage': s.id, 'data-state': s.state}, parts);
  }));
  showRuns(view);
}

// THE PARTS BUILT IN A SIDE RUN (Portrayal #1997): each part the library lacks
// that is being built or is built, with its own stages. An approved stage of
// a part is reopened here, by the person, as a stage of the device is.
function showRuns(view) {
  const box = $('stagedRuns');
  box.dataset.count = String(view.runs.length);
  box.hidden = !view.runs.length;
  $('stagedRunList').replaceChildren(...view.runs.map(r => el('li', {'data-part': r.part, 'data-state': r.state}, [
    el('span', {class: 'staged-stage-name', text: `${r.part}${r.for ? `, a shared candidate in place of ${r.for}` : ', a new vendor component'}`}),
    el('span', {class: 'staged-stage-state', text: RUNS[r.state]}),
    el('ol', {class: 'staged-run-stages'}, r.stages.map(s => {
      const parts = [el('span', {class: 'staged-stage-name', text: s.title}), el('span', {class: 'staged-stage-state', text: STATES[s.state]})];
      if (s.state === 'approved') {
        const b = el('button', {type: 'button', class: 'staged-link', 'data-reopen-part': s.id, text: 'Reopen', 'aria-label': `Reopen ${s.title} of ${r.part}`});
        b.addEventListener('click', () => {
          const got = session.reopen(s.id, {part: r.part});
          $('stagedReopenWhy').textContent = got.ok ? '' : got.refused;
        });
        parts.push(b);
      }
      return el('li', {'data-stage': s.id, 'data-state': s.state}, parts);
    })),
  ])));
}

function showReview(view) {
  const r = view.review;
  const box = $('stagedReview');
  if (!r) {
    box.hidden = true;
    delete box.dataset.stage;
    delete $('stagedReviewShows').dataset.shown;
    delete $('stagedReviewShows').dataset.showing;
    hideAudit();
    return;
  }
  box.dataset.stage = r.stage;
  box.dataset.part = r.part ?? '';
  box.dataset.passed = String(r.passed);
  $('stagedReviewPart').hidden = !r.part;
  $('stagedReviewPart').textContent = r.part ? `This review is of the part ${r.part}, shown alone. It is seen on the face once it is placed.` : '';
  $('stagedReviewSays').textContent = r.passed
    ? 'The checks pass. Look at what this stage shows, then approve the stage or say what is wrong.'
    : `The checks still fail after ${r.attempts} attempts. Say what to do next; the stage cannot be approved as it is.`;
  $('stagedReviewFailures').replaceChildren(...r.failures.map(f =>
    el('li', {text: `${f.rule ?? f.check}${f.line ? ` line ${f.line}` : ''}: ${f.message}`})));
  // what approving this review chooses: to carry on with a device the library already holds
  const notices = r.notices ?? [];
  $('stagedReviewNotices').replaceChildren(...notices.map(x => el('p', {'data-notice': x.id,
    text: x.id === 'in-library' ? `${x.says} Approving this stage is your choice to carry on.` : x.says})));
  $('stagedReviewNotices').hidden = !notices.length;
  // a reopened stage: the approved stages after it were kept, and their checks ran again
  const later = r.later ?? [];
  const back = later.filter(l => !l.passed).map(l => l.stage);
  $('stagedReviewLaterSays').hidden = !later.length;
  $('stagedReviewLaterSays').textContent = !later.length ? ''
    : `The stages after this one were kept, and their checks were run again. ${back.length
      ? `If you approve, ${named(back)} ${back.length > 1 ? 'come' : 'comes'} back to review, because ${back.length > 1 ? 'their' : 'its'} checks now fail.`
      : 'They all still pass, so none comes back to review.'}`;
  $('stagedReviewLater').replaceChildren(...later.map(l => el('li', {'data-stage': l.stage, 'data-passed': String(l.passed),
    text: l.passed ? `The ${l.stage} stage still passes.`
      : `The ${l.stage} stage now fails:\n${l.failures.map(f => `${f.rule ?? f.check}: ${f.message}`).join('\n')}`})));
  $('stagedApprove').disabled = !r.passed;
  if (box.hidden) { $('stagedNotes').value = ''; $('stagedReviewWhy').textContent = ''; }
  box.hidden = false;
  showReviewTables(view);
}

// WHAT THE STAGE SHOWS, AS A TABLE (Portrayal #1995): the ears and the kits,
// every opening, every legend, every part. It is the kit's own review content,
// which the checkout's local review page is made from too. It is drawn once
// for a review and says when it is there: data-shown is the record it shows.
let tablesRun = 0;
const pictures = [];     // the blob URLs of the part pictures a review is showing
async function showReviewTables(view) {
  const box = $('stagedReviewShows');
  const key = String(session.record().actions.length);
  if (box.dataset.shown === key || box.dataset.showing === key) return;
  const run = ++tablesRun;
  box.dataset.showing = key;
  delete box.dataset.shown;
  // the words first, so the review is never empty while the table is made
  box.replaceChildren(...view.review.shows.map(x => el('li', {'data-shows': x.id}, [el('p', {text: x.says})])));
  const shown = await reviewShown({view, render: (files, options) => renderProposal(files, options)});
  if (run !== tablesRun || !session.view().review) return;
  const table = (rows, cls, head) => el('table', {class: cls}, [
    ...(head ? [el('thead', {}, [el('tr', {}, head.map(h => el('th', {scope: 'col', text: h})))])] : []),
    el('tbody', {}, rows.map(r =>
      el('tr', {}, [el('th', {scope: 'row', text: r[0]}), ...r.slice(1).map(c => el('td', {text: String(c ?? '')}))])))]);
  // A part's picture is shown here, AS AN IMAGE: the part is not on the
  // drawing until it is placed, and its SVG is never put in the page as markup.
  for (const url of pictures.splice(0)) URL.revokeObjectURL(url);
  const picture = x => {
    const url = URL.createObjectURL(new Blob([x.image], {type: 'image/svg+xml'}));
    pictures.push(url);
    return el('img', {class: 'staged-part-picture', 'data-part-picture': x.id, alt: x.says, src: url});
  };
  box.replaceChildren(...shown.map(x => el('li', {'data-shows': x.id}, [
    el('p', {text: x.says}),
    ...(x.image ? [picture(x)] : x.drawn ? [el('p', {class: 'staged-hint', text: 'It is on the drawing, to the left.'})] : []),
    ...(x.faces || x.three ? [el('p', {class: 'staged-hint', text: 'It is under the drawing, to the left.'})] : []),
    ...(x.note && !x.three ? [el('p', {class: 'staged-hint', 'data-note': '', text: x.note})] : []),
    ...(x.head && !x.rows.length ? [el('p', {class: 'staged-hint', text: 'The built faces hold no port.'})] : []),
    ...(x.rows.length ? [table(x.rows, x.head ? 'staged-shown staged-ports' : 'staged-shown', x.head)] : []),
    ...(x.gaps ? [el('p', {class: 'staged-hint', text: 'Not found in the documents:'}), table(x.gaps, 'staged-shown staged-shown-gaps')] : []),
  ])));
  // the audit's faces and its 3D view are drawn under the drawing, and the review says it is shown once they are there
  const faces = shown.find(x => x.faces), three = shown.find(x => x.three);
  if (faces || three) await showAudit(view, {faces: faces?.faces ?? [], three: three?.three ?? null, run});
  else hideAudit();
  if (run !== tablesRun || !session.view().review) return;
  delete box.dataset.showing;
  box.dataset.shown = key;
}

// ---- the audit: each face beside its source, and the device in 3D (Portrayal #1996) ----
let viewer = null;
const auditBlobs = [];
function hideAudit() {
  $('stagedAudit').hidden = true;
  $('stagedAuditFaces').replaceChildren();
  $('stagedAudit').dataset.faces = '0';
  for (const url of auditBlobs.splice(0)) URL.revokeObjectURL(url);
  drop3d('');
}
function drop3d(why) {
  viewer?.dispose();
  viewer = null;
  const stage = $('staged3d');
  stage.replaceChildren();
  delete stage.dataset.device;
  stage.hidden = true;
  $('staged3dSays').textContent = why;
  $('staged3dSays').hidden = !why;
}
const loaded = img => (img.complete ? null : new Promise(ok => { img.onload = img.onerror = ok; }));

async function showAudit(view, {faces, three, run}) {
  hideAudit();
  let r;
  try { r = await renderProposal(view.files, {}); } catch (e) {
    if (run !== tablesRun) return;
    $('stagedAudit').hidden = false;
    return drop3d(`The proposal could not be drawn: ${e.message}`);
  }
  if (run !== tablesRun || !session.view().review) return;
  const pairs = [];
  const images = [];
  for (const f of faces) {
    const text = r.faces?.[f.face];
    if (!text) continue;
    const href = URL.createObjectURL(new Blob([text], {type: 'image/svg+xml'}));
    auditBlobs.push(href);
    const img = el('img', {alt: `The ${f.face} face of the proposal`, src: href});
    images.push(img);
    const kids = [el('h3', {text: `The ${f.face} face`}), ...(f.note ? [el('p', {class: 'staged-hint', text: f.note})] : []),
      el('figure', {}, [el('figcaption', {text: 'The proposal'}), img])];
    const figure = figures[f.face], underlay = view.underlays[f.face];
    if (f.figure === 'matched' && figure && underlay?.placement) {
      // the same millimetres as the face beside it, so the two are at one scale
      kids.push(el('figure', {'data-source': 'matched'}, [el('figcaption', {text: 'Its source, over the same millimetres'}),
        sourcePicture({href: figure.href, placement: underlay.placement, box: faceBox(text)})]));
    } else if (f.figure !== 'none' && figure) {
      const src = el('img', {alt: `The source figure of the ${f.face} face`, src: figure.href});
      images.push(src);
      kids.push(el('figure', {'data-source': 'beside'}, [el('figcaption', {text: 'Its source, not to scale'}), src]));
    } else if (f.figure !== 'none') {
      kids.push(el('p', {class: 'staged-hint', text: 'Its source is not in this browser any more: add the document again to see it here.'}));
    }
    pairs.push(el('div', {class: 'staged-pair', 'data-face': f.face, 'data-figure': f.figure}, kids));
  }
  $('stagedAuditFaces').replaceChildren(...pairs);
  $('stagedAudit').dataset.faces = String(pairs.length);
  $('stagedAudit').hidden = false;
  await Promise.all(images.map(loaded));
  if (!three) return drop3d('');
  // the kit's viewer reads the faces as markup, so a proposal lint refused as unsafe SVG is never handed to it
  const why = skip3d([...new Set([...unsafeSvg(r.problems), ...unsafeSvg(view.review.failures)])])
    || (three.missing.length ? `The 3D object needs all six faces, and this proposal has no ${three.missing.join(', ')} face.` : '');
  if (why) return drop3d(why);
  try {
    const {createViewer} = await import('../../vendor/viewer3d.js');
    if (run !== tablesRun) return;
    const stage = $('staged3d');
    stage.hidden = false;
    $('staged3dSays').hidden = true;
    viewer = createViewer(stage, {dist: proposalDist(r, await siteDist())});
    await viewer.load({device: r.device, config: r.config});
    stage.dataset.device = r.device;
  } catch (e) {
    drop3d(`The device could not be built in 3D: ${e?.message ?? e}`);
  }
}

function showActions(view) {
  if (!view.actions.some(a => a.index === selected)) selected = null;
  $('stagedActions').replaceChildren(...view.actions.map(a => {
    const b = el('button', {type: 'button', 'data-index': String(a.index), 'data-kind': a.kind, 'data-ok': String(a.ok),
                            'aria-current': String(a.index === selected), text: a.words});
    b.addEventListener('click', () => { selected = selected === a.index ? null : a.index; showActions(session.view()); compose(session.view()); });
    return el('li', {}, b);
  }));
  const on = view.actions.find(a => a.index === selected);
  $('stagedActionDetail').textContent = !on ? ''
    : [on.detail, on.change ? 'Outlined on the drawing.' : 'It changed nothing on the drawing.'].filter(Boolean).join('\n');
}

function showChat(view) {
  const log = $('stagedChat');
  log.replaceChildren(...view.chat.map(c => el('p', {class: 'staged-say', 'data-from': c.from, 'data-who': WHO[c.from] ?? c.from},
    [c.text, ...(c.pointed ? [el('span', {class: 'staged-said-at', text: `Pointing at ${c.pointed.join('; and at ')}.`})] : [])])));
  log.scrollTop = log.scrollHeight;
}

// What the person is pointing at, beside the chat box: it goes with their next
// message. Each can be taken back here as well as by a second click on it.
function showPointed(view) {
  const box = $('stagedPointed');
  box.dataset.count = String(view.pointed.length);
  box.replaceChildren(...view.pointed.map(p => {
    const b = el('button', {type: 'button', class: 'staged-link', 'aria-label': `Stop pointing at ${p.says}`, text: 'Remove'});
    b.addEventListener('click', () => session.point(p.kind, p.id));
    return el('li', {'data-kind': p.kind, 'data-part': p.id}, [el('span', {text: `Pointing at ${p.says}.`}), b]);
  }));
  $('stagedPointHint').hidden = !view.pointable.length || view.pointed.length > 0;
}

// A shared candidate is said once, when the parts check first answers with one.
function showCandidates(view) {
  const box = $('stagedCandidate');
  box.dataset.told = String(view.told.candidate);
  box.dataset.count = String(view.candidates.length);
  box.hidden = view.told.candidate || !view.candidates.length;
  $('stagedCandidateList').replaceChildren(...view.candidates.map(c =>
    el('li', {'data-ref': c.ref, text: `${c.ref}, in place of ${c.for} (${c.marks.join(', ')})`})));
}

// ---- download and submit (Portrayal #1998) ---------------------------------------
let against = null;       // the library this page checks against: {date, commit}, named in the zip and the request
// THE VISITOR'S CHOICE: what they typed in the chat goes in the zip only when
// this box is ticked. The zip is attached to a public issue, so the box starts
// unticked on every load, and the line under it says what the zip holds as it
// stands. The request's own text says the same.
const withChat = () => $('stagedIncludeChat').checked;
const said = view => submission({view, record: session.record(), library: against, chat: withChat()});
function showSubmit(view) {
  $('stagedSubmitHow').textContent = `The zip: ${zipHolds({chat: withChat()})} `
    + 'A citation is the title, page and figure of a document, never the document.';
  $('stagedSubmitHow').dataset.chat = String(withChat());
  const state = submitState(view);
  const box = $('stagedSubmit');
  box.dataset.state = state.state;
  $('stagedSubmitSays').textContent = state.says;
  $('stagedDownload').disabled = !state.download;
  // what a maintainer owes the proposal, as the zip and the request list it
  const sub = said(view);
  $('stagedSubmitOwed').replaceChildren(...[
    ...sub.unchecked.map(u => ['unchecked', u.says]),
    ...sub.sharedCandidates.map(c => ['candidate', `Shared candidate: ${c.ref}, in place of ${c.for}. A maintainer may redraw it.`]),
    ...sub.newStandards.map(n => ['standard', `New standard needed: ${n}.`]),
  ].map(([kind, text]) => el('li', {'data-owed': kind, text})));
  const link = $('stagedRequest');
  if (state.request) {
    link.href = requestUrl({submission: sub, zip: zipName(view.files)});
    link.setAttribute('aria-disabled', 'false');
  } else {
    link.removeAttribute('href');
    link.setAttribute('aria-disabled', 'true');
  }
}

function download() {
  const view = session.view();
  const zip = proposalZip(workEntries({view, record: session.record(), library: against, chat: withChat()}));
  const url = URL.createObjectURL(new Blob([zip], {type: 'application/zip'}));
  const a = el('a', {href: url, download: zipName(view.files)});
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// A downloaded work is opened in place of this one. The zip is a file from
// anywhere: only its record and its chat are read, the record is replayed by
// the kit, and one that does not replay changes nothing here.
async function openDownloaded(file) {
  const says = $('stagedOpenSays');
  const answer = (ok, text) => { says.dataset.opened = String(ok); says.textContent = text; };
  let read;
  try {
    read = readWork(readZip(new Uint8Array(await file.arrayBuffer())));
  } catch (e) {
    return answer(false, e.message);
  }
  if (!read.ok) return answer(false, read.refused);
  selected = null;
  chosen = null;
  const opened = await session.openWork(read.work);
  if (!opened.ok) return answer(false, opened.refused);
  answer(true, `Opened ${file.name}. The documents are not in a download: add them again to see each figure under the model.`
    + (read.work.chat.length ? '' : ' This download did not include the chat, so the chat starts empty.'));
}

function show(view) {
  showSubmit(view);
  $('stagedNotice').textContent = view.notice;
  $('stagedNotice').hidden = !view.notice;
  showStage(view);
  showStages(view);
  showSources(view);
  showFacts(view);
  showReview(view);
  showActions(view);
  showChat(view);
  showPointed(view);
  showCandidates(view);
  $('stagedUnderlayStatus').textContent = underlayWords(view);
  const shown = view.underlays[shownFace(view)];
  const st = shown?.status;
  $('stagedUnderlayStatus').dataset.figure = !st ? 'none' : !st.pxPerMm ? 'unscaled' : st.proof?.ok ? 'proved' : 'unproved';
  $('stagedUnderlayStatus').dataset.use = shown?.use ?? 'none';
  showFigure(view, 'front');
  showFigure(view, 'rear');
  draw(view);
}

// ---- what the person does -------------------------------------------------------
// Starting another device replaces the work saved here, so it takes two
// clicks: the first says what the second will do.
$('stagedNew').addEventListener('click', async e => {
  const b = e.currentTarget;
  if (!b.dataset.armed) {
    b.dataset.armed = 'true';
    b.textContent = 'This replaces the work and the documents saved in this browser. Click again to start another device.';
    return;
  }
  delete b.dataset.armed;
  b.textContent = 'Start another device';
  selected = null;
  figures.front = figures.rear = null;
  chosen = null;
  $('stagedSource').value = '';
  await docs.clear();
  await session.startOver();
});

$('stagedChatForm').addEventListener('submit', e => {
  e.preventDefault();
  const text = $('stagedSay').value.trim();
  if (!text) return;
  $('stagedSay').value = '';
  session.person(text);
});
$('stagedSay').addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('stagedChatForm').requestSubmit(); }
});

const answer = given => {
  const r = session.verdict(given);
  $('stagedReviewWhy').textContent = r.ok ? '' : r.refused;
};
$('stagedApprove').addEventListener('click', () => answer({approved: true}));
$('stagedSendNotes').addEventListener('click', () => answer({notes: $('stagedNotes').value}));

$('stagedSource').addEventListener('change', e => { if (e.target.files.length) addSources([...e.target.files]); });
$('stagedDownload').addEventListener('click', download);
$('stagedIncludeChat').addEventListener('change', () => showSubmit(session.view()));
$('stagedOpen').addEventListener('change', async e => {
  const [file] = e.target.files;
  e.target.value = '';
  if (file) await openDownloaded(file);
});
$('stagedProviderOk').addEventListener('click', () => session.tell('provider'));
$('stagedCandidateOk').addEventListener('click', () => session.tell('candidate'));

// A click on a thing in the drawing points at it; Enter or Space does the same
// from the keyboard. The hit areas are the page's own rectangles over the image.
const pointAt = e => {
  const hit = e.target.closest?.('.staged-part');
  if (hit) session.point(hit.dataset.kind, hit.dataset.part);
  return !!hit;
};
$('stagedDrawing').addEventListener('click', pointAt);
$('stagedDrawing').addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && pointAt(e)) e.preventDefault();
});

// The fade moves both layers; the flip jumps between its two ends, the figure
// alone and the model alone, so a small offset shows as movement.
const flipped = () => +$('stagedFade').value >= 50;
function fadeChanged() {
  $('stagedFlip').setAttribute('aria-pressed', String(+$('stagedFade').value === 100));
  $('stagedDrawing').dataset.fade = $('stagedFade').value;
  compose(session.view());
}
const flip = () => { $('stagedFade').value = flipped() ? '0' : '100'; fadeChanged(); };
$('stagedFade').addEventListener('input', fadeChanged);
$('stagedFlip').addEventListener('click', flip);
document.addEventListener('keydown', e => {
  if (e.key.toLowerCase() !== 'f' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
  flip();
});
$('stagedSilk').addEventListener('change', () => draw(session.view()));
// the person looks at the other face; the drawing goes back to the work's own face when the work changes face
$('stagedFaces').addEventListener('click', e => {
  const b = e.target.closest('button[data-face]');
  if (!b) return;
  const view = session.view();
  shownFace(view);
  chosen = b.dataset.face;
  show(view);
});

// ---- open ----------------------------------------------------------------------
async function open() {
  warmUp().catch(() => {});      // Python starts now, so the first check and drawing do not wait for it
  const stages = await loadStages();
  await docs.restore();
  // the library the checks run against, as the vendored bundle states it
  against = await fetch(new URL('proposal/library.json', DIST_URL)).then(r => r.json()).catch(() => null);
  // the library this site shows, asked once a device is named
  let devices = null;
  const known = async device => {
    devices ??= (await (await fetch(new URL('devices.json', DIST_URL))).json()).devices;
    return knownDevice(devices, device);
  };
  // the parts check is the kit's own, over this site's published index; a part's size is read from the same index
  let library = null;
  const component = async ({ref}) => libraryPart((library ??= await partsLibrary()).components, ref);
  const parts = ({list}) => partsCheck(list);
  session = await createSession({stages, lint: files => lintProposal(files), store, host: {...docs.host, known, parts, component}});
  const view = session.view();
  session.on(show);
  show(view);
  $('stagedDrawing').dataset.fade = $('stagedFade').value;
  document.body.dataset.stagedReady = '';
  return {session};
}

export const ready = open();
window.addStaged = await ready;
