// The parts panel's words (Portrayal #1951): what the page says about the parts
// answer @portrayal/kit/proposal's partsCheck returns. The kit sorts each line
// into a group; this says what that means for the visitor, what stops the
// device and what is only flagged. Pure, so tests/add/ holds it under Node.

export const GROUP_LABEL = {
  'in-library': 'In the library',
  'new-vendor-component': 'New vendor part',
  'shared-candidate': 'Shared candidate',
  'unsure': 'Unsure',
};

import {list, plural} from './words.js';

// {stop, flags}: stop is '' or one sentence saying the device cannot go ahead
// and what it waits for; flags are sentences for what does not stop it.
// What a blocked answer waits for, in words: each new standard and new shared
// part the library needs first.
export function stopWaits(answer) {
  const standards = answer?.newStandards ?? [];
  const shared = (answer?.newSharedComponents ?? []).filter(x => !standards.includes(x));
  return [
    ...standards.map(s => `the new standard ${s}`),
    ...shared.map(s => (s.includes('/') ? `the new shared part ${s}` : `a shared part for ${s}`)),
  ];
}

export function partsSummary(answer) {
  const waits = stopWaits(answer);
  let stop = '';
  if (answer.blocked) {
    stop = waits.length
      ? `Stop: this device needs ${list(waits)} in the library first, each through its own pull request. Ask a maintainer before writing the device.`
      : 'Stop: a line below needs its own pull request first. Ask a maintainer before writing the device.';
  }
  const flags = [];
  // Format 2 (Portrayal #1985): a part the library lacks no longer stops the
  // device. It is built with the proposal as a shared candidate and flagged.
  for (const c of answer.sharedCandidates ?? []) {
    flags.push(`${c.ref ?? 'A part'} is a shared candidate for ${c.for}${c.newStandard ? ', which also needs a new standard' : ''}. `
      + 'That does not stop the device: it is built with the proposal, and a maintainer may redraw it.');
  }
  for (const v of answer.unknownVendors ?? []) {
    flags.push(`${v} is not a vendor in the library yet. That does not stop the device: a maintainer adds the vendor when the proposal is finished.`);
  }
  const unread = answer.unread ?? [];
  if (unread.length) {
    flags.push(`${plural(unread.length, 'line')} could not be read as a port or a part (line ${unread.map(u => u.n).join(', line ')}); ask the assistant to write ${unread.length === 1 ? 'it' : 'them'} in the parts list format.`);
  }
  return {stop, flags};
}

const mm = v => (v == null ? '' : ` at ${v} mm`);
const form = (name, f) => `${name}: ${f.ref}${mm(f.pitch)}`;

// One sentence for a line: what to write, or what to choose, or why it waits.
// A pick list's candidates are not in it: the page lists them under it.
export function lineAdvice(line) {
  if (line.choose === 'photo' && line.forms) {
    const ways = ['single', 'ganged'].filter(k => line.forms[k]).map(k => form(k, line.forms[k]));
    return `Choose from the photo, ${ways.join(' or ')}.`;
  }
  if (line.choose === 'pick' && line.candidates?.length) {
    // the page lists line.candidates under this
    return line.more ? `Pick one of these, or ask a maintainer about the ${line.more} more that fit:` : 'Pick one of these:';
  }
  if (line.group === 'shared-candidate') {
    return line.ref
      ? `Write ${line.ref} with the proposal, as a shared candidate for ${line.candidateFor}; a maintainer may redraw it.`
      : `Write it with the proposal under the vendor's namespace, as a shared candidate for ${line.candidateFor}.`;
  }
  if (line.group === 'new-vendor-component' && line.ref) return `Write ${line.ref} with the proposal, as a new part of the vendor's.`;
  if (line.ref) return `Write ${line.ref}.`;
  return 'Ask a maintainer.';
}
