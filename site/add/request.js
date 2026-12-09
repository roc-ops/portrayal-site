// What a visitor does with a proposal on Add a device (Portrayal #1954, #1998):
// download it as a zip laid out as the library lays it out, and request the
// device with the device-request issue form in roc-ops/Portrayal, filled in
// with what the page knows. Pure, so tests/add/ holds it under Node; the zip
// itself is fflate's, written in the page (zip.js), and what else the zip
// holds is staged-submit.js's.

export const REQUEST_FORM = 'https://github.com/roc-ops/Portrayal/issues/new';

// Where each box's file lives in the library: a device under devices/, a
// component contract or skin under components/.
const BOX_FOLDER = {device: 'devices', layout: 'devices', component: 'components', skin: 'components'};

const strip = (path, folder) => String(path).replace(new RegExp(`^${folder}/`), '');

// [{name, text}]: each file of the proposal at its place in the library.
export function zipEntries(files) {
  const out = [];
  for (const f of files ?? []) {
    if (!f?.text) continue;
    const folder = BOX_FOLDER[f.box];
    if (folder) out.push({name: `${folder}/${strip(f.path, folder)}`, text: f.text});
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

// The zip's own name: the device's folder, as <vendor>-<name>-proposal.zip.
export function zipName(files) {
  const dev = (files ?? []).find(f => BOX_FOLDER[f.box] === 'devices');
  const parts = strip(dev?.path ?? '', 'devices').split('/');
  return parts.length >= 3 ? `${parts[0]}-${parts[1]}-proposal.zip` : 'proposal.zip';
}

// THE FORM'S FIELDS THIS PAGE FILLS. GitHub fills an issue form's fields from
// query parameters named by the fields' ids, and a dropdown by the words of
// one of its options. The form is .github/ISSUE_TEMPLATE/device-request.yml in
// roc-ops/Portrayal; spec/tests/test_issue_form_for_proposals.py there holds
// these ids and this option, so neither side changes alone.
export const FORM_FIELDS = ['device', 'sources', 'intent', 'notes'];
export const INTENT = 'I built a proposal on portrayal.dev and attach its zip';

// WHAT THE ZIP HOLDS, in the one sentence the page, SUBMISSION.md and the
// request all use. The request is a public issue, so the visitor is told
// before they download, and a maintainer is told what they were sent. `chat`
// is the visitor's tick box: what they typed in the chat is left out unless
// they ask for it. The notes they gave in a stage review are part of the
// action record, and the sentence says so either way.
export const zipHolds = ({chat = false} = {}) => 'It holds the proposal, the action record, '
  + 'the stage reviews with the notes given in them, and the citations, and no vendor document. '
  + (chat ? 'It also holds what was typed in the chat on the page, which the sender chose to include.'
    : 'What was typed in the chat on the page is left out.');

// A link has to stay a link: GitHub refuses a very long one, and a browser may
// cut it. What does not fit is in SUBMISSION.md, in the zip.
const NOTES_ROOM = 2400;

const list = xs => xs.join('; ');

// The device-request form for a submission (staged-submit.js's submission()),
// asking for the zip. A proposal that is not a clean proposal is labelled a
// draft in the title and says what is missing.
export function requestUrl({submission: sub, zip}) {
  const device = sub.device ? `${sub.device.manufacturer} ${sub.device.model}` : '';
  const clean = sub.finished.clean;
  const lib = sub.library?.date ? `, against the library as of ${sub.library.date}${sub.library.commit ? ` (${sub.library.commit})` : ''}` : '';
  const docs = sub.citations.documents;
  const owed = [
    sub.finished.missing.length ? `Missing: ${list(sub.finished.missing)}` : '',
    sub.unchecked.length ? `Not checked against a drawing: the ${sub.unchecked.map(u => u.face).join(' and ')} face${sub.unchecked.length > 1 ? 's' : ''}.` : '',
    sub.sharedCandidates.length ? `Shared candidates: ${list(sub.sharedCandidates.map(c => `${c.ref} in place of ${c.for}`))}.` : '',
    sub.newStandards.length ? `New standards needed: ${list(sub.newStandards)}.` : '',
  ].filter(Boolean).join('\n');
  const head = `A proposal built in stages on portrayal.dev/add${lib}. `
    + `Finished as ${clean ? 'modelled: a clean proposal' : `${sub.finished.maturity ?? 'draft'}: not a clean proposal`}.`;
  const attach = `Attach ${zip} to this issue: drag it into this box. ${zipHolds({chat: sub.chat === true})}`;
  const rest = 'The rest is in SUBMISSION.md, in the zip.';
  const body = owed.length > NOTES_ROOM ? `${owed.slice(0, NOTES_ROOM).replace(/\s+\S*$/, '')} … ${rest}` : owed;
  const q = new URLSearchParams({
    template: 'device-request.yml',
    title: `${device}: ${clean ? '' : 'draft '}proposal from portrayal.dev/add`,
    device,
    sources: docs.length ? docs.map(d => (d.link ? `${d.title}: ${d.link}` : `${d.title} (no link given)`)).join('\n').slice(0, 1200)
      : 'Cited in SUBMISSION.md, in the attached zip.',
    intent: INTENT,
    notes: `${head}\n${body ? `${body}\n` : ''}\n${attach}`,
  });
  return `${REQUEST_FORM}?${q}`;
}
