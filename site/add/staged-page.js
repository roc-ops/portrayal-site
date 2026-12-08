// ADD A DEVICE, STAGED: the page (Portrayal #1989, spec #1984). It shows one
// session (staged-session.js): the proposal drawn over the source underlay,
// the open stage, its stage review, the action list and the chat. Everything
// it shows comes from session.view(); everything a person does goes in through
// session.person and session.verdict. It holds no stage instructions.
//
// AN AGENT CONNECTION ATTACHES TO THE SESSION, not to this file: `ready`
// resolves to {session}, and a connection module (the API key, #1990; the
// relay, #1991) takes the session from there. window.addStaged is the same
// object, for the browser check's stand-in agent and for trying a call from
// the console.
import {$, el} from './dom.js';
import {loadStages, lintProposal, renderProposal, warmUp} from './kit.js';
import {createSession} from './staged-session.js';
import {browserStore} from './staged-store.js';
import {openSource} from './source-load.js';
import {stageDrawing, withoutSilkscreen, faceBox} from './staged-drawing.js';

const WHO = {person: 'You', agent: 'AI', review: 'Review', page: 'Page'};
const slug = s => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const store = browserStore();
let session = null;
let figure = null;        // {href, name, page, pages, source}: the rendered figure on show
let model = null;         // {key, text, href, box}: the face drawn now; key is the files it came from and the silkscreen choice
let selected = null;      // the action whose change is highlighted, by index
let drawRun = 0;
let asking = false;       // the start form is up over saved work, because the person asked for it

// ---- the drawing ---------------------------------------------------------------
const fade = () => +$('stagedFade').value / 100;
const drawStatus = t => { $('stagedDrawStatus').textContent = t; };

function compose(view) {
  const action = view.actions.find(a => a.index === selected);
  const drawing = stageDrawing({
    model: model && {href: model.href, box: model.box},
    underlay: figure && view.underlay ? {href: figure.href, placement: view.underlay.placement} : null,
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
  if (!view.underlay) return 'No figure is open. The file you choose is read in this tab and is sent nowhere.';
  const {figure: f, status: st} = view.underlay;
  const lines = [`${f.name || 'Figure'}${f.page ? `, page ${f.page}` : ''}: ${f.width} x ${f.height} px${f.dpi ? ` at ${f.dpi} dpi` : ''}`];
  if (!figure) lines.push('The file is not in this browser any more: choose it again to see it under the model.');
  if (!st.pxPerMm) lines.push('Not scaled to millimetres yet, so it is not drawn under the model.');
  else if (st.proof?.ok) lines.push(`Scaled and proved: ${st.proof.mm} mm measures ${st.proof.measured} mm.`);
  else lines.push('The scale is not proved, so nothing is measured on this figure.');
  if (st.orthographic) lines.push(st.orthographic.message);
  return lines.join('\n');
}

async function render(source, page) {
  const r = await source.render(page);
  const blob = await new Promise(ok => r.canvas.toBlob(ok, 'image/png'));
  if (figure) URL.revokeObjectURL(figure.href);
  figure = {href: URL.createObjectURL(blob), name: source.name, page: r.page, pages: source.pages, source, shown: r};
  $('stagedSourcePage').max = source.pages;
  $('stagedSourcePage').value = r.page;
  return r;
}

// A figure the person chose: kept in this browser, and told to the session,
// which starts a new underlay for it.
async function openFigure(file, page = 1) {
  try {
    const source = await openSource(file);
    const r = await render(source, page);
    await store.saveFigure({file, name: file.name, type: file.type});
    session.figure({name: source.name, page: r.page, width: r.width, height: r.height, dpi: r.dpi});
  } catch (e) {
    $('stagedUnderlayStatus').textContent = `Could not open: ${e.message}`;
  }
}

// After a reload: the session still has the underlay's numbers, and the file
// is in the store, so the same page is rendered again and nothing is reset.
async function reopenFigure(view) {
  const kept = await store.loadFigure();
  if (!kept || kept.name !== view.underlay.figure.name) return;
  try {
    const source = await openSource(new File([kept.file], kept.name, {type: kept.type}));
    await render(source, view.underlay.figure.page ?? 1);
  } catch { figure = null; }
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

function showReview(view) {
  const r = view.review;
  const box = $('stagedReview');
  if (!r) { box.hidden = true; delete box.dataset.stage; return; }
  box.dataset.stage = r.stage;
  box.dataset.passed = String(r.passed);
  $('stagedReviewSays').textContent = r.passed
    ? 'The checks pass. Look at the drawing, then approve the stage or say what is wrong.'
    : `The checks still fail after ${r.attempts} attempts. Say what to do next; the stage cannot be approved as it is.`;
  $('stagedReviewShows').replaceChildren(...r.shows.map(x => el('li', {text: x.says})));
  $('stagedReviewFailures').replaceChildren(...r.failures.map(f =>
    el('li', {text: `${f.rule ?? f.check}${f.line ? ` line ${f.line}` : ''}: ${f.message}`})));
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
  $('stagedStartForm').hidden = !!view.device && !asking;
  $('stagedShell').hidden = !view.device || asking;
  if (!view.device) return;
  showStage(view);
  showReview(view);
  showActions(view);
  showChat(view);
  $('stagedUnderlayStatus').textContent = underlayWords(view);
  const st = view.underlay?.status;
  $('stagedUnderlayStatus').dataset.figure = !st ? 'none' : !st.pxPerMm ? 'unscaled' : st.proof?.ok ? 'proved' : 'unproved';
  draw(view);
}

// ---- what the person does -------------------------------------------------------
$('stagedStartForm').addEventListener('submit', async e => {
  e.preventDefault();
  const manufacturer = $('stagedManufacturer').value.trim(), name = $('stagedModel').value.trim();
  const was = asking;
  try {
    asking = false;
    selected = null;
    await session.start({vendor: slug(manufacturer), name: slug(name), manufacturer, model: name});
    // the new device replaced the work saved here; its figure goes with it
    if (figure) URL.revokeObjectURL(figure.href);
    figure = null;
    $('stagedSource').value = '';
    await store.saveFigure(null);
  } catch (err) {
    asking = was;
    $('stagedStartWhy').textContent = `That cannot be started: ${err.message.replace(/^createStagedBuild: /, '')}`;
  }
});

$('stagedNew').addEventListener('click', () => {
  asking = true;
  $('stagedStartWhy').textContent = 'Starting replaces the work saved in this browser. Reload the page to keep it instead.';
  show(session.view());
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

$('stagedSource').addEventListener('change', e => { if (e.target.files[0]) openFigure(e.target.files[0]); });
$('stagedSourcePage').addEventListener('change', async e => {
  const kept = figure && await store.loadFigure();
  if (kept) openFigure(new File([kept.file], kept.name, {type: kept.type}), +e.target.value);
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

// ---- open ----------------------------------------------------------------------
async function open() {
  warmUp().catch(() => {});      // Python starts now, so the first check and drawing do not wait for it
  const stages = await loadStages();
  session = await createSession({stages, lint: files => lintProposal(files), store});
  const view = session.view();
  if (view.underlay) await reopenFigure(view);
  session.on(show);
  show(view);
  $('stagedDrawing').dataset.fade = $('stagedFade').value;
  document.body.dataset.stagedReady = '';
  return {session};
}

export const ready = open();
window.addStaged = await ready;
