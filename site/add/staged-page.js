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
// AN AGENT CONNECTION ATTACHES TO THE SESSION, not to this file: `ready`
// resolves to {session}, and a connection module (the API key, #1990; the
// relay, #1991) takes the session from there. window.addStaged is the same
// object, for the browser check's stand-in agent and for trying a call from
// the console.
import {$, el} from './dom.js';
import {loadStages, lintProposal, renderProposal, warmUp, DIST_URL} from './kit.js';
import {createSession, knownDevice} from './staged-session.js';
import {browserStore} from './staged-store.js';
import {createSources} from './staged-sources.js';
import {stageDrawing, withoutSilkscreen, faceBox} from './staged-drawing.js';

const WHO = {person: 'You', agent: 'AI', review: 'Review', page: 'Page'};
const FACTS = {'part-numbers': 'Part numbers', width: 'Width', height: 'Height', depth: 'Depth', 'rack-units': 'Rack units',
  weight: 'Weight', power: 'Power', airflow: 'Airflow'};
const STATES = {approved: 'approved', open: 'open', review: 'waiting for your review', waiting: 'not started'};
const CARRY_ON = 'You choose at this stage\'s review: approving it carries on.';
const named = ids => ids.map(id => `the ${id} stage`).join(' and ');
const cited = s => (s?.document ? `${s.document}, page ${s.page}${s.where ? `, ${s.where}` : ''}` : '');

const store = browserStore();
const docs = createSources({store});
let session = null;
let figure = null;        // {key, href}: the chosen figure's page, rendered, or null while it is not in this browser
let model = null;         // {key, text, href, box}: the face drawn now; key is the files it came from and the silkscreen choice
let selected = null;      // the action whose change is highlighted, by index
let drawRun = 0;

// ---- the drawing ---------------------------------------------------------------
const fade = () => +$('stagedFade').value / 100;
const drawStatus = t => { $('stagedDrawStatus').textContent = t; };

function compose(view) {
  const action = view.actions.find(a => a.index === selected);
  const drawing = stageDrawing({
    model: model && {href: model.href, box: model.box},
    // under the model only once it may be measured; an angled figure is never drawn to scale
    underlay: figure && view.underlay && view.underlay.use !== 'count' ? {href: figure.href, placement: view.underlay.placement} : null,
    fade: fade(),
    highlight: action?.change ? {box: action.change.box, index: action.index} : null,
  });
  $('stagedDrawing').replaceChildren(...(drawing ? [drawing] : []));
}

// Draw the proposal as it stands in `view`, then say which record it shows:
// data-record is the number of actions the drawing has caught up with.
async function draw(view) {
  const run = ++drawRun;
  const silk = $('stagedSilk').checked;
  const text = view.files.map(f => f.text).join('\n');
  const key = `${silk}\n${text}`;
  if (view.files.length && model?.key !== key) {
    drawStatus('Drawing…');
    let face = null;
    try {
      face = (await renderProposal(view.files)).faces?.front ?? null;
    } catch (e) {
      if (run === drawRun) drawStatus(`The proposal could not be drawn: ${e.message}`);
    }
    if (run !== drawRun) return;
    if (face) {
      const shown = silk ? face : withoutSilkscreen(face);
      if (model) URL.revokeObjectURL(model.href);
      model = {key, href: URL.createObjectURL(new Blob([shown], {type: 'image/svg+xml'})), box: faceBox(shown)};
      drawStatus('');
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
  const src = view.sources;
  if (!view.underlay) return src.unchecked ?? 'No figure is chosen yet. Your AI chooses the figure of the front face from your documents.';
  const {figure: f, status: st, use} = view.underlay;
  const lines = [`${f.name}, page ${f.page}: ${f.width} x ${f.height} px${f.dpi ? ` at ${f.dpi} dpi` : ''}`];
  if (!figure) lines.push('That document is not in this browser any more: add it again to see the figure under the model.');
  if (use === 'count') lines.push(src.unchecked);
  else if (!st.pxPerMm) lines.push('Not scaled to millimetres yet, so it is not drawn under the model.');
  else if (st.proof?.ok) lines.push(`Scaled and proved: ${st.proof.mm} mm measures ${st.proof.measured} mm.`);
  else lines.push('The scale is not proved, so nothing is measured on this figure.');
  if (use !== 'count' && st.orthographic) lines.push(st.orthographic.message);
  return lines.join('\n');
}

// The page of the document the agent chose, rendered once and drawn as the
// underlay. Until it is there, and when the file is gone, nothing is drawn.
let figureRun = 0;
async function showFigure(view) {
  const f = view.underlay?.figure;
  const key = f ? `${f.name}#${f.page}` : null;
  if ((figure?.key ?? null) === key) return;
  const run = ++figureRun;
  figure = null;
  let href = null;
  try { href = f ? await docs.href(f.name, f.page) : null; } catch { href = null; }
  if (run !== figureRun) return;
  figure = href ? {key, href} : null;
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
  figure = null;          // a document added again brings its figure back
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
  $('stagedStageTitle').textContent = s ? s.title : 'Every stage is approved';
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
}

function showReview(view) {
  const r = view.review;
  const box = $('stagedReview');
  if (!r) { box.hidden = true; delete box.dataset.stage; return; }
  box.dataset.stage = r.stage;
  box.dataset.passed = String(r.passed);
  $('stagedReviewSays').textContent = r.passed
    ? 'The checks pass. Look at what this stage shows, then approve the stage or say what is wrong.'
    : `The checks still fail after ${r.attempts} attempts. Say what to do next; the stage cannot be approved as it is.`;
  $('stagedReviewShows').replaceChildren(...r.shows.map(x => el('li', {text: x.says})));
  $('stagedReviewFailures').replaceChildren(...r.failures.map(f =>
    el('li', {text: `${f.rule ?? f.check}${f.line ? ` line ${f.line}` : ''}: ${f.message}`})));
  // what approving this review chooses: to carry on with a device the library already holds
  const notices = r.notices ?? [];
  $('stagedReviewNotices').replaceChildren(...notices.map(x => el('p', {'data-notice': x.id, text: `${x.says} Approving this stage is your choice to carry on.`})));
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
  log.replaceChildren(...view.chat.map(c => el('p', {class: 'staged-say', 'data-from': c.from, 'data-who': WHO[c.from] ?? c.from, text: c.text})));
  log.scrollTop = log.scrollHeight;
}

function show(view) {
  $('stagedNotice').textContent = view.notice;
  $('stagedNotice').hidden = !view.notice;
  showStage(view);
  showStages(view);
  showSources(view);
  showFacts(view);
  showReview(view);
  showActions(view);
  showChat(view);
  $('stagedUnderlayStatus').textContent = underlayWords(view);
  const st = view.underlay?.status;
  $('stagedUnderlayStatus').dataset.figure = !st ? 'none' : !st.pxPerMm ? 'unscaled' : st.proof?.ok ? 'proved' : 'unproved';
  $('stagedUnderlayStatus').dataset.use = view.underlay?.use ?? 'none';
  showFigure(view);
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
  figure = null;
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
$('stagedProviderOk').addEventListener('click', () => session.tell('provider'));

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

// ---- open ----------------------------------------------------------------------
async function open() {
  warmUp().catch(() => {});      // Python starts now, so the first check and drawing do not wait for it
  const stages = await loadStages();
  await docs.restore();
  // the library this site shows, asked once a device is named
  let devices = null;
  const known = async device => {
    devices ??= (await (await fetch(new URL('devices.json', DIST_URL))).json()).devices;
    return knownDevice(devices, device);
  };
  session = await createSession({stages, lint: files => lintProposal(files), store, host: {...docs.host, known}});
  const view = session.view();
  session.on(show);
  show(view);
  $('stagedDrawing').dataset.fade = $('stagedFade').value;
  document.body.dataset.stagedReady = '';
  return {session};
}

export const ready = open();
window.addStaged = await ready;
