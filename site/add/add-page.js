// The Add a device page, /add (Portrayal #1948): a device box, and the results
// @portrayal/kit/proposal's lintProposal returns for it. The page checks
// nothing itself; site/add/kit.js is the one door to the kit, and
// site/add/model.js lays the results out (by box and line, errors first) and
// writes the block a visitor pastes back to their assistant.
import {lintProposal, expandLayout, warmUp, componentBoxes, partsLibrary, DIST_URL} from './kit.js';
import {groupProblems, errorsBlock, devicePath, boxOf, expandedMarks, deviceNames, isDeviceBox, filedPath} from './model.js';
import {zipEntries, zipName, requestUrl, cleanState} from './request.js';
import {proposalZip} from './zip.js';
import {fileState, offeredFrom} from './components.js';
import {ruleHref} from '../lintcodes.js';
import {$, el} from './dom.js';
import {plural, capitalise} from './words.js';
import {mountPartsPanel} from './parts-panel.js';
import {drawProposal, clearDrawing} from './drawn-panel.js';
import {mountPrompts} from './prompts-panel.js';
import {splitReply} from './reply.js';


const box = $('deviceBox'), drop = $('deviceDrop'), results = $('addResults');
const status = t => { $('addStatus').textContent = t; };
let vendors = null;
let lastDevice = '';     // the device box's text before a reply was pasted over it
let heading = null;      // {path, text}: the path a reply's heading gave the device box's file, and that file
let sent = null;         // {files, expanded, result}: what the download and request are for

// The heading's own-keys path is worked out here, not when the reply came: a
// reply pasted before vendors.json loads would otherwise keep a path made
// without it.
const filedAt = text => filedPath(text, vendors, heading && {path: heading.path, from: devicePath(heading.text, vendors)});
let errors = '';
let run = 0;
let timer = 0;

function ruleNode(rule) {
  return /^L\d+$/.test(rule) ? el('a', {class: 'add-rule mono', href: ruleHref(rule), text: rule})
    : el('span', {class: 'add-rule mono', text: rule});
}

// Download and request (#1954): for a clean proposal only, and otherwise off
// with the reason.
let checked = null;      // {result, files, expanded}: the last check, what showSend judges
let partsAnswer = null;  // the parts answer, which can stop the device

// Both off at once, before anything is checked again: a click can never ship
// text that is not the text on show.
function sendOff(why) {
  sent = null;
  $('addDownload').disabled = true;
  $('addRequest').removeAttribute('href');
  $('addRequest').setAttribute('aria-disabled', 'true');
  $('addSend').toggleAttribute('data-clean', false);
  $('addSendWhy').textContent = why;
}

function showSend() {
  if (!checked) return sendOff('Check a proposal first.');
  const {result: r, files, expanded} = checked;
  const {clean, why} = cleanState(r, partsAnswer);
  if (!clean) return sendOff(why);
  sent = {files, expanded, result: r};
  $('addDownload').disabled = false;
  const link = $('addRequest');
  const {vendor, model} = deviceNames(files[0].text, vendors);
  link.href = requestUrl({vendor, model, library: r.library, zip: zipName(files)});
  link.removeAttribute('aria-disabled');
  $('addSendWhy').textContent = 'A clean proposal: it lints with no error at maturity modelled.';
  $('addSend').toggleAttribute('data-clean', true);
}

$('addDownload').addEventListener('click', () => {
  if (!sent) return;
  const blob = new Blob([proposalZip(zipEntries(sent.files, sent.expanded))], {type: 'application/octet-stream'});
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), {href: url, download: zipName(sent.files)});
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

function render(r) {
  const groups = groupProblems(r.problems);
  const list = $('addProblems');
  list.replaceChildren(...groups.map(g => el('section', {class: 'add-group', 'data-box': g.box ?? '', 'data-path': g.path ?? ''}, [
    el('h2', {class: 'add-group-head'}, g.box == null
      ? [el('span', {class: 'add-box-name', text: 'The proposal as a whole'})]
      : [el('span', {class: 'add-box-name', text: `${capitalise(g.box)} box`}),
         el('span', {class: 'add-box-path mono', text: g.path})]),
    el('ol', {class: 'add-list'}, g.problems.map(x => el('li', {class: 'add-problem', 'data-severity': x.severity}, [
      el('span', {class: 'add-line mono', text: Number.isFinite(x.line) ? `line ${x.line}` : 'file'}),
      el('span', {class: 'lr-sev', 'data-sev': x.severity === 'error' ? 'error' : 'warn', text: x.severity}),
      ruleNode(x.rule),
      el('span', {class: 'add-meaning'}, [
        x.count > 1 ? el('span', {class: 'add-count mono', title: `found in ${x.count} places of the device.yaml it became`, text: `×${x.count}`}) : null,
        x.meaning]),
      x.message ? el('span', {class: 'add-message mono', text: x.message}) : null,
      x.hint ? el('span', {class: 'add-hint', text: `Fix: ${x.hint}`}) : null,
      Number.isFinite(x.expanded?.line) && $('addExpandedText').childElementCount
        ? el('a', {class: 'add-became mono', href: `#expanded-L${x.expanded.line}`, text: `device.yaml line ${x.expanded.line}`})
        : null,
    ]))),
  ])));
  if (!groups.length) list.replaceChildren(el('p', {class: 'add-clean', text: 'No problems found in the rules checked here.'}));

  const marks = expandedMarks(r.problems);
  for (const li of $('addExpandedText').children) {
    const m = marks.get(Number(li.dataset.line));
    if (m) li.dataset.mark = m; else delete li.dataset.mark;
  }

  $('addSkipped').querySelector('ul').replaceChildren(...(r.skipped ?? []).map(s =>
    el('li', {'data-rule': s.rule}, [ruleNode(s.rule), ` ${s.reason}`])));
  const lib = r.library ?? {};
  $('addLibrary').textContent = `Checked against the library as of ${lib.date ?? 'an unknown date'}`
    + (lib.commit ? ` (${lib.commit})` : '') + `, at maturity ${r.maturity ?? 'modelled'}.`;

  errors = errorsBlock(r.problems);
  const n = r.problems.filter(x => x.severity === 'error').length;
  const w = r.problems.length - n;
  $('addCopy').disabled = !errors;
  $('addCopyNote').textContent = errors ? '' : 'No errors to copy.';
  status(`${plural(n, 'error')}, ${plural(w, 'warning')}.`);
  results.hidden = false;
  results.dataset.checked = '';
}

// A layout (#1950) is shown beside the device.yaml it became; anything else
// hides that panel. `x` is expandLayout's answer, or null.
function showExpanded(x) {
  const d = x?.devices?.[0];
  $('addPair').toggleAttribute('data-layout', !!d);
  $('addExpanded').hidden = !d;
  if (!d) {
    $('addExpandedText').replaceChildren();
    return;
  }
  $('addExpandedPath').textContent = d.path;
  $('addExpandedNotes').replaceChildren(...(d.notes ?? []).map(n => el('li', {text: n})));
  const lines = d.text.replace(/\n$/, '').split('\n');
  $('addExpandedText').replaceChildren(...lines.map((t, i) =>
    el('li', {id: `expanded-L${i + 1}`, 'data-line': String(i + 1)}, [el('code', {text: t || ' '})])));
}

// THE OTHER FILES A REPLY CARRIES (#1952): a box per component contract and
// skin, filed under the path its heading names, in the file set lint and the
// drawing read. A reply pasted again replaces the files it names.
const extras = new Map();          // path -> {box, path, area}

function setExtra({box: kind, path, text}, offer = null) {
  let e = extras.get(path);
  if (!e) {
    const area = el('textarea', {spellcheck: 'false', autocomplete: 'off', wrap: 'off', rows: '8'});
    const remove = el('button', {type: 'button', class: 'add-file-remove', text: 'Remove'});
    const why = el('p', {class: 'add-file-why'});
    const note = el('p', {class: 'add-file-note', role: 'note'});
    const node = el('div', {class: 'add-box add-file-box', 'data-box': kind, 'data-path': path}, [
      el('span', {class: 'add-box-head'}, [
        el('span', {class: 'add-box-name', text: `${capitalise(kind)}${kind === 'skin' ? ' (optional)' : ''}`}),
        el('span', {class: 'add-box-path mono', text: path}), remove]),
      why, note, area]);
    area.setAttribute('aria-label', `${kind} box: ${path}`);
    area.addEventListener('input', soon);
    remove.addEventListener('click', () => { extras.delete(path); node.remove(); soon(); });
    $('addFiles').append(node);
    e = {box: kind, path, area, node, why, note, offer: null};
    extras.set(path, e);
  }
  if (offer) {
    e.offer = offer.ref;
    e.node.dataset.offered = offer.ref;
    e.why.textContent = `For ${offer.ref}: ${offeredFrom(offer.from)}.`
      + (kind === 'skin' ? " Without a skin lint reports L3, and the drawing shows the part's outline meanwhile." : '');
    e.area.placeholder = kind === 'skin' ? `Paste the skin for ${offer.ref}, an SVG in millimetres.`
      : `Paste the contract for ${offer.ref} here.`;
  }
  if (text != null) e.area.value = text;
  showState(e, []);
}

// What lint said about a component or skin box: refused (a shared namespace)
// or set aside (the library has it).
function showState(e, problems) {
  const {state, note} = fileState(e, problems);
  if (state) e.node.dataset.state = state; else delete e.node.dataset.state;
  e.note.textContent = note;
  e.note.hidden = !note;
}

// THE PAIRS OFFERED (#1953): an empty contract box and skin box for each new
// vendor part the parts answer or the device names, from the kit's
// componentBoxes. An offered pair still empty is withdrawn when it is no
// longer needed; one with text in it stays.
let library = null;
async function offerBoxes() {
  try {
    library ??= await partsLibrary();
  } catch {
    return;                          // no pairs offered; pasting still works
  }
  const files = [{box: boxOf(box.value), path: filedAt(box.value), text: box.value}];
  const pairs = componentBoxes({answer: partsAnswer, files, library});
  const want = new Set();
  for (const p of pairs) {
    for (const f of [p.contract, p.skin]) {
      want.add(f.path);
      setExtra({...f, text: extras.get(f.path)?.area.value ?? ''}, p);
    }
  }
  for (const [path, e] of extras) {
    if (e.offer && !want.has(path) && !e.area.value.trim()) { e.node.remove(); extras.delete(path); }
  }
}

// A pasted reply: each file under a `### <box> box: <path>` heading goes to
// its box. The device or layout file takes the device box, filed at its
// heading's path (model.js filedPath); with none, the box keeps what it had.
// false when the text is not a reply.
function takeReply() {
  const files = splitReply(box.value);
  if (!files) return false;
  const main = files.find(f => isDeviceBox(f.box));
  if (main) heading = {path: main.path, text: main.text};
  box.value = main ? main.text : lastDevice;
  for (const f of files) if (f !== main) setExtra(f);
  return true;
}

async function check() {
  const text = box.value;
  lastDevice = text;
  checked = null;
  sendOff('Checking…');
  const path = filedAt(text);
  const kind = boxOf(text);
  $('devicePath').textContent = path;
  $('deviceBoxName').textContent = kind === 'layout' ? 'Layout' : 'Device';
  const mine = ++run;
  if (!text.trim()) {
    showExpanded(null);
    clearDrawing();
    results.hidden = true;
    delete results.dataset.checked;
    status('Waiting for a device.yaml.');
    return;
  }
  status('Checking…');
  delete results.dataset.checked;
  try {
    // An empty box (an offered pair not filled yet) is not a file.
    const files = [{box: kind, path, text},
      ...[...extras.values()].filter(e => e.area.value.trim()).map(e => ({box: e.box, path: e.path, text: e.area.value}))];
    // The layout is expanded for showing; lintProposal expands it again for
    // itself, the kit's own way, and its findings point back at the layout.
    const x = kind === 'layout' ? await expandLayout(files) : null;
    if (mine !== run) return;
    showExpanded(x);
    const r = await lintProposal(files);
    if (mine !== run) return;
    checked = {result: r, files, expanded: x?.devices ?? []};
    showSend();
    render(r);
    for (const e of extras.values()) showState(e, r.problems);
    offerBoxes();
    // Drawn whatever lint found: a drawing shows a fault a message cannot.
    // A layout that did not expand has nothing to draw.
    if (kind === 'layout' && !x?.devices?.length) clearDrawing();
    else drawProposal(files, r.problems);
  } catch (e) {
    if (mine === run) {
      results.hidden = true;
      delete results.dataset.checked;
      showExpanded(null);
      clearDrawing();
      status(`The check could not run: ${e?.message ?? e}`);
    }
  }
}

// The results on show are for the old text the moment the text changes.
const soon = () => {
  delete results.dataset.checked;
  checked = null;
  sendOff('Checking the changed text…');
  clearTimeout(timer);
  timer = setTimeout(check, 250);
};
box.addEventListener('input', () => { takeReply(); soon(); });

async function takeFile(file) {
  if (!file) return;
  box.value = await file.text();
  takeReply();
  check();
}
$('deviceFile').addEventListener('change', e => takeFile(e.target.files?.[0]));
drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('is-over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('is-over'));
drop.addEventListener('drop', e => {
  const file = e.dataTransfer?.files?.[0];
  drop.classList.remove('is-over');
  if (!file) return;               // dropped text lands in the textarea by itself
  e.preventDefault();
  takeFile(file);
});

$('addCopy').addEventListener('click', async () => {
  if (!errors) return;
  try {
    await navigator.clipboard.writeText(errors);
    $('addCopyNote').textContent = 'Copied. Paste it to your assistant.';
  } catch {
    $('addCopyNote').textContent = 'Your browser would not copy; select the errors above instead.';
  }
});

try {
  vendors = await (await fetch(new URL('vendors.json', DIST_URL))).json();
} catch {
  vendors = null;                  // the path falls back to device.yaml
}
const prompts = mountPrompts();
mountPartsPanel({onAnswer: a => { prompts.onAnswer(a); partsAnswer = a; showSend(); offerBoxes(); }});
// A changed parts list may stop the device: both off until its answer is in.
$('partsBox').addEventListener('input', () => sendOff('Checking the changed parts list…'));
document.body.dataset.addReady = '';
// Python and the tools start now, while the visitor is still with their
// assistant; a check made before they are up waits for them inside the kit.
status('Starting the checker…');
warmUp().then(({library}) => {
  if (!box.value.trim()) status(`Ready: the library as of ${library?.date ?? 'an unknown date'}. Waiting for a device.yaml.`);
}, e => status(`The checker could not start: ${e?.message ?? e}`));
if (box.value.trim()) check();
