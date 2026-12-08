// DOWNLOAD AND SUBMIT (Portrayal #1998, spec #1984): the whole work as one
// zip, and what the page says about a proposal when it is sent in. Pure: no
// DOM and no zip library, so tests/add/ holds it under Node. The page writes
// the entries with zip.js and reads a zip back with it.
//
//   workEntries({view, record, library, chat})
//                                         [{name, text}], the zip's entries
//   readWork(entries)                     {ok: true, work: {record, chat}} for
//                                         session.openWork, or {ok: false,
//                                         refused: '<a sentence>'}
//
// THE ZIP
//   devices/<vendor>/<name>/device.yaml      the proposal, laid out as the
//   components/<vendor>/<part>/v1/...        library lays it out
//   record.json       the kit's action record: every tool call, every stage
//                     review and every verdict. Replaying it rebuilds the
//                     proposal with no model (`stage.mjs replay` in a checkout).
//   chat.json         what was said on the page, ONLY WHEN THE VISITOR ASKS
//                     (`chat: true`, the page's tick box). The zip is attached
//                     to a public issue, so by default what the visitor typed
//                     stays in their browser. A work reopens with or without
//                     it: without, at the same stage with an empty chat.
//   submission.json   what the page says about the proposal, for a program
//   SUBMISSION.md     the same, for a maintainer to read first
//
// NO VENDOR DOCUMENT GOES IN. The documents stay in the visitor's browser. A
// source is cited: its title, its link when the visitor gave one, the page
// and the figure, and the marks its scale was fitted and proved on.
//
// THE ZIP SAYS ITS FORMATS. submission.json has `format`, this file's, and
// `record`, the action record's. A page that reads another refuses the zip in
// words and never replays it into a different proposal.
import {zipEntries, zipHolds} from './request.js';
import {citedAt, recordRefusal} from './kit.js';

export const SUBMISSION_FORMAT = 1;

const json = v => `${JSON.stringify(v, null, 1)}\n`;

/** What the page says about the proposal: submission.json. */
export function submission({view, record, library = null, chat = false}) {
  const d = record.device;
  const f = view.finished;
  return {
    format: SUBMISSION_FORMAT,
    record: record.format,
    // whether the zip holds chat.json: the visitor's choice, said to whoever reads the zip
    chat: chat === true,
    library: library ? {date: library.date, commit: library.commit} : null,
    device: d ? {vendor: d.vendor, name: d.name, manufacturer: d.manufacturer, model: d.model} : null,
    // the stage the work is at; null once every stage is approved
    stage: view.stage?.id ?? null,
    finished: {maturity: f.maturity, clean: f.clean, missing: [...f.missing], faces: {...f.faces}},
    // each built face that was not checked against a drawing, and why
    unchecked: f.unchecked.map(u => ({face: u.face, says: u.says})),
    // each part built in the vendor's namespace in place of a shared one the library lacks (ADR 0003)
    sharedCandidates: view.candidates.map(c => ({ref: c.ref, for: c.for, newStandard: c.newStandard, built: c.built})),
    newStandards: [...new Set(view.candidates.filter(c => c.newStandard).map(c => c.for))],
    citations: citations(view),
    reviews: reviews(record),
  };
}

// EVERY STAGE REVIEW, from the action record: for each stage (and each stage
// of a part built in a side run), how often it was submitted, how often its
// checks failed, how often the person reopened it, and each verdict with its
// notes. In the order the stages were first worked on. The record itself has
// every call between them.
function reviews(record) {
  const by = new Map();
  const of = (stage, part) => {
    const key = `${stage}\u0000${part ?? ''}`;
    if (!by.has(key)) by.set(key, {stage, ...(part ? {part} : {}), submitted: 0, failed: 0, reopened: 0, verdicts: []});
    return by.get(key);
  };
  for (const a of record.actions) {
    if (a.type === 'reopen') { of(a.reopened, a.part).reopened += 1; continue; }
    const r = of(a.stage, a.part);
    if (a.type === 'submit') { r.submitted += 1; if (!a.passed) r.failed += 1; }
    if (a.type === 'verdict') r.verdicts.push({approved: a.approved, ...(a.approved ? {} : {notes: a.notes})});
  }
  return [...by.values()].filter(r => r.submitted || r.reopened);
}

const times = n => (n === 1 ? 'once' : `${n} times`);
function reviewWords(r) {
  const approved = r.verdicts.at(-1)?.approved;
  const notes = r.verdicts.filter(v => !v.approved).map(v => JSON.stringify(v.notes));
  return `${r.stage}${r.part ? ` of ${code(r.part)}` : ''}: ${approved ? 'approved' : 'not approved'}. Submitted ${times(r.submitted)}`
    + `${r.failed ? `, ${r.failed} of them failing its checks` : ''}${r.reopened ? `, reopened ${times(r.reopened)}` : ''}.`
    + `${notes.length ? ` Notes before the approval: ${notes.join('; ')}` : ''}`;
}

// Every source the proposal cites. The documents are named, never held: a
// title, a link when the visitor gave one, and for each thing read from one
// the page and the place on it. A figure a face was built over says the marks
// its scale was fitted and proved on, in the figure's own pixels, so a
// maintainer with the same document can put the same ruler on it.
function citations(view) {
  const src = view.sources;
  const figures = Object.entries(src.faces).filter(([, f]) => f.figure).map(([face, {figure: g}]) => ({
    face, document: g.document, page: g.page, ...(g.figure ? {figure: g.figure} : {}), view: g.view, use: g.use,
    scale: g.state?.fit ? {pxPerMm: g.status.pxPerMm, fit: g.state.fit, proof: {...g.state.proof, measured: g.status.proof?.measured ?? null}} : null,
  }));
  return {
    documents: src.documents.map(d => ({...d})),
    device: src.device ? {...src.device.source} : null,
    facts: src.facts.map(f => ({...f})),
    gaps: src.gaps.map(g => ({...g})),
    figures,
    ports: view.ports.filter(p => p.source).map(p => ({face: p.face, id: p.id, name: p.name, ...p.source})),
  };
}

const section = (title, lines) => (lines.length ? [`## ${title}`, '', ...lines.map(l => `- ${l}`), ''] : []);
const code = s => `\`${s}\``;

// How the proposal is finished, in one sentence.
function finishedWords(sub) {
  if (sub.stage) return `Not finished: the work stopped at the ${sub.stage} stage. It is a download of work in progress, not a submission.`;
  if (sub.finished.clean) return 'Finished as **modelled**: a clean proposal. It lints with no error and has all six faces.';
  return `Finished as **${sub.finished.maturity ?? 'draft'}**: not a clean proposal.`;
}

// the kit's wording of a citation, with the file name marked up for Markdown
const at = x => citedAt(x, code);
const span = m => `${m.mm} mm (${m.a.x}, ${m.a.y} to ${m.b.x}, ${m.b.y})`;
function figureWords(g) {
  const head = `${g.face}: ${g.figure ? `${g.figure}, ` : ''}${code(g.document)}, page ${g.page}, ${g.view}.`;
  if (g.use === 'count') return `${head} Used to count and order ports only; nothing was measured on it.`;
  if (!g.scale) return `${head} Not scaled.`;
  return `${head} Scaled at ${g.scale.pxPerMm} px/mm on ${g.scale.fit.map(span).join(', ')} and proved on ${span(g.scale.proof)}, which measures ${g.scale.proof.measured} mm.`;
}

/** SUBMISSION.md: what a maintainer reads first. */
export function submissionText(sub) {
  const c = sub.citations;
  const name = sub.device ? `${sub.device.manufacturer} ${sub.device.model}` : 'A device that is not named yet';
  return [
    `# ${name}: a proposal from portrayal.dev's Add a device page`,
    '',
    finishedWords(sub),
    '',
    `About this zip: ${zipHolds({chat: sub.chat})}`,
    '',
    ...section('Missing', sub.finished.missing),
    ...section('Faces not checked against a drawing', sub.unchecked.map(u => `${u.face}: ${u.says}`)),
    ...section('Shared candidates', sub.sharedCandidates.map(c =>
      `${code(c.ref)}, ${c.built ? 'built' : 'not built yet,'} in place of ${code(c.for)}, which is not in the library.${c.newStandard ? ` New standard needed: ${code(c.for)}.` : ''}`)),
    ...section('New standards needed', sub.newStandards.map(code)),
    ...section('Sources', c.documents.map(d =>
      `${d.title} (${d.kind === 'datasheet' ? 'the datasheet' : 'a guide'}, ${code(d.document)})${d.link ? `: ${d.link}` : ', no link given'}`)),
    ...section('Figures the faces were built over', c.figures.map(figureWords)),
    ...section('What the documents say', [
      ...(c.device ? [`Manufacturer and model: ${at(c.device)}`] : []),
      ...c.facts.map(f => `${f.fact}: ${f.value} (${at(f)})`),
      ...c.gaps.map(g => `${g.fact}: not found. ${g.note}`)]),
    ...section('Stage reviews', sub.reviews.map(reviewWords)),
    ...section('Ports, each beside its source', c.ports.map(p => `${p.name} (${p.face}, ${code(p.id)}): ${at(p)}`)),
  ].join('\n');
}

/** The whole work as zip entries, [{name, text}], in name order. */
export function workEntries({view, record, library = null, chat = false}) {
  const sub = submission({view, record, library, chat});
  return [
    ...zipEntries(view.files),
    {name: 'record.json', text: json(record)},
    ...(sub.chat ? [{name: 'chat.json', text: json(view.chat)}] : []),
    {name: 'submission.json', text: json(sub)},
    {name: 'SUBMISSION.md', text: submissionText(sub)},
  ].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

// ---- a downloaded work, read back ---------------------------------------------------
const NOT_A_WORK = 'This is not a work downloaded from Add a device';
const parsed = (entries, name) => {
  const e = entries.find(x => x.name === name);
  if (!e) return undefined;
  try { return JSON.parse(e.text); } catch { return null; }
};

/** A downloaded work, from its zip's entries: {ok: true, work: {record, chat}},
 *  or {ok: false, refused} with a sentence for the person. `chat` is [] for a
 *  zip that was downloaded without it, which is the default. A zip of another
 *  format is refused here, before anything is replayed. */
export function readWork(entries) {
  const no = refused => ({ok: false, refused});
  const sub = parsed(entries, 'submission.json');
  const record = parsed(entries, 'record.json');
  if (sub === undefined || record === undefined) return no(`${NOT_A_WORK}: it holds no ${sub === undefined ? 'submission.json' : 'record.json'}.`);
  if (!sub || !record || typeof sub !== 'object' || typeof record !== 'object') return no(`${NOT_A_WORK}: its ${!sub || typeof sub !== 'object' ? 'submission.json' : 'record.json'} cannot be read.`);
  if (sub.format !== SUBMISSION_FORMAT) {
    return no(`This download is in format ${JSON.stringify(sub.format)}, and this page reads format ${SUBMISSION_FORMAT}. `
      + `${sub.format > SUBMISSION_FORMAT ? 'A later version of the page made it: reload this page to get that version.' : 'An earlier version of the page made it, and it cannot be reopened here.'}`);
  }
  const why = recordRefusal(record);
  if (why) return no(`This download cannot be reopened: its record is ${why}.`);
  const chat = parsed(entries, 'chat.json');
  return {ok: true, work: {record, chat: Array.isArray(chat) ? chat.filter(c => c && typeof c.from === 'string' && typeof c.text === 'string') : []}};
}

// ---- when the work downloads, and when the request opens ----------------------------
/** {download, request, state, says} for the page's two actions. The work
 *  downloads as soon as a device is named. The request opens once every stage
 *  is approved: for a clean proposal, and for one finished as a draft, which
 *  is sent labelled with what is missing (a face no document shows, a face not
 *  checked against a drawing). `state` is 'empty', 'building', 'draft' or
 *  'clean'. */
export function submitState(view) {
  if (!view.device) return {download: false, request: false, state: 'empty', says: 'Nothing to download yet: your AI names the device first.'};
  if (view.stage) {
    return {download: true, request: false, state: 'building',
      says: `The work is at the ${view.stage.id} stage. You can download it now and carry on later, here or on another machine. `
        + 'The request to add the device opens once every stage is approved.'};
  }
  const f = view.finished;
  const faces = f.unchecked.map(u => u.face);
  const unchecked = faces.length ? ` The ${faces.join(' and ')} face${faces.length > 1 ? 's were' : ' was'} not checked against a drawing` : '';
  if (f.clean) {
    return {download: true, request: true, state: 'clean',
      says: `Every stage is approved. This is a clean proposal: it lints with no error and has all six faces.${unchecked ? `${unchecked}, and the submission says so.` : ''}`};
  }
  return {download: true, request: true, state: 'draft',
    says: `Every stage is approved. The proposal is finished as ${f.maturity ?? 'draft'}, so it is sent as a draft that says what is missing: ${f.missing.join(' ')}`
      + `${unchecked ? `${unchecked}.` : ''}`};
}
